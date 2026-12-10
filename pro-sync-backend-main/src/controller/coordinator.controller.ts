import { Request, Response } from "express";
import Coordinator from "../models/coordinatorModel/coordinator.model";
import { getOrSetCache, delCache } from "../models/cacheModel/cache.model";

const COORDINATOR_CACHE_KEY = "static:coordinators:all";
const COORDINATOR_TTL = 15 * 60; // 15 minutes — coordinator list changes infrequently

// ✅ Add Coordinator
export const addCoordinator = async (req: Request, res: Response) => {
  try {
    const { fullName, client, createdBy } = req.body;

    const coordinator = new Coordinator({
      fullName,
      client,
      createdBy: createdBy,
      updatedBy: createdBy,
    });

    await coordinator.save();
    await delCache(COORDINATOR_CACHE_KEY); // Invalidate coordinator list cache

    res.status(201).json({
      success: true,
      message: "Coordinator added successfully",
      data: coordinator,
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ✅ Edit Coordinator
export const editCoordinator = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { fullName, client, updatedBy } = req.body;

    const nameUpdate: Record<string, any> = {};
    if (fullName && String(fullName).trim()) {
      const clean = String(fullName).trim();
      const parts = clean.split(/\s+/);
      nameUpdate.fullName = clean;
      nameUpdate.firstName = parts[0] || clean;
      nameUpdate.lastName = parts.slice(1).join(" ");
    }

    const coordinator = await Coordinator.findByIdAndUpdate(
      id,
      {
        ...nameUpdate,
        ...(client && { client }),
        updatedBy: updatedBy,
        updatedAt: Date.now(),
      },
      { new: true }
    );

    if (!coordinator) {
      res.status(404).json({ success: false, message: "Coordinator not found" });
      return;
    }

    res.json({
      success: true,
      message: "Coordinator updated successfully",
      data: coordinator,
    });
    await delCache(COORDINATOR_CACHE_KEY); // Invalidate coordinator list cache
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ✅ Delete Coordinator
export const deleteCoordinator = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const coordinator = await Coordinator.findByIdAndDelete(id);

    if (!coordinator) {
      res.status(404).json({ success: false, message: "Coordinator not found" });
      return;
    }

    res.json({
      success: true,
      message: "Coordinator deleted successfully",
    });
    await delCache(COORDINATOR_CACHE_KEY); // Invalidate coordinator list cache
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ✅ Fetch Coordinators (with filters)
export const fetchCoordinators = async (req: Request, res: Response) => {
  try {
    const { fullName, createdBy, updatedBy, startDate, endDate } = req.query;

    // Only cache the full unfiltered list (common case for dropdown selects)
    const hasFilters = fullName || createdBy || updatedBy || (startDate && endDate);

    if (!hasFilters) {
      const coordinators = await getOrSetCache(
        COORDINATOR_CACHE_KEY,
        () => Coordinator.find({}).populate("client", "name").sort({ createdAt: -1 }).lean(),
        COORDINATOR_TTL
      );
      return res.json({ success: true, total: (coordinators as any[]).length, data: coordinators });
    }

    // For filtered requests, bypass cache (rare admin queries)
    const filter: Record<string, unknown> = {};
    if (fullName) filter.fullName = new RegExp(fullName as string, "i");
    if (createdBy) filter.createdBy = createdBy;
    if (updatedBy) filter.updatedBy = updatedBy;
    if (startDate && endDate) {
      filter.createdAt = {
        $gte: new Date(startDate as string),
        $lte: new Date(endDate as string),
      };
    }

    const coordinators = await Coordinator.find(filter)
      .populate("client", "name")
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      total: coordinators.length,
      data: coordinators,
    });
  } catch (error: any) {
    console.error("❌ Error fetching coordinators:", error.message, error.stack);
    res.status(500).json({ success: false, message: error.message });
  }
};


export const getCoordinators = async (req: Request, res: Response) => {
  try {
    const { page = 1, limit = 10, search = "", sort = null, filters = null } = req.body;

    // Build query
    const query: any = {};
    if (search) {
      query.fullName = { $regex: search, $options: "i" }; // case-insensitive search
    }

    // ✅ Apply Filters
    if (filters) {
      if (filters.clientId) {
        query.client = filters.clientId;
      }
      if (filters.createdBy) {
        query.createdBy = filters.createdBy;
      }
      if (filters.startDate && filters.endDate) {
        query.createdAt = {
          $gte: new Date(filters.startDate),
          $lte: new Date(filters.endDate),
        };
      }
    }

    // ✅ Apply Sorting
    let sortOptions: any = { createdAt: -1 }; // Default sort
    if (sort && sort.key) {
      let sortKey = sort.key;
      // Handle special sort keys if needed (e.g. client name which is populated)
      // For now, simple fields: fullName, createdAt, createdBy
      if (sortKey === 'client') {
        // Sorting by populated field is complex in standard find(). 
        // We might ignore it or stick to simple sorting for now. 
        // If sorting by client name is strict requirement, we need aggregation.
        // For now, let's allow it but it might sort by ID if not handled.
        // To keep it simple and robust without rewriting to aggregation right now (unless needed),
        // we will default to createdAt if client sort is requested, or sort by client ID.
        // Let's stick to simple fields for this iteration.
        sortKey = 'client';
      }
      sortOptions = { [sortKey]: sort.direction === 'desc' ? -1 : 1 };
    }

    const skip = (Number(page) - 1) * Number(limit);

    // Fetch data + total count
    const [coordinators, totalItems] = await Promise.all([
      Coordinator.find(query)
        .sort(sortOptions)
        .skip(skip)
        .limit(Number(limit))
        .lean(),
      Coordinator.countDocuments(query),
    ]);

    // Manually populate client for robustness
    const clientIds = [...new Set(coordinators.map((c: any) => c.client).filter((id: any) => id))];
    const clients = await import("../models/clientModel/client.model").then(m => m.default.find({ _id: { $in: clientIds } }, { name: 1 }).lean());
    const clientMap = new Map(clients.map((c: any) => [c._id.toString(), c]));

    // Manually populate createdBy (Employee)
    const creatorIds = [...new Set(coordinators.map((c: any) => c.createdBy).filter((id: any) => id))];
    const creators = await import("../models/employeeModel/employee.model").then(m => m.default.find({ _id: { $in: creatorIds } }, { firstName: 1, lastName: 1 }).lean());
    const creatorMap = new Map(creators.map((c: any) => [c._id.toString(), c]));

    const populatedCoordinators = coordinators.map((c: any) => ({
      ...c,
      client: c.client && clientMap.has(c.client.toString()) ? clientMap.get(c.client.toString()) : null,
      createdBy: c.createdBy && creatorMap.has(c.createdBy.toString()) ? creatorMap.get(c.createdBy.toString()) : c.createdBy
    }));

    const totalPages = Math.ceil(totalItems / Number(limit));

    res.status(200).json({
      success: true,
      data: populatedCoordinators,
      pagination: {
        totalItems,
        totalPages,
        currentPage: Number(page),
        limit: Number(limit),
      },
    });
  } catch (error: any) {
    console.error("Error fetching coordinators:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch coordinators",
      error: error.message,
    });
  }
};

export const bulkAddCoordinators = async (req: Request, res: Response) => {
  try {
    const coordinators = req.body.coordinators; // [{ fullName, createdBy, ...}, ...]
    if (!Array.isArray(coordinators) || coordinators.length === 0) {
      res.status(400).json({ message: "Invalid coordinators data" });
    }

    const result = await Coordinator.insertMany(coordinators);
    res.status(201).json({ message: "Coordinators added successfully", data: result });
  } catch (err: any) {
    console.error(err);
    res.status(500).json({ message: "Failed to bulk add coordinators", error: err.message });
  }
};



interface BulkCoordinatorData {
  fullName: string;
}

interface BulkCoordinatorRequest extends Request {
  body: {
    coordinators: BulkCoordinatorData[];
    createdBy: string;
    skipDuplicates?: boolean;
  };
}

interface BulkCoordinatorResult {
  successful: any[];
  failed: any[];
  duplicates: any[];
  summary: {
    total: number;
    created: number;
    failed: number;
    duplicates: number;
  };
}

// ✅ NEW: Bulk Save Coordinators Controller (simplified for schema)
export const bulkSaveCoordinator = async (req: BulkCoordinatorRequest, res: Response) => {
  try {
    const { coordinators, createdBy, skipDuplicates = true } = req.body;

    // ✅ Basic validation
    if (!coordinators || !Array.isArray(coordinators) || coordinators.length === 0) {
      res.status(400).json({
        success: false,
        message: "Coordinators array is required and cannot be empty",
      });
      return;
    }

    if (!createdBy) {
      res.status(400).json({
        success: false,
        message: "createdBy is required",
      });
      return;
    }

    // ✅ Validate each coordinator data
    const validationErrors: string[] = [];

    coordinators.forEach((coordinator, index) => {
      // Required fields validation
      if (!coordinator.fullName || coordinator.fullName.trim().length < 2) {
        validationErrors.push(`Coordinator ${index + 1}: Full name is required and must be at least 2 characters`);
      }

      // Length validation (matching schema)
      if (coordinator.fullName && coordinator.fullName.trim().length > 100) {
        validationErrors.push(`Coordinator ${index + 1}: Full name cannot exceed 100 characters`);
      }
    });

    if (validationErrors.length > 0) {
      res.status(400).json({
        success: false,
        message: "Validation errors found",
        errors: validationErrors,
      });
      return;
    }

    // ✅ Process bulk creation
    const results: BulkCoordinatorResult = {
      successful: [],
      failed: [],
      duplicates: [],
      summary: {
        total: coordinators.length,
        created: 0,
        failed: 0,
        duplicates: 0,
      }
    };

    // ✅ Check for existing full names in bulk
    const fullNames = coordinators.map(coord => coord.fullName.toLowerCase().trim());
    const existingCoordinators = await Coordinator.find(
      {
        fullName: { $in: fullNames },
        isDeleted: { $ne: true }
      },
      { fullName: 1 }
    ).lean();
    const existingNameSet = new Set(existingCoordinators.map(c => c.fullName.toLowerCase()));

    // ✅ Process each coordinator
    for (let i = 0; i < coordinators.length; i++) {
      const coordinatorData = coordinators[i];

      try {
        // Check for duplicate full name
        if (existingNameSet.has(coordinatorData.fullName.toLowerCase().trim())) {
          if (skipDuplicates) {
            results.duplicates.push({
              index: i + 1,
              fullName: coordinatorData.fullName,
              reason: "Full name already exists",
              coordinatorData: coordinatorData
            });
            results.summary.duplicates++;
            continue;
          } else {
            results.failed.push({
              index: i + 1,
              fullName: coordinatorData.fullName,
              reason: "Full name already exists",
              coordinatorData: coordinatorData
            });
            results.summary.failed++;
            continue;
          }
        }

        // ✅ Create coordinator document (only schema fields)
        const coordinator = new Coordinator({
          fullName: coordinatorData.fullName.trim(),
          isActive: true,
          isDeleted: false,
          createdBy,
          updatedBy: createdBy,
          createdAt: new Date(),
          updatedAt: new Date()
        });

        // ✅ Save coordinator
        await coordinator.save();

        if (!coordinator) {
          throw new Error('Error creating coordinator');
        }

        // ✅ Add to successful results
        results.successful.push({
          index: i + 1,
          coordinatorId: coordinator._id,
          fullName: coordinator.fullName,
          coordinatorData: coordinator.toObject()
        });

        results.summary.created++;

        // Add to existing set to prevent duplicates in same batch
        existingNameSet.add(coordinatorData.fullName.toLowerCase().trim());

      } catch (error: any) {
        console.error(`Error creating coordinator ${i + 1}:`, error);
        results.failed.push({
          index: i + 1,
          fullName: coordinatorData.fullName,
          reason: error.message,
          coordinatorData: coordinatorData
        });
        results.summary.failed++;
      }
    }

    // ✅ Handle service response
    if (results.summary.total === 0) {
      res.status(400).json({
        success: false,
        message: "No valid coordinators to process",
        data: results
      });
      return;
    }

    // ✅ Return success response
    res.status(201).json({
      success: true,
      message: "Bulk coordinator creation completed",
      data: results,
    });

  } catch (error: any) {
    console.error("Error in bulk save coordinator controller:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// ✅ Optional: Get coordinator statistics
export const getCoordinatorStats = async (req: Request, res: Response) => {
  try {
    const totalCoordinators = await Coordinator.countDocuments({ isDeleted: { $ne: true } });
    const activeCoordinators = await Coordinator.countDocuments({
      isDeleted: { $ne: true },
      isActive: true
    });
    const recentCoordinators = await Coordinator.countDocuments({
      isDeleted: { $ne: true },
      createdAt: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } // Last 7 days
    });

    res.status(200).json({
      success: true,
      data: {
        totalCoordinators,
        activeCoordinators,
        inactiveCoordinators: totalCoordinators - activeCoordinators,
        recentCoordinators,
        lastWeekGrowth: totalCoordinators > 0 ? ((recentCoordinators / totalCoordinators) * 100).toFixed(2) + '%' : '0%'
      }
    });
  } catch (error: any) {
    console.error("Error getting coordinator statistics:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

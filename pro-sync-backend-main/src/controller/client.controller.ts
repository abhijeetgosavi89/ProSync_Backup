import { Request, Response } from "express";
import {
  addClient,
  deleteClient,
  editClient,
  getAllClients,
  getClientById,
  getAllClients_V2,
  getClientDepartment,
} from "../services/clientServices";

// ✅ Add Client
export const createClient = async (req: Request, res: Response): Promise<void> => {
  try {
    const { name, shortName, email, phone, address, ModifyBy } = req.body;

    // Check Permission for Creation
    const user = (req as any).user;
    if (user && user.clientAccess && user.clientAccess.canCreate === false && user.userRole !== "Super" && user.userRole !== "Super Developer") {
      res.status(403).json({ success: false, message: "You do not have permission to create clients" });
      return;
    }

    const client = await addClient(
      name,
      shortName || "",
      email,
      phone,
      address,
      user || ModifyBy
    );

    res.status(201).json({
      success: true,
      message: "Client added successfully",
      data: { clientId: client },
    });
  } catch (error: any) {
    console.error("Error in add client:", error);

    // Handle specific errors
    if (error.message.includes('missing') || error.name === 'ValidationError') {
      res.status(400).json({
        success: false,
        message: error.message,
        error: error.message
      });
      return;
    }

    if (error.message.includes('already exists')) {
      res.status(409).json({
        success: false,
        message: error.message,
        error: error.message
      });
      return;
    }

    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// ✅ Delete Client
export const removeClient = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id, userId } = req.body;

    if (!id) {
      res.status(400).json({
        success: false,
        message: "Client ID is required",
      });
      return;
    }

    const user = (req as any).user;
    const result = await deleteClient(id, user || userId);

    if (result === "id is missing") {
      res.status(400).json({
        success: false,
        message: "Client ID is missing",
      });
      return;
    }

    if (result === "Client not found") {
      res.status(404).json({
        success: false,
        message: "Client not found",
      });
      return;
    }

    if (result === "Client already deleted") {
      res.status(409).json({
        success: false,
        message: "Client already deleted",
      });
      return;
    }

    if (result === "Error deleting client") {
      res.status(500).json({
        success: false,
        message: "Error deleting client",
      });
      return;
    }

    if (result.success) {
      res.status(200).json({
        success: true,
        message: "Client deleted successfully",
        data: { clientId: result.clientId },
      });
      return;
    }

    res.status(500).json({
      success: false,
      message: "Unknown error occurred",
    });
  } catch (error: any) {
    console.error("Error in delete client:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// ✅ Update Client
export const updateClient = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.body;

    if (!id) {
      res.status(400).json({
        success: false,
        message: "Client ID is required",
      });
      return;
    }

    const user = (req as any).user;
    const client = await editClient(id, req.body, user);

    if (client === "Some fields are missing") {
      res.status(400).json({
        success: false,
        message: "Some fields are missing",
      });
      return;
    }

    if (client === "Client not found") {
      res.status(404).json({
        success: false,
        message: "Client not found",
      });
      return;
    }

    if (client === "Id must be of 24 character") {
      res.status(400).json({
        success: false,
        message: "Error: ID must be of 24 characters",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Client updated successfully",
      data: { id: client },
    });
  } catch (error: any) {
    console.error("Error in update client:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// ✅ Get Client(s)
export const getClient = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    if (!id) {
      res.status(400).json({
        success: false,
        message: "Client ID is required",
      });
      return;
    }

    if (id === "all" || id === "All") {
      const user = (req as any).user;
      const isAdminRole = user?.userRole === "Admin" || user?.userRole === "admin";
      const isSuper = user?.userRole === "Super" || user?.userRole === "Super Developer";

      let assignedClients = undefined;
      // Admins (non-Super) should only see their assigned clients
      if (isAdminRole && !isSuper) {
        assignedClients = user.assignedClients || [];
      }

      const clients = await getAllClients(assignedClients);

      if (clients === "No clients found") {
        res.status(404).json({
          success: false,
          message: clients,
        });
        return;
      }

      res.status(200).json({
        success: true,
        data: clients,
      });
      return;
    }

    const client = await getClientById(id);

    if (client === "Client not found") {
      res.status(404).json({
        success: false,
        message: client,
      });
      return;
    }

    if (client === "Id must be of 24 character") {
      res.status(400).json({
        success: false,
        message: "Error: ID must be of 24 characters",
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: client,
    });
  } catch (error: any) {
    console.error("Error in get client:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// ✅ Get All Clients V2 (with pagination and search)
export const getAllClientsV2 = async (req: Request, res: Response): Promise<void> => {
  try {
    const { page = 1, limit = 10, search = "", filter = "active" } = req.body;

    const user = (req as any).user;
    let accessFilter = undefined;

    const isAdminRole = user?.userRole === "Admin" || user?.userRole === "admin";
    // Check for Client Access Scope
    if (user && user.clientAccess && user.userRole !== "Super" && user.userRole !== "Super Developer" && !isAdminRole) {
      if (user.clientAccess.accessType === 'SPECIFIC') {
        accessFilter = {
          type: 'SPECIFIC',
          ids: user.clientAccess.specificClientIds || []
        };
      }
    } else if (user && isAdminRole) {
      accessFilter = {
        type: 'SPECIFIC_NAMES',
        names: user.assignedClients || []
      };
    }

    const result = await getAllClients_V2(page, limit, search, filter, accessFilter);

    res.status(200).json({
      ...result,
      success: true,
      data: result.clients // Compatibility if frontend expects data
    });
  } catch (error: any) {
    console.error("Error in get all clients V2:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// ✅ Get Client Department
export const getClientDepartmentController = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { id } = req.body;

    if (!id) {
      res.status(400).json({
        success: false,
        message: "Client ID is required",
      });
      return;
    }

    const department = await getClientDepartment(id);

    if (department === "Id must be of 24 character") {
      res.status(400).json({
        success: false,
        message: "Error: ID must be of 24 characters",
      });
      return;
    }

    if (department === "Client not found") {
      res.status(404).json({
        success: false,
        message: "Client not found",
      });
      return;
    }

    if (department === "Error getting client") {
      res.status(500).json({
        success: false,
        message: "Error getting client",
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: department,
    });
  } catch (error: any) {
    console.error("Error in get client department:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};



import { bulkCreateClients } from "../services/clientServices";

interface BulkClientData {
  name: string;
  email: string;
  phone: string;
  address: string;
  department: string[];
}

interface BulkClientRequest extends Request {
  body: {
    clients: BulkClientData[];
    ModifyBy: string;
    skipDuplicates?: boolean;
  };
}

// ✅ Bulk Save Clients Controller
export const bulkSaveClient = async (req: BulkClientRequest, res: Response): Promise<void> => {
  try {
    const { clients, ModifyBy, skipDuplicates = true } = req.body;

    // ✅ Basic validation
    if (!clients || !Array.isArray(clients) || clients.length === 0) {
      res.status(400).json({
        success: false,
        message: "Clients array is required and cannot be empty",
      });
      return;
    }

    if (!ModifyBy) {
      res.status(400).json({
        success: false,
        message: "ModifyBy is required",
      });
      return;
    }

    // ✅ Call service to handle business logic
    const result = await bulkCreateClients(clients, ModifyBy, skipDuplicates);

    // ✅ Handle service response
    if (result.summary.total === 0) {
      res.status(400).json({
        success: false,
        message: "No valid clients to process",
        data: result
      });
      return;
    }

    // ✅ Return success response
    res.status(201).json({
      success: true,
      message: "Bulk client creation completed",
      data: result,
    });

  } catch (error: any) {
    console.error("Error in bulk save client controller:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};



import { Request, Response } from "express";
import {
  addError,
  editError,
  removeError,
  getAllErrors,
  getErrorById,
  getAllErrors_V2,
  getAllErrorsByCategory,
  setErrorActive,
  bulkCreateErrors
} from "../services/errorService";

// ✅ Add Error
export const createError = async (req: Request, res: Response) => {
  try {
    const errorStatus = await addError(req.body);

    if (errorStatus === "Error Type ID and Description are required") {
      res.status(400).json({
        success: false,
        message: "Error Type ID and Description are required"
      });
      return;
    }

    if (errorStatus === "Error creating error") {
      res.status(400).json({
        success: false,
        message: "Error creating error"
      });
      return;
    }

    if (errorStatus === "Error already exists") {
      res.status(409).json({
        success: false,
        message: "Error already exists"
      });
      return;
    }

    res.status(201).json({
      success: true,
      message: "Error added successfully",
      data: { errorId: errorStatus }
    });

  } catch (error: any) {
    console.error('Error in add error:', error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message
    });
  }
};

// ✅ Update Error
export const updateError = async (req: Request, res: Response) => {
  try {
    const { id } = req.body;

    if (!id) {
      res.status(400).json({
        success: false,
        message: "Error ID is required"
      });
      return;
    }

    const errorResult = await editError(id, req.body);

    if (errorResult === 'Some fields are missing') {
      res.status(400).json({
        success: false,
        message: "Some fields are missing"
      });
      return;
    }

    if (errorResult === 'Error not Saved') {
      res.status(404).json({
        success: false,
        message: "Error not saved"
      });
      return;
    }

    if (errorResult === "Id must be of 24 character") {
      res.status(400).json({
        success: false,
        message: "Error: ID must be of 24 characters"
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Error updated successfully",
      data: { id: errorResult }
    });

  } catch (error: any) {
    console.error('Error in update error:', error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message
    });
  }
};

// ✅ Delete Error
export const deleteError = async (req: Request, res: Response) => {
  try {
    const { id } = req.body;

    if (!id) {
      res.status(400).json({
        success: false,
        message: "Error ID is required"
      });
      return;
    }

    const errorStatus = await removeError(id);

    if (errorStatus === 'Error not found') {
      res.status(404).json({
        success: false,
        message: "Error not found"
      });
      return;
    }

    if (errorStatus === "Id must be of 24 character") {
      res.status(400).json({
        success: false,
        message: "Error: ID must be of 24 characters"
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Error deleted successfully",
      data: { id }
    });

  } catch (error: any) {
    console.error('Error in delete error:', error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message
    });
  }
};

// ✅ Get Error(s)
export const getError = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const viewId = req.params.viewId || '0';

    if (!id) {
      res.status(400).json({
        success: false,
        message: "Error ID is required"
      });
      return;
    }

    if (id === 'all' || id === 'All') {
      const errorStatus = await getAllErrors(viewId ?? 0);

      if (errorStatus === "No error found") {
        res.status(404).json({
          success: false,
          message: "No error found"
        });
        return;
      }

      res.status(200).json({
        success: true,
        data: errorStatus
      });
      return;
    }

    const errorStatus = await getErrorById(id);

    if (errorStatus === "Error not found") {
      res.status(404).json({
        success: false,
        message: "Error not found"
      });
      return;
    }

    if (errorStatus === "Id must be of 24 character") {
      res.status(400).json({
        success: false,
        message: "Error: ID must be of 24 characters"
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: errorStatus
    });

  } catch (error: any) {
    console.error('Error in get error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};

// ✅ Get All Errors V2 (with pagination, search, and grouping)
export const getAllErrorsV2 = async (req: Request, res: Response) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = '',
      filter = 'active',
      groupBy = ''
    } = req.body;

    const result = await getAllErrors_V2(page, limit, search, filter, groupBy);

    res.status(200).json({
      ...result,
      success: true,
    });

  } catch (error: any) {
    console.error('Error in get all errors V2:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};

// ✅ Get All Errors by Category (for task schedule error selection)
export const getErrorsByCategoryController = async (req: Request, res: Response) => {
  try {
    const result = await getAllErrorsByCategory();

    if (!result.success) {
      res.status(500).json({
        success: false,
        message: result.message || "Error getting errors by category"
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: result
    });

  } catch (error: any) {
    console.error('Error in get errors by category:', error);
    res.status(500).json({
      success: false,
      message: "Internal Server Error",
      error: error.message
    });
  }
};

// // ✅ Bulk Add Errors (Additional utility function)
// export const bulkAddErrors = async (req: Request, res: Response) => {
//   try {
//     const { errors } = req.body;

//     if (!Array.isArray(errors) || errors.length === 0) {
//       res.status(400).json({ 
//         success: false, 
//         message: "Invalid errors data" 
//       });
//       return;
//     }

//     const results = [];
//     const failed = [];

//     for (const errorData of errors) {
//       try {
//         const result = await addError(errorData);

//         if (result === "Some fields are missing" || 
//             result === "Error creating error" || 
//             result === "Error already exists") {
//           failed.push({ errorData, error: result });
//         } else {
//           results.push({ errorData, errorId: result });
//         }
//       } catch (error: any) {
//         failed.push({ errorData, error: error.message });
//       }
//     }

//     res.status(201).json({ 
//       success: true,
//       message: `Processed ${errors.length} errors`, 
//       data: {
//         successful: results.length,
//         failedLength: failed.length,
//         results,
//         failed
//       }
//     });

//   } catch (error: any) {
//     console.error('Error in bulk add errors:', error);
//     res.status(500).json({ 
//       success: false, 
//       message: "Internal server error",
//       error: error.message 
//     });
//   }
// };

// ✅ Get Error Statistics (Additional utility function)
export const getErrorStatistics = async (req: Request, res: Response) => {
  try {
    const { clientId, startDate, endDate } = req.query;

    // This would be implemented in your service layer
    // const stats = await getErrorStats(clientId, startDate, endDate);

    res.status(200).json({
      success: true,
      message: "Error statistics retrieved successfully",
      data: {
        // totalErrors: stats.total,
        // byClient: stats.byClient,
        // byType: stats.byType,
        // trends: stats.trends
      }
    });

  } catch (error: any) {
    console.error('Error in get error statistics:', error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message
    });
  }
};


// ✅ NEW: Bulk Create Errors Controller
export const bulkCreateErrorsController = async (req: Request, res: Response) => {
  try {
    const { errors, createdBy, skipDuplicates = true } = req.body;

    // Basic validation
    if (!errors || !Array.isArray(errors) || errors.length === 0) {
      res.status(400).json({
        success: false,
        message: "Errors array is required and cannot be empty",
      });

    }

    if (!createdBy) {
      res.status(400).json({
        success: false,
        message: "createdBy is required",
      });

    }

    // Call bulk service
    const result = await bulkCreateErrors(errors, createdBy, skipDuplicates);

    // Handle service response
    if (typeof result === 'string') {
      switch (result) {
        case 'Validation errors found':
          res.status(400).json({
            success: false,
            message: result
          });
        case 'No valid errors to process':
          res.status(400).json({
            success: false,
            message: result
          });
        default:
          res.status(500).json({
            success: false,
            message: result
          });
      }
    }

    // Success response
    res.status(201).json({
      success: true,
      message: "Bulk error creation completed",
      data: result,
    });

  } catch (error: any) {
    console.error("Error in bulk create errors controller:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// ✅ Disable / enable one error (never deletes: recorded errors, reports and stats are untouched)
export const setErrorStatus = async (req: Request, res: Response) => {
  try {
    if (typeof req.body?.isActive !== "boolean") {
      res.status(400).json({ success: false, message: "isActive (true/false) is required" });
      return;
    }
    const doc = await setErrorActive(String(req.params.id || ""), req.body.isActive, String((req as any).user?._id || ""));
    if (!doc) {
      res.status(404).json({ success: false, message: "Error not found" });
      return;
    }
    res.status(200).json({ success: true, message: req.body.isActive ? "Error enabled" : "Error disabled", error: doc });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

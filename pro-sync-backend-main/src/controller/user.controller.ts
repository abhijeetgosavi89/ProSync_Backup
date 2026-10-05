import { Request, Response } from "express";
import Employee from "../models/employeeModel/employee.model";
import { generateColor, generateInitials } from "../utils/commonFunction";
import {
  createUser,
  createUser1,
  editUser,
  removeUser,
  getAllUsers,
  getUserById,
  getAllUsers_V2,
  saveUserPushToken,
  removeUserPushToken,
  bulkCreateUsers,
  getEmployeeLogSheet,
  getEmployeeAvailabilityStats,
  updateThemePreference,
  getRecommendedColorsService
} from "../services/userService";
import { getOrSetCache, delCachePattern, delCache } from "../models/cacheModel/cache.model";
import logger from "../utils/logger";
import { UAParser } from "ua-parser-js";

// ✅ Add User
export const addUser = async (req: Request, res: Response) => {
  try {
    const {
      firstName,
      middleName,
      lastName,
      email,
      password,
      department,
      userRole,
      designation,
      dateOfConfirmation,
      dateOfJoining,
      dateOfBirth,
      createdBy,
      gender,
    } = req.body;
    if (
      !firstName ||
      !lastName ||
      !email ||
      !password ||
      !userRole ||
      !designation ||
      !createdBy
    ) {
      res.status(400).json({
        success: false,
        message: "All fields required",
      });
      return;
    }

    const isDeleted = false;
    let color = req.body.color;

    if (color) {
      const hexColorRegex = /^#[0-9A-Fa-f]{6}$/;
      if (!hexColorRegex.test(color)) {
        res.status(400).json({
          success: false,
          message: "Color must be in hex format (#RRGGBB)",
        });
        return;
      }
      const existingUser = await Employee.findOne({ color, isDeleted: false });
      if (existingUser) {
        res.status(400).json({
          success: false,
          message: "This color is already assigned to another employee. Please choose a different color.",
        });
        return;
      }
    } else {
      color = generateColor();
      // Ensure the color is unique
      let isColorUnique = false;
      while (!isColorUnique) {
        const existingUser = await Employee.findOne({ color, isDeleted: false });
        if (existingUser) {
          color = generateColor();
        } else {
          isColorUnique = true;
        }
      }
    }

    const initials = generateInitials(firstName, middleName || "", lastName);
    const updatedBy = createdBy;
    const user = await createUser(
      firstName,
      middleName || "",
      lastName,
      email,
      password,
      department || "General",
      userRole,
      isDeleted,
      color,
      initials,
      designation,
      dateOfConfirmation,
      dateOfJoining,
      createdBy,
      updatedBy,
      gender,
      dateOfBirth
    );

    if (user === "User already exist") {
      res.status(409).json({
        success: false,
        message: "User already exist",
      });
      return;
    }

    res.status(201).json({
      success: true,
      message: "User created successfully",
      data: { userId: user._id },
    });
  } catch (error: any) {
    console.error("Error in add user:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// ✅ Register User (Self Registration)
export const registerUser = async (req: Request, res: Response) => {
  try {
    const {
      firstName,
      middleName,
      lastName,
      email,
      password,
      department,
      userRole,
      designation,
      dateOfJoining,
      dateOfBirth,
      gender,
    } = req.body;

    if (
      !firstName ||
      !lastName ||
      !email ||
      !password ||
      !department ||
      !userRole
    ) {
      res.status(400).json({
        success: false,
        message: "All fields required",
      });
      return;
    }

    const isDeleted = false;
    let color = generateColor();

    // Ensure the color is unique
    let isColorUnique = false;
    while (!isColorUnique) {
      const existingUser = await Employee.findOne({ color });
      if (existingUser) {
        color = generateColor();
      } else {
        isColorUnique = true;
      }
    }

    const initials = generateInitials(firstName, middleName || "", lastName);
    const user = await createUser1(
      firstName,
      middleName || "",
      lastName,
      email,
      password,
      department,
      userRole,
      isDeleted,
      color,
      initials,
      designation || "",
      dateOfJoining || new Date().toISOString(),
      gender || "male",
      dateOfBirth
    );

    if (user === "User already exist") {
      res.status(409).json({
        success: false,
        message: "User already exist",
      });
      return;
    }

    res.status(201).json({
      success: true,
      message: "User registered successfully",
      data: { userId: user._id },
    });
  } catch (error: any) {
    console.error("Error in register user:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// ✅ Update User
export const updateUser = async (req: Request, res: Response) => {
  try {
    const id = req.body.id || req.body._id;

    if (!id) {
      res.status(400).json({
        success: false,
        message: "User ID is required",
      });
      return;
    }

    if (req.body.color) {
      const hexColorRegex = /^#[0-9A-Fa-f]{6}$/;
      if (!hexColorRegex.test(req.body.color)) {
        res.status(400).json({
          success: false,
          message: "Color must be in hex format (#RRGGBB)",
        });
        return;
      }
      const existingUser = await Employee.findOne({
        color: req.body.color,
        isDeleted: false,
        _id: { $ne: id }
      });
      if (existingUser) {
        res.status(400).json({
          success: false,
          message: "This color is already assigned to another employee. Please choose a different color.",
        });
        return;
      }
    }

    const updatedUser = await editUser(id, req.body);

    if (updatedUser === "Some fields are missing") {
      res.status(400).json({
        success: false,
        message: "Some fields are missing",
      });
      return;
    }

    if (updatedUser === "User not found") {
      res.status(404).json({
        success: false,
        message: "User not found",
      });
      return;
    }

    if (updatedUser === "Id must be of 24 character") {
      res.status(400).json({
        success: false,
        message: "Error: ID must be of 24 characters",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "User updated successfully",
      data: { _id: updatedUser },
    });
  } catch (error: any) {
    console.error("Error in update user:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// ✅ Delete User
export const deleteUser = async (req: Request, res: Response) => {
  try {
    const { id } = req.body;

    if (!id) {
      res.status(400).json({
        success: false,
        message: "User ID is required",
      });
      return;
    }

    const user = await removeUser(id);

    if (user === "User not found") {
      res.status(404).json({
        success: false,
        message: "User not found",
      });
      return;
    }

    if (user === "Id must be of 24 character") {
      res.status(400).json({
        success: false,
        message: "ID must be of 24 characters",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "User deleted successfully",
      data: { id },
    });
  } catch (error: any) {
    console.error("Error in delete user:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// ✅ Get User(s)
export const getUser = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const viewId = req.params.viewId || "0";

    if (id === "all" || id === "All") {
      const users = await getAllUsers(viewId);
      res.status(200).json({
        success: true,
        data: users,
      });
      return;
    }

    const user = await getUserById(id);

    if (!user || user === "User not found") {
      res.status(404).json({
        success: false,
        message: "User not found",
      });
      return;
    }

    if (user === "Id must be of 24 character") {
      res.status(400).json({
        success: false,
        message: "Error: ID must be of 24 characters",
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: user,
    });
  } catch (error: any) {
    console.error("Error in get user:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};



export const saveUserPushTokenController = async (
  req: Request,
  res: Response
) => {
  try {
    const { userId, fcmToken, device, browser } = req.body;

    if (!userId || !fcmToken) {
      res.status(400).json({
        success: false,
        message: "User ID and FCM token are required",
      });
      return;
    }

    // ✅ Parse browser information
    const parser = new UAParser(browser);
    const browserInfo = parser.getResult();

    const formattedBrowser = {
      name: browserInfo.browser.name,
      version: browserInfo.browser.version,
      os: browserInfo.os.name,
      osVersion: browserInfo.os.version,
      device: browserInfo.device.type || "desktop",
      raw: browser,
    };

    // Save with parsed browser data
    const result = await saveUserPushToken(
      userId,
      fcmToken,
      device,
      JSON.stringify(formattedBrowser)
    );

    if (result === "User not found") {
      res.status(404).json({
        success: false,
        message: "User not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Push token saved successfully",
      data: {
        userId,
        device,
        browserInfo: formattedBrowser,
      },
    });
  } catch (error: any) {
    console.error("Error in save user push token:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

/**
 * Remove user's FCM token on logout
 */
export const removeUserPushTokenController = async (
  req: Request,
  res: Response
) => {
  try {
    const { userId } = req.body;

    if (!userId) {
      res.status(400).json({
        success: false,
        message: "User ID is required",
      });
    } else {
      const result = await removeUserPushToken(userId);

      if (result.success) {
        res.status(200).json(result);
      } else {
        res.status(400).json(result);
      }
    }
  } catch (error: any) {
    console.error("Error in removeUserPushTokenController:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};





// BULK ADD USERS



interface BulkUserData {
  firstName: string;
  middleName: string;
  lastName: string;
  email: string;
  password?: string;
  department: string;
  userRole: string;
  designation: string;
  dateOfConfirmation?: string;
  dateOfJoining?: string;
  gender: string;
}

interface BulkUserRequest extends Request {
  body: {
    users: BulkUserData[];
    createdBy: string;
    defaultPassword?: string;
    skipDuplicates?: boolean;
  };
}

// ✅ Clean Controller - Only handles HTTP concerns
export const bulkSaveUser = async (req: BulkUserRequest, res: Response) => {
  try {
    const {
      users,
      createdBy,
      defaultPassword,
      skipDuplicates = true,
    } = req.body;

    // ✅ Basic validation
    if (!users || !Array.isArray(users) || users.length === 0) {
      res.status(400).json({
        success: false,
        message: "Users array is required and cannot be empty",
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

    // ✅ Call service to handle business logic
    const result = await bulkCreateUsers(
      users,
      createdBy,
      defaultPassword,
      skipDuplicates
    );

    // ✅ Handle service response
    if (result.summary.total === 0) {
      res.status(400).json({
        success: false,
        message: "No valid users to process",
        data: result,
      });
      return;
    }

    // ✅ Return success response
    res.status(201).json({
      success: true,
      message: "Bulk user creation completed",
      data: result,
    });
  } catch (error: any) {
    console.error("Error in bulk save user controller:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// ✅ Additional controller methods
export const bulkSaveUserFromFile = async (req: Request, res: Response) => {
  try {
    res.status(200).json({
      success: true,
      message: "File upload endpoint - implement with multer and csv-parser",
    });
  } catch (error: any) {
    console.error("Error in bulk save user from file:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

export const getBulkOperationStatus = async (req: Request, res: Response) => {
  try {
    const { operationId } = req.params;

    res.status(200).json({
      success: true,
      message:
        "Operation status endpoint - implement if needed for async processing",
    });
  } catch (error: any) {
    console.error("Error getting bulk operation status:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

export const getEmployeeLogSheetController = async (
  req: Request,
  res: Response
) => {
  try {
    const { userId, startDate, endDate, employeeIds, forceRefresh } = req.body;

    if (!startDate || !endDate) {
      res.status(400).json({ message: "Start date and end date are required" });
      return;
    }

    const empIdsSuffix = Array.isArray(employeeIds) && employeeIds.length > 0
      ? `:eids=${employeeIds.sort().join(",")}`
      : "";
    const user = (req as any).user;

    // ✅ The Employee Log Sheet is an HR/attendance tool — all roles with access
    // see ALL employees' full hours. Client scoping is intentionally NOT applied here;
    // it belongs only on the Task Schedule view.
    // Cache key is role-agnostic so all users share the same cached result.
    const logSheetCacheKey = `logsheet:emp:${userId || "all"}:${startDate}:${endDate}${empIdsSuffix}`;

    // ✅ forceRefresh: bust this specific cache key (triggered by manual Refresh button or hour edits)
    if (forceRefresh) {
      await delCache(logSheetCacheKey);
    }

    // ✅ Dynamic TTL: short for recent ranges (fresh data needed), longer for historical (rarely changes)
    const daysDiff = Math.ceil(
      (new Date(endDate).getTime() - new Date(startDate).getTime()) / (1000 * 60 * 60 * 24)
    );
    const cacheTtlSeconds =
      daysDiff <= 7 ? 60          // Today / Last 7 days — 1 minute
        : daysDiff <= 35 ? 180        // Month — 3 minutes
          : daysDiff <= 100 ? 600       // Quarter — 10 minutes
            : 1800;                       // Year / All — 30 minutes

    const result = await getOrSetCache(
      logSheetCacheKey,
      () => getEmployeeLogSheet(userId, startDate, endDate, {
        restrictToEmployeeIds: Array.isArray(employeeIds) ? employeeIds : undefined,
        requesterId: user?._id?.toString()
        // assignedClients intentionally omitted — Log Sheet shows full hours for all roles
      }),
      cacheTtlSeconds
    );

    if (typeof result === "string") {
      const statusCode = result.includes("exceeds maximum") ? 413 : 400;
      res.status(statusCode).json({ message: result });
    } else {
      res.status(200).json(result ?? []);
    }
  } catch (error: any) {
    console.error("Error in getEmployeeLogSheetController:", error);
    res.status(200).json([]);
  }
};

// ✅ Get All Users V2
export const getAllUsersV2 = async (req: Request, res: Response) => {
  try {
    const { page, limit, search, filter, sortBy, sortOrder } = req.body;
    const result = await getAllUsers_V2(page, limit, search, filter, sortBy, sortOrder);
    res.status(200).json(result);
  } catch (error) {
    console.error("Error in getAllUsersV2:", error);
    res.status(500).json({ message: "Internal server error" });
  }
};

export const getUserStatsController = async (req: Request, res: Response) => {
  try {
    const date = req.query.date as string;

    // `days` lets the task editor fetch availability for a whole schedule window
    // in one request instead of one request per date column. Capped at 62 so a
    // stray value can't turn this into an unbounded scan.
    const requestedDays = Number(req.query.days);
    const daysToCheck =
      Number.isFinite(requestedDays) && requestedDays > 0 ? Math.min(requestedDays, 62) : 3;

    const stats = await getEmployeeAvailabilityStats(date, daysToCheck);
    res.status(200).json(stats);
  } catch (error: any) {
    logger.error("Error in getUserStatsController:", error);
    // Invalid input is the caller's problem to fix, and they can only fix it if
    // we say what was wrong.
    if (/invalid date/i.test(error?.message || "")) {
      return res.status(400).json({ message: error.message });
    }
    res.status(500).json({
      message: error?.message
        ? `Could not load availability: ${error.message}`
        : "Could not load availability.",
    });
  }
};

export const updateUserThemePreference = async (req: Request, res: Response) => {
  try {
    const { themePreference } = req.body;
    const userId = (req as any).user._id || (req as any).user.userId;

    if (!themePreference) {
      res.status(400).json({ message: "Theme preference is required" });
      return;
    }

    await updateThemePreference(userId, themePreference);
    res.status(200).json({ message: "Theme preference updated successfully" });
  } catch (error: any) {
    console.error("Error updating theme preference:", error);
    if (error.message.includes("Invalid theme")) {
      res.status(400).json({ message: error.message });
    } else {
      res.status(500).json({ message: "Internal server error" });
    }
  }
};

export const getRecommendedColors = async (req: Request, res: Response) => {
  try {
    const excludeUserId = (req.query.excludeUserId as string) || "";
    const colors = await getRecommendedColorsService(excludeUserId);
    res.status(200).json({
      success: true,
      data: colors
    });
  } catch (error: any) {
    console.error("Error in getRecommendedColors controller:", error);
    res.status(500).json({
      success: false,
      message: "Failed to get recommended colors",
      error: error.message
    });
  }
};



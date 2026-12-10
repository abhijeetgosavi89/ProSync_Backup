import bcrypt from "bcrypt";
import mongoose from "mongoose";
import Employee from "../models/employeeModel/employee.model";
import DevelopementTask from "../models/taskModel/developement.task.model";
import ITTask from "../models/taskModel/it.task.model";
import Task from "../models/taskModel/task.model";
import Leave from "../models/leaveModel/leaveModel";
import SpecialHoliday from "../models/specialHolidayModel/specialHolidayModel";
import Role from "../models/roleModel/role.model";
import Client from "../models/clientModel/client.model";
import { syncBirthdays, syncWorkAnniversaries } from "./celebrationService";
import moment from "moment-timezone";
import { generateColor, generateInitials } from "../utils/commonFunction";
import { aggregateEmployeeLogSheetPayload } from "./employeeLogSheetAggregation";
import { logOperationTiming } from "../utils/operationTiming";
import logger from "../utils/logger";
import {
  istDateKey,
  istWeekdayName,
  istStartOfDay,
  istEndOfDay,
  istDateKeyRange,
  parseIstDateKey,
  isValidDate,
} from "../utils/istTime";

export const hashPassword = async (password: string) => {
  const salt = await bcrypt.genSalt(10);
  return await bcrypt.hash(password, salt);
};

export const createUser = async (
  firstName: string,
  middleName: string,
  lastName: string,
  email: string,
  password: string,
  department: string,
  userRole: string,
  isDeleted: boolean,
  color: string,
  initials: string,
  designation: string,
  dateOfConfirmation: string,
  dateOfJoining: string,
  createdBy: string,
  updatedBy: string,
  gender: string,
  dateOfBirth?: string | Date
) => {
  const checkUser = await Employee.findOne({ email });
  if (checkUser) {
    return "User already exist";
  }
  const hashedPassword = await hashPassword(password);
  const user = new Employee({
    firstName,
    middleName,
    lastName,
    email,
    password: hashedPassword,
    department,
    userRole,
    isDeleted,
    color,
    gender,
    initials,
    designation,
    dateOfConfirmation,
    dateOfJoining,
    dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : undefined,
    pushTokenId: "",
    createdBy,
    updatedBy,
  });

  const currentDate = new Date();
  for (let i = 0; i < 10; i++) {
    const date = new Date(currentDate);
    date.setDate(currentDate.getDate() + i);
    date.setUTCHours(0, 0, 0, 0);
    user.workLog.push({
      date,
      totalHours: 9,
    });
  }
  await user.save();

  if (user.dateOfBirth) {
    syncBirthdays(String(user._id)).catch(err => {
      console.error("Error syncing birthday for new user:", err);
    });
  }
  if (user.dateOfJoining) {
    syncWorkAnniversaries(String(user._id)).catch(err => {
      console.error("Error syncing anniversary for new user:", err);
    });
  }

  const { password: _, ...userWithoutPassword } = user.toObject();
  return userWithoutPassword;
};
export const createUser1 = async (
  firstName: string,
  middleName: string,
  lastName: string,
  email: string,
  password: string,
  department: string,
  userRole: string,
  isDeleted: boolean,
  color: string,
  initials: string,
  designation: string,
  dateOfJoining: string,
  gender: string = "male",
  dateOfBirth?: string | Date
) => {
  const checkUser = await Employee.findOne({ email });
  if (checkUser) {
    return "User already exist";
  }
  const hashedPassword = await hashPassword(password);

  // Generate a temporary ObjectId for self-registration (will be set to own ID after save)
  const tempId = new mongoose.Types.ObjectId();

  const user = new Employee({
    _id: tempId,
    firstName,
    middleName,
    lastName,
    email,
    password: hashedPassword,
    department,
    userRole,
    isDeleted,
    createdAt: new Date(),
    updatedAt: new Date(),
    color,
    initials,
    dateOfJoining,
    dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : undefined,
    designation,
    gender: gender || "male",
    createdBy: tempId, // Self-registration: user creates themselves
    updatedBy: tempId, // Self-registration: user updates themselves
  });

  const currentDate = new Date();
  for (let i = 0; i < 10; i++) {
    const date = new Date(currentDate);
    date.setDate(currentDate.getDate() + i);
    date.setUTCHours(0, 0, 0, 0);
    user.workLog.push({
      date,
      totalHours: 9,
    });
  }
  await user.save();

  if (user.dateOfBirth) {
    syncBirthdays(String(user._id)).catch(err => {
      console.error("Error syncing birthday for self-registered user:", err);
    });
  }
  if (user.dateOfJoining) {
    syncWorkAnniversaries(String(user._id)).catch(err => {
      console.error("Error syncing anniversary for self-registered user:", err);
    });
  }

  const { password: _, ...userWithoutPassword } = user.toObject();
  return userWithoutPassword;
};

export const removeUser = async (id: string) => {
  if (id.length !== 24) {
    return "Id must be of 24 character";
  }

  // First, find the user to get the current email
  const user = await Employee.findOne({ _id: id });
  if (!user) {
    return "User not found";
  }

  // Modify email by adding '+old_<timestamp>' before the @ symbol to ensure uniqueness
  const emailParts = user.email.split("@");
  const timestamp = new Date().getTime();
  const updatedEmail = `${emailParts[0]}+old_${timestamp}@${emailParts[1]}`;

  // Update user with isDeleted flag and modified email
  const updatedUser = await Employee.findOneAndUpdate(
    { _id: id },
    {
      $set: {
        isDeleted: true,
        email: updatedEmail,
      },
    },
    { new: true }
  );

  // Offboarding: flag everything they hold for return. Never blocks the removal.
  import("./inventoryService")
    .then(({ reclaimForEmployee }) => reclaimForEmployee(id, undefined, "offboarding"))
    .catch((err) => console.error("❌ [Inventory] Offboarding reclaim failed:", err));

  return updatedUser;
};

export const editUser = async (id: string, body: any) => {
  try {
    // Ensure the request body is not empty
    if (Object.keys(body).length === 1) {
      return "Some fields are missing";
    }
    if (id.length !== 24) {
      return "Id must be of 24 character";
    } else {
      if (body.password) {
        body.password = await hashPassword(body.password);
      } else {
        const password = await Employee.findOne({ _id: id }).select("password");
        const createdAt = await Employee.findOne({ _id: id }).select(
          "createdAt"
        );
        if (!password) {
        } else {
          body.password = password.password;
        }
        if (createdAt && createdAt.createdAt) {
          body.createdAt = createdAt.createdAt;
        }
        body.updatedAt = new Date();
      }
    }
    if (body.firstName || body.middleName || body.lastName) {
      body.initials = generateInitials(
        body.firstName,
        body.middleName,
        body.lastName
      );
    }

    const updatedUser = await Employee.findOneAndUpdate({ _id: id }, body, {
      new: true,
    });

    if (!updatedUser) {
      return "User not found";
    }

    // Sync color to existing tasks if modified
    if (body.color) {
      const newColor = body.color;
      Promise.all([
        mongoose.connection.collection('tasks').updateMany(
          { "employee._id": updatedUser._id },
          { $set: { "employee.$[elem].color": newColor } },
          { arrayFilters: [{ "elem._id": updatedUser._id }] }
        ),
        mongoose.connection.collection('developmenttasks').updateMany(
          { "employee._id": updatedUser._id },
          { $set: { "employee.$[elem].color": newColor } },
          { arrayFilters: [{ "elem._id": updatedUser._id }] }
        ),
        mongoose.connection.collection('ittasks').updateMany(
          { "employee._id": updatedUser._id },
          { $set: { "employee.$[elem].color": newColor } },
          { arrayFilters: [{ "elem._id": updatedUser._id }] }
        ),
        mongoose.connection.collection('trainingtasks').updateMany(
          { "employee._id": updatedUser._id },
          { $set: { "employee.$[elem].color": newColor } },
          { arrayFilters: [{ "elem._id": updatedUser._id }] }
        )
      ]).catch(err => {
        console.error("Error syncing employee color to task collections:", err);
      });
    }

    if (body.dateOfBirth !== undefined || body.celebrationPreferences !== undefined) {
      syncBirthdays(String(updatedUser._id)).catch(err => {
        console.error("Error syncing birthdays on user update:", err);
      });
    }
    if (body.dateOfJoining !== undefined) {
      syncWorkAnniversaries(String(updatedUser._id)).catch(err => {
        console.error("Error syncing anniversaries on user update:", err);
      });
    }

    return updatedUser._id;
  } catch (error) {
    console.error("Error updating user:", error);
    throw error;
  }
};

export const updateUserPassword = async (
  email: string,
  newPassword: string
) => {
  const hashedPassword = await hashPassword(newPassword);
  const updatedUser = await Employee.findOneAndUpdate(
    { email, isDeleted: false },
    { $set: { password: hashedPassword } },
    { new: true }
  );

  if (!updatedUser) {
    return "User not found";
  }

  return updatedUser._id;
};



export const updateThemePreference = async (userId: string, theme: string) => {
  if (!['light', 'dark', 'system'].includes(theme)) {
    throw new Error("Invalid theme preference. Must be 'light', 'dark', or 'system'");
  }

  const updatedUser = await Employee.findByIdAndUpdate(
    userId,
    { $set: { themePreference: theme } },
    { new: true }
  );

  if (!updatedUser) {
    throw new Error("User not found");
  }

  return updatedUser;
};

export const resetPassword = async (email: string, newPassword: string) => {
  const hashedPassword = await hashPassword(newPassword);
  const updatedUser = await Employee.findOneAndUpdate(
    { email, isDeleted: false },
    { $set: { password: hashedPassword } },
    { new: true }
  );

  if (!updatedUser) {
    return "User not found";
  }
  updatedUser.otp = undefined;

  await updatedUser.save();

  return updatedUser._id;
};

export const getUserById = async (id: string) => {
  if (!id || id.length !== 24 || !mongoose.isValidObjectId(id)) {
    return "Id must be of 24 character";
  }
  const user = await Employee.findOne({ _id: id, isDeleted: false });
  if (!user) {
    return "User not found";
  }
  const { password, otp, ...userWithoutSensitiveData } = user.toObject();

  // Populate permissions from Role
  // Escape the role name — roles such as "QC+TaskLeader" contain regex metacharacters.
  const roleName = String(user.userRole || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const roleData = roleName ? await Role.findOne({ name: { $regex: new RegExp(`^${roleName}$`, 'i') } }).lean() : null;

  const userObj: any = { ...userWithoutSensitiveData };
  // Manager's public card for the profile; reportingTo itself stays an id so edit forms round-trip it.
  // Never let a stale/invalid manager reference break the whole profile.
  if (user.reportingTo && mongoose.isValidObjectId(user.reportingTo)) {
    try {
      userObj.reportingToInfo = await Employee.findById(user.reportingTo).select("firstName lastName designation color initials").lean();
    } catch (err) {
      logger.warn(`getUserById: reportingTo lookup failed for ${id}: ${(err as Error).message}`);
      userObj.reportingToInfo = null;
    }
  }
  if (roleData) {
    userObj.permissions = roleData.permissions;
    userObj.clientAccess = roleData.clientAccess;
  } else {
    // Fallback
    const roleLower = user.userRole?.toLowerCase();
    if (roleLower === 'super' || roleLower === 'super developer') {
      userObj.permissions = ['*'];
    } else {
      userObj.permissions = [];
    }
  }

  return userObj;
};

export const getAllUsers = async (viewId: string) => {
  // ✅ OPTIMIZED: Use .select() to exclude sensitive fields at DB level
  // and .lean() to skip Mongoose document overhead
  if (viewId === "1") {
    const users = await Employee.find({})
      .select('-password -otp')
      .sort({ firstName: 1 })
      .lean();
    return {
      users,
      noOfRecord: users.length,
    };
  } else {
    const users = await Employee.find({ isDeleted: false })
      .select('-password -otp')
      .lean();
    return {
      users,
      noOfRecord: users.length,
    };
  }
};

// ✅ Get All Users V2 with Sorting
export const getAllUsers_V2 = async (
  page: number = 1,
  limit: number = 10,
  search: string = "",
  filter: string = "",
  sortBy: string = "createdAt", // Default sort field
  sortOrder: "asc" | "desc" = "desc" // Default sort order
) => {
  try {
    const skip = (page - 1) * limit;

    // Define search query
    const searchQuery: any = {};

    // Default behavior remains active users only.
    // For report/log-sheet screens we allow an explicit history mode.
    if (filter === "include_archived") {
      // No isDeleted restriction - include both active + archived users
    } else if (filter === "deleted") {
      searchQuery.isDeleted = true;
    } else {
      searchQuery.isDeleted = false;
    }
    if (search) {
      searchQuery["$or"] = [
        { firstName: { $regex: search, $options: "i" } },
        { lastName: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
        { designation: { $regex: search, $options: "i" } },
        { department: { $regex: search, $options: "i" } },
      ];
    }

    if (filter === "active") searchQuery.isDeleted = false;

    // Define sort object
    const sort: any = {};
    if (sortBy === "name" || sortBy === "firstName") {
      sort["firstName"] = sortOrder === "asc" ? 1 : -1;
      sort["lastName"] = sortOrder === "asc" ? 1 : -1;
    } else {
      sort[sortBy] = sortOrder === "asc" ? 1 : -1;
    }

    // Get total count for pagination
    const totalCount = await Employee.countDocuments(searchQuery);

    // Get paginated users
    const users = await Employee.find(searchQuery)
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean();

    // Remove sensitive data
    const usersWithoutOtpAndPassword = users.map((user) => {
      const { password, otp, ...userWithoutSensitiveData } = user;
      return {
        ...userWithoutSensitiveData,
        status: user.isDeleted ? "inactive" : "active",
      };
    });

    return {
      users: usersWithoutOtpAndPassword,
      pagination: {
        totalUsers: totalCount,
        totalPages: Math.ceil(totalCount / limit),
        currentPage: page,
        pageSize: limit,
      },
    };
  } catch (error) {
    console.error("Error in getAllUsers_V2:", error);
    throw error;
  }
};

export const verifyOtp = async (email: string, otp: number) => {
  const user = await Employee.findOne({ email });
  if (!user) {
    return "User not found";
  }

  if (user.otp !== otp) {
    return "OTP is incorrect";
  } else if (user.otp == otp) {
    // user.otp = undefined;
    // await user.save();
    return "OTP verified successfully";
  } else {
    return "OTP expired";
  }
};

export const getAllUserWorklog = async () => {
  const work = await Employee.aggregate([
    {
      $unwind: "$workLog",
    },
    {
      $group: {
        _id: {
          userId: "$_id",
          date: "$workLog.date",
        },
        userName: { $first: { $concat: ["$firstName", " ", "$lastName"] } },
        firstName: { $first: "$firstName" }, // Include firstName for sorting
        totalHours: { $first: "$workLog.totalHours" }, // Get totalHours as a number
      },
    },
    {
      $group: {
        _id: "$_id.date", // Group by date
        users: {
          $push: {
            userName: "$userName",
            firstName: "$firstName", // Include firstName in the pushed data
            totalHours: "$totalHours", // Push totalHours as a number
          },
        },
      },
    },
    {
      $project: {
        _id: 0,
        date: "$_id", // Rename _id to date
        users: {
          $sortArray: { input: "$users", sortBy: { firstName: 1 } }, // Sort users by firstName
        },
      },
    },
    {
      $sort: { date: 1 }, // Sort by date
    },
    {
      $limit: 4, // Limit the result to 1
    },
  ]);

  if (work.length === 0) {
    return "No worklog found";
  }
  return work;
};

// Dashboard user today's worklog
export const getUserWorklog = async (id: string) => {
  if (id.length !== 24) {
    return "Id must be of 24 character";
  }
  const user = await Employee.findOne({ _id: id });
  if (!user) {
    return "User not found";
  }
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const todayWorklog = user.workLog.find(
    (log: any) =>
      log.date &&
      log.date instanceof Date &&
      log.date.getTime() === today.getTime()
  );
  return todayWorklog ? todayWorklog : "No worklog found for today";
};

// Get user's today's task
export const getUserTodaysTask = async (id: string) => {
  if (id.length !== 24) {
    return "Id must be of 24 character";
  }
  const todaysTask = [];
  const today = new Date();
  const todayStart = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate()
  );
  const todayEnd = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
    23,
    59,
    59,
    999
  );

  const liveTask = await Task.find({
    "employee._id": id,
    "employee.workLogs.date": { $gte: todayStart, $lte: todayEnd },
  });
  todaysTask.push(...liveTask);

  const developmentTask = await DevelopementTask.find({
    "employee._id": id,
    "employee.workLogs.date": { $gte: todayStart, $lte: todayEnd },
  });
  todaysTask.push(...developmentTask);

  // const trainingTask = await TrainingTask.find({
  //   'employee._id': id,
  //   'employee.workLogs.date': { $gte: todayStart, $lte: todayEnd }
  // });
  // todaysTask.push(...trainingTask);

  if (todaysTask.length === 0) {
    return "No task found for today";
  }
  return todaysTask;
};

export const resetSchedule = async () => {
  const users = await Employee.find({});
  let allUpdated = true;

  const updatedBy = process.env.UPDATED_BY;

  for (const user of users) {
    try {
      const currentDate = new Date();
      currentDate.setUTCHours(0, 0, 0, 0);

      const newWorkLog = [];

      // Keep only entries from today onwards
      for (const entry of user.workLog || []) {
        if (entry.date) {
          const entryDate = new Date(entry.date);
          if (entryDate.getTime() >= currentDate.getTime()) {
            newWorkLog.push({
              date: entry.date,
              // FIX 1: Add null/undefined check with nullish coalescing
              totalHours: Array.isArray(entry.totalHours)
                ? 9
                : (entry.totalHours ?? 9) >= 9
                  ? 9
                  : entry.totalHours ?? 9,
            });
          }
        }
      }

      // Add missing days for the next 10 days
      for (let i = 0; i < 10; i++) {
        const date = new Date(currentDate);
        date.setDate(currentDate.getDate() + i);
        date.setUTCHours(0, 0, 0, 0);

        const exists = newWorkLog.some(
          (entry) => new Date(entry.date).getTime() === date.getTime()
        );

        if (!exists) {
          newWorkLog.push({ date, totalHours: 9 });
        }
      }

      // FIX 2: Convert ObjectId to string for comparison
      const updateData: any = {
        workLog: newWorkLog,
        updatedAt: new Date(),
        updatedBy: new mongoose.Types.ObjectId(updatedBy),
      };

      // Check if createdBy needs to be fixed (compare as strings)
      if (user.createdBy?.toString() === "system") {
        updateData.createdBy = new mongoose.Types.ObjectId(updatedBy);
      }

      // Use findByIdAndUpdate to bypass full validation
      const res = await Employee.findByIdAndUpdate(
        user._id,
        { $set: updateData },
        { runValidators: false }
      );
    } catch (error: any) {
      console.error(`Failed to update user ${user._id}:`, error.message);
      allUpdated = false;
    }
  }

  return allUpdated ? "Success" : "Failed to update some users";
};

export const saveUserPushToken = async (
  userId: string,
  fcmToken: string,
  device: string,
  browser: string
) => {
  try {
    const user = await Employee.findById(userId);

    if (!user) {
      return "User not found";
    }

    user.pushTokenId = fcmToken;
    user.fcmDevice = device;
    user.fcmBrowser = browser; // Saves JSON string
    user.fcmLastUpdated = new Date();
    user.lastBrowserData = browser; // Saves JSON string

    await user.save();

    console.log(`✅ FCM token saved for user ${userId}`);
    return "Success";
  } catch (error) {
    console.error("Error saving FCM token:", error);
    throw error;
  }
};

/**
 * Remove FCM token on logout
 */
export const removeUserPushToken = async (userId: string) => {
  try {
    if (!userId) {
      return {
        success: false,
        message: "User ID is required",
      };
    }

    const user = await Employee.findById(userId);

    if (!user) {
      return {
        success: false,
        message: "User not found",
      };
    }

    // ✅ Remove FCM token and related data
    user.pushTokenId = undefined;
    // user.fcmDevice = undefined;
    // user.fcmBrowser = undefined;
    // user.fcmLastUpdated = undefined;
    user.lastBrowserData = Date.now().toString();
    // user.lastBrowserData = undefined;

    await user.save();

    console.log(`✅ FCM token removed for user ${userId}`);

    return {
      success: true,
      message: "FCM token removed successfully",
    };
  } catch (error) {
    console.error("Error removing FCM token:", error);
    return {
      success: false,
      message: "Failed to remove FCM token",
    };
  }
};

// Bulk Add Users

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
  dateOfBirth?: string;
  gender: string;
}

interface BulkUserResult {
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

// ✅ Main bulk creation service function
export const bulkCreateUsers = async (
  users: BulkUserData[],
  createdBy: string,
  defaultPassword?: string,
  skipDuplicates: boolean = true
): Promise<BulkUserResult> => {
  // ✅ Validate each user data first
  const validationResult = validateBulkUserData(users);
  if (validationResult.hasErrors) {
    throw new Error(`Validation errors: ${validationResult.errors.join(", ")}`);
  }

  // ✅ Process the bulk creation
  return await processBulkUserCreation(
    users,
    createdBy,
    defaultPassword,
    skipDuplicates
  );
};

// ✅ Validation service function
const validateBulkUserData = (users: BulkUserData[]) => {
  const errors: string[] = [];
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

  users.forEach((user, index) => {
    const requiredFields = [
      "firstName",
      "middleName",
      "lastName",
      "email",
      "department",
      "userRole",
      "designation",
      "gender",
    ];
    const missingFields = requiredFields.filter(
      (field) => !user[field as keyof BulkUserData]
    );

    if (missingFields.length > 0) {
      errors.push(
        `User ${index + 1}: Missing fields - ${missingFields.join(", ")}`
      );
    }

    // Email validation
    if (user.email && !emailRegex.test(user.email)) {
      errors.push(`User ${index + 1}: Invalid email format - ${user.email}`);
    }
  });

  return {
    hasErrors: errors.length > 0,
    errors,
  };
};

// ✅ Core processing service function
const processBulkUserCreation = async (
  users: BulkUserData[],
  createdBy: string,
  defaultPassword?: string,
  skipDuplicates: boolean = true
): Promise<BulkUserResult> => {
  const results: BulkUserResult = {
    successful: [],
    failed: [],
    duplicates: [],
    summary: {
      total: users.length,
      created: 0,
      failed: 0,
      duplicates: 0,
    },
  };

  try {
    // ✅ Pre-generate unique colors for all users
    const existingColors = await Employee.find({}, { color: 1 }).lean();
    const usedColors = new Set(existingColors.map((e) => e.color));

    // ✅ Check for existing emails in bulk
    const emails = users.map((user) => user.email.toLowerCase());
    const existingEmails = await Employee.find(
      { email: { $in: emails } },
      { email: 1 }
    ).lean();
    const existingEmailSet = new Set(existingEmails.map((e) => e.email));

    // ✅ Process each user
    for (let i = 0; i < users.length; i++) {
      const userData = users[i];

      try {
        // Check for duplicate email
        if (existingEmailSet.has(userData.email.toLowerCase())) {
          if (skipDuplicates) {
            results.duplicates.push({
              index: i + 1,
              email: userData.email,
              reason: "Email already exists",
              userData: userData,
            });
            results.summary.duplicates++;
            continue;
          } else {
            results.failed.push({
              index: i + 1,
              email: userData.email,
              reason: "Email already exists",
              userData: userData,
            });
            results.summary.failed++;
            continue;
          }
        }

        // ✅ Create single user using existing service function
        const createdUser = await createSingleUserForBulk(
          userData,
          createdBy,
          defaultPassword,
          usedColors
        );

        // ✅ Add to successful results
        results.successful.push({
          index: i + 1,
          userId: createdUser._id,
          email: createdUser.email,
          fullName: `${createdUser.firstName} ${createdUser.middleName} ${createdUser.lastName}`,
          userData: createdUser,
        });

        results.summary.created++;

        // Add email to existing set to prevent duplicates in same batch
        existingEmailSet.add(userData.email.toLowerCase());
      } catch (error: any) {
        console.error(`Error creating user ${i + 1}:`, error);
        results.failed.push({
          index: i + 1,
          email: userData.email,
          reason: error.message,
          userData: userData,
        });
        results.summary.failed++;
      }
    }

    return results;
  } catch (error: any) {
    console.error("Error in bulk user creation process:", error);
    throw error;
  }
};

// ✅ Create single user for bulk operation
const createSingleUserForBulk = async (
  userData: BulkUserData,
  createdBy: string,
  defaultPassword?: string,
  usedColors?: Set<string>
) => {
  try {
    // ✅ Generate unique color
    let color = generateColor();
    if (usedColors) {
      while (usedColors.has(color)) {
        color = generateColor();
      }
      usedColors.add(color);
    }

    // ✅ Generate initials
    const initials = generateInitials(
      userData.firstName,
      userData.middleName,
      userData.lastName
    );

    // ✅ Hash password
    const passwordToHash =
      userData.password || defaultPassword || "defaultPassword123";
    const hashedPassword = await hashPassword(passwordToHash);

    // ✅ Create user document
    const user = new Employee({
      firstName: userData.firstName,
      middleName: userData.middleName,
      lastName: userData.lastName,
      email: userData.email.toLowerCase(),
      password: hashedPassword,
      department: userData.department,
      userRole: userData.userRole,
      designation: userData.designation,
      gender: userData.gender,
      dateOfConfirmation: userData.dateOfConfirmation || null,
      dateOfJoining: userData.dateOfJoining || new Date(),
      dateOfBirth: userData.dateOfBirth ? new Date(userData.dateOfBirth) : undefined,
      isDeleted: false,
      color,
      initials,
      pushTokenId: "",
      createdBy,
      updatedBy: createdBy,
    });

    // ✅ Generate work log for 10 days
    const currentDate = new Date();
    for (let j = 0; j < 10; j++) {
      const date = new Date(currentDate);
      date.setDate(currentDate.getDate() + j);
      date.setUTCHours(0, 0, 0, 0);
      user.workLog.push({
        date,
        totalHours: 9,
      });
    }

    // ✅ Save user
    await user.save();

    if (user.dateOfBirth) {
      syncBirthdays(String(user._id)).catch(err => {
        console.error("Error syncing birthday in bulk creation:", err);
      });
    }

    // ✅ Return user without password
    const { password: _, ...userWithoutPassword } = user.toObject();
    return userWithoutPassword;
  } catch (error: any) {
    console.error("Error creating single user:", error);
    throw error;
  }
};

// ✅ Get bulk creation statistics (optional service function)
export const getBulkUserStatistics = async () => {
  try {
    const totalUsers = await Employee.countDocuments({ isDeleted: false });
    const recentUsers = await Employee.countDocuments({
      isDeleted: false,
      createdAt: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) }, // Last 7 days
    });

    return {
      totalUsers,
      recentUsers,
      lastWeekGrowth:
        totalUsers > 0
          ? ((recentUsers / totalUsers) * 100).toFixed(2) + "%"
          : "0%",
    };
  } catch (error: any) {
    console.error("Error getting bulk user statistics:", error);
    throw error;
  }
};


export type GetEmployeeLogSheetOptions = {
  /** When set, only these employees appear in the sheet (must still match the visibility query). */
  restrictToEmployeeIds?: string[];
  assignedClients?: string[];
  requesterId?: string;
};

export const getEmployeeLogSheet = async (
  userId: string | undefined,
  startDate: string,
  endDate: string,
  options?: GetEmployeeLogSheetOptions
) => {
  const perfStartedAt = Date.now();
  const perfBase = {
    userId: userId && userId !== "all" ? userId : "all",
    startDate,
    endDate,
  };
  try {
    const start = new Date(startDate);
    const end = new Date(endDate);

    // Validate dates
    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      return "Invalid date format";
    }

    // Adjust end date to include the full day
    end.setUTCHours(23, 59, 59, 999);

    const startUtcDay = Date.UTC(
      start.getUTCFullYear(),
      start.getUTCMonth(),
      start.getUTCDate()
    );
    const endUtcDay = Date.UTC(
      end.getUTCFullYear(),
      end.getUTCMonth(),
      end.getUTCDate()
    );
    const rangeCalendarDays = Math.floor((endUtcDay - startUtcDay) / 86400000) + 1;
    if (rangeCalendarDays < 1) {
      return "Invalid date range";
    }
    const maxRangeFromEnv = Number(process.env.EMPLOYEE_LOG_SHEET_MAX_RANGE_DAYS);
    const maxRangeDays =
      Number.isFinite(maxRangeFromEnv) && maxRangeFromEnv > 0 ? maxRangeFromEnv : 400;
    if (rangeCalendarDays > maxRangeDays) {
      return `Date range exceeds maximum of ${maxRangeDays} days`;
    }

    // Adjust queries to account for timezone differences (IST vs UTC)
    // Leaves stored in ISO (UTC) might appear as previous day relative to 00:00 UTC
    const queryStart = new Date(start);
    queryStart.setDate(queryStart.getDate() - 2); // Buffer -2 days to be safe

    const queryEnd = new Date(end);
    queryEnd.setDate(queryEnd.getDate() + 2); // Buffer +2 days

    // Fetch approved leaves with populated employee details
    // ✅ FIX: Filter out deleted leaves and use buffered dates
    const leaves = await Leave.find({
      $or: [
        { from: { $lte: queryEnd }, to: { $gte: queryStart } }
      ],
      status: "Approved",
      isDeleted: { $ne: true }
    }).lean();

    // Matched tasks + flattened worklogs via aggregation (Phase B — avoids shipping full task documents).
    console.log(`[getEmployeeLogSheet] Range: ${start.toISOString()} - ${end.toISOString()}`);
    const {
      employeeIds: taskEmployeeObjectIds,
      workRows,
      taskSummaries,
    } = await aggregateEmployeeLogSheetPayload(start, end, 45000, {
      assignedClients: options?.assignedClients,
      requesterId: options?.requesterId,
    });
    console.log(
      `[getEmployeeLogSheet] Fetched ${taskSummaries.length} tasks (aggregation; all worklogs on matched tasks flattened for stats)`
    );

    const query: any = {};
    if (userId && userId !== "all") {
      query._id = new mongoose.Types.ObjectId(userId);
    } else {
      // Keep active employees visible + include archived users who have historical
      // activity in the selected window (tasks/worklogs/leaves).
      const historicalEmployeeIdSet = new Set<string>();

      leaves.forEach((leaveItem: any) => {
        if (leaveItem?.employeeId) {
          historicalEmployeeIdSet.add(String(leaveItem.employeeId));
        }
      });

      taskEmployeeObjectIds.forEach((oid) => {
        historicalEmployeeIdSet.add(String(oid));
      });

      const historicalEmployeeIds = Array.from(historicalEmployeeIdSet)
        .filter(Boolean)
        .map((employeeId) => new mongoose.Types.ObjectId(employeeId));

      query.$or = [
        { isDeleted: false },
        { _id: { $in: historicalEmployeeIds } },
      ];
    }

    let employees = await Employee.find(query).lean();

    if (options?.restrictToEmployeeIds?.length) {
      const allowedEmployeeIdSet = new Set(
        options.restrictToEmployeeIds.map((employeeId) => String(employeeId))
      );
      employees = employees.filter((employeeDoc) =>
        allowedEmployeeIdSet.has(String(employeeDoc._id))
      );
    }

    // 🔍 Hour-reconciliation diagnostics — OFF unless DEBUG_REPORT_HOURS=1.
    //
    // This block ran unconditionally on every report: two extra passes over all
    // tasks and all worklog rows, plus a synchronous console.log per mismatched
    // row. Over a year of data that is tens of thousands of blocking writes to
    // the PM2 log file, and none of the totals it computed were ever read — they
    // were accumulated purely to be printed. Kept behind a flag so the
    // reconciliation is still available when investigating hour discrepancies.
    if (process.env.DEBUG_REPORT_HOURS === "1") {
      let totalTaskLevelHours = 0;
      let totalWorkLogHours = 0;
      const hoursByClient: Record<string, number> = {};
      let orphanWorkLogHours = 0;

      const startStrOrphan = istDateKey(start);
      const endStrOrphan = istDateKey(end);

      for (const t of taskSummaries) {
        const taskDraftingHours = t.draftingHours || 0;
        const taskQcHours = t.qcHours || 0;
        const taskTotal = taskDraftingHours + taskQcHours;
        totalTaskLevelHours += taskTotal;

        const projectDoc = t.project as { clientName?: string; projectNumber?: string } | null;
        const clientName = projectDoc?.clientName || "No Client";
        hoursByClient[clientName] = (hoursByClient[clientName] || 0) + taskTotal;

        const empWorkLogSum = t.empWorkLogSum || 0;
        totalWorkLogHours += empWorkLogSum;

        if (Math.abs(taskTotal - empWorkLogSum) > 0.01) {
          logger.debug(
            `[HOUR_MISMATCH] Task ${t._id} | Client: ${clientName} | Project: ${projectDoc?.projectNumber || "N/A"} | TaskLevel: ${taskTotal}h (D:${taskDraftingHours}+QC:${taskQcHours}) | WorkLogs: ${empWorkLogSum}h | Diff: ${(taskTotal - empWorkLogSum).toFixed(1)}h`
          );
        }
      }

      for (const row of workRows) {
        if (!row.wlDate) continue;
        const h = Number(row.wlHours || 0) + Number(row.wlQcHours || 0);
        const dateStr = istDateKey(row.wlDate);
        if (!dateStr) continue;

        if (dateStr < startStrOrphan || dateStr > endStrOrphan) {
          orphanWorkLogHours += h;
          logger.debug(
            `[ORPHAN_WORKLOG] Task: ${row.taskId} | Emp: ${row.empId} | Date: ${dateStr} (outside ${startStrOrphan} to ${endStrOrphan}) | H: ${h}`
          );
        }
      }

      logger.debug(
        `[HOUR_RECONCILE] taskLevel=${totalTaskLevelHours}h workLogs=${totalWorkLogHours}h orphaned=${orphanWorkLogHours}h clients=${Object.keys(hoursByClient).length}`
      );
    }
    // Fetch Special Holidays
    const specialHolidays = await SpecialHoliday.find({
      date: { $gte: start, $lte: end },
      isDeleted: { $ne: true }
    }).lean();

    const result: any[] = [];

    // Helper to generate date range
    const getDates = (s: Date, e: Date) => {
      const dates = [];
      let current = new Date(s);
      while (current <= e) {
        dates.push(new Date(current));
        current.setDate(current.getDate() + 1);
      }
      return dates;
    };

    const dateRange = getDates(start, end);

    // ✅ PERFORMANCE: Pre-build O(1) lookup Maps — avoids O(N×D) linear scans inside the employee×date loop

    // Leave map: empId → [{fromStr, toStr, leave}]
    const leavesByEmployee = new Map<string, Array<{ fromStr: string; toStr: string; leave: any }>>();
    for (const l of leaves) {
      const empKey = String(l.employeeId);
      const fromStr = moment(l.from).tz("Asia/Kolkata").format("YYYY-MM-DD");
      const toStr = moment(l.to).tz("Asia/Kolkata").format("YYYY-MM-DD");
      if (!leavesByEmployee.has(empKey)) leavesByEmployee.set(empKey, []);
      leavesByEmployee.get(empKey)!.push({ fromStr, toStr, leave: l });
    }

    // Holiday map: dateStr (IST) → holiday
    // ✅ FIX: Convert holiday date to IST before building the key, so it aligns with
    // the IST-based dateStr used throughout the employee date loop.
    const holidayByDate = new Map<string, any>();
    for (const h of specialHolidays) {
      holidayByDate.set(istDateKey((h as any).date), h);
    }


    // ✅ OPTIMIZATION: Pre-calculate daily stats map
    const dailyTaskStats = new Map<string, {
      assigned: number,
      taskHours: number,
      qcHours: number,
      mgmtHours: number,
      trainHours: number,
      itHours: number
    }>();

    const getDailyKey = (empId: any, date: any) => {
      let dStr: string;
      if (date instanceof Date) dStr = date.toISOString().split('T')[0];
      else if (typeof date === 'string') dStr = date.split('T')[0];
      else dStr = String(date);
      return `${String(empId)}_${dStr}`;
    };

    // NOTE: Step 1 (assigning task estimates to a single assignedDate) has been REMOVED.
    // Tasks in this system span multiple days; different employees log hours on different
    // dates via employee.workLogs. The task-level assignedDate is just a creation/start
    // marker and CANNOT be used to distribute hours per-employee per-day.
    // Step 2 (workRows) is the sole authoritative source for per-day actual hours.

    // 2. Populate 'worked' hours and Client Breakdown from workRows
    const clientBreakdownMap: Record<string, { taskHours: number, qcHours: number, totalHours: number, taskIds: Set<string> }> = {};
    const startDateStr = start.toISOString().split("T")[0];
    const endDateStr = end.toISOString().split("T")[0];

    const processedRowKeys = new Set<string>();

    for (const row of workRows) {
      if (!row.wlDate) continue;

      const dateToCheck = (row.wlDate instanceof Date) ? row.wlDate : new Date(row.wlDate);
      if (isNaN(dateToCheck.getTime())) continue;

      const dateStr = istDateKey(dateToCheck);
      const key = `${String(row.empId)}_${dateStr}`;
      const rowDedupKey = `${String(row.taskId)}_${String(row.empId)}_${dateStr}_${row.wlHours}_${row.wlQcHours}`;

      if (!dailyTaskStats.has(key)) {
        dailyTaskStats.set(key, { assigned: 0, taskHours: 0, qcHours: 0, mgmtHours: 0, trainHours: 0, itHours: 0 });
      }

      const stats = dailyTaskStats.get(key)!;
      const rawHours = Number(row.wlHours) || 0;
      const rawQcHours = Number(row.wlQcHours) || 0;
      const h = rawHours + rawQcHours;

      const projectDoc = row.project as { clientName?: string; projectType?: string; projectNumber?: string; isITProject?: boolean } | null;
      const clientName = projectDoc?.clientName || "Unknown";
      const pType = (projectDoc?.projectType || "").toLowerCase().trim();
      const sType = (row.scheduleType || "").toLowerCase().trim();
      const projNum = (projectDoc?.projectNumber || "").toUpperCase().trim();
      const isIT = projectDoc?.isITProject === true || pType === "it" || sType === "it" || projNum.startsWith("IT-");

      // Determine Category Key for Client Breakdown
      let cbKey = clientName;
      let isSpecial = false;
      if (isIT) {
        cbKey = "IT";
        isSpecial = true;
      } else if (pType === "training" || sType === "training" || projNum.startsWith("TRAIN-")) {
        cbKey = "TRAINING";
        isSpecial = true;
      } else if (pType === "management" || pType === "general" || sType === "management") {
        cbKey = "MGMT";
        isSpecial = true;
      }

      // Populate Client Breakdown Map — ONLY for days within the requested range
      if (dateStr >= startDateStr && dateStr <= endDateStr) {
        if (!clientBreakdownMap[cbKey]) {
          clientBreakdownMap[cbKey] = { taskHours: 0, qcHours: 0, totalHours: 0, taskIds: new Set<string>() };
        }

        if (!processedRowKeys.has(rowDedupKey)) {
          if (!isSpecial) {
            clientBreakdownMap[cbKey].taskHours += rawHours;
            clientBreakdownMap[cbKey].qcHours += rawQcHours;
          }
          clientBreakdownMap[cbKey].totalHours += h;
          if (row.taskId) clientBreakdownMap[cbKey].taskIds.add(String(row.taskId));
          processedRowKeys.add(rowDedupKey);
        }
      }

      // Update Daily Stats (for employee loop) — already deduped by its own logic if needed,
      // but here we sum everything because an employee can work on multiple tasks.
      if (isSpecial) {
        if (cbKey === "IT") stats.itHours += h;
        else if (cbKey === "TRAINING") stats.trainHours += h;
        else stats.mgmtHours += h;
      } else {
        stats.taskHours += rawHours;
        stats.qcHours += rawQcHours;
      }
      stats.assigned += h;
    }

    for (const emp of employees) {
      // Process each day in range
      const empLogs: any[] = [];
      let totalPeriodHours = 0;
      let totalPeriodExpected = 0;
      let totalPeriodAssigned = 0;

      // Track hours by category
      let totalTaskHours = 0;
      let totalQcHours = 0;
      let totalLeaveHours = 0;
      let totalManagementHours = 0;
      let totalTrainingHours = 0;
      let totalITHours = 0;


      // ✅ PERFORMANCE: O(1) leave lookup using pre-built Map
      const empLeaves = leavesByEmployee.get(String(emp._id)) || [];

      for (const d of dateRange) {
        // Same IST key format as Step 2 (workRows), via the shared helper.
        //
        // Weekend detection previously read `getDay()` off a manually +5:30-shifted
        // Date. That only produced the IST weekday while the process ran in UTC —
        // now that TZ is pinned to Asia/Kolkata it would shift twice and report
        // the wrong day near midnight. `istWeekdayName` resolves the zone once.
        const dateStr = istDateKey(d);
        const weekday = istWeekdayName(d);
        const isWeekend = weekday === 'sunday' || weekday === 'saturday';

        // O(1) leave lookup — was O(leaves) before
        const leaveEntry = empLeaves.find(e => e.fromStr <= dateStr && e.toStr >= dateStr);
        const onLeave = leaveEntry?.leave ?? null;

        // O(1) holiday lookup — was O(holidays) before
        const specialHoliday = holidayByDate.get(dateStr) ?? null;


        // ✅ OPTIMIZED: Use Map Lookup instead of nested loops
        const empId = (emp as any)._id.toString();
        const key = `${empId}_${dateStr}`;
        const dailyStats = dailyTaskStats.get(key);

        let assigned = 0;

        if (dailyStats) {
          assigned = dailyStats.assigned;
          totalTaskHours += dailyStats.taskHours;
          totalQcHours += dailyStats.qcHours;
          totalManagementHours += dailyStats.mgmtHours;
          totalTrainingHours += dailyStats.trainHours;
          totalITHours += dailyStats.itHours;
        }

        totalPeriodAssigned += assigned;

        // Per business logic:
        //   effectiveWorked = total hours logged (task + qc + mgmt + training)
        //   assigned        = cumulative sum of all tasks
        //   expected        = 9h standard shift (adjusted for leaves/holidays)
        const effectiveWorked = dailyStats
          ? Number((dailyStats.taskHours + dailyStats.qcHours + dailyStats.mgmtHours + dailyStats.trainHours + dailyStats.itHours).toFixed(1))
          : 0;

        let expected = 9;
        let status = "Absent";

        if (isWeekend) {
          expected = 0;
          status = "Weekend";
        }

        // Apply Special Holiday Logic
        if (specialHoliday && (!onLeave || specialHoliday.blocksLeave)) {
          if (specialHoliday.blocksLeave !== false) {
            expected = 0;
            status = specialHoliday.name || "Holiday";
          }
        }

        let leaveHours = 0;

        if (onLeave) {
          const l = onLeave as any;
          if (l.durationType === "Half Day") {
            leaveHours = 4.5;
            status = "Half Day";
          } else if (l.durationType === "Short Leave") {
            leaveHours = l.hours || 2;
            status = "Short Leave";
          } else {
            leaveHours = 9;
            status = "Leave";
          }

          // ✅ Track leave hours for category totals
          totalLeaveHours += leaveHours;
          expected = Math.max(0, 9 - leaveHours);

          // ✅ Add to Client Breakdown
          if (!clientBreakdownMap["LEAVE"]) {
            clientBreakdownMap["LEAVE"] = { taskHours: 0, qcHours: 0, totalHours: 0, taskIds: new Set<string>() };
          }
          clientBreakdownMap["LEAVE"].totalHours += leaveHours;

          if (isWeekend) {
            expected = 0;
            status = "Weekend";
          }
        }

        if (effectiveWorked > 0) {
          if (isWeekend) status = "Weekend Work";
          else if (onLeave) {
            if (status === "Half Day") status = "Half Day + Present";
            else if (status === "Short Leave") status = "Short Leave + Present";
            else status = "Leave Work";
          } else {
            status = "Present";
          }
        } else if (assigned > 0) {
          if (!onLeave && !isWeekend) status = "Assigned";
          if (specialHoliday && specialHoliday.blocksLeave) status = "Holiday Work";
        } else if (specialHoliday && specialHoliday.blocksLeave) {
          status = specialHoliday.name || "Holiday";
        }

        const difference = effectiveWorked - expected;
        totalPeriodHours += effectiveWorked;
        totalPeriodExpected += expected;

        empLogs.push({
          date: dateStr,
          expected,
          worked: Number(effectiveWorked.toFixed(1)),
          difference,
          status,
          assigned: Number(assigned.toFixed(1))
        });
      }


      result.push({
        _id: emp._id,
        employeeId: emp._id,
        name: `${emp.firstName} ${emp.lastName}`,
        department: emp.department,
        isDeleted: !!emp.isDeleted,
        status: emp.isDeleted ? "inactive" : "active",
        totalWorked: totalPeriodHours,
        totalAssigned: totalPeriodAssigned,
        totalExpected: totalPeriodExpected,
        netDifference: totalPeriodHours - totalPeriodExpected,
        // ✅ NEW: Hour category breakdown
        hoursByCategory: {
          taskHours: Number(totalTaskHours.toFixed(1)),
          qcHours: Number(totalQcHours.toFixed(1)),
          leaveHours: Number(totalLeaveHours.toFixed(1)),
          managementHours: Number(totalManagementHours.toFixed(1)),
          trainingHours: Number(totalTrainingHours.toFixed(1)),
          itHours: Number(totalITHours.toFixed(1)),
          // ✅ FIX: Include Leave Hours in Total
          totalHours: Number((totalTaskHours + totalQcHours + totalManagementHours + totalTrainingHours + totalLeaveHours + totalITHours).toFixed(1))
        },
        logs: empLogs
      });
    }

    // (DELETED old task-level clientBreakdown loop to avoid period discrepancies)

    // ✅ FIXED: Derive top-level totals from already-computed per-employee hoursByCategory
    // (which correctly uses task-level hours via dailyTaskStats)
    let totalTaskH = 0, totalQcH = 0, totalLeaveH = 0, totalMgmtH = 0, totalTrainingH = 0, totalITH = 0;
    for (const emp of result) {
      if (emp.hoursByCategory) {
        totalTaskH += emp.hoursByCategory.taskHours || 0;
        totalQcH += emp.hoursByCategory.qcHours || 0;
        totalLeaveH += emp.hoursByCategory.leaveHours || 0;
        totalMgmtH += emp.hoursByCategory.managementHours || 0;
        totalTrainingH += emp.hoursByCategory.trainingHours || 0;
        totalITH += emp.hoursByCategory.itHours || 0;
      }
    }

    // Fetch client short codes to enrich the breakdown
    const clientsData = await Client.find({ isDeleted: false }, { name: 1, shortName: 1 }).lean();
    const clientShortNames: Record<string, string> = {};
    clientsData.forEach(c => {
      if (c.name) {
        clientShortNames[c.name.trim().toUpperCase()] = c.shortName || "";
      }
    });

    // Convert Map to plain object with counts for response
    const clientBreakdown: Record<string, any> = {};
    Object.entries(clientBreakdownMap).forEach(([k, v]) => {
      const lookupKey = k.trim().toUpperCase();
      let shortName = clientShortNames[lookupKey] || null;

      // Special cases
      if (k === "TRAINING") shortName = "TRAINING";
      else if (k === "MGMT") shortName = "MGMT";
      else if (k === "LEAVE") shortName = "LEAVE";
      else if (k === "IT") shortName = "IT";
      else if (!shortName) {
        shortName = k.substring(0, 4).toUpperCase();
      }

      clientBreakdown[k] = {
        taskHours: Number(v.taskHours.toFixed(1)),
        qcHours: Number(v.qcHours.toFixed(1)),
        totalHours: Number(v.totalHours.toFixed(1)),
        count: v.taskIds.size,
        shortName: shortName
      };
    });

    logOperationTiming("getEmployeeLogSheet", Date.now() - perfStartedAt, {
      ...perfBase,
      taskCount: taskSummaries.length,
      workLogRowCount: workRows.length,
      employeeCount: employees.length,
      resultRows: result.length,
    });

    return {
      logs: result,
      clientBreakdown,
      taskHours: Number(totalTaskH.toFixed(1)),
      qcHours: Number(totalQcH.toFixed(1)),
      leaveHours: Number(totalLeaveH.toFixed(1)),
      managementHours: Number(totalMgmtH.toFixed(1)),
      trainingHours: Number(totalTrainingH.toFixed(1)),
      itHours: Number(totalITH.toFixed(1)),
      totalHours: Number((totalTaskH + totalQcH + totalLeaveH + totalMgmtH + totalTrainingH + totalITH).toFixed(1)),
      isScoped: !!(options?.assignedClients && options.assignedClients.length > 0)
    };
  } catch (error) {
    console.error("Error in getEmployeeLogSheet:", error);
    logOperationTiming("getEmployeeLogSheet", Date.now() - perfStartedAt, {
      ...perfBase,
      error: true,
    });
    throw error;
  }
};

export const getEmployeeAvailabilityStats = async (dateStr?: string, daysToCheck: number = 3) => {
  try {
    // 1. Establish Date Range (Start Date + X Days), anchored to IST.
    //
    // This used to mix conventions: the start date was built from *local* date
    // parts while the query bounds were set with setUTCHours(). On any non-IST
    // host those disagree, and even on an IST host `setUTCHours(0,0,0,0)` on an
    // IST-midnight instant rewinds it to 05:30 IST the previous day. Both ends
    // now go through the shared IST helpers so the day keys and the Mongo range
    // describe the same days.
    if (dateStr && !isValidDate(dateStr)) throw new Error("Invalid date provided");

    const startKey = istDateKey(dateStr || new Date());
    const endKey = istDateKey(
      new Date(parseIstDateKey(startKey).getTime() + (daysToCheck - 1) * 24 * 60 * 60 * 1000)
    );

    const dates: string[] = istDateKeyRange(startKey, endKey);

    const rangeStart = istStartOfDay(startKey);
    const rangeEnd = istEndOfDay(endKey);

    // 2. Get All Active Employees
    const employees = await Employee.find({ isDeleted: false })
      .select("firstName lastName workType workLog")
      .lean();

    // 3. Get Tasks Assigned in this window (including project details for task insights)
    // ✅ FIX: Also include tasks that have WORK LOGS in this window, even if assigned dates don't overlap
    const activeTasks = await Task.find({
      $or: [
        { assignedDate: { $gte: rangeStart, $lte: rangeEnd } }, // Starts in window
        { dueDate: { $gte: rangeStart, $lte: rangeEnd } },      // Ends in window
        { assignedDate: { $lte: rangeStart }, dueDate: { $gte: rangeEnd } }, // Spans window
        { "employee.workLogs.date": { $gte: rangeStart, $lte: rangeEnd } }   // Has logging activity in window
      ]
    }).select("employee draftingHours qcHours assignedDate dueDate project scheduleType").lean();

    const activeITTasksRaw = await ITTask.find({
      $or: [
        { assignedDate: { $gte: rangeStart, $lte: rangeEnd } },
        { "employee.workLogs.date": { $gte: rangeStart, $lte: rangeEnd } },
      ],
    }).select("employee draftingHours assignedDate taskStatus projectId projectName").lean();

    const normalizeITTaskForAvailability = (itTask: any) => {
      const taskId = itTask._id?.toString() || "";
      return {
        ...itTask,
        assignedDate: itTask.assignedDate,
        dueDate: null,
        dueDateByClient: null,
        scheduleType: "it",
        draftingStatus: itTask.taskStatus,
        project: {
          _id: itTask.projectId,
          projectName: itTask.projectName,
          projectNumber: `IT-${taskId.slice(-6).toUpperCase()}`,
          projectType: "it",
        },
      };
    };

    const allActiveTasks = [
      ...activeTasks,
      ...activeITTasksRaw.map(normalizeITTaskForAvailability),
    ];

    const resolveAvailabilityTaskType = (
      projectType: string,
      scheduleType: string,
      projectNumber: string,
      projectName: string
    ): { type: "project" | "training" | "management" | "it"; projectNumber?: string; projectName: string } => {
      const pType = projectType.toLowerCase().trim();
      const sType = scheduleType.toLowerCase().trim();
      const projNum = projectNumber.toUpperCase().trim();

      if (pType === "it" || sType === "it" || projNum.startsWith("IT-")) {
        return { type: "it", projectNumber: projNum, projectName };
      }
      if (pType === "training" || sType === "training" || projNum.startsWith("TRAIN-")) {
        return { type: "training", projectName };
      }
      if (pType === "management" || pType === "general" || sType === "management") {
        return { type: "management", projectName };
      }
      return { type: "project", projectNumber: projNum, projectName };
    };

    // 4. Get Leaves
    // ✅ FIX: Filter out deleted leaves
    const activeLeaves = await Leave.find({
      from: { $lte: rangeEnd },
      to: { $gte: rangeStart },
      status: "Approved",
      isDeleted: { $ne: true }
    }).select("employeeId from to durationType hours").lean();

    // 4.5 Get Special Holidays
    const specialHolidays = await SpecialHoliday.find({
      date: { $gte: rangeStart, $lte: rangeEnd },
      isDeleted: { $ne: true }
    }).select("date name blocksLeave").lean();



    // 5. Calculate Stats Per Employee Per Day
    const result = employees.map((emp) => {
      // NEW: Collect current day task details (only for day 0)
      const currentDayTasks: Array<{
        type: 'project' | 'training' | 'management' | 'it';
        projectNumber?: string;
        projectName?: string;
        hours: number;
      }> = [];

      const availabilityData = dates.map((targetDateStr, dayIndex) => {
        let assignedHours = 0;

        // Iterate Tasks to find hours for THIS targetDateStr
        allActiveTasks.forEach((t: any) => {
          if (Array.isArray(t.employee)) {
            const empSub = t.employee.find((e: any) => e._id.toString() === (emp as any)._id.toString());
            if (empSub) {
              // Priority 1: Check Specific Work Logs
              if (Array.isArray(empSub.workLogs)) {
                const log = empSub.workLogs.find((wl: any) => {
                  if (!wl.date) return false;
                  let d: Date;
                  if (wl.date instanceof Date) d = wl.date;
                  else d = new Date(wl.date);
                  if (isNaN(d.getTime())) return false;
                  return istDateKey(d) === targetDateStr;
                });

                if (log) {
                  const logHours = (log.hours || 0) + (log.qcHours || 0);
                  assignedHours += logHours;

                  // NEW: Collect task details for current day only (dayIndex === 0)
                  if (dayIndex === 0) {
                    const resolved = resolveAvailabilityTaskType(
                      t.project?.projectType || "",
                      t.scheduleType || "",
                      t.project?.projectNumber || "",
                      t.project?.projectName || ""
                    );

                    const existingIdx = currentDayTasks.findIndex(ct => {
                      if (resolved.type === "project" || resolved.type === "it") {
                        return ct.type === resolved.type && ct.projectNumber === resolved.projectNumber;
                      }
                      return ct.type === resolved.type && ct.projectName === resolved.projectName;
                    });

                    if (existingIdx >= 0) {
                      currentDayTasks[existingIdx].hours += logHours;
                    } else {
                      currentDayTasks.push({
                        type: resolved.type,
                        projectNumber: resolved.projectNumber,
                        projectName: resolved.projectName,
                        hours: logHours,
                      });
                    }
                  }
                } else if (dayIndex === 0) {
                  // ✅ FEATURE: If no log found for this specific day, check if the task is strictly ACTIVE today.
                  // If active, add with 0 hours so it shows up as "Assigned" in the UI.

                  // Use robust date parsing for range check
                  // Normalize to YYYY-MM-DD for comparison (ignoring time) using consistent Timezone
                  const targetYMD = targetDateStr;
                  const startYMD = moment(t.assignedDate).tz("Asia/Kolkata").format("YYYY-MM-DD");

                  // Handle potential invalid dates for end date
                  let endYMD = "";
                  const endDateSrc = t.isTaskDelivered ? t.taskDeliveryDate : (t.revisedDueDate || t.dueDateByClient);
                  if (endDateSrc && !isNaN(new Date(endDateSrc).getTime())) {
                    endYMD = moment(endDateSrc).tz("Asia/Kolkata").format("YYYY-MM-DD");
                  }

                  // Check if targetDate is within [start, end] inclusive
                  if (targetYMD >= startYMD && (endYMD === "" || targetYMD <= endYMD)) {
                    const resolved = resolveAvailabilityTaskType(
                      t.project?.projectType || "",
                      t.scheduleType || "",
                      t.project?.projectNumber || "",
                      t.project?.projectName || ""
                    );

                    const existingIdx = currentDayTasks.findIndex(ct => {
                      if (resolved.type === "project" || resolved.type === "it") {
                        return ct.type === resolved.type && ct.projectNumber === resolved.projectNumber;
                      }
                      return ct.type === resolved.type && ct.projectName === resolved.projectName;
                    });

                    if (existingIdx === -1) {
                      currentDayTasks.push({
                        type: resolved.type,
                        projectNumber: resolved.projectNumber,
                        projectName: resolved.projectName,
                        hours: 0,
                      });
                    }
                  }
                }
              }
            }
          }
        });

        // Check Leave Status & Hours
        let leaveDeduction = 0;
        let leaveStatusTag = "";

        const empLeaves = activeLeaves.filter(l => l.employeeId.toString() === (emp as any)._id.toString());

        empLeaves.forEach(l => {
          // Normalize dates to YYYY-MM-DD strings for strict day comparison
          const fromStr = moment(l.from).tz("Asia/Kolkata").format("YYYY-MM-DD");
          const toStr = moment(l.to).tz("Asia/Kolkata").format("YYYY-MM-DD");

          if (targetDateStr >= fromStr && targetDateStr <= toStr) {
            let hours = 9; // Default Full Day
            if (l.durationType === "Half Day") hours = 4.5;
            else if (l.durationType === "Short Leave") hours = l.hours || 2;
            else if (l.hours) hours = l.hours;

            leaveDeduction = Math.max(leaveDeduction, hours);
            leaveStatusTag = l.durationType || "Leave";
          }
        });

        // Check Special Holidays
        const holiday = specialHolidays.find((h: any) => {
          const hDate = new Date(h.date).toISOString().split('T')[0];
          return hDate === targetDateStr;
        });

        if (holiday && holiday.blocksLeave !== false) {
          leaveDeduction = 9;
          leaveStatusTag = holiday.name || "Holiday";
        }

        const maxCapacity = 9;
        const currentCapacity = Math.max(0, maxCapacity - leaveDeduction);
        const remaining = currentCapacity - assignedHours;

        let status = "Available";
        if (leaveDeduction >= 9) status = "Leave"; // Full Leave
        else if (remaining <= 0) status = "Overload";
        else if (leaveDeduction > 0) status = `${leaveStatusTag} (${leaveDeduction}h)`;

        return {
          date: targetDateStr,
          remaining: Number(remaining.toFixed(1)),
          assigned: Number(assignedHours.toFixed(1)),
          leaveDeduction: Number(leaveDeduction.toFixed(1)),
          status
        };
      });

      // Current Day Snapshot (Day 0)
      const current = availabilityData[0];

      return {
        userId: emp._id,
        firstName: emp.firstName,
        lastName: emp.lastName,
        totalAssigned: current.assigned, // Maintaining prop name for frontend compatibility
        onLeave: current.leaveDeduction >= 9, // Binary flag for legacy compat

        // New Extended Data
        ...current,
        lookahead: availabilityData,
        // NEW: Current day task details for display in Add Employee modal
        currentDayTasks: currentDayTasks.map(t => ({
          ...t,
          hours: Number(t.hours.toFixed(1))
        }))
      };
    });

    return result;
  } catch (error) {
    console.error("Error in getEmployeeAvailabilityStats:", error);
    throw error;
  }
};

// Premium Candidate Colors for Avatar backgrounds
const CANDIDATE_COLOR_POOL = [
  '#FF6B6B', '#FF5722', '#FF8C00', '#FF3F3F', '#E74C3C', '#E91E63', '#FF4081', '#FF6E40', '#FFAB40', '#D0006F',
  '#4ECDC4', '#96CEB4', '#98D8C8', '#32CD32', '#9ACD32', '#2ECC71', '#1ABC9C', '#8BC34A', '#CDDC39', '#009688',
  '#45B7D1', '#BB8FCE', '#85C1E9', '#00CED1', '#4682B4', '#3498DB', '#00BCD4', '#536DFE', '#64FFDA', '#00E676',
  '#DDA0DD', '#F7DC6F', '#BA55D3', '#20B2AA', '#FF6347', '#9B59B6', '#673AB7', '#7C4DFF', '#B388FF', '#FFD740',
  '#0047AB', '#8F00FF', '#1B8A5A', '#FF1493', '#8B0000', '#DAA520', '#9400D3', '#008080', '#5C2D91', '#4A90E2',
  '#F39C12', '#795548', '#607D8B', '#FFEAA7', '#FF7F50', '#800080', '#008000', '#000080', '#808000', '#800000'
];

const hexToRgb = (hex: string) => {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result ? {
    r: parseInt(result[1], 16),
    g: parseInt(result[2], 16),
    b: parseInt(result[3], 16)
  } : null;
};

const getMinDistanceToExisting = (hex: string, existingColors: string[]) => {
  let minDist = 999999;
  const rgb = hexToRgb(hex);
  if (!rgb) return 0;

  for (const ec of existingColors) {
    const ecRgb = hexToRgb(ec);
    if (!ecRgb) continue;
    const dist = Math.sqrt(
      Math.pow(rgb.r - ecRgb.r, 2) +
      Math.pow(rgb.g - ecRgb.g, 2) +
      Math.pow(rgb.b - ecRgb.b, 2)
    );
    if (dist < minDist) {
      minDist = dist;
    }
  }
  return minDist;
};

export const getRecommendedColorsService = async (excludeUserId: string = "") => {
  // Fetch active employee colors
  const query: any = { isDeleted: false };
  if (excludeUserId && mongoose.Types.ObjectId.isValid(excludeUserId)) {
    query._id = { $ne: new mongoose.Types.ObjectId(excludeUserId) };
  }
  const activeEmployees = await Employee.find(query).select('color').lean();
  const activeColors = activeEmployees.map(e => (e.color || '').toUpperCase());

  // 1. Get candidate pool starting with our pre-designed pool
  let pool = [...CANDIDATE_COLOR_POOL];

  // 2. If pool is mostly taken, dynamically generate more candidates in a grid
  const unusedInPool = pool.filter(c => !activeColors.includes(c.toUpperCase()));
  if (unusedInPool.length < 10) {
    for (let r = 30; r <= 230; r += 40) {
      for (let g = 30; g <= 230; g += 40) {
        for (let b = 30; b <= 230; b += 40) {
          const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
          if (luminance < 60 || luminance > 190) continue;
          const hex = '#' + [r, g, b].map(x => {
            const h = x.toString(16);
            return h.length === 1 ? '0' + h : h;
          }).join('').toUpperCase();
          if (!pool.includes(hex)) {
            pool.push(hex);
          }
        }
      }
    }
  }

  // 3. Filter out colors already in use
  const unusedCandidates = pool.filter(c => !activeColors.includes(c.toUpperCase()));

  // 4. Calculate minimum distance for each unused candidate to active colors
  const candidatesWithDistance = unusedCandidates.map(c => {
    const dist = getMinDistanceToExisting(c, activeColors);
    return { hex: c, dist };
  });

  // Sort by distance descending
  candidatesWithDistance.sort((a, b) => b.dist - a.dist);

  // 5. Select 3 colors that are furthest from existing, and far from each other
  const chosen: string[] = [];
  for (const cand of candidatesWithDistance) {
    const rgb = hexToRgb(cand.hex);
    if (!rgb) continue;

    let tooCloseToChosen = false;
    for (const ch of chosen) {
      const chRgb = hexToRgb(ch);
      if (!chRgb) continue;
      const distToChosen = Math.sqrt(
        Math.pow(rgb.r - chRgb.r, 2) +
        Math.pow(rgb.g - chRgb.g, 2) +
        Math.pow(rgb.b - chRgb.b, 2)
      );
      if (distToChosen < 80) { // Keep recommended colors distinct from each other
        tooCloseToChosen = true;
        break;
      }
    }

    if (!tooCloseToChosen) {
      chosen.push(cand.hex);
      if (chosen.length === 3) break;
    }
  }

  // Fallback if we couldn't find 3 distinct ones
  while (chosen.length < 3 && candidatesWithDistance.length > chosen.length) {
    const nextCand = candidatesWithDistance.find(c => !chosen.includes(c.hex));
    if (nextCand) chosen.push(nextCand.hex);
    else break;
  }

  return chosen;
};

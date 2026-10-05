import bcrypt from "bcryptjs";
import Employee from "../models/employeeModel/employee.model";
import { generateToken } from "./authService";
import WebSocketService from "../utils/webSocket"; // ✅ Use WebSocketService directly to avoid circular dependency
import Role from "../models/roleModel/role.model";

export const loginService = async (email: string, password: string) => {
    // Normalize email to lowercase for case-insensitive matching
    const normalizedEmail = email?.toLowerCase().trim();

    if (!normalizedEmail || !password) {
        console.log('Login attempt with missing credentials');
        return 'Invalid email or password';
    }

    // First, find the user to verify password (case-insensitive email lookup)
    const user = await Employee.findOne({
        email: { $regex: new RegExp(`^${normalizedEmail}$`, 'i') }
    }).select('+password');

    if (!user) {
        console.log(`Login failed: User not found for email: ${normalizedEmail}`);
        return 'User Does not exist';
    }

    // Check if user is deleted
    if (user.isDeleted) {
        console.log(`Login failed: Account deleted for email: ${normalizedEmail}`);
        return 'User Does not exist';
    }

    // Verify password BEFORE updating lastLoginAt
    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
        console.log(`Login failed: Invalid password for email: ${normalizedEmail}`);
        return 'Invalid email or password';
    }

    console.log(`Login successful for email: ${normalizedEmail}`);

    // Update lastLoginAt using findOneAndUpdate (only after successful password verification)
    const updatedUser = await Employee.findOneAndUpdate(
        { _id: user._id },
        {
            $set: { lastLoginAt: new Date() }
        },
        {
            new: true,  // Return the updated document
            select: '-password -__v'  // Exclude password and __v from result
        }
    );

    if (!updatedUser) {
        return 'Update failed';
    }

    // Broadcast message
    await WebSocketService.notifyUserLogin(updatedUser._id.toString());

    // Generate token with user info for audit logging
    const token = generateToken(
        updatedUser.id,
        updatedUser.email,
        updatedUser.firstName,
        updatedUser.lastName,
        updatedUser.userRole
    );

    // Fetch role permissions
    // Note: user.userRole is a string name (e.g. "employee"), matching role.name
    // Fetch role permissions
    // Note: user.userRole is a string name (e.g. "employee"), matching role.name
    // Use regex for case-insensitive match
    const roleData = await Role.findOne({ name: { $regex: new RegExp(`^${user.userRole}$`, 'i') } });

    // Convert to plain object to attach extra properties
    const userObj: any = updatedUser.toObject();

    // HR flags drive the onboarding gate and the HR menu. Never block login on them.
    try {
        const { getUserHrFlags } = await import("./hrService");
        Object.assign(userObj, await getUserHrFlags(userObj));
    } catch (err) {
        console.error("HR flags failed during login (non-fatal):", err);
    }
    if (roleData) {
        userObj.permissions = roleData.permissions;
        userObj.clientAccess = roleData.clientAccess;
    } else {
        // Fallback for system admins or legacy
        if (user.userRole === 'Super' || user.userRole === 'admin') {
            userObj.permissions = ['*']; // Or handle in frontend
        } else {
            userObj.permissions = [];
        }
    }

    return { user: userObj, token };
};

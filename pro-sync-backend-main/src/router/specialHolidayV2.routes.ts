// @ts-nocheck
import express from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import requestLoggerMiddleware from "../middleware/requestLogger";
import specialHolidayServices from "../services/specialHolidayServices";
import mongoose from "mongoose";
import SpecialHoliday from "../models/specialHolidayModel/specialHolidayModel";

const router = express.Router();

/**
 * Special Holidays Router (V2)
 * API endpoints for managing organization-wide holidays
 */

console.log("📅 Special Holidays Router V2 loaded");

// GET: Debug DB Stats (Public)
router.get(
    "/special-holidays/v2/debug",
    async (req, res) => {
        try {
            const result = await specialHolidayServices.getAllHolidays();
            res.status(200).json({
                ...result.debugInfo,
                dbState: mongoose.connection.readyState,
                dbName: mongoose.connection.name,
                dbHost: mongoose.connection.host,
                collectionName: SpecialHoliday.collection.name
            });
        } catch (error: any) {
            res.status(500).json({ error: error.message });
        }
    }
);


// GET: Fetch all holidays
router.get(
    "/special-holidays/v2/list",
    requestLoggerMiddleware,
    authMiddleware,
    async (req, res) => {
        console.log("📥 GET /special-holidays/v2/list request received");
        try {
            const result = await specialHolidayServices.getAllHolidays();
            console.log("📤 Holidays fetched:", result.holidays?.length || 0);
            if (result.success) {
                res.status(200).json({
                    holidays: result.holidays,
                    debug: result.debugInfo // Pass debug info to client
                });
            } else {
                res.status(500).json({ message: result.message });
            }
        } catch (error: any) {
            console.error("GET /special-holidays error:", error);
            res.status(500).json({ message: error.message });
        }
    }
);

// GET: Fetch holidays for a specific year
router.get(
    "/special-holidays/v2/:year",
    requestLoggerMiddleware,
    authMiddleware,
    async (req, res) => {
        try {
            const year = parseInt(req.params.year);
            const result = await specialHolidayServices.getHolidaysForYear(year);
            if (result.success) {
                res.status(200).json({ holidays: result.holidays });
            } else {
                res.status(500).json({ message: result.message });
            }
        } catch (error: any) {
            console.error("GET /special-holidays/:year error:", error);
            res.status(500).json({ message: error.message });
        }
    }
);

// POST: Add a new holiday
router.post(
    "/special-holidays/v2/add",
    requestLoggerMiddleware,
    authMiddleware,
    async (req, res) => {
        console.log("📥 POST /special-holidays/v2/add request received (V2 FIXED):", req.body);
        try {
            const result = await specialHolidayServices.addHoliday(req.body);
            console.log("📤 Add holiday result:", result.success, result.message);
            if (result.success) {
                // Return 206 Partial Content to prove V2 API is hit
                res.status(206).json({
                    holiday: result.holiday,
                    message: result.message,
                    debug: result.debug
                });
            } else {
                res.status(400).json({ message: result.message });
            }
        } catch (error: any) {
            console.error("POST /special-holidays error:", error);
            res.status(500).json({ message: error.message });
        }
    }
);

// PUT: Update an existing holiday
router.put(
    "/special-holidays/v2/update",
    requestLoggerMiddleware,
    authMiddleware,
    async (req, res) => {
        try {
            const result = await specialHolidayServices.updateHoliday(req.body);
            if (result.success) {
                res.status(200).json({ holiday: result.holiday, message: result.message });
            } else {
                res.status(400).json({ message: result.message });
            }
        } catch (error: any) {
            console.error("PUT /special-holidays error:", error);
            res.status(500).json({ message: error.message });
        }
    }
);

// DELETE: Soft delete a holiday
router.delete(
    "/special-holidays/v2/delete",
    requestLoggerMiddleware,
    authMiddleware,
    async (req, res) => {
        try {
            const { id } = req.body;
            if (!id) {
                res.status(400).json({ message: "Holiday ID is required" });
                return;
            }
            const result = await specialHolidayServices.deleteHoliday(id);
            if (result.success) {
                res.status(200).json({ message: result.message });
            } else {
                res.status(400).json({ message: result.message });
            }
        } catch (error: any) {
            console.error("DELETE /special-holidays error:", error);
            res.status(500).json({ message: error.message });
        }
    }
);

// POST: Check if a date is blocked
router.post(
    "/special-holidays/v2/check-date",
    requestLoggerMiddleware,
    authMiddleware,
    async (req, res) => {
        try {
            const { date } = req.body;
            if (!date) {
                res.status(400).json({ message: "Date is required" });
                return;
            }
            const result = await specialHolidayServices.isDateBlocked(new Date(date));
            res.status(200).json(result);
        } catch (error: any) {
            console.error("POST /special-holidays/check-date error:", error);
            res.status(500).json({ message: error.message });
        }
    }
);

export default router;

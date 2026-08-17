import express from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import {
    createRole,
    getAllRoles,
    updateRole,
    deleteRole,
    getSystemPermissions
} from "../controller/role.controller";

const router = express.Router();

router.post("/create", authMiddleware, createRole);
router.post("/update", authMiddleware, updateRole);
router.post("/delete", authMiddleware, deleteRole); // Using POST for delete as per project convention likely
router.get("/list", authMiddleware, getAllRoles);
router.get("/permissions", authMiddleware, getSystemPermissions);

export default router;

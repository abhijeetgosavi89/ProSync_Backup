import express from "express";
import { orderTypeController } from "../controller/orderTypeController";
import { authorizeRoles, authMiddleware } from "../middleware/authMiddleware";
import { RequestHandler } from "express";

const router = express.Router();

router.route("/order-types").get(authMiddleware as RequestHandler, orderTypeController.getAllOrderTypes as RequestHandler);
router.route("/order-types").post(authMiddleware as RequestHandler, authorizeRoles("admin", "super-admin", "Super Developer", "super developer") as RequestHandler, orderTypeController.createOrderType as RequestHandler);
router.route("/order-types/:id").get(authMiddleware as RequestHandler, orderTypeController.getOrderTypeById as RequestHandler);
router.route("/order-types/:id").put(authMiddleware as RequestHandler, authorizeRoles("admin", "super-admin", "Super Developer", "super developer") as RequestHandler, orderTypeController.updateOrderType as RequestHandler);
router.route("/order-types/:id").delete(authMiddleware as RequestHandler, authorizeRoles("admin", "super-admin", "Super Developer", "super developer") as RequestHandler, orderTypeController.deleteOrderType as RequestHandler);

export default router;

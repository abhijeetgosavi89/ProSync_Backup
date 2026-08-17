import { Request, Response } from 'express';
import OrderType from '../models/orderTypeModel/orderType.model';
import { getOrSetCache, delCache } from '../models/cacheModel/cache.model';

const ORDER_TYPE_TTL = 30 * 60; // 30 minutes
const orderTypeCacheKey = (teamId?: string) => `static:order_types:${teamId || 'all'}`;

// Helper to bust all order type caches (all + per-team)
const bustOrderTypeCache = async (teamIds?: string[]) => {
    const keys = ['static:order_types:all', ...(teamIds || []).map(t => `static:order_types:${t}`)];
    await Promise.all(keys.map(k => delCache(k)));
};

export const orderTypeController = {
    // Create new order type
    createOrderType: async (req: Request, res: Response) => {
        try {
            const { name } = req.body;
            const existing = await OrderType.findOne({
                name: { $regex: new RegExp(`^${name}$`, 'i') },
                isActive: true
            });

            if (existing) {
                return res.status(409).json({ success: false, message: 'Order Type with this name already exists' });
            }

            const orderType = await OrderType.create(req.body);
            await bustOrderTypeCache(); // Invalidate all caches on new entry
            res.status(201).json({ success: true, orderType });
        } catch (error: any) {
            res.status(500).json({ success: false, error: error.message });
        }
    },

    // Get all order types
    getAllOrderTypes: async (req: Request, res: Response) => {
        try {
            const { teamId } = req.query;
            const cacheKey = orderTypeCacheKey(teamId as string | undefined);

            const orderTypes = await getOrSetCache(
                cacheKey,
                async () => {
                    let query: any = { isActive: true };
                    if (teamId) query.teams = teamId;
                    return OrderType.find(query).populate('teams', 'name').lean();
                },
                ORDER_TYPE_TTL
            );

            res.status(200).json({ success: true, orderTypes });
        } catch (error: any) {
            res.status(500).json({ success: false, error: error.message });
        }
    },

    // Get single order type
    getOrderTypeById: async (req: Request, res: Response) => {
        try {
            const orderType = await OrderType.findById(req.params.id).populate('teams', 'name');
            if (!orderType) {
                return res.status(404).json({ success: false, message: 'Order Type not found' });
            }
            res.status(200).json({ success: true, orderType });
        } catch (error: any) {
            res.status(500).json({ success: false, error: error.message });
        }
    },

    // Update order type
    updateOrderType: async (req: Request, res: Response) => {
        try {
            const orderType = await OrderType.findByIdAndUpdate(req.params.id, req.body, {
                new: true,
                runValidators: true
            });
            if (!orderType) {
                return res.status(404).json({ success: false, message: 'Order Type not found' });
            }
            // Bust all caches — teams association may have changed
            await bustOrderTypeCache(Array.isArray(orderType.teams) ? orderType.teams.map(String) : []);
            res.status(200).json({ success: true, orderType });
        } catch (error: any) {
            res.status(400).json({ success: false, error: error.message });
        }
    },

    // Delete order type (Soft delete)
    deleteOrderType: async (req: Request, res: Response) => {
        try {
            const orderType = await OrderType.findByIdAndUpdate(req.params.id, { isActive: false }, { new: true });
            if (!orderType) {
                return res.status(404).json({ success: false, message: 'Order Type not found' });
            }
            await bustOrderTypeCache(); // Bust all caches on delete
            res.status(200).json({ success: true, message: 'Order Type deleted successfully' });
        } catch (error: any) {
            res.status(500).json({ success: false, error: error.message });
        }
    }
};

import { Request, Response } from 'express';
import ticketService from '../services/ticketService';

class TicketController {
    /**
     * Create ticket
     * POST /api/tickets/create
     */
    async create(req: Request, res: Response): Promise<void> {
        try {
            const userId = (req as any).user?._id;
            const ticket = await ticketService.createTicket(req.body, userId);

            res.status(201).json({
                success: true,
                message: 'Ticket created successfully',
                data: ticket
            });
        } catch (error: any) {
            console.error('Create ticket error:', error);
            res.status(500).json({ success: false, message: error.message });
        }
    }

    /**
     * Get tickets
     * GET /api/tickets/list
     */
    async list(req: Request, res: Response): Promise<void> {
        try {
            const userId = (req as any).user?._id;
            const userRole = (req as any).user?._userRole?.toLowerCase();

            const tickets = await ticketService.getTickets(req.query, userRole, userId);

            res.status(200).json({
                success: true,
                data: tickets
            });
        } catch (error: any) {
            console.error('List tickets error:', error);
            res.status(500).json({ success: false, message: error.message });
        }
    }

    /**
     * Update ticket
     * PUT /api/tickets/:id
     */
    async update(req: Request, res: Response): Promise<void> {
        try {
            const userId = (req as any).user?._id;
            const ticket = await ticketService.updateTicket(req.params.id, req.body, userId);

            res.status(200).json({
                success: true,
                message: 'Ticket updated successfully',
                data: ticket
            });
        } catch (error: any) {
            console.error('Update ticket error:', error);
            res.status(500).json({ success: false, message: error.message });
        }
    }

    /**
     * Add comment
     * POST /api/tickets/:id/comment
     */
    async addComment(req: Request, res: Response): Promise<void> {
        try {
            const userId = (req as any).user?._id;
            const { content, isInternal } = req.body;

            const ticket = await ticketService.addComment(req.params.id, content, userId, isInternal);

            res.status(200).json({
                success: true,
                message: 'Comment added successfully',
                data: ticket
            });
        } catch (error: any) {
            console.error('Add comment error:', error);
            res.status(500).json({ success: false, message: error.message });
        }
    }
}

export default new TicketController();

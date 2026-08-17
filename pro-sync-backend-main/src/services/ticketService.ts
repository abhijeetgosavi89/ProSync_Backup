import mongoose from 'mongoose';
import Ticket from '../models/ticketModel/ticket.model';
import AIBotSettings from '../models/aiBotSettingsModel/aiBotSettings.model';

class TicketService {
    /**
     * Create a new ticket
     */
    async createTicket(data: any, requesterId: string) {
        // Auto-assign based on category?
        let assignedTo = null;
        const settings = await AIBotSettings.findOne(); // Optimally cache this
        if (settings?.helpDesk?.categories) {
            const category = settings.helpDesk.categories.find((c: any) => c.name === data.category);
            if (category?.autoAssignTo) {
                assignedTo = category.autoAssignTo;
            }
        }

        const ticket = new Ticket({
            ...data,
            requester: requesterId,
            assignedTo: assignedTo || undefined, // Mongoose will ignore if undefined
            status: 'Open',
            history: [{
                action: 'Created',
                performedBy: requesterId,
                details: 'Ticket created via AI/Web'
            }]
        });

        return await ticket.save();
    }

    /**
     * Get tickets with filters
     */
    async getTickets(query: any, userRole: string, userId: string) {
        let filter: any = { isDeleted: false };
        if (query.status) filter.status = query.status;
        if (query.priority) filter.priority = query.priority;

        // Role-based filtering
        if (userRole === 'employee') {
            filter.requester = userId;
        } else if (['admin', 'super', 'super developer'].includes(userRole || '')) {
            // Admins see all
        } else {
            // Support staff? If we had a specific support role
            filter.$or = [{ requester: userId }, { assignedTo: userId }];
        }

        return await Ticket.find(filter)
            .populate('requester', 'name email')
            .populate('assignedTo', 'name email')
            .sort({ createdAt: -1 });
    }

    /**
     * Update ticket status/assignee
     */
    async updateTicket(ticketId: string, updates: any, userId: string) {
        const ticket = await Ticket.findById(ticketId);
        if (!ticket) throw new Error('Ticket not found');

        if (updates.status && updates.status !== ticket.status) {
            ticket.history.push({
                action: 'Status Change',
                performedBy: userId as any, // Cast to any to avoid ObjectId vs string conflict if needed
                details: `Changed from ${ticket.status} to ${updates.status}`,
                timestamp: new Date()
            });
        }

        Object.assign(ticket, updates);
        return await ticket.save();
    }

    /**
     * Add comment
     */
    async addComment(ticketId: string, comment: string, userId: string, isInternal: boolean = false) {
        const ticket = await Ticket.findById(ticketId);
        if (!ticket) throw new Error('Ticket not found');

        // Fetch user details for the comment
        const user = await mongoose.model('employees').findById(userId); // Assuming 'employees' model exists

        ticket.comments.push({
            text: comment, // Changed from content to text
            userId: userId as any,
            userName: user?.name || 'Unknown',
            userRole: user?.role || 'user',
            isInternal,
            createdAt: new Date(),
            _id: new mongoose.Types.ObjectId() // Explicit ID generation if needed
        });

        return await ticket.save();
    }
}

export default new TicketService();

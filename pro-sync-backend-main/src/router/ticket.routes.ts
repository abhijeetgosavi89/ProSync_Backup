import { Router } from 'express';
import ticketController from '../controller/ticket.controller';
import { authMiddleware } from '../middleware/authMiddleware';

const router = Router();

// Apply auth middleware to all routes
router.use(authMiddleware);

router.post('/create', (req, res) => ticketController.create(req, res));
router.get('/list', (req, res) => ticketController.list(req, res));
router.put('/:id', (req, res) => ticketController.update(req, res));
router.post('/:id/comment', (req, res) => ticketController.addComment(req, res));

export const TicketRouter = router;

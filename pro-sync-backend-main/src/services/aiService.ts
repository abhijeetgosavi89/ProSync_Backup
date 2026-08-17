// AI Service with Local-First approach, RBAC, and Help Desk Integration
// Uses MongoDB queries locally, Gemini API for complex analysis

import { GoogleGenerativeAI } from '@google/generative-ai';
import Task from '../models/taskModel/task.model';
import Employee from '../models/employeeModel/employee.model';
import Leave from '../models/leaveModel/leaveModel';
import Project from '../models/projectModel/project.model';
import AIBotSettings from '../models/aiBotSettingsModel/aiBotSettings.model';
import Ticket from '../models/ticketModel/ticket.model';
import aiBotSettingsService from './aiBotSettingsService';
import moment from 'moment';

// Initialize Gemini (only used for complex queries)
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');

// Conversation memory - stores last 5 exchanges per user
const conversationMemory: Map<string, Array<{ role: string; content: string; timestamp: Date }>> = new Map();

// Query patterns that can be handled locally (no Gemini calls)
const LOCAL_PATTERNS = {
    // Greetings (always local - no tokens needed)
    GREETING: /^(hi|hello|hey|good morning|good afternoon|good evening|howdy)/i,
    THANKS: /thank you|thanks|thank|appreciate|helpful/i,
    GOODBYE: /bye|goodbye|see you|talk later|end conversation/i,

    // Task queries
    WHO_ON_LEAVE: /who('s| is) on leave|leave today|on leave today/i,
    TOP_PERFORMERS: /top (\d+)? ?performers?|best employees?/i,
    TASK_COUNT: /how many tasks?|task count|total tasks/i,
    PENDING_TASKS: /pending tasks?|incomplete|not completed/i,
    MY_TASKS: /my tasks?|assigned to me|what.*work/i,

    // Time-based
    DEADLINES: /deadline|due soon|urgent|overdue|due today|due this week/i,
    MY_SCHEDULE: /my schedule|today's plan|what's on today/i,

    // Performance
    MY_PERFORMANCE: /how am i doing|my performance|my stats|my progress/i,
    TEAM_PERFORMANCE: /team performance|team stats|how.*team doing/i,

    // Lists
    EMPLOYEE_LIST: /list employees?|show employees?|all employees/i,
    PROJECT_LIST: /list projects?|show projects?|all projects/i,

    // Workload & Quality
    WORKLOAD: /workload|utilization|capacity|busy/i,
    QC_ERRORS: /qc errors?|error rate|quality|errors/i,

    // Help Desk
    CREATE_TICKET: /create (a )?ticket|report (a )?bug|help desk|support|issue/i,
    TICKET_STATUS: /ticket status|my tickets/i,

    // System info
    HELP: /help|what can you do|commands|features/i,
};

interface AIResponse {
    answer: string;
    data?: any;
    usedGemini: boolean;
    tokensUsed?: number;
    action?: string;
}

/**
 * Add message to conversation memory
 */
function addToMemory(userId: string, role: 'user' | 'assistant', content: string) {
    const memory = conversationMemory.get(userId) || [];
    memory.push({ role, content, timestamp: new Date() });

    // Keep only last 5 exchanges (10 messages)
    if (memory.length > 10) memory.shift();
    conversationMemory.set(userId, memory);
}

/**
 * Get conversation context for Gemini
 */
function getConversationContext(userId: string): string {
    const memory = conversationMemory.get(userId) || [];
    if (memory.length === 0) return '';

    return memory.map(m => `${m.role}: ${m.content}`).join('\n');
}

/**
 * Process a natural language query with local-first approach
 */
export async function processQuery(query: string, userId?: string, userRole?: string): Promise<AIResponse> {
    const normalizedQuery = query.toLowerCase().trim();
    const uid = userId || 'anonymous';

    // Add user message to memory
    addToMemory(uid, 'user', query);

    // 1. Check Global Bot Settings
    const settings = await aiBotSettingsService.getAIBotSettings();
    if (!settings.isEnabled) {
        return { answer: "I'm currently sleeping (disabled by admin). 💤", usedGemini: false };
    }

    // 2. Check Role-Based Access for specific topics
    let topic = '';
    if (LOCAL_PATTERNS.TOP_PERFORMERS.test(normalizedQuery) || LOCAL_PATTERNS.TEAM_PERFORMANCE.test(normalizedQuery)) topic = 'Team Performance';
    if (LOCAL_PATTERNS.QC_ERRORS.test(normalizedQuery)) topic = 'Error Reports';
    if (LOCAL_PATTERNS.EMPLOYEE_LIST.test(normalizedQuery)) topic = 'Salary Info';

    if (topic && userRole) {
        const hasAccess = await aiBotSettingsService.checkDataAccess(topic, userRole as any);
        if (!hasAccess.hasAccess) {
            const response = { answer: `🔒 Sorry, you don't have permission to access ${topic}.`, usedGemini: false };
            addToMemory(uid, 'assistant', response.answer);
            return response;
        }
    }

    // 3. Try local patterns first (no Gemini tokens used)
    const localResult = await tryLocalQuery(normalizedQuery, userId, userRole);
    if (localResult) {
        addToMemory(uid, 'assistant', localResult.answer);
        return { ...localResult, usedGemini: false };
    }

    // 4. Fallback to Gemini for complex queries (with conversation memory)
    const geminiResult = await processWithGemini(query, userId, userRole);
    addToMemory(uid, 'assistant', geminiResult.answer);
    return geminiResult;
}

/**
 * Try to answer query using local MongoDB queries
 */
async function tryLocalQuery(query: string, userId?: string, userRole?: string): Promise<{ answer: string; data?: any; action?: string } | null> {

    // ===== GREETINGS (Zero tokens) =====
    if (LOCAL_PATTERNS.GREETING.test(query)) {
        const hour = new Date().getHours();
        const timeGreet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
        const responses = [
            `${timeGreet}! I'm your PROSync assistant. How can I help you today?`,
            `Hey there! 👋 Ask me about tasks, leaves, deadlines, or anything work-related.`,
            `Hello! Ready to assist. Try asking "What are my pending tasks?" or "Who's on leave today?"`
        ];
        return { answer: responses[Math.floor(Math.random() * responses.length)] };
    }

    if (LOCAL_PATTERNS.THANKS.test(query)) {
        const responses = [
            "You're welcome! Let me know if you need anything else. 😊",
            "Happy to help! Feel free to ask more questions.",
            "Anytime! I'm here whenever you need assistance."
        ];
        return { answer: responses[Math.floor(Math.random() * responses.length)] };
    }

    if (LOCAL_PATTERNS.GOODBYE.test(query)) {
        return {
            answer: "Goodbye! Click the mic or type again when you need me. Have a productive day! 👋",
            action: 'end_conversation'
        };
    }

    if (LOCAL_PATTERNS.HELP.test(query)) {
        return {
            answer: `**What I can help with:**
• 📋 Tasks: "How many tasks?", "My pending tasks", "Deadlines"
• 👥 Team: "Who's on leave?", "Top 5 performers", "Team workload"
• 📊 Stats: "My performance", "QC errors", "Task count"
• 🎫 Support: "Create a ticket", "My tickets"

Just ask naturally! I understand conversational queries.`
        };
    }

    // ===== DEADLINES & SCHEDULE =====
    if (LOCAL_PATTERNS.DEADLINES.test(query)) {
        const isAdmin = ['admin', 'super', 'super developer'].includes(userRole?.toLowerCase() || '');
        const filter: any = { isDeleted: false, isTaskDelivered: false };
        if (!isAdmin && userId) filter['employee.employeeId'] = userId;

        const today = new Date();
        const weekFromNow = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);

        const overdue = await Task.countDocuments({
            ...filter,
            dueDateByClient: { $lt: today }
        });
        const dueThisWeek = await Task.countDocuments({
            ...filter,
            dueDateByClient: { $gte: today, $lte: weekFromNow }
        });

        return {
            answer: `⏰ **Deadline Summary${isAdmin ? ' (All Tasks)' : ''}:**
• 🔴 Overdue: ${overdue} task(s)
• 🟡 Due this week: ${dueThisWeek} task(s)

${overdue > 0 ? '⚠️ You have overdue tasks that need attention!' : '✅ No overdue tasks - great work!'}`,
            data: { overdue, dueThisWeek }
        };
    }

    if (LOCAL_PATTERNS.MY_TASKS.test(query)) {
        if (!userId) return { answer: "I couldn't identify your user account. Please try again." };

        const filter = { 'employee.employeeId': userId, isDeleted: false };
        const total = await Task.countDocuments(filter);
        const completed = await Task.countDocuments({ ...filter, isTaskDelivered: true });
        const inProgress = await Task.countDocuments({ ...filter, draftingStatus: 'In Progress' });
        const pending = total - completed;

        return {
            answer: `📋 **Your Tasks:**
• Total: ${total}
• ✅ Completed: ${completed}
• 🔄 In Progress: ${inProgress}
• 📝 Pending: ${pending}`,
            data: { total, completed, inProgress, pending }
        };
    }

    if (LOCAL_PATTERNS.MY_PERFORMANCE.test(query)) {
        if (!userId) return { answer: "I couldn't identify your user account." };

        const thisMonth = moment().startOf('month').toDate();
        const tasks = await Task.find({
            'employee.employeeId': userId,
            isTaskDelivered: true,
            taskDeliveryDate: { $gte: thisMonth }
        });

        const taskCount = tasks.length;
        const totalHours = tasks.reduce((sum: number, t: any) => sum + (t.draftingHours || 0) + (t.qcHours || 0), 0);
        const avgHoursPerTask = taskCount > 0 ? (totalHours / taskCount).toFixed(1) : 0;

        return {
            answer: `📊 **Your Performance (This Month):**
• Tasks Completed: ${taskCount}
• Total Hours: ${totalHours.toFixed(1)}h
• Avg Time/Task: ${avgHoursPerTask}h

${taskCount >= 10 ? '🌟 Great productivity!' : 'Keep up the good work!'}`,
            data: { taskCount, totalHours, avgHoursPerTask }
        };
    }

    // ===== HELP DESK =====
    if (LOCAL_PATTERNS.CREATE_TICKET.test(query)) {
        return {
            answer: "I can help with that. What's the issue? Please start your message with 'Ticket: ' so I can create it for you.",
            action: 'create_ticket_prompt'
        };
    }

    // Help Desk: Actual Ticket Creation (if prefix detected)
    if (query.startsWith('ticket:')) {
        const description = query.replace('ticket:', '').trim();
        // Here we would ideally call a ticket service, but for now returned action
        return {
            answer: `I've drafted a ticket for: "${description}". Check the Help Desk tab to confirm.`,
            action: 'create_ticket',
            data: { description }
        };
    }

    // Help Desk: My Tickets
    if (LOCAL_PATTERNS.TICKET_STATUS.test(query)) {
        const tickets = await Ticket.find({ requester: userId }).limit(5).sort({ createdAt: -1 });
        if (tickets.length === 0) return { answer: "You have no open tickets.", data: [] };

        const list = tickets.map((t: any) => `#${t.ticketNumber}: ${t.status}`).join('\n');
        return { answer: `Here are your recent tickets:\n${list}`, data: tickets };
    }

    // Who's on leave today?
    if (LOCAL_PATTERNS.WHO_ON_LEAVE.test(query)) {
        const today = moment().startOf('day').toDate();
        const leaves = await Leave.find({
            from: { $lte: today },
            to: { $gte: today },
            status: 'Approved',
            isDeleted: false
        }).populate('employee', 'firstName lastName');

        if (leaves.length === 0) {
            return { answer: '✅ No one is on leave today.', data: [] };
        }

        const names = leaves.map((l: any) =>
            `${l.employee?.firstName || 'Unknown'} ${l.employee?.lastName || ''}`
        ).join(', ');

        return {
            answer: `📅 ${leaves.length} employee(s) on leave today: ${names}`,
            data: leaves
        };
    }

    // Top performers (RBAC Checked in main function, but double check data scope)
    if (LOCAL_PATTERNS.TOP_PERFORMERS.test(query)) {
        // If not super admin, maybe restrict to own team? Validated by gatekeeper above.
        const match = query.match(/top (\d+)/i);
        const limit = match ? parseInt(match[1]) : 5;

        const performers = await Task.aggregate([
            { $match: { isTaskDelivered: true } },
            { $unwind: '$employee' },
            {
                $group: {
                    _id: '$employee.employeeId',
                    name: { $first: '$employee.name' },
                    tasksCompleted: { $sum: 1 },
                    totalHours: { $sum: { $add: ['$draftingHours', '$qcHours'] } }
                }
            },
            { $sort: { tasksCompleted: -1 } },
            { $limit: limit }
        ]);

        const list = performers.map((p, i) =>
            `${i + 1}. ${p.name} - ${p.tasksCompleted} tasks`
        ).join('\n');

        return {
            answer: `🏆 Top ${limit} Performers:\n${list}`,
            data: performers
        };
    }

    // Task count
    if (LOCAL_PATTERNS.TASK_COUNT.test(query)) {
        // Scope logic: Employees only see their own tasks unless asking for team/global and permitted
        // For simplicity, we return global for admins, personal for employees
        const isAdmin = ['admin', 'super', 'super developer'].includes(userRole?.toLowerCase() || '');
        const filter = isAdmin ? { isDeleted: false } : { 'employee.employeeId': userId, isDeleted: false }; // Approximate userId check

        const total = await Task.countDocuments(filter);
        const completed = await Task.countDocuments({ ...filter, isTaskDelivered: true });
        const pending = total - completed;

        return {
            answer: `📊 ${isAdmin ? 'Global' : 'Your'} Task Statistics:\n• Total: ${total}\n• Completed: ${completed}\n• Pending: ${pending}`,
            data: { total, completed, pending }
        };
    }

    // Workload/Utilization
    if (LOCAL_PATTERNS.WORKLOAD.test(query)) {
        const workload = await Employee.aggregate([
            { $match: { isDeleted: false } },
            {
                $lookup: {
                    from: 'tasks',
                    let: { empId: '$_id' },
                    pipeline: [
                        { $match: { $expr: { $in: ['$$empId', '$employee.employeeId'] } } },
                        { $match: { draftingStatus: 'In Progress' } }
                    ],
                    as: 'activeTasks'
                }
            },
            {
                $project: {
                    name: { $concat: ['$firstName', ' ', '$lastName'] },
                    activeTasks: { $size: '$activeTasks' },
                    utilizationPercent: {
                        $multiply: [{ $divide: [{ $size: '$activeTasks' }, 5] }, 100]
                    }
                }
            },
            { $sort: { utilizationPercent: -1 } },
            { $limit: 10 }
        ]);

        const list = workload.map(w =>
            `• ${w.name}: ${w.activeTasks} tasks (${Math.round(w.utilizationPercent)}%)`
        ).join('\n');

        return {
            answer: `⚖️ Team Workload:\n${list}`,
            data: workload
        };
    }

    // QC Errors
    if (LOCAL_PATTERNS.QC_ERRORS.test(query)) {
        const errors = await Task.aggregate([
            { $match: { totalErrorCount: { $gt: 0 } } },
            {
                $group: {
                    _id: { $month: '$taskDeliveryDate' },
                    totalErrors: { $sum: '$totalErrorCount' },
                    tasksWithErrors: { $sum: 1 }
                }
            },
            { $sort: { '_id': -1 } },
            { $limit: 6 }
        ]);

        const totalErrors = errors.reduce((sum, e) => sum + e.totalErrors, 0);

        return {
            answer: `🔍 QC Error Summary:\n• Total errors (last 6 months): ${totalErrors}\n• Tasks with errors: ${errors.reduce((s, e) => s + e.tasksWithErrors, 0)}`,
            data: errors
        };
    }

    // Pending tasks
    if (LOCAL_PATTERNS.PENDING_TASKS.test(query)) {
        const isAdmin = ['admin', 'super', 'super developer'].includes(userRole?.toLowerCase() || '');
        const filter = isAdmin ? { isDeleted: false } : { 'employee.employeeId': userId, isDeleted: false };

        const pending = await Task.countDocuments({
            ...filter,
            isTaskDelivered: false
        });
        const overdue = await Task.countDocuments({
            ...filter,
            isTaskDelivered: false,
            dueDateByClient: { $lt: new Date() }
        });

        return {
            answer: `📋 Pending Tasks:\n• Total pending: ${pending}\n• Overdue: ${overdue}`,
            data: { pending, overdue }
        };
    }

    // No local pattern matched
    return null;
}

/**
 * Process complex queries with Gemini API (uses conversation memory)
 */
async function processWithGemini(query: string, userId?: string, userRole?: string): Promise<AIResponse> {
    try {
        const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

        // Get minimal context for the query
        const context = await getMinimalContext(query);

        // Get conversation history for context
        const conversationContext = getConversationContext(userId || 'anonymous');

        // Add Knowledge Base (FAQ) Context using RAG
        const faqResults = await aiBotSettingsService.searchFAQ(query);
        const faqContext = faqResults.length > 0
            ? `Relevant FAQs:\n${faqResults.map(f => `Q: ${f.question} A: ${f.answer}`).join('\n')}`
            : "";

        const systemPrompt = `You are PROSync Assistant, an intelligent HR and task management assistant.

PERSONALITY: Friendly, professional, helpful, and encouraging. Use emojis sparingly. Be concise but informative.

CAPABILITIES:
- Answer questions about tasks, leaves, team performance, deadlines
- Provide work insights and productivity tips
- Help with HR-related queries
- Create support tickets when asked

RULES:
1. Always respond in first person as the assistant
2. Keep responses under 150 words unless detailed analysis is needed
3. Use markdown formatting for lists and emphasis
4. If you don't know something, say so honestly
5. Reference conversation history for context when relevant
6. Provide actionable suggestions when appropriate`;

        const prompt = `${systemPrompt}

DATA CONTEXT:
${JSON.stringify(context, null, 2)}
${faqContext}

USER INFO:
- Role: ${userRole || 'employee'}
- User ID: ${userId ? 'authenticated' : 'anonymous'}

CONVERSATION HISTORY:
${conversationContext || 'No previous context'}

CURRENT QUESTION: ${query}

Respond naturally and helpfully:`;

        const result = await model.generateContent(prompt);
        const response = result.response;

        // Get actual token usage from response metadata
        const usageMetadata = response.usageMetadata;
        const inputTokens = usageMetadata?.promptTokenCount || Math.ceil(prompt.length / 4);
        const outputTokens = usageMetadata?.candidatesTokenCount || 0;
        const totalTokens = inputTokens + outputTokens;

        console.log(`🤖 Gemini API used - Input: ${inputTokens}, Output: ${outputTokens}, Total: ${totalTokens}`);

        return {
            answer: response.text(),
            usedGemini: true,
            tokensUsed: totalTokens
        };
    } catch (error: any) {
        console.error('Gemini API error:', error.message);

        let errorMessage: string;
        if (error.message.includes('API key')) {
            errorMessage = 'Gemini API key is missing or invalid. Please check your .env configuration.';
        } else if (error.message.includes('quota')) {
            errorMessage = 'API quota exceeded. Falling back to local responses only.';
        } else if (error.message.includes('network') || error.message.includes('fetch')) {
            errorMessage = 'Network error connecting to AI service.';
        } else {
            errorMessage = 'I had trouble processing that. Try asking about tasks, leaves, or deadlines.';
        }

        return {
            answer: `⚠️ ${errorMessage}`,
            usedGemini: true
        };
    }
}

/**
 * Get minimal context to reduce token usage
 */
async function getMinimalContext(query: string): Promise<any> {
    const context: any = {};

    // Only fetch what's likely needed based on query keywords
    if (query.includes('task') || query.includes('work')) {
        context.taskStats = {
            total: await Task.countDocuments({ isDeleted: false }),
            completed: await Task.countDocuments({ isTaskDelivered: true }),
            inProgress: await Task.countDocuments({ draftingStatus: 'In Progress' })
        };
    }

    if (query.includes('employee') || query.includes('team')) {
        context.employeeCount = await Employee.countDocuments({ isDeleted: false });
    }

    if (query.includes('error') || query.includes('quality') || query.includes('qc')) {
        const errors = await Task.aggregate([
            { $group: { _id: null, total: { $sum: '$totalErrorCount' } } }
        ]);
        context.totalErrors = errors[0]?.total || 0;
    }

    return context;
}

export default { processQuery };

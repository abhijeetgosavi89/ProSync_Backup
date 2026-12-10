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
import logger from '../utils/logger';
import llmGateway, { QuotaError } from './llm/llmGateway';

// Legacy Gemini client. Retained only so any remaining direct callers keep
// compiling; the assistant now routes through llmGateway, which resolves the
// model from AI Bot settings and applies quotas, timeouts and fallbacks.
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
    /** Which model actually answered — may differ from primary after a fallback. */
    modelUsed?: string;
    /** Org budget snapshot, so the UI can show a warning banner before the wall. */
    usageBudget?: { orgUsed: number; orgLimit: number; percentUsed: number; warn: boolean };
    /** True when a quota stopped the request rather than an error. */
    quotaBlocked?: boolean;
    /** True when a Super could retry with an explicit override. */
    overridable?: boolean;
    /** Which data tools the model called to build this answer. */
    toolsUsed?: string[];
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
        const hasAccess = await aiBotSettingsService.checkDataAccess(topic, userRole);
        if (!hasAccess.hasAccess) {
            const response = { answer: `🔒 Sorry, you don't have permission to access ${topic}.`, usedGemini: false };
            addToMemory(uid, 'assistant', response.answer);
            return response;
        }
    }

    // 3. Try local patterns first (zero tokens, single round trip).
    //
    // Contained deliberately: these are hand-written Mongo queries whose field
    // assumptions can drift from the schema, and one of them (the leave
    // populate) turned every matching question into a 500. A broken fast path
    // should cost speed, not the answer — so on failure we fall through to the
    // tool-calling model, which resolves fields through the registry instead.
    let localResult: Awaited<ReturnType<typeof tryLocalQuery>> = null;
    try {
        localResult = await tryLocalQuery(normalizedQuery, userId, userRole);
    } catch (error: any) {
        logger.error(
            `[aiService] Local pattern failed for "${query}" — falling back to the model: ${error?.message}`
        );
    }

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
            $expr: { $lt: [{ $ifNull: ["$revisedDueDate", "$dueDateByClient"] }, today] }
        });
        const dueThisWeek = await Task.countDocuments({
            ...filter,
            $expr: { $and: [{ $gte: [{ $ifNull: ["$revisedDueDate", "$dueDateByClient"] }, today] }, { $lte: [{ $ifNull: ["$revisedDueDate", "$dueDateByClient"] }, weekFromNow] }] }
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
        // The Leave schema has `employeeId` / `employeeName` — there is no
        // `employee` path, so `.populate('employee')` threw StrictPopulateError
        // and every "who is on leave" question returned a 500. The name is
        // already denormalised onto the document, so no populate is needed.
        const leaves = await Leave.find({
            from: { $lte: today },
            to: { $gte: today },
            status: 'Approved',
            isDeleted: false
        }).select('employeeName from to durationType').lean();

        if (leaves.length === 0) {
            return { answer: '✅ No one is on leave today.', data: [] };
        }

        const names = leaves.map((l: any) => l.employeeName || 'Unknown').join(', ');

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
            $expr: { $lt: [{ $ifNull: ["$revisedDueDate", "$dueDateByClient"] }, new Date()] }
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
        // Model selection now lives in AI Bot settings and is resolved by the
        // gateway, which also applies quotas, timeouts and the fallback chain.
        // This used to hardcode `gemini-1.5-flash`, so the model could not be
        // changed without a deploy — and it is several generations behind.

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
2. Be as brief as the question allows. A factual lookup deserves one line; an
   analysis deserves the space to be useful. Do not pad, and do not truncate a
   genuine analysis to hit a length target.
3. Use markdown formatting for lists and emphasis
4. If you don't know something, say so honestly
5. Reference conversation history for context when relevant
6. Provide actionable suggestions when appropriate
7. NEVER invent a number. Every figure you state must come from the DATA CONTEXT
   below. If the data needed to answer isn't there, say what is missing rather
   than estimating — a confident wrong number is worse than "I don't have that".`;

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

        // Tool calling rather than a pre-stuffed context blob.
        //
        // `getMinimalContext` keyword-matches a handful of terms and hands over a
        // fixed snapshot, which cannot answer questions it wasn't anticipated —
        // "which coordinator has the most overdue tasks this quarter" has no
        // keyword to match. With the tool registry the model picks the queries it
        // needs (bounded, allowlisted, role-scoped) and can chain them.
        const result = await llmGateway.completeWithTools({
            messages: [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: prompt },
            ],
            userId: userId || 'anonymous',
            // Only Supers can reach the assistant (requireSuperRole on the routes),
            // so anyone arriving here is eligible for the override affordance.
            isSuper: true,
            kind: 'chat',
            queryText: query,
            toolContext: { userId: userId || 'anonymous', userRole: userRole || 'employee' },
        });

        const totalTokens =
            (result.usage?.promptTokens || 0) + (result.usage?.completionTokens || 0);

        logger.info(
            `[aiService] ${result.model} answered — ${totalTokens} tokens` +
            (result.toolsUsed.length ? `, tools: ${result.toolsUsed.join(', ')}` : '') +
            (result.usedFallback ? ' (via fallback)' : '')
        );

        // Cite the queries behind the answer. Someone acting on a figure needs to
        // be able to check where it came from — an uncited number from an LLM is
        // indistinguishable from a hallucinated one.
        const citation = result.sources.length
            ? `\n\n_Sources: ${[...new Set(result.sources)].join(' · ')}_`
            : '';

        return {
            answer:
                result.content +
                citation +
                (result.usedFallback ? `\n\n_${result.fallbackNotice}_` : ''),
            usedGemini: true,
            tokensUsed: totalTokens,
            modelUsed: result.model,
            usageBudget: result.usage_budget,
            toolsUsed: result.toolsUsed,
        };
    } catch (error: any) {
        // Quota blocks are not failures — they are an expected, explainable state,
        // and the user needs to know WHY and WHEN it clears. Returning a vague
        // "I had trouble processing that" for a rate limit is the kind of
        // uninformative error this codebase had too much of.
        if (error instanceof QuotaError) {
            if (error.cachedResponse?.content) {
                return {
                    answer: `${error.cachedResponse.content}\n\n_${error.message || 'Repeated question — showing the previous answer.'}_`,
                    usedGemini: true,
                };
            }
            return {
                answer: `⏳ ${error.message}`,
                usedGemini: true,
                quotaBlocked: true,
                overridable: error.overridable,
            };
        }

        logger.error(`[aiService] Model call failed: ${error?.message}`);

        // Surface the actual reason rather than a generic apology.
        const kind = error?.kind;
        let errorMessage: string;
        if (kind === 'auth') {
            errorMessage = 'The AI provider rejected our API key. An administrator needs to check OPENROUTER_API_KEY.';
        } else if (kind === 'timeout') {
            errorMessage = error.message + ' Try a narrower question.';
        } else if (kind === 'rate_limited') {
            errorMessage = 'The AI provider is rate limiting us right now. Try again shortly.';
        } else if (kind === 'model_unavailable') {
            errorMessage = 'The configured AI model is no longer available. An administrator should pick a new one in AI Bot settings.';
        } else {
            errorMessage = error?.message || 'I had trouble processing that. Try asking about tasks, leaves, or deadlines.';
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

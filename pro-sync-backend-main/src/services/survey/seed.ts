/**
 * The four 360° forms from docs/29-09-2026.docx, with the document's wording.
 * Three open-text questions were added to forms 1–3 (form 4 already had them),
 * worded for who is being rated. Questions are grouped into short sections so
 * each page of the form stays at ~5–6 questions.
 */

type Q = [title: string, prompt: string];
const scale = (guides: string[]) => ["Needs Improvement", "Average", "Good", "Very Good", "Excellent"].map((label, i) => ({
    value: i + 1,
    label,
    short: ["NI", "A", "G", "VG", "E"][i],
    guide: guides[i],
}));
const rating = (prefix: string, qs: Q[], offset = 0) =>
    qs.map(([title, prompt], i) => ({ key: `${prefix}${offset + i + 1}`, title, prompt, type: "rating", required: true, options: [], allowOther: false }));
const text = (key: string, title: string, prompt: string) => ({ key, title, prompt, type: "text", required: false, options: [], allowOther: false, maxLength: 1000 });
const overall = { key: "overall", title: "Overall Rating", prompt: "Your overall rating considering all of the above.", type: "rating", required: true, options: [], allowOther: false };

const comments = (doingWell: string, improve: string, support: string) => ({
    key: "comments",
    title: "Open Feedback",
    description: "Optional — specific examples help most.",
    questions: [text("c1", "Doing well", doingWell), text("c2", "One area to improve", improve), text("c3", "Support needed", support)],
});

// ── Form 1 — Intern / Trainee performance, filled by Junior ─────────────
const f1: Q[] = [
    ["Communication & Asking Questions", "Does the intern communicate clearly, listen carefully, and ask questions when they need clarification?"],
    ["Following Instructions", "Does the intern understand and follow instructions correctly?"],
    ["Job & Technical Knowledge", "Does the intern understand the basic job requirements, drawings, tools, and processes related to their work?"],
    ["Accuracy & Quality", "Does the intern complete work accurately and maintain good quality with attention to detail?"],
    ["Learning & Improvement", "Does the intern learn new tasks, accept feedback, and improve after receiving guidance?"],
    ["Work Speed & Task Completion", "Does the intern complete assigned tasks within a reasonable time for their experience level?"],
    ["Responsibility & Ownership", "Does the intern take responsibility for assigned work and follow through until the task is completed?"],
    ["Initiative & Proactiveness", "Does the intern show interest in learning, take initiative, and avoid waiting for instructions for every small task?"],
    ["Problem Solving", "Does the intern try to understand simple problems and seek appropriate solutions or help?"],
    ["Teamwork & Cooperation", "Does the intern work well with seniors and team members and cooperate when support is required?"],
    ["Professional Attitude", "Does the intern demonstrate a positive attitude, honesty, respect, and professional behaviour?"],
    ["Attendance & Punctuality", "Does the intern maintain regular attendance and report to work on time?"],
    ["Time Management & Organization", "Does the intern manage time properly, keep track of tasks, and organize their work/files?"],
    ["Quality, Safety & Company Standards", "Does the intern follow company procedures, safety requirements, and expected quality standards?"],
    ["Overall Growth & Potential", "Considering the intern's experience level, is the intern showing good progress, learning ability, and overall development?"],
];

// ── Form 2 — JR/Senior feedback, filled by Intern ───────────────────────
const f2: Q[] = [
    ["Work Distribution", "Does your JR/Senior give you work that is appropriate for your experience and workload?"],
    ["Work Explanation", "Does your JR/Senior clearly explain what work you need to do and what is expected from you?"],
    ["Guidance & Support", "Does your JR/Senior provide proper guidance when you need help?"],
    ["Communication", "Does your JR/Senior communicate clearly and explain things in a way you can understand?"],
    ["Availability for Questions", "Can you easily approach your JR/Senior when you have a question or are confused about your work?"],
    ["Response to Questions", "Does your JR/Senior listen to your questions and give you a clear answer?"],
    ["Patience While Teaching", "Does your JR/Senior patiently explain the work when you do not understand it the first time?"],
    ["Knowledge Sharing", "Does your JR/Senior help you learn new things and share their knowledge with you?"],
    ["Feedback on Your Work", "Does your JR/Senior explain your mistakes and tell you how to improve your work?"],
    ["Regular Follow-Up", "Does your JR/Senior check your progress and make sure you understand the work?"],
    ["Fair & Respectful Behaviour", "Does your JR/Senior treat you fairly and respectfully?"],
    ["Positive Work Environment", "Does your JR/Senior create a comfortable environment where you feel free to ask questions and learn?"],
    ["Encouragement to Learn", "Does your JR/Senior encourage you to learn new tasks and improve your skills?"],
    ["Teamwork & Cooperation", "Does your JR/Senior cooperate with you and other team members when working together?"],
    ["Support When You Make Mistakes", "When you make a mistake, does your JR/Senior explain the correct way instead of only pointing out the mistake?"],
    ["Recognition & Appreciation", "Does your JR/Senior recognize or appreciate your good work and improvement?"],
    ["Overall Support", "Overall, does your JR/Senior provide the support and guidance you need to learn and perform your work?"],
];

// ── Form 3 — JR/Senior performance, filled by Team Leader ───────────────
const f3: Q[] = [
    ["Job Knowledge & Technical Expertise", "Does the employee have the required knowledge and technical skills to perform their assigned work?"],
    ["Quality of Work", "Does the employee complete work accurately and maintain good quality with attention to detail?"],
    ["Problem Solving & Decision Making", "Can the employee identify problems, understand the situation, and take appropriate action?"],
    ["Planning & Organizing", "Does the employee plan work properly, organize tasks, and manage priorities effectively?"],
    ["Work Responsibility & Ownership", "Does the employee take responsibility for assigned work and follow through until completion?"],
    ["Target & Goal Achievement", "Does the employee complete assigned targets and goals within the expected time?"],
    ["Initiative & Proactiveness", "Does the employee take initiative, identify what needs to be done, and act without always waiting for instructions?"],
    ["Communication", "Does the employee communicate clearly with team members, seniors, and other departments?"],
    ["Coordination with Superior", "Does the employee keep their manager/team leader informed about progress, issues, and important updates?"],
    ["Teamwork & Cooperation", "Does the employee cooperate with team members and support the team when required?"],
    ["Team Contribution", "Does the employee contribute positively to the team's overall performance and success?"],
    ["Leadership & Guidance", "Does the employee provide proper guidance and support to junior team members when required?"],
    ["Knowledge Sharing", "Does the employee share knowledge and help team members learn and improve?"],
    ["Feedback & Coaching", "Does the employee provide useful feedback and explain mistakes in a constructive way?"],
    ["Work Attitude", "Does the employee show a responsible, positive, professional, and respectful attitude toward work?"],
    ["Adaptability & Acceptance of Change", "Does the employee accept changes in work, processes, priorities, and responsibilities positively?"],
    ["Time Management", "Does the employee manage working time effectively and complete important tasks on schedule?"],
    ["Accountability", "Does the employee accept responsibility for mistakes and take action to correct them?"],
    ["Honesty & Integrity", "Does the employee communicate honestly, follow professional standards, and maintain trust within the team?"],
    ["Continuous Improvement", "Does the employee learn from feedback, improve their working methods, and try to reduce repeated mistakes?"],
    ["Cost & Business Awareness", "Does the employee understand the impact of their work on project cost, quality, schedule, and overall business performance?"],
    ["Overall Performance", "Considering the employee's role and experience, how would you rate their overall performance?"],
];
const STRENGTH_AREAS = ["Technical Knowledge", "Quality of Work", "Communication", "Teamwork", "Leadership", "Problem Solving", "Initiative", "Responsibility", "Planning & Organization"];

// ── Form 4 — Team Leader feedback, filled by Junior/Senior ──────────────
const f4: Q[] = [
    ["Guidance & Support", "Does the Team Leader provide proper guidance when required?"],
    ["Regular Follow-Up", "Does the Team Leader check progress regularly without unnecessary pressure?"],
    ["Clear Communication", "Does the Team Leader communicate instructions, priorities, and expectations clearly?"],
    ["Availability & Approachability", "Is the Team Leader available when you need support or clarification?"],
    ["Response to Questions", "Does the Team Leader listen to questions and provide clear answers?"],
    ["Fair Work Distribution", "Does the Team Leader distribute work fairly based on workload and capability?"],
    ["Fair Time Allocation", "Does the Team Leader provide reasonable time to complete assigned work?"],
    ["Priority Setting", "Does the Team Leader clearly explain which tasks are urgent and important?"],
    ["Planning & Organization", "Does the Team Leader plan work properly and keep the team organized?"],
    ["Problem Solving", "Does the Team Leader help the team resolve work-related problems effectively?"],
    ["Decision Making", "Does the Team Leader take appropriate decisions when the team needs direction?"],
    ["Technical Guidance", "Does the Team Leader provide useful technical guidance when required?"],
    ["Knowledge Sharing", "Does the Team Leader share knowledge and help team members improve their skills?"],
    ["Feedback on Work", "Does the Team Leader provide clear and useful feedback on completed work?"],
    ["Constructive Correction", "When mistakes happen, does the Team Leader explain how to correct and avoid them?"],
    ["Motivation & Encouragement", "Does the Team Leader motivate the team and encourage improvement?"],
    ["Recognition & Appreciation", "Does the Team Leader recognize good work and give appropriate appreciation?"],
    ["Professional Behavior", "Does the Team Leader treat team members respectfully and professionally?"],
    ["Fairness & Equal Treatment", "Does the Team Leader treat team members fairly without unnecessary favoritism?"],
    ["Patience & Understanding", "Does the Team Leader remain patient when explaining work or handling questions?"],
    ["Openness to Suggestions", "Does the Team Leader listen to new ideas, suggestions, and different approaches?"],
    ["Acceptance of Change", "Does the Team Leader support necessary changes in process, priorities, or working methods?"],
    ["Teamwork & Cooperation", "Does the Team Leader work cooperatively with team members and other departments?"],
    ["Team Development", "Does the Team Leader support learning, growth, and increased responsibility within the team?"],
    ["Overall Leadership", "Does the Team Leader provide effective leadership and create a positive working environment?"],
];

const section = (key: string, title: string, questions: any[], description = "") => ({ key, title, description, questions });

export const SYSTEM_TEMPLATES = [
    {
        systemKey: "intern_by_junior",
        name: "Intern / Trainee Performance Review",
        description: "Filled by the Junior who works with the intern or trainee.",
        raterLabel: "Junior",
        subjectLabel: "Intern / Trainee",
        includeOverall: true,
        ratingScale: scale([
            "Requires regular guidance",
            "Meets some expectations but needs support",
            "Performs well with normal guidance",
            "Performs confidently with minimal guidance",
            "Performs exceptionally well for an intern",
        ]),
        sections: [
            section("s1", "Skills & Knowledge", rating("q", f1.slice(0, 5))),
            section("s2", "Work Habits", rating("q", f1.slice(5, 10), 5)),
            section("s3", "Professionalism & Growth", rating("q", f1.slice(10, 15), 10)),
            section("overall", "Overall Rating", [overall]),
            comments("What is the intern doing well?", "What is one area where the intern can improve?", "What support or training would help the intern perform better?"),
        ],
    },
    {
        systemKey: "senior_by_intern",
        name: "JR / Senior Feedback",
        description: "Filled by the Intern about the JR/Senior who guides them.",
        raterLabel: "Intern",
        subjectLabel: "JR / Senior",
        includeOverall: true,
        ratingScale: scale(["Needs more improvement", "Sometimes meets expectations", "Usually does well", "Consistently does well", "Always performs very well"]),
        sections: [
            section("s1", "Work & Guidance", rating("q", f2.slice(0, 6))),
            section("s2", "Teaching & Feedback", rating("q", f2.slice(6, 12), 6)),
            section("s3", "Encouragement & Support", rating("q", f2.slice(12, 17), 12)),
            section("overall", "Overall Rating", [overall]),
            comments("What is your JR/Senior doing well?", "What is one area where your JR/Senior can improve?", "What support would you like from your JR/Senior to help you learn and perform better?"),
        ],
    },
    {
        systemKey: "senior_by_teamleader",
        name: "JR / Senior Performance Review",
        description: "Filled by the Team Leader about a JR/Senior team member.",
        raterLabel: "Team Leader",
        subjectLabel: "JR / Senior",
        includeOverall: true,
        ratingScale: scale([
            "Requires improvement and regular guidance",
            "Meets some expectations but needs improvement",
            "Performs well with normal support",
            "Performs confidently with minimal support",
            "Consistently performs at a high level",
        ]),
        sections: [
            section("s1", "Performance & Quality", rating("q", f3.slice(0, 6))),
            section("s2", "Initiative, Communication & Teamwork", rating("q", f3.slice(6, 11), 6)),
            section("s3", "Leadership & Attitude", rating("q", f3.slice(11, 16), 11)),
            section("s4", "Accountability & Growth", rating("q", f3.slice(16, 22), 16)),
            section("overall", "Overall, Strength & Focus", [
                overall,
                { key: "strength", title: "Key Strength", prompt: "What is the employee's strongest area?", type: "single_choice", required: true, options: STRENGTH_AREAS, allowOther: true },
                { key: "focus", title: "Development Focus", prompt: "What is the main area the employee should improve?", type: "single_choice", required: true, options: STRENGTH_AREAS, allowOther: true },
            ]),
            comments("What is the employee doing well?", "What is one area where the employee can improve?", "What support, training or responsibility would help the employee grow?"),
        ],
    },
    {
        systemKey: "teamleader_by_senior",
        name: "Team Leader Feedback",
        description: "Filled by Junior/Senior team members about their Team Leader.",
        raterLabel: "Junior / Senior",
        subjectLabel: "Team Leader",
        includeOverall: false, // the document has no separate overall rating; Q25 is "Overall Leadership"
        ratingScale: scale([
            "Significant improvement is required",
            "Meets basic expectations but has areas for improvement",
            "Meets expectations consistently",
            "Performs above expectations",
            "Consistently demonstrates outstanding performance",
        ]),
        sections: [
            section("s1", "Guidance & Communication", rating("q", f4.slice(0, 5))),
            section("s2", "Work Planning", rating("q", f4.slice(5, 10), 5)),
            section("s3", "Direction & Feedback", rating("q", f4.slice(10, 15), 10)),
            section("s4", "Motivation & Behaviour", rating("q", f4.slice(15, 20), 15)),
            section("s5", "Openness & Leadership", rating("q", f4.slice(20, 25), 20)),
            comments("What is the Team Leader doing well?", "What is one area where the Team Leader can improve?", "What support would you like from your Team Leader to help you perform better?"),
        ],
    },
];

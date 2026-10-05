/**
 * Task Review Form template — v1 mirrors
 * docs/2nd_QC_Rework_Cause_Verification_Form_Final 1.docx.
 * Bump TEMPLATE_VERSION when wording or items change; stored forms keep their own copy.
 */

export const TEMPLATE_VERSION = 1;

export const TITLE = "2nd QC – Rework Cause Verification";

export const VERIFICATION_POINTS: { key: string; question: string }[] = [
    { key: "q1_checklist", question: "Did he/she use the required checklist during 1st QC?" },
    { key: "q2_time_spent", question: "Did he/she actually spend the allocated time for 1st QC, or was the checklist just ticked within 5–10 minutes?" },
    { key: "q3_mistakes_in_checked", question: "Were any mistakes found in the items that he/she had marked/ticked as checked in the checklist?" },
    { key: "q4_knowledge", question: "Does he/she have sufficient knowledge of the product/scope?" },
    { key: "q5_training", question: "Has he/she received proper training for this product/scope?" },
    { key: "q6_monitoring", question: "Did he/she receive proper monitoring/guidance during the task?" },
    { key: "q7_clarity", question: "Was he/she clear about the input, scope, and instructions before/during the task?" },
    { key: "q8_direction", question: "When a problem/doubt occurred, did he/she receive proper problem-solving direction/decision?" },
    { key: "q9_on_time", question: "Did he/she complete the work and 1st QC within the given/allocated time frame?" },
    { key: "q10_second_qc", question: "Did the 2nd QC member perform a proper and thorough QC, or was the work extended to a 3rd QC due to an oversight during 2nd QC?" },
];

export const REWORK_CAUSES: { key: string; label: string; other?: boolean }[] = [
    { key: "first_qc", label: "1st QC Error/Issue" },
    { key: "product_knowledge", label: "Product Knowledge" },
    { key: "training_gap", label: "Training Gap" },
    { key: "monitoring", label: "Monitoring / Guidance" },
    { key: "input_instruction", label: "Input / Instruction" },
    { key: "problem_solving", label: "Problem Solving / Direction" },
    { key: "time_management", label: "Time Management" },
    { key: "second_qc", label: "2nd QC Issue" },
    { key: "other", label: "Other", other: true },
];

export const getTemplate = () => ({ version: TEMPLATE_VERSION, title: TITLE, points: VERIFICATION_POINTS, causes: REWORK_CAUSES });

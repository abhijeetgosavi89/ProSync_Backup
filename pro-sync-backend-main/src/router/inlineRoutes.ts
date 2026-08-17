import express from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import requestLoggerMiddleware from "../middleware/requestLogger";
import {
  authRateLimit,
  otpRateLimit,
  passwordResetRateLimit,
} from "../middleware/rateLimiters";
import multer from "multer";
import { loginService } from "../services/accountService";
import {
  verifyOtp,
  getAllUserWorklog,
  resetPassword,
} from "../services/userService";
import { sendOnBoardEmail, sendOTP } from "../services/emailService";
import {
  addLeave,
  deleteLeave,
  editLeave,
  getAllLeave,
  getCalData,
  getEmpAllLeaves,
  getLeaveById,
  getLeavesByType,
} from "../services/leaveServices";
import { addFeedback } from "../services/feedbackService";
import {
  bulkCreateTrainingProjects,
  createTrainingProject,
  deleteTrainingProject,
  getAllTrainingProjects,
  getAllTrainingProjects_V2,
  getTrainingProjectById,
  updateTrainingProject,
} from "../services/training.project.service";
import {
  applyForJob,
  createJob,
  getAllActiveJobs,
  getAllApplications,
  getJobById,
  performATSAnalysis,
  scheduleInterview,
  startOnboardingProcess,
  updateJob,
} from "../services/jobToOnboard.services";
import Task from "../models/taskModel/task.model";
import home from "../api/homePage/homePage";

const router = express.Router();

// ─── Multer config for job applications ───
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, "uploads/resumes/");
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, file.fieldname + "-" + uniqueSuffix + "." + file.originalname.split(".").pop());
  },
});

const fileFilter = (req: any, file: any, cb: any) => {
  if (file.mimetype === "application/pdf") {
    cb(null, true);
  } else {
    cb(new Error("Only PDF files are allowed!"), false);
  }
};

const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 },
});

// ───────────────────────────────────────────
// HOME
// ───────────────────────────────────────────
router.get("/", home);
router.get("/debug-ping", (req, res) => res.send("pong"));
router.get("/version-check", (req, res) => {
  res.status(200).send("🚀 SPECIAL HOLIDAYS BACKEND V2 - LOADED 🚀");
});

// ───────────────────────────────────────────
// AUTH — Login, OTP, Password Reset
// ───────────────────────────────────────────
router.post(["/login", "/api/login"], requestLoggerMiddleware, authRateLimit, async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    console.log('Login attempt with missing credentials:', { hasEmail: !!email, hasPassword: !!password });
    res.status(400).json({ message: "Email and password are required" });
    return;
  }
  try {
    console.log(`Login attempt for email: ${email?.toLowerCase().trim()}`);
    const data = await loginService(email, password);
    if (data === "User Does not exist") {
      res.status(404).json({ message: "User Does not exist" });
    } else if (data === "Invalid email or password") {
      res.status(401).json({ message: "Invalid email or password" });
    } else if (data === "Update failed") {
      res.status(500).json({ message: "Login failed, please try again" });
    } else {
      console.log(`Login successful for: ${email?.toLowerCase().trim()}`);
      // Create session record
      try {
        const { createLoginSession } = await import("../services/sessionService");
        const userAgent = req.headers['user-agent'] || '';
        const ipAddress = req.ip || req.socket?.remoteAddress || '127.0.0.1';
        const userId = (data as any)?._id?.toString();
        if (userId) {
          const session = await createLoginSession({ userId, ipAddress, userAgent });
          if (session?._id) {
            console.log(`✅ Session created for user ${email}: ${session._id}`);
          }
        }
      } catch (sessionError) {
        console.error("Session creation error (non-fatal):", sessionError);
      }
      res.status(200).json({ data });
    }
  } catch (error) {
    console.error("Error in login:", error);
    res.status(500).json({ message: "Internal server error" });
  }
});

router.post(["/send-otp", "/api/send-otp"], requestLoggerMiddleware, otpRateLimit, async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      res.status(400).json({ message: "Email is required" });
    } else {
      const otpObj = await sendOTP(email, null);
      if (otpObj === "User not found") {
        res.status(404).json({ message: "User not found" });
      } else if (otpObj === "Error sending email") {
        res.status(500).json({ message: "Error sending email" });
      } else if (otpObj === "Email sent successfully!") {
        res.status(200).json({ message: otpObj });
      } else {
        res.status(500).json({ message: "Internal server error" });
      }
    }
  } catch (error) {
    console.error("Error in sending OTP:", error);
    res.status(500).json({ message: "Internal server error" });
  }
});

router.post(["/verify-otp", "/api/verify-otp"], async (req, res) => {
  try {
    const { email, otp } = req.body;
    if (!email || !otp) {
      res.status(400).json({ message: "Email and OTP are required" });
    } else {
      const isVerified = await verifyOtp(email, otp);
      if (isVerified === "OTP is incorrect") {
        res.status(400).json({ message: "OTP is incorrect" });
      } else if (isVerified === "OTP expired") {
        res.status(400).json({ message: "OTP expired" });
      } else if (isVerified === "User not found") {
        res.status(404).json({ message: "User not found" });
      } else {
        res.status(200).json({ message: "OTP verified successfully" });
      }
    }
  } catch (error) {
    console.error("Error in verifying OTP:", error);
    res.status(500).json({ message: "Internal server error" });
  }
});

router.post(["/change-password", "/api/change-password"], passwordResetRateLimit, async (req, res) => {
  try {
    const { email, otp, password } = req.body;
    if (!password) {
      res.status(400).json({ message: "Password is required" });
    } else {
      const isVerified = await verifyOtp(email, otp);
      if (isVerified === "OTP is incorrect" || isVerified === "OTP expired" || isVerified === "User not found") {
        res.status(400).json({ message: "Something is wrong from your side" });
      } else if (isVerified === "OTP verified successfully") {
        const updatedUser = await resetPassword(email, password);
        if (updatedUser === "User not found") {
          res.status(404).json({ message: "User not found" });
        } else {
          res.status(200).json({ message: "Password updated successfully" });
        }
      } else {
        res.status(500).json({ message: "Something went from from server" });
      }
    }
  } catch (error) {
    console.error("Error in verifying OTP:", error);
    res.status(500).json({ message: "Internal server error" });
  }
});

// ───────────────────────────────────────────
// WORKLOGS
// ───────────────────────────────────────────
router.post("/getAllUserWorklog", requestLoggerMiddleware, authMiddleware, async (req, res) => {
  try {
    const userWorklog = await getAllUserWorklog();
    if (userWorklog === "No worklog found") {
      res.status(404).json({ message: "No worklog found" });
    } else {
      res.status(200).json({ userWorklog, noOfRecords: userWorklog.length });
    }
  } catch (error) {
    console.error("Error in fetching user worklog:", error);
    res.status(500).json({ message: "Internal server error" });
  }
});

// ───────────────────────────────────────────
// TRAINING PROJECTS
// ───────────────────────────────────────────
router.post("/training-project/get-all-projects-v2", authMiddleware, requestLoggerMiddleware, async (req, res) => {
  try {
    const { page = 1, limit = 10, search = "", groupBy = "" } = req.body;
    const result = await getAllTrainingProjects_V2(page, limit, search, groupBy);
    res.status(200).json(result);
  } catch (error) {
    console.error("Error in fetching training projects:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
});

router.post("/training-project", authMiddleware, requestLoggerMiddleware, async (req, res) => {
  try {
    const project = await createTrainingProject(req.body);
    if (project === "Project already exists") res.status(409).json({ message: "Project already exists" });
    else if (project === "Error creating project") res.status(500).json({ message: "Error creating project" });
    else res.status(201).json({ message: "project added succesfully", projectId: project });
  } catch (error) {
    console.error("Error in adding project:", error);
    res.status(500).json({ message: "Internal server error" });
  }
});

router.put("/training-project", authMiddleware, requestLoggerMiddleware, async (req, res) => {
  try {
    const { projectId } = req.body;
    req.body.updatedAt = new Date().toISOString();
    const project = await updateTrainingProject(projectId, req.body);
    switch (project) {
      case "Some fields are missing": res.status(400).json({ message: "Some fields are missing" }); break;
      case "Project not found": res.status(404).json({ message: "Project not found" }); break;
      case "Id must be of 24 character": res.status(400).json({ message: "Error id must be of 24 character" }); break;
      default: res.status(200).json({ message: "Project updated successfully", id: project });
    }
  } catch (error) {
    console.error("Error in updating project:", error);
    res.status(500).json({ message: "Internal server error" });
  }
});

router.delete("/training-project/:id", authMiddleware, requestLoggerMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const { deletedBy } = req.body;
    if (!id || id.length !== 24) { res.status(400).json({ message: "Invalid project ID" }); return; }
    const result = await deleteTrainingProject(id, deletedBy);
    if (result === "Project not found") res.status(404).json({ message: "Project not found" });
    else if (result === "Invalid project ID") res.status(400).json({ message: "Invalid project ID" });
    else if (result === "Cannot delete project with active tasks") res.status(409).json({ message: "Project has active tasks and cannot be deleted" });
    else if (result === "Error deleting project") res.status(500).json({ message: "Error deleting project" });
    else res.status(200).json({ message: "Project deleted successfully" });
  } catch (error) {
    console.error("Error deleting training project:", error);
    res.status(500).json({ message: "Internal server error" });
  }
});

router.get("/training-project/:id", authMiddleware, requestLoggerMiddleware, async (req, res) => {
  const { id } = req.params;
  try {
    if (id === "all" || id === "All") {
      const projects = await getAllTrainingProjects();
      if (projects === "No projects found") res.status(204).json({ message: projects });
      else res.status(200).json(projects);
    } else {
      const project = await getTrainingProjectById(id);
      if (project === "Project not found") res.status(404).json({ message: project });
      else if (project === "Id must be of 24 character") res.status(400).json({ message: "Error id must be of 24 character" });
      else res.status(200).json(project);
    }
  } catch (error) {
    console.error("Error in fetching training project:", error);
    res.status(501).json({ message: "Internal server error" });
  }
});

router.post("/training-project/bulk", requestLoggerMiddleware, async (req, res) => {
  try {
    const { projects, createdBy, skipDuplicates = true } = req.body;
    if (!projects || !Array.isArray(projects) || projects.length === 0) {
      res.status(400).json({ success: false, message: "Projects array is required and cannot be empty" });
    }
    if (!createdBy) {
      res.status(400).json({ success: false, message: "createdBy is required" });
    }
    const result = await bulkCreateTrainingProjects(projects, createdBy, skipDuplicates);
    if (typeof result === "string") {
      res.status(400).json({ success: false, message: result });
    }
    res.status(201).json({ success: true, message: "Bulk training project creation completed", data: result });
  } catch (error) {
    console.error("Error in bulk training project creation:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
});

// ───────────────────────────────────────────
// LEAVES
// ───────────────────────────────────────────
router.post("/leave", requestLoggerMiddleware, authMiddleware, async (req, res) => {
  try {
    const saveLeave = await addLeave(req.body);
    if (saveLeave.message === "Leave saved successfully") res.status(201).json(saveLeave);
    else if (saveLeave.message === "Employee does not exits") res.status(404).json(saveLeave.message);
    else res.status(400).json(saveLeave.message);
  } catch (error) { console.log("error in add leave api", error); }
});

router.put("/leave", requestLoggerMiddleware, authMiddleware, async (req, res) => {
  try {
    const saveLeave = await editLeave(req.body);
    if (saveLeave.message === "Leave updated successfully") res.status(200).json(saveLeave);
    else if (saveLeave.message === "Leave does not exist") res.status(404).json(saveLeave.message);
    else res.status(400).json(saveLeave.message);
  } catch (error) { console.log("error in edit leave api", error); }
});

router.delete("/leave", requestLoggerMiddleware, authMiddleware, async (req, res) => {
  try {
    const deleteStatus = await deleteLeave(req.body);
    if (deleteStatus.message === "Leave deleted successfully") res.status(201).json(deleteStatus);
    else if (deleteStatus.message === "Leave does not exits") res.status(204).json(deleteStatus.message);
    else res.status(400).json(deleteStatus.message);
  } catch (error) { console.log("error in delete leave api", error); }
});

router.post("/leaves-by-type", requestLoggerMiddleware, authMiddleware, async (req, res) => {
  try {
    const { filter } = req.body;
    const data = await getLeavesByType(filter);
    if (data.message === "No leaves found") res.status(204).json({ message: "No Leaves found" });
    else if (data.noOfRecords) res.status(200).json(data);
    else res.status(500).json(data.message);
  } catch (error) { console.log("something went wrong in leave by types"); }
});

router.get("/leave/:id/:viewId?", requestLoggerMiddleware, authMiddleware, async (req, res) => {
  try {
    const { id, viewId } = req.params;
    if (id === "all" || id === "All") {
      const leaves = await getAllLeave(viewId ?? 0);
      if (leaves.message === "No leaves found") res.status(204).json(leaves);
      else if (leaves.noOfRecord) res.status(200).json(leaves);
      else res.status(500).json("Something went wrong");
    } else {
      const leaves = await getLeaveById(id);
      if (leaves.message === "No Leaves found") res.status(204).json(leaves);
      else if (leaves.leave) res.status(200).json(leaves);
      else res.status(400).json(leaves);
    }
  } catch (error) { console.log("error in get all leave api", error); }
});

router.post("/leave-by-employee", requestLoggerMiddleware, authMiddleware, async (req, res) => {
  try {
    const { id } = req.body;
    const data = await getEmpAllLeaves(id);
    if (data?.noOfRecord) res.status(200).json(data);
    else if (data?.message === "No leaves found for this employee") res.status(204).json({ message: "No leaves found" });
    else res.status(500).json({ message: data?.message || "something went wrong" });
  } catch (error) { console.log("something went wrong in leave by types"); }
});

router.post("/calendar-data", requestLoggerMiddleware, authMiddleware, async (req, res) => {
  try {
    const calData = await getCalData(req.body);
    if (calData.message === "Calendar data retrieved successfully") res.status(200).json(calData);
    else res.status(500).json({ message: calData.message });
  } catch (error) { console.log("something went wrong in cal data"); }
});



// ───────────────────────────────────────────
// FEEDBACK
// ───────────────────────────────────────────
router.post("/feedback", async (req, res) => {
  try {
    const saveFeedback = await addFeedback(req?.body);
    if (saveFeedback.message === "Feedback saved successfully") res.status(201).json({ saveFeedback });
    else res.status(404).json({ message: saveFeedback.message || "Error" });
  } catch (error) {
    console.error("Error in adding feedback:", error);
    res.status(501).json({ message: "Error in adding feedback" });
  }
});

router.get("/feedback", async (req, res) => {
  try {
    const getFeedback = await addFeedback(req?.body);
    if (getFeedback && "noOfRecord" in getFeedback) res.status(201).json({ getFeedback });
    else res.status(404).json({ message: getFeedback.message || "Error" });
  } catch (error) {
    console.error("Error in getting feedback:", error);
    res.status(501).json({ message: "Error in getting feedback" });
  }
});

// ───────────────────────────────────────────
// ONBOARDING / JOB APIS
// ───────────────────────────────────────────
router.post("/jobs", authMiddleware, async (req, res) => {
  try {
    if (!req.body._id) { res.status(401).json({ message: "Unauthorized" }); return; }
    const createJobResult = await createJob(req.body, req.body._id);
    if (createJobResult.message === "Job created successfully") res.status(201).json({ createJobResult });
    else res.status(400).json({ message: createJobResult.message });
  } catch (error) {
    console.error("Error in creating job:", error);
    res.status(501).json({ message: "Error in creating job" });
  }
});

router.put("/jobs/:id", authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.body._id;
    if (!id) { res.status(400).json({ success: false, message: "Job ID is required" }); return; }
    const updateResult = await updateJob(id, req.body, userId);
    if (updateResult.message === "Job updated successfully") {
      res.status(200).json({ success: true, message: updateResult.message, data: updateResult.data, jobId: updateResult.jobId });
    } else {
      const statusMap: Record<string, number> = {
        "Some fields are missing": 400, "Invalid job ID": 400,
        "Job not found": 404, "Unauthorized to update this job": 403,
        "Error while updating job": 500,
      };
      res.status(statusMap[updateResult.message] || 500).json({ success: false, message: updateResult.message });
    }
  } catch (error) {
    console.error("Error in updating job:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
});

router.post("/jobs/get-all-jobs", async (req, res) => {
  try {
    const getJobsResult = await getAllActiveJobs(req.body);
    if (getJobsResult && "jobs" in getJobsResult) res.status(200).json(getJobsResult);
    else res.status(204).json({ message: getJobsResult.message || "No jobs found" });
  } catch (error) {
    console.error("Error in getting jobs:", error);
    res.status(501).json({ message: "Error in getting jobs" });
  }
});

router.get("/jobs/:id", async (req, res) => {
  try {
    const { id } = req.params;
    if (!id) { res.status(400).json({ success: false, message: "Job ID is required" }); return; }
    const getJobResult = await getJobById(id);
    if (getJobResult.message === "Job found successfully") {
      res.status(200).json({ success: true, message: getJobResult.message, data: getJobResult.data });
    } else {
      const statusMap: Record<string, number> = { "Invalid job ID": 400, "Job not found": 404, "Error while fetching job": 500 };
      res.status(statusMap[getJobResult.message] || 500).json({ success: false, message: getJobResult.message });
    }
  } catch (error) {
    console.error("Error in getting job:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
});

router.post("/jobs/:jobId/apply", upload.single("resume"), async (req, res) => {
  try {
    if (!req.file) { res.status(400).json({ message: "Resume file is required" }); return; }
    const applicationData = JSON.parse(req.body.applicationData);
    const applyJobResult = await applyForJob(req.params.jobId, applicationData, req.file);
    if (applyJobResult.message === "Application submitted successfully") res.status(201).json({ applyJobResult });
    else if (applyJobResult.message === "Already applied") res.status(400).json({ message: "You have already applied for this position" });
    else res.status(400).json({ message: applyJobResult.message });
  } catch (error) {
    console.error("Error in applying for job:", error);
    res.status(501).json({ message: "Error in applying for job" });
  }
});

router.get("/applications", authMiddleware, async (req, res) => {
  try {
    const getApplicationsResult = await getAllApplications(req.query);
    if (getApplicationsResult && "applications" in getApplicationsResult) res.status(200).json({ getApplicationsResult });
    else res.status(404).json({ message: getApplicationsResult.message || "No applications found" });
  } catch (error) {
    console.error("Error in getting applications:", error);
    res.status(501).json({ message: "Error in getting applications" });
  }
});

router.post("/applications/:applicationId/ats-analysis", authMiddleware, async (req, res) => {
  try {
    const atsAnalysisResult = await performATSAnalysis(req.params.applicationId, req.body);
    if (atsAnalysisResult.message === "ATS analysis completed") res.status(200).json({ atsAnalysisResult });
    else res.status(404).json({ message: atsAnalysisResult.message });
  } catch (error) {
    console.error("Error in ATS analysis:", error);
    res.status(501).json({ message: "Error in ATS analysis" });
  }
});

router.post("/applications/:applicationId/schedule-interview", authMiddleware, async (req, res) => {
  try {
    const scheduleInterviewResult = await scheduleInterview(req.params.applicationId, req.body);
    if (scheduleInterviewResult.message === "Interview scheduled successfully") res.status(200).json({ scheduleInterviewResult });
    else res.status(400).json({ message: scheduleInterviewResult.message });
  } catch (error) {
    console.error("Error in scheduling interview:", error);
    res.status(501).json({ message: "Error in scheduling interview" });
  }
});

router.post("/applications/:applicationId/start-onboarding", authMiddleware, async (req, res) => {
  try {
    if (!req.body.user) { res.status(401).json({ message: "Unauthorized" }); return; }
    const onboardingResult = await startOnboardingProcess(req.params.applicationId, req.body, req.body.user._id);
    if (onboardingResult.message === "Onboarding started successfully") res.status(200).json({ onboardingResult });
    else if (onboardingResult.message === "Employee already exists") res.status(409).json({ message: "Employee already exists for this application" });
    else res.status(404).json({ message: onboardingResult.message });
  } catch (error) {
    console.error("Error in starting onboarding:", error);
    res.status(501).json({ message: "Error in starting onboarding" });
  }
});

// ───────────────────────────────────────────
// ANALYTICS / INLINE REPORTS
// ───────────────────────────────────────────
router.post("/tasks/today-stats", async (req, res) => {
  try {
    const today = new Date().toISOString().split("T")[0];
    const [totalCompleted, totalInProgress, totalPending, totalScheduled] = await Promise.all([
      Task.countDocuments({ draftingStatus: "Completed", assignedDate: { $gte: new Date(today) } }),
      Task.countDocuments({ draftingStatus: "In Progress", assignedDate: { $gte: new Date(today) } }),
      Task.countDocuments({ draftingStatus: "Pending", assignedDate: { $gte: new Date(today) } }),
      Task.countDocuments({ assignedDate: { $gte: new Date(today) } }),
    ]);
    res.json({ totalCompleted, totalInProgress, totalPending, totalScheduled });
  } catch (error) { res.status(500).json({ error: "Server error" }); }
});

router.post("/tasks/status-summary", async (req, res) => {
  try {
    const statusSummary = await Task.aggregate([
      { $group: { _id: "$draftingStatus", count: { $sum: 1 } } },
      { $project: { status: "$_id", count: 1, _id: 0 } },
    ]);
    res.json({ report: statusSummary });
  } catch (error) { res.status(500).json({ error: "Server error" }); }
});

router.post("/errors/weekly-trends", async (req, res) => {
  try {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    const firstDayOfMonth = new Date(currentYear, currentMonth, 1, 0, 0, 0, 0);
    const lastDayOfMonth = new Date(currentYear, currentMonth + 1, 0, 23, 59, 59, 999);
    const endDate = now < lastDayOfMonth ? now : lastDayOfMonth;

    const errorTrends = await Task.aggregate([
      { $match: { createdAt: { $gte: firstDayOfMonth, $lte: endDate }, totalErrorCount: { $gt: 0 } } },
      { $addFields: { taskMonth: { $month: "$createdAt" }, taskYear: { $year: "$createdAt" }, weekOfMonth: { $add: [{ $floor: { $divide: [{ $subtract: [{ $dayOfMonth: "$createdAt" }, 1] }, 7] } }, 1] } } },
      { $match: { taskMonth: currentMonth + 1, taskYear: currentYear } },
      { $group: { _id: "$weekOfMonth", errors: { $sum: "$totalErrorCount" }, taskCount: { $sum: 1 } } },
      { $sort: { _id: 1 } },
      { $project: { week: { $concat: ["Week ", { $toString: "$_id" }, " - Sep"] }, errors: 1, taskCount: 1, weekNumber: "$_id", _id: 0 } },
    ]);

    const currentDay = now.getDate();
    const currentWeekOfMonth = Math.ceil(currentDay / 7);
    const completeWeeks = [];
    for (let week = 1; week <= currentWeekOfMonth; week++) {
      const existingWeek = errorTrends.find((item) => item.weekNumber === week);
      if (existingWeek) completeWeeks.push(existingWeek);
      else completeWeeks.push({ week: `Week ${week} - Sep`, errors: 0, taskCount: 0, weekNumber: week });
    }

    res.json({ report: completeWeeks, month: now.toLocaleDateString("en-US", { month: "long", year: "numeric" }), currentWeek: currentWeekOfMonth, totalWeeks: currentWeekOfMonth });
  } catch (error) {
    console.error("Error fetching weekly error trends:", error);
    res.status(500).json({ error: "Server error" });
  }
});

router.post("/clients/task-stats", async (req, res) => {
  try {
    const clientTaskStats = await Task.aggregate([
      { $group: { _id: { clientName: "$project.clientName", clientDepartment: "$project.clientDepartment" }, activeTasks: { $sum: { $cond: [{ $eq: ["$draftingStatus", "In Progress"] }, 1, 0] } }, completedTasks: { $sum: { $cond: [{ $eq: ["$draftingStatus", "Completed"] }, 1, 0] } }, totalTasks: { $sum: 1 }, avgDraftingHours: { $avg: "$draftingHours" }, avgQcHours: { $avg: "$qcHours" }, totalErrors: { $sum: "$totalErrorCount" } } },
      { $project: { client: "$_id.clientName", department: "$_id.clientDepartment", activeTasks: 1, completedTasks: 1, totalTasks: 1, avgDraftingHours: { $round: ["$avgDraftingHours", 2] }, avgQcHours: { $round: ["$avgQcHours", 2] }, totalErrors: 1, _id: 0 } },
      { $sort: { totalTasks: -1 } },
      { $limit: 10 },
    ]);
    res.json({ report: clientTaskStats });
  } catch (error) {
    console.error("Error fetching client task stats:", error);
    res.status(500).json({ error: "Server error" });
  }
});

router.post("/tasks/weekly-progress", async (req, res) => {
  try {
    const oneWeekAgo = new Date();
    oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
    const weeklyProgress = await Task.aggregate([
      { $match: { assignedDate: { $gte: oneWeekAgo } } },
      { $group: { _id: { $dayOfWeek: "$assignedDate" }, assigned: { $sum: 1 }, completed: { $sum: { $cond: [{ $eq: ["$draftingStatus", "Completed"] }, 1, 0] } } } },
      { $project: { week: { $switch: { branches: [{ case: { $eq: ["$_id", 1] }, then: "Sun" }, { case: { $eq: ["$_id", 2] }, then: "Mon" }, { case: { $eq: ["$_id", 3] }, then: "Tue" }, { case: { $eq: ["$_id", 4] }, then: "Wed" }, { case: { $eq: ["$_id", 5] }, then: "Thu" }, { case: { $eq: ["$_id", 6] }, then: "Fri" }, { case: { $eq: ["$_id", 7] }, then: "Sat" }], default: "Unknown" } }, assigned: 1, completed: 1, _id: 0 } },
      { $sort: { _id: 1 } },
    ]);
    res.json({ report: weeklyProgress });
  } catch (error) { res.status(500).json({ error: "Server error" }); }
});

// ───────────────────────────────────────────
// TEST / MISC
// ───────────────────────────────────────────
router.get("/test", async (req, res) => {
  try {
    const { id } = req.body;
    if (!id) { res.status(403).json({ message: "Your Are Not Allowed in the developement" }); return; }
    const mailSendStatus = await sendOnBoardEmail("it@stepron.com", "Abhijeet Gosavi", null);
    if (mailSendStatus === "Error sending email") res.status(404).json({ message: "Error sending email" });
    else res.status(200).json({ message: "On-board Email sent successfully" });
  } catch (error) {
    console.error("Error in sending onboarding mail:", error);
    res.status(501).json({ message: "Internal server error" });
  }
});

// TypeScript augmentation for Express
declare global {
  namespace Express {
    interface Request {
      user?: {
        _id: string;
        firstName: string;
        lastName: string;
        email: string;
        userRole: string;
      };
      file?: Express.Multer.File;
    }
  }
}

export default router;

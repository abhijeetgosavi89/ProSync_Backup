const bcrypt = require('bcrypt');
const OpenAI = require('openai');
import Job from '../models/CompleteOnBoardingModel/job.model';
import JobApplication from '../models/CompleteOnBoardingModel/job.application';
import Interview from '../models/CompleteOnBoardingModel/interview.model';
import Employee from '../models/employeeModel/employee.model';
import {
  sendApplicationConfirmationEmail,
  sendInterviewInvitationEmail,
  sendOnboardingEmail,
  generateMeetingLink,
  extractTextFromPDF
} from '../services/emailService'; // Adjust path as needed

// Initialize OpenAI
// Initialize OpenAI
let openai: any;
try {
  // Check if key is present and not the default placeholder
  if (process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY !== 'your-openai-api-key') {
    openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    console.log("✅ OpenAI initialized successfully");
  } else {
    console.warn("⚠️ OpenAI API Key missing or invalid. AI features will be disabled.");
  }
} catch (error) {
  console.error("❌ Failed to initialize OpenAI:", error);
}

// Type definitions
interface QueryParams {
  page?: string;
  limit?: string;
  department?: string;
  location?: string;
  jobType?: string;
  status?: string;
  jobId?: string;
}

interface ApplicantInfo {
  firstName: string;
  lastName: string;
  middleName?: string;
  email: string;
  phone: string;
  gender?: string;
}

interface ApplicationBody {
  applicantInfo: ApplicantInfo;
  coverLetter?: string;
}

interface JobBody {
  experience: string;
  skills: string[];
  title: string;
  department: string;
  location: string;
  jobType: string;
  description: string;
  requirements?: string[];
  responsibilities?: string[];
  applicationDeadline: string;
  salary?: {
    min?: number;
    max?: number;
  };
}

interface InterviewBody {
  scheduledAt: string;
  type: string;
  interviewer: any;
}

interface OnboardingBody {
  department?: string;
  designation?: string;
  salary?: number;
}

interface ATSBody {
  jobDescription?: string;
}

interface FilterObject {
  isActive?: boolean;
  applicationDeadline?: { $gte: Date };
  department?: string;
  location?: string;
  jobType?: string;
  status?: string;
  jobId?: string;
}

// Create Job Service
export const createJob = async (body: JobBody, userId: string) => {
  try {

    const { title, department, location, jobType, description, skills, requirements, applicationDeadline, salary, responsibilities, experience } = body;

    if (!title || !department || !location || !jobType || !description || !skills || !applicationDeadline || !responsibilities || !experience) {
      return { message: 'Some fields are missing' };
    }

    const createdAt = new Date();

    const saveJob = new Job({
      experience,
      title,
      department,
      location,
      jobType,
      description,
      requirements: requirements || [],
      responsibilities,
      applicationDeadline,
      salary,
      postedBy: userId,
      isActive: true,
      createdAt
    });


    const saveRes = await saveJob.save();


    if (!saveRes) {
      return { message: 'Error while creating job' };
    } else {
      return {
        message: 'Job created successfully',
        data: saveJob,
        jobId: saveJob._id
      };
    }
  } catch (error) {
    console.log('Error while creating job', error);
    return { message: 'Error while creating job' };
  }
};

// Update Job Service
export const updateJob = async (jobId: string, body: JobBody, userId: string) => {
  try {
    const { title, department, location, jobType, description, skills, requirements, applicationDeadline, salary, responsibilities, experience } = body;

    // Validate required fields
    if (!title || !department || !location || !jobType || !description || !skills || !applicationDeadline || !responsibilities || !experience) {
      return { message: 'Some fields are missing' };
    }

    // Validate jobId
    if (!jobId || jobId.length !== 24) {
      return { message: 'Invalid job ID' };
    }

    // Check if job exists
    const existingJob = await Job.findById(jobId);
    if (!existingJob) {
      return { message: 'Job not found' };
    }

    // Check if user has permission to update (optional - if you want only the creator to update)
    // if (existingJob.postedBy.toString() !== userId) {
    //   return { message: 'Unauthorized to update this job' };
    // }

    const updatedAt = new Date();

    // Prepare update object
    const updateData = {
      title,
      department,
      location,
      jobType,
      description,
      skills,
      requirements: requirements || [],
      responsibilities,
      experience,
      applicationDeadline,
      salary,
      updatedAt
    };

    // Update the job
    const updatedJob = await Job.findByIdAndUpdate(
      jobId,
      updateData,
      { new: true, runValidators: true }
    );

    if (!updatedJob) {
      return { message: 'Error while updating job' };
    }

    return {
      message: 'Job updated successfully',
      data: updatedJob,
      jobId: updatedJob._id
    };

  } catch (error) {
    console.log('Error while updating job:', error);
    return { message: 'Error while updating job' };
  }
};

// Get All Active Jobs Service
export const getAllActiveJobs = async (queryParams: QueryParams) => {
  try {
    const { page = '1', limit = '10', department, location, jobType } = queryParams;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    let filter: FilterObject = {
      isActive: true,
      applicationDeadline: { $gte: new Date() }
    };

    if (department) filter.department = department;
    if (location) filter.location = location;
    if (jobType) filter.jobType = jobType;

    const jobs = await Job.find(filter)
      .populate('postedBy', 'firstName lastName')
      .skip(skip)
      .limit(parseInt(limit))
      .sort({ createdAt: -1 });

    if (!jobs || jobs.length === 0) {
      return { message: 'No jobs found' };
    }

    const totalJobs = await Job.countDocuments(filter);

    return {
      message: 'Jobs fetched successfully',
      jobs,
      pagination: {
        currentPage: parseInt(page),
        totalPages: Math.ceil(totalJobs / parseInt(limit)),
        totalItems: totalJobs,
        itemsPerPage: parseInt(limit)
      },
      noOfRecord: jobs.length
    };
  } catch (error) {
    console.log('Error while fetching jobs');
    return { message: 'Error while fetching jobs' };
  }
};

// Get Job by ID Service (helper function)
export const getJobById = async (jobId: string) => {
  try {
    if (!jobId || jobId.length !== 24) {
      return { message: 'Invalid job ID' };
    }

    const job = await Job.findById(jobId)
      .populate('postedBy', 'firstName lastName email')
      .lean();

    if (!job) {
      return { message: 'Job not found' };
    }

    return {
      message: 'Job found successfully',
      data: job
    };

  } catch (error) {
    console.log('Error while fetching job:', error);
    return { message: 'Error while fetching job' };
  }
};

// Apply for Job Service
export const applyForJob = async (jobId: string, body: ApplicationBody, resumeFile: Express.Multer.File) => {
  try {
    const { applicantInfo, coverLetter } = body;

    if (!applicantInfo || !applicantInfo.firstName || !applicantInfo.lastName || !applicantInfo.email || !applicantInfo.phone) {
      return { message: 'Some fields are missing' };
    }

    if (!resumeFile) {
      return { message: 'Resume file is required' };
    }

    // Check if job exists
    const job = await Job.findOne({ _id: jobId, isActive: true });
    if (!job) {
      return { message: 'Job not found' };
    }

    // Check if already applied
    const existingApplication = await JobApplication.findOne({
      jobId,
      'applicantInfo.email': applicantInfo.email
    });

    if (existingApplication) {
      return { message: 'Already applied' };
    }

    const appliedAt = new Date();

    const saveApplication = new JobApplication({
      jobId,
      applicantInfo: {
        firstName: applicantInfo.firstName,
        lastName: applicantInfo.lastName,
        middleName: applicantInfo.middleName || '',
        email: applicantInfo.email,
        phone: applicantInfo.phone,
        gender: applicantInfo.gender || ''
      },
      resume: {
        filename: resumeFile.filename,
        fileUrl: resumeFile.path
      },
      coverLetter: coverLetter || '',
      status: 'submitted',
      appliedAt
    });

    await saveApplication.save();

    if (!saveApplication) {
      return { message: 'Error while submitting application' };
    } else {
      // Send confirmation email
      await sendApplicationConfirmationEmail(applicantInfo.email, jobId);

      return {
        message: 'Application submitted successfully',
        data: saveApplication,
        applicationId: saveApplication._id
      };
    }
  } catch (error) {
    console.log('Error while submitting application');
    return { message: 'Error while submitting application' };
  }
};

// Get All Applications Service
export const getAllApplications = async (queryParams: QueryParams) => {
  try {
    const { page = '1', limit = '10', status, jobId } = queryParams;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    let filter: FilterObject = {};
    if (status) filter.status = status;
    if (jobId) filter.jobId = jobId;

    const applications = await JobApplication.find(filter)
      .populate('jobId', 'title department')
      .skip(skip)
      .limit(parseInt(limit))
      .sort({ appliedAt: -1 });

    if (!applications || applications.length === 0) {
      return { message: 'No applications found' };
    }

    const totalApplications = await JobApplication.countDocuments(filter);

    return {
      message: 'Applications fetched successfully',
      applications,
      pagination: {
        currentPage: parseInt(page),
        totalPages: Math.ceil(totalApplications / parseInt(limit)),
        totalItems: totalApplications,
        itemsPerPage: parseInt(limit)
      },
      noOfRecord: applications.length
    };
  } catch (error) {
    console.log('Error while fetching applications');
    return { message: 'Error while fetching applications' };
  }
};

// ATS Analysis Service
export const performATSAnalysis = async (applicationId: string, body: ATSBody) => {
  try {
    const { jobDescription } = body;

    const application = await JobApplication.findById(applicationId).populate({
      path: 'jobId',
      select: 'description'
    });
    if (!application) {
      return { message: 'Application not found' };
    }

    // Extract text from resume
    let resumeText: string;
    if (!application.resume || !application.resume.fileUrl) {
      return { message: 'Resume file not found for this application' };
    }
    try {
      resumeText = await extractTextFromPDF(application.resume.fileUrl);
    } catch (error) {
      return { message: 'Resume processing failed' };
    }

    // Use AI to analyze resume
    const jobDescriptionText = jobDescription || (application.jobId as any).description;
    const analysis = await analyzeResumeWithAI(resumeText, jobDescriptionText);

    const updatedAt = new Date();

    // Update application with ATS analysis
    application.atsAnalysis = analysis;
    application.atsScore = analysis.overallMatch;
    application.status = analysis.overallMatch >= 70 ? 'ats-passed' : 'ats-failed';
    application.updatedAt = updatedAt;

    await application.save();

    if (!application) {
      return { message: 'Error while updating ATS analysis' };
    } else {
      return {
        message: 'ATS analysis completed',
        data: {
          applicationId,
          atsScore: analysis.overallMatch,
          analysis,
          status: application.status
        }
      };
    }
  } catch (error) {
    console.log('Error in ATS analysis');
    return { message: 'Error in ATS analysis' };
  }
};

// Schedule Interview Service
export const scheduleInterview = async (applicationId: string, body: InterviewBody) => {
  try {
    const { scheduledAt, type, interviewer } = body;

    if (!scheduledAt || !type || !interviewer) {
      return { message: 'Some fields are missing' };
    }

    const application = await JobApplication.findById(applicationId);
    if (!application) {
      return { message: 'Application not found' };
    }

    // Generate meeting link for video interviews
    let meetingLink = '';
    if (type === 'video') {
      meetingLink = await generateMeetingLink();
    }

    const createdAt = new Date();

    // Create interview record
    const saveInterview = new Interview({
      applicationId,
      jobId: application.jobId,
      applicantEmail: application?.applicantInfo?.email,
      scheduledAt: new Date(scheduledAt),
      type,
      meetingLink,
      interviewer,
      status: 'scheduled',
      createdAt
    });

    await saveInterview.save();

    if (!saveInterview) {
      return { message: 'Error while scheduling interview' };
    } else {
      // Update application
      const updatedAt = new Date();
      application.status = 'interview-scheduled';
      application.interviewDetails = {
        scheduledAt: new Date(scheduledAt),
        interviewType: type as "phone" | "video" | "in-person" | null | undefined,
        meetingLink,
        interviewer,
        result: 'pending'
      };
      application.updatedAt = updatedAt;

      await application.save();

      // Send interview invitation email
      await sendInterviewInvitationEmail(
        application?.applicantInfo?.email || '',
        application?.applicantInfo?.firstName || '',
        scheduledAt,
        meetingLink
      );

      return {
        message: 'Interview scheduled successfully',
        data: saveInterview,
        interviewId: saveInterview._id
      };
    }
  } catch (error) {
    console.log('Error while scheduling interview');
    return { message: 'Error while scheduling interview' };
  }
};

// Start Onboarding Process Service
export const startOnboardingProcess = async (applicationId: string, body: OnboardingBody, userId: string) => {
  try {
    const { department, designation, salary } = body;

    const application = await JobApplication.findById(applicationId).populate('jobId');
    if (!application) {
      return { message: 'Application not found' };
    }

    // Check if employee already exists
    const existingEmployee = await Employee.findOne({ email: application?.applicantInfo?.email });
    if (existingEmployee) {
      return { message: 'Employee already exists' };
    }

    const createdAt = new Date();
    const hashedPassword = await bcrypt.hash('TempPassword123!', 10);

    // Generate employee data
    const saveEmployee = new Employee({
      firstName: application?.applicantInfo?.firstName,
      middleName: application?.applicantInfo?.middleName || '',
      lastName: application?.applicantInfo?.lastName,
      email: application?.applicantInfo?.email,
      password: hashedPassword,
      department: department,
      designation: designation,
      gender: application?.applicantInfo?.gender,
      userRole: 'employee',
      dateOfJoining: createdAt,
      dateOfConfirmation: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
      color: generateRandomColor(),
      initials: `${application?.applicantInfo?.firstName[0]}${application?.applicantInfo?.lastName[0]}`.toUpperCase(),
      createdBy: userId,
      salary: salary || null,
      createdAt
    });

    await saveEmployee.save();

    if (!saveEmployee) {
      return { message: 'Error while creating employee' };
    } else {
      // Update application status
      const updatedAt = new Date();
      application.status = 'onboarded';
      application.onboardingStatus = {
        isStarted: true,
        completedSteps: ['employee-created'],
        employeeId: saveEmployee._id
      };
      application.updatedAt = updatedAt;

      await application.save();

      // Send onboarding email
      await sendOnboardingEmail(
        saveEmployee.email,
        saveEmployee.firstName,
        'TempPassword123!'
      );

      return {
        message: 'Onboarding started successfully',
        data: {
          employeeId: saveEmployee._id,
          applicationId: application._id,
          loginEmail: saveEmployee.email
        }
      };
    }
  } catch (error) {
    console.log('Error while starting onboarding');
    return { message: 'Error while starting onboarding' };
  }
};

// Helper Functions
const generateRandomColor = (): string => {
  const colors = ['#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FECA57', '#FF9FF3', '#54A0FF', '#5F27CD'];
  return colors[Math.floor(Math.random() * colors.length)];
};

const analyzeResumeWithAI = async (resumeText: string, jobDescription: string) => {
  try {
    const prompt = `
      Analyze this resume against the job description and provide:
      1. Matched skills (array)
      2. Missing skills (array) 
      3. Overall match percentage (0-100)
      4. Suggestions for improvement (array)
      
      Resume: ${resumeText}
      Job Description: ${jobDescription}
      
      
      Return in JSON format only.
    `;

    if (!openai) {
      console.warn('OpenAI not initialized, skipping analysis');
      return {
        matchedSkills: [],
        missingSkills: [],
        overallMatch: 0,
        suggestions: ['AI Service Not Configured - Please set valid OPENAI_API_KEY']
      };
    }

    const response = await openai.chat.completions.create({
      model: "gpt-3.5-turbo",
      messages: [{ role: "user", content: prompt }],
      temperature: 0.3,
    });

    return JSON.parse(response.choices[0].message.content || '{}');
  } catch (error) {
    console.log('Error in AI analysis');
    return {
      matchedSkills: [],
      missingSkills: [],
      overallMatch: 0,
      suggestions: ['Unable to analyze resume at this time']
    };
  }
};

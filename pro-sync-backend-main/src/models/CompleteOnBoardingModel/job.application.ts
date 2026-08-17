import mongoose from 'mongoose';

const jobApplicationSchema = new mongoose.Schema({
  jobId: { type: mongoose.Schema.ObjectId, ref: 'Job', required: true },
  applicantInfo: {
    firstName: { type: String, required: true },
    middleName: { type: String, required: false },
    lastName: { type: String, required: true },
    email: { type: String, required: true },
    phone: { type: String, required: true },
    gender: { type: String, enum: ['male', 'female', 'other'], required: true },
    dateOfBirth: { type: Date, required: true },
    address: {
      street: { type: String, required: true },
      city: { type: String, required: true },
      state: { type: String, required: true },
      zipCode: { type: String, required: true },
      country: { type: String, required: true }
    },
    linkedinUrl: { type: String },
    portfolioUrl: { type: String },
    currentSalary: { type: Number },
    expectedSalary: { type: Number },
    noticePeriod: { type: String }, // e.g., "30 days", "immediate"
    experience: { type: Number, required: true }, // years of experience
  },
  resume: {
    filename: { type: String, required: true },
    fileUrl: { type: String, required: true },
    uploadedAt: { type: Date, default: Date.now }
  },
  coverLetter: { type: String },
  status: { 
    type: String, 
    enum: ['applied', 'screening', 'ats-passed', 'ats-failed', 'interview-scheduled', 'interviewed', 'selected', 'rejected', 'onboarded'], 
    default: 'applied' 
  },
  atsScore: { type: Number, default: 0 }, // 0-100 score
  atsAnalysis: {
    matchedSkills: [{ type: String }],
    missingSkills: [{ type: String }],
    overallMatch: { type: Number, default: 0 }, // percentage
    suggestions: [{ type: String }]
  },
  interviewDetails: {
    scheduledAt: { type: Date },
    interviewType: { type: String, enum: ['video', 'phone', 'in-person'] },
    meetingLink: { type: String },
    interviewer: { type: mongoose.Schema.ObjectId, ref: 'employees' },
    notes: { type: String },
    result: { type: String, enum: ['pending', 'passed', 'failed'] }
  },
  onboardingStatus: {
    isStarted: { type: Boolean, default: false },
    completedSteps: [{ type: String }],
    employeeId: { type: mongoose.Schema.ObjectId, ref: 'employees' }
  },
  appliedAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

const JobApplication = mongoose.model('JobApplication', jobApplicationSchema);
export default JobApplication;

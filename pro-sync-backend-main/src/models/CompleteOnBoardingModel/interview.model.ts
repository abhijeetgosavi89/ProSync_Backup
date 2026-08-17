import mongoose from 'mongoose';

const interviewSchema = new mongoose.Schema({
  applicationId: { type: mongoose.Schema.ObjectId, ref: 'JobApplication', required: true },
  jobId: { type: mongoose.Schema.ObjectId, ref: 'Job', required: true },
  applicantEmail: { type: String, required: true },
  scheduledAt: { type: Date, required: true },
  duration: { type: Number, default: 60 }, // minutes
  type: { type: String, enum: ['video', 'phone', 'in-person'], required: true },
  meetingLink: { type: String },
  interviewer: { type: mongoose.Schema.ObjectId, ref: 'employees', required: true },
  status: { type: String, enum: ['scheduled', 'completed', 'cancelled', 'no-show'], default: 'scheduled' },
  feedback: {
    rating: { type: Number, min: 1, max: 5 },
    comments: { type: String },
    recommendation: { type: String, enum: ['hire', 'reject', 'maybe'] }
  },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

const Interview = mongoose.model('Interview', interviewSchema);
export default Interview;

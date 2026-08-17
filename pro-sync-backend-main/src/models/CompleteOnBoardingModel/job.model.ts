import mongoose from 'mongoose';

const jobSchema = new mongoose.Schema({
  title: { type: String, required: true },
  department: { type: String, required: true },
  location: { type: String, required: true },
  jobType: { type: String, enum: ['full-time', 'part-time', 'contract', 'internship'], required: true },
  experience: { type: String, required: true }, // e.g., "2-4 years"
  salary: {
    min: { type: Number, required: false },
    max: { type: Number, required: false },
    currency: { type: String, default: 'USD' }
  },
  description: { type: String, required: true },
  requirements: [{ type: String, required: true }],
  responsibilities: [{ type: String, required: true }],
  skills: [{ type: String, required: true }],
  benefits: [{ type: String }],
  isActive: { type: Boolean, default: true },
  applicationDeadline: { type: Date, required: true },
  postedBy: { type: mongoose.Schema.ObjectId, ref: 'employees', required: true },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

const Job = mongoose.model('Job', jobSchema);
export default Job;

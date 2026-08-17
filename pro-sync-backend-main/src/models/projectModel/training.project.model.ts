import mongoose from 'mongoose';

const trainingProjectSchema = new mongoose.Schema({
  clientName: { type: String, required: true },
  clientId: { type: mongoose.Schema.ObjectId, required: true, ref: "clients" },
  projectName: { type: String, required: true },
  createdBy: { type: mongoose.Schema.ObjectId, required: true, ref: "employees" }, // ✅ Added
  updatedBy: { type: mongoose.Schema.ObjectId, required: true, ref: "employees" }, // ✅ Added
  isDeleted: { type: Boolean, default: false }, // ✅ Added for soft delete
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

const TrainingProject = mongoose.model('TrainingProject', trainingProjectSchema);

export default TrainingProject;

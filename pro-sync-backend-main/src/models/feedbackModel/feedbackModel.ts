import mongoose from "mongoose";

const feedbackSchema = new mongoose.Schema({
    name: { type: String, required: true },
    rating: { type: Number, required: true },
    description: { type: String, required: true, unique:true,},
    createdAt:{ type:Date, required:true },
});

const FeedbackModel = mongoose.model("feedback",feedbackSchema);

export default FeedbackModel;
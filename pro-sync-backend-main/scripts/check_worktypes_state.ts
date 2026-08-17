
import mongoose from "mongoose";
import dotenv from "dotenv";
import WorkType from "../src/models/workTypeModel/workType.model";

dotenv.config();

const checkWorkTypes = async () => {
    try {
        await mongoose.connect(process.env.MONGODB_URI || "mongodb://localhost:27017/prosync"); // Fallback if env missing
        console.log("Connected to MongoDB");

        const count = await WorkType.countDocuments();
        console.log(`Current WorkType count: ${count}`);

        if (count > 0) {
            const types = await WorkType.find({});
            console.log("Existing types:", JSON.stringify(types, null, 2));
        } else {
            console.log("No WorkTypes found.");
        }

        process.exit(0);
    } catch (error) {
        console.error("Error:", error);
        process.exit(1);
    }
};

checkWorkTypes();

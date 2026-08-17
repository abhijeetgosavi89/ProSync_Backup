
import mongoose from 'mongoose';
import Project from './src/models/projectModel/project.model.js';
import dotenv from 'dotenv';

dotenv.config();

async function check() {
    try {
        // Hardcoding URI based on typical local setup if env is missing, or use process.env
        await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/prosync');
        console.log("Connected to DB");

        const clients = await Project.distinct('clientName');
        console.log('Unique Client Names:', clients);

        const departments = await Project.distinct('clientDepartment');
        console.log('Unique Departments:', departments);

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.disconnect();
        process.exit();
    }
}

check();

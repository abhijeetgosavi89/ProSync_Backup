
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { processInbox } from './src/services/emailIntegrationService';
import { EmailLog } from './src/models/emailLogModel/EmailLog.model';

dotenv.config();

const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/pro-sync";

async function checkEmails() {
    try {
        console.log("Connecting to DB...");
        await mongoose.connect(MONGO_URI);
        console.log("Connected. Running processInbox...");

        const result = await processInbox();
        console.log("Sync Result:", result);

        console.log("Fetching recent emails...");
        const recentLogs = await EmailLog.find().sort({ receivedAt: -1 }).limit(5);

        console.log("--- RECENT EMAILS ---");
        recentLogs.forEach(log => {
            console.log(`[${log.status}] ${log.subject} (from ${log.sender}) - Strategy: ${log.matchStrategy}`);
        });

    } catch (error) {
        console.error("Error:", error);
    } finally {
        await mongoose.disconnect();
    }
}

checkEmails();

const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const MONGO_URI = process.env.DB_URI_PROD || 'mongodb://localhost:27017/prosync';

async function run() {
    try {
        await mongoose.connect(MONGO_URI);
        const AuditLog = mongoose.model('auditlogs', new mongoose.Schema({}, { strict: false }));
        
        const taskId = '6a151fe8e1e21915560f5c51';
        console.log(`Fetching audit logs for task ID: ${taskId}`);
        
        const logs = await AuditLog.find({ entityId: new mongoose.Types.ObjectId(taskId) }).sort({ createdAt: 1 }).lean();
        
        console.log(`Found ${logs.length} audit logs.`);
        logs.forEach((log, index) => {
            console.log(`\n--- Log #${index + 1} | Action: ${log.action} | Date: ${log.createdAt?.toISOString()} ---`);
            console.log("Description:", log.actionDescription);
            console.log("Changes:", JSON.stringify(log.changes, null, 2));
            console.log("Metadata:", JSON.stringify(log.metadata, null, 2));
        });
        
    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.disconnect();
    }
}
run();

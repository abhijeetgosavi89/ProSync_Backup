const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

const MONGO_URI = process.env.DB_URI_PROD || 'mongodb://localhost:27017/prosync';

async function run() {
    try {
        await mongoose.connect(MONGO_URI);
        const Task = mongoose.model('tasks', new mongoose.Schema({}, { strict: false }));
        
        const clients = ['General', 'TED', 'SHA', 'TSA'];
        
        for (const cl of clients) {
            console.log(`\n=== Client: ${cl} ===`);
            const tasks = await Task.find({ 'project.clientName': cl }).lean();
            const uniq = {};
            tasks.forEach(t => {
                const pName = t.project?.projectName;
                const pNum = t.project?.projectNumber;
                const pType = t.project?.projectType;
                const sType = t.scheduleType;
                uniq[`${pName} (${pNum}) | Type: ${pType} | SchType: ${sType}`] = true;
            });
            Object.keys(uniq).forEach(k => console.log(`- ${k}`));
        }

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.disconnect();
    }
}
run();

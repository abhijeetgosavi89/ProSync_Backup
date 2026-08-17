const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

const MONGO_URI = process.env.DB_URI_PROD || 'mongodb://localhost:27017/prosync';

async function run() {
    try {
        await mongoose.connect(MONGO_URI);
        const Employee = mongoose.model('employees', new mongoose.Schema({}, { strict: false }));
        const oneEmp = await Employee.findOne({}).lean();
        console.log("Keys of one employee document:", Object.keys(oneEmp));
        console.log("Values of one employee document:", JSON.stringify(oneEmp, null, 2));
    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.disconnect();
    }
}
run();

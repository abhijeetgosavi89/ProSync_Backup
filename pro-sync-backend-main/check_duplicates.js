// Check for duplicates
require('dotenv').config();
const mongoose = require('mongoose');

const PROD_URI = "mongodb+srv://ss9324558:L4batyg7JixBn1HM@prosync.gpv1j.mongodb.net/task-scheduler-prod?retryWrites=true&w=majority&appName=prosync";

async function checkDuplicates() {
    await mongoose.connect(PROD_URI);
    console.log('Connected to:', mongoose.connection.name);

    const employees = mongoose.connection.collection('employees');
    const targetEmail = 'ss9324558@gmail.com';

    const users = await employees.find({
        email: { $regex: new RegExp(`^${targetEmail}$`, 'i') }
    }).toArray();

    console.log(`Found ${users.length} users with email ${targetEmail}`);

    users.forEach((u, i) => {
        console.log(`\nUser ${i + 1}:`);
        console.log(`  _id: ${u._id}`);
        console.log(`  email: ${u.email}`);
        console.log(`  role: ${u.userRole}`);
        console.log(`  password starts: ${u.password?.substring(0, 15)}...`);
        // Print last chars to match "...kGEa"
        console.log(`  password ends: ...${u.password?.substring(u.password.length - 10)}`);
    });

    await mongoose.disconnect();
}

checkDuplicates().catch(e => console.error(e));

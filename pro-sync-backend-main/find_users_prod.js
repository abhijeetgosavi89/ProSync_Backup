// Find users in PROD database
require('dotenv').config();
const mongoose = require('mongoose');

const PROD_URI = "mongodb+srv://ss9324558:L4batyg7JixBn1HM@prosync.gpv1j.mongodb.net/task-scheduler-prod?retryWrites=true&w=majority&appName=prosync";

async function findUsers() {
    await mongoose.connect(PROD_URI);
    console.log('Connected to:', mongoose.connection.name);

    // Get all collections and their counts
    const collections = await mongoose.connection.db.listCollections().toArray();
    console.log('\nAll collections with document counts:');

    for (const coll of collections.sort((a, b) => a.name.localeCompare(b.name))) {
        const collection = mongoose.connection.collection(coll.name);
        const count = await collection.countDocuments();
        if (count > 0) {
            console.log(`  ${coll.name}: ${count}`);
        }
    }

    // Specifically check users collection
    console.log('\n--- USERS CHECK ---');
    const usersCollection = mongoose.connection.collection('users');
    const userCount = await usersCollection.countDocuments();
    console.log('users collection count:', userCount);

    if (userCount > 0) {
        const sample = await usersCollection.find({}).limit(5).toArray();
        console.log('Sample users:');
        sample.forEach(u => console.log(`  - ${u.email} (${u.firstName} ${u.lastName})`));
    }

    // Check employees collection too
    console.log('\n--- EMPLOYEES CHECK ---');
    const employeesCollection = mongoose.connection.collection('employees');
    const empCount = await employeesCollection.countDocuments();
    console.log('employees collection count:', empCount);

    if (empCount > 0) {
        const sample = await employeesCollection.find({}).limit(5).toArray();
        console.log('Sample employees:');
        sample.forEach(u => console.log(`  - ${u.email || u.empEmail} (${u.firstName || u.empName})`));
    }

    await mongoose.disconnect();
}

findUsers().catch(e => console.error(e));

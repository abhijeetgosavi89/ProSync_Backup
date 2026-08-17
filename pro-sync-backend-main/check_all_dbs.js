// Check all collections in both databases
require('dotenv').config();
const mongoose = require('mongoose');

const PROD_URI = "mongodb+srv://ss9324558:L4batyg7JixBn1HM@prosync.gpv1j.mongodb.net/task-scheduler-prod?retryWrites=true&w=majority&appName=prosync";
const DEV_URI = "mongodb+srv://prosynctool_db_user:Fj7BIyAdudyR6A1O@prosync.lki73n4.mongodb.net/prosync?appName=ProSync";

async function checkDbCollections(name, uri) {
    console.log('\n' + '='.repeat(60));
    console.log('Database:', name);
    console.log('='.repeat(60));

    try {
        await mongoose.connect(uri);
        console.log('Connected to:', mongoose.connection.name);

        const collections = await mongoose.connection.db.listCollections().toArray();
        console.log('\nCollections found:', collections.length);

        for (const coll of collections) {
            const collection = mongoose.connection.collection(coll.name);
            const count = await collection.countDocuments();
            console.log(`  - ${coll.name}: ${count} documents`);

            // If collection might contain users, sample it
            if (coll.name.toLowerCase().includes('user') || count > 0 && count < 100) {
                const sample = await collection.findOne();
                if (sample && sample.email) {
                    console.log(`    Sample email: ${sample.email}`);
                }
            }
        }

        await mongoose.disconnect();
    } catch (e) {
        console.error('Error:', e.message);
        try { await mongoose.disconnect(); } catch (x) { }
    }
}

async function main() {
    await checkDbCollections('PROD (task-scheduler-prod)', PROD_URI);
    await checkDbCollections('DEV (prosync)', DEV_URI);

    // Also check the DEV URI without database name (goes to test)
    const devTestUri = "mongodb+srv://prosynctool_db_user:Fj7BIyAdudyR6A1O@prosync.lki73n4.mongodb.net/?appName=ProSync";
    await checkDbCollections('DEV (test - default)', devTestUri);
}

main();

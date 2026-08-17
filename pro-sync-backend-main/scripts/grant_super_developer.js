const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

// Load environment variables from the parent directory
const envPath = path.join(__dirname, "..", ".env");
dotenv.config({ path: envPath });

const MONGO_URI = process.env.DB_URI_PROD;

if (!MONGO_URI) {
    console.error("❌ DB_URI_PROD is not defined in .env file");
    process.exit(1);
}

const TARGET_EMAIL = "it@stepron.com";

const connectDB = async () => {
    try {
        await mongoose.connect(MONGO_URI);
        console.log("✅ MongoDB Connected...");
    } catch (err) {
        console.error("❌ MongoDB connection error:", err);
        process.exit(1);
    }
};

const grantSuperDeveloper = async () => {
    await connectDB();

    try {
        const targetEmail = 'it@stepron.com';
        const newRole = 'Super Developer';

        // Find the user first to confirm existence
        // Using strict search on the specific collection if possible, but generic findOne on 'users' collection is safest if model isn't imported
        // Since we don't have the model file structure handy, let's use the native driver collection access
        const usersCollection = mongoose.connection.collection('employees'); // Assuming 'employees' is the collection name based on typical schema

        const user = await usersCollection.findOne({ email: targetEmail });

        if (!user) {
            console.log(`❌ User with email ${targetEmail} not found in 'employees' collection.`);
            console.log("   Please check the email address or ensure the user is registered.");
            process.exit(1);
        }

        console.log(`🔍 Found user: ${user.firstName} ${user.lastName} (${user.email})`);
        console.log(`   Current Role: ${user.userRole}`);

        // Update the role
        const result = await usersCollection.updateOne(
            { email: targetEmail },
            { $set: { userRole: newRole } }
        );

        if (result.modifiedCount > 0) {
            console.log(`✅ Successfully updated role for ${targetEmail} to "${newRole}"`);
        } else {
            console.log(`⚠️  Role was already "${newRole}" or update failed.`);
        }

    } catch (error) {
        console.error('❌ Error updating user role:', error);
    } finally {
        await mongoose.disconnect();
        console.log('👋 Disconnected from MongoDB');
        process.exit(0);
    }
};

grantSuperDeveloper();

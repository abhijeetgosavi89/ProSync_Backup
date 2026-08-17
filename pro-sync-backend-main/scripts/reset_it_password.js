const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');
const bcrypt = require('bcryptjs');

// Load environment variables from the parent directory
const envPath = path.join(__dirname, "..", ".env");
dotenv.config({ path: envPath });

const MONGO_URI = process.env.DB_URI_PROD || process.env.DB_URI_DEV;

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

const resetPassword = async () => {
    await connectDB();

    try {
        const targetEmail = 'it@stepron.com';
        const newPassword = 'password123';

        // Hash the new password
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(newPassword, salt);

        const usersCollection = mongoose.connection.collection('employees');

        const user = await usersCollection.findOne({ email: targetEmail });

        if (!user) {
            console.log(`❌ User with email ${targetEmail} not found in 'employees' collection.`);
            console.log("   Please check the email address or ensure the user is registered.");
            process.exit(1);
        }

        console.log(`🔍 Found user: ${user.firstName} ${user.lastName} (${user.email})`);

        // Update the password
        const result = await usersCollection.updateOne(
            { email: targetEmail },
            { $set: { password: hashedPassword } }
        );

        if (result.modifiedCount > 0) {
            console.log(`✅ Successfully updated password for ${targetEmail} to "${newPassword}"`);
        } else {
            console.log(`⚠️  Password was already this or update failed.`);
        }

    } catch (error) {
        console.error('❌ Error updating user password:', error);
    } finally {
        await mongoose.disconnect();
        console.log('👋 Disconnected from MongoDB');
        process.exit(0);
    }
};

resetPassword();

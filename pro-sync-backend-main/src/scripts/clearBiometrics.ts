import mongoose from 'mongoose';
import dotenv from 'dotenv';
import dns from 'dns';

// DNS FIX for MongoDB Atlas
dns.setServers(["8.8.8.8", "1.1.1.1", "8.8.4.4"]);

dotenv.config();

const dbUri = process.env.DB_URI_PROD || process.env.DB_URI_DEV;

async function clearBiometrics() {
    try {
        console.log('🔗 Connecting to database...');
        await mongoose.connect(dbUri!);
        console.log('✅ Connected.');

        const db = mongoose.connection.db;

        console.log('🧹 Clearing biometriclogs...');
        const res1 = await db!.collection('biometriclogs').deleteMany({});
        console.log(`✅ Deleted ${res1.deletedCount} records from biometriclogs.`);

        console.log('🧹 Clearing rawbiometriclogs...');
        const res2 = await db!.collection('rawbiometriclogs').deleteMany({});
        console.log(`✅ Deleted ${res2.deletedCount} records from rawbiometriclogs.`);

        // Also check for any large indexes to drop if we are not using the service
        // Since the user said they are not using it, we could drop all but _id
        // But maybe keeping the schema-defined indexes is safer for when they do use it.
        // However, dropping them now would save the most space.
        // Let's just clear the data for now as requested.

        console.log('✨ Biometric data cleared successfully.');
        process.exit(0);
    } catch (error) {
        console.error('❌ Error clearing biometric data:', error);
        process.exit(1);
    }
}

clearBiometrics();

/**
 * Migration Script: Update "Moderate" priority to "Normal"
 * 
 * Run this script once to update all existing tasks in the database
 * Command: npx ts-node src/scripts/migrate-priority-moderate-to-normal.ts
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

const MONGODB_URI = process.env.DB_URI_PROD || process.env.DB_URI_DEV || '';

async function migratePriority() {
    console.log('🔄 Starting priority migration: Moderate → Normal');

    if (!MONGODB_URI) {
        console.error('❌ MONGODB_URI not found in environment variables');
        process.exit(1);
    }

    try {
        // Connect to MongoDB
        console.log('📡 Connecting to MongoDB...');
        await mongoose.connect(MONGODB_URI);
        console.log('✅ Connected to MongoDB');

        // Get the tasks collection directly
        const db = mongoose.connection.db!;
        const tasksCollection = db.collection('tasks');

        // Count how many tasks have "Moderate" priority
        const moderateCount = await tasksCollection.countDocuments({ priority: 'Moderate' });
        console.log(`📊 Found ${moderateCount} tasks with "Moderate" priority`);

        if (moderateCount === 0) {
            console.log('✅ No tasks need migration. All done!');
            await mongoose.disconnect();
            process.exit(0);
        }

        // Update all tasks with "Moderate" priority to "Normal"
        const result = await tasksCollection.updateMany(
            { priority: 'Moderate' },
            { $set: { priority: 'Normal' } }
        );

        console.log(`✅ Successfully updated ${result.modifiedCount} tasks`);
        console.log('   - Matched: ' + result.matchedCount);
        console.log('   - Modified: ' + result.modifiedCount);

        // Verify the update
        const remainingModerate = await tasksCollection.countDocuments({ priority: 'Moderate' });
        const newNormalCount = await tasksCollection.countDocuments({ priority: 'Normal' });

        console.log(`\n📈 After migration:`);
        console.log(`   - Tasks with "Moderate": ${remainingModerate}`);
        console.log(`   - Tasks with "Normal": ${newNormalCount}`);

        await mongoose.disconnect();
        console.log('\n✅ Migration completed successfully!');
        process.exit(0);
    } catch (error) {
        console.error('❌ Migration failed:', error);
        await mongoose.disconnect();
        process.exit(1);
    }
}

migratePriority();

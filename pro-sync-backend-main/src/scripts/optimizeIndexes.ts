import mongoose from 'mongoose';
import dotenv from 'dotenv';
import dns from 'dns';

// DNS FIX for MongoDB Atlas
dns.setServers(["8.8.8.8", "1.1.1.1", "8.8.4.4"]);

dotenv.config();

const dbUri = process.env.DB_URI_PROD || process.env.DB_URI_DEV;

async function optimize() {
    try {
        console.log('🔗 Connecting to database...');
        await mongoose.connect(dbUri!);
        console.log('✅ Connected.');

        const db = mongoose.connection.db;

        // --- TASKS COLLECTION ---
        console.log('\n📦 Optimizing TASKS indexes...');
        const taskCol = db!.collection('tasks');

        const dropTaskIndexes = [
            'draftingStatus_1_modifiedAt_-1', // Broken
            'draftingStatus_1',               // Redundant
            'assignedDate_1',                 // Redundant
            'employee._id_1'                  // Redundant
        ];

        for (const idxName of dropTaskIndexes) {
            try {
                await taskCol.dropIndex(idxName);
                console.log(`✅ Dropped index: ${idxName}`);
            } catch (e) {
                console.log(`ℹ️  Skipped index ${idxName} (may not exist or already dropped)`);
            }
        }

        console.log('🚀 Adding new optimized Task indexes...');
        await taskCol.createIndex({ "project.clientName": 1, assignedDate: -1 });
        await taskCol.createIndex({ "teams": 1, draftingStatus: 1 });
        console.log('✅ Task optimizations complete.');

        // --- AUDIT LOGS COLLECTION ---
        console.log('\n📦 Optimizing AUDIT LOGS indexes...');
        const auditCol = db!.collection('auditlogs');
        await auditCol.createIndex({ "changes.field": 1, createdAt: -1 });
        console.log('✅ Audit optimizations complete.');

        console.log('\n✨ Database indexing optimization finished successfully.');
        process.exit(0);
    } catch (error) {
        console.error('❌ Error optimizing database:', error);
        process.exit(1);
    }
}

optimize();

/**
 * 🧹 Email Dedup Cleanup Script
 * 
 * Connects directly to MongoDB and removes duplicate taskUpdates entries.
 * Keeps only the FIRST occurrence of each emailMessageId per task.
 * 
 * Usage: npx ts-node src/scripts/dedupEmails.ts
 */
import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

const DB_URI = process.env.DB_URI_PROD || process.env.DB_URI_DEV || '';

async function main() {
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(DB_URI);
    console.log('✅ Connected');

    const Task = mongoose.connection.collection('tasks');

    // Find all tasks that have email-type taskUpdates
    const tasks = await Task.find(
        { 'taskUpdates.type': 'email' },
        { projection: { _id: 1, 'project.projectNumber': 1, 'project.projectName': 1, taskUpdates: 1 } }
    ).toArray();

    console.log(`\n📊 Found ${tasks.length} tasks with email updates`);
    let totalRemoved = 0;

    for (const task of tasks) {
        const updates = task.taskUpdates || [];
        const seen = new Set<string>();
        const duplicateIds: any[] = [];

        for (const u of updates) {
            if (u.emailMessageId) {
                if (seen.has(u.emailMessageId)) {
                    duplicateIds.push(u._id);
                } else {
                    seen.add(u.emailMessageId);
                }
            }
        }

        if (duplicateIds.length > 0) {
            await Task.updateOne(
                { _id: task._id },
                { $pull: { taskUpdates: { _id: { $in: duplicateIds } } } } as any
            );
            const projectInfo = task.project?.projectNumber || task._id;
            console.log(`  🧹 ${projectInfo}: Removed ${duplicateIds.length} duplicate(s)`);
            totalRemoved += duplicateIds.length;
        }
    }

    console.log(`\n✅ Cleanup complete: ${totalRemoved} duplicates removed from ${tasks.length} tasks`);
    await mongoose.disconnect();
    process.exit(0);
}

main().catch(err => {
    console.error('❌ Error:', err);
    process.exit(1);
});

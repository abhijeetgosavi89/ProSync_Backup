import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import dns from 'dns';

// DNS FIX for MongoDB Atlas SRV lookup failures
dns.setServers(["8.8.8.8", "1.1.1.1", "8.8.4.4"]);

// Load environment variables
dotenv.config();

const dbUri = process.env.DB_URI_PROD || process.env.DB_URI_DEV;

if (!dbUri) {
    console.error('❌ Database URI is missing from environment variables');
    process.exit(1);
}

async function analyze() {
    try {
        console.log('🔗 Connecting to database...');
        await mongoose.connect(dbUri!);
        console.log('✅ Connected.');

        const db = mongoose.connection.db;
        const stats = await db!.stats();
        
        console.log('\n📊 === Database General Stats ===');
        console.log(`Database: ${stats.db}`);
        console.log(`Collections: ${stats.collections}`);
        console.log(`Views: ${stats.views}`);
        console.log(`Objects: ${stats.objects}`);
        console.log(`Data Size: ${(stats.dataSize / 1024 / 1024).toFixed(2)} MB`);
        console.log(`Storage Size: ${(stats.storageSize / 1024 / 1024).toFixed(2)} MB`);
        console.log(`Index Size: ${(stats.indexSize / 1024 / 1024).toFixed(2)} MB`);
        console.log(`Total Size: ${((stats.storageSize + stats.indexSize) / 1024 / 1024).toFixed(2)} MB`);

        const collections = await db!.listCollections().toArray();
        const collectionStats = [];

        console.log('\n🔍 Analyzing collections...');
        for (const col of collections) {
            const colStats = await db!.command({ collStats: col.name });
            collectionStats.push({
                name: col.name,
                count: colStats.count,
                size: colStats.size,
                storageSize: colStats.storageSize,
                totalIndexSize: colStats.totalIndexSize,
                avgObjSize: colStats.avgObjSize,
                indexCount: Object.keys(colStats.indexSizes).length
            });
        }

        // Sort by storage size descending
        collectionStats.sort((a, b) => b.storageSize - a.storageSize);

        console.log('\n📂 === Top Collections by Storage Size ===');
        console.log('Name'.padEnd(30), 'Count'.padStart(10), 'Data (MB)'.padStart(12), 'Storage (MB)'.padStart(15), 'Index (MB)'.padStart(12), 'Idx Count'.padStart(10));
        console.log('-'.repeat(100));
        
        for (const col of collectionStats) {
            console.log(
                col.name.padEnd(30),
                col.count.toString().padStart(10),
                (col.size / 1024 / 1024).toFixed(2).padStart(12),
                (col.storageSize / 1024 / 1024).toFixed(2).padStart(15),
                (col.totalIndexSize / 1024 / 1024).toFixed(2).padStart(12),
                col.indexCount.toString().padStart(10)
            );
        }

        console.log('\n🔍 === Detailed Index List (for collections > 1MB) ===');
        for (const col of collectionStats) {
            if (col.storageSize > 1024 * 1024) {
                console.log(`\n--- [${col.name}] Indexes ---`);
                const indexes = await db!.collection(col.name).indexes();
                for (const idx of indexes) {
                    console.log(`  - ${idx.name}: ${JSON.stringify(idx.key)} ${idx.unique ? '(UNIQUE)' : ''}`);
                }
            }
        }

        console.log('\n🧠 === Indexing Analysis ===');
        for (const col of collectionStats) {
            if (col.totalIndexSize > col.size * 0.5) { // If index size is more than 50% of data size
                console.log(`⚠️  Warning: Collection [${col.name}] has high index-to-data ratio (${(col.totalIndexSize / col.size * 100).toFixed(1)}%).`);
            }
        }

        process.exit(0);
    } catch (error) {
        console.error('❌ Error analyzing database:', error);
        process.exit(1);
    }
}

analyze();

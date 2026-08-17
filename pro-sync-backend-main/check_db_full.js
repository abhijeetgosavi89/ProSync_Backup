// Comprehensive database check script
require('dotenv').config();
const mongoose = require('mongoose');

async function checkDatabase() {
    const dbUri = process.env.DB_URI_PROD || process.env.DB_URI_DEV;
    console.log('='.repeat(60));
    console.log('DATABASE DIAGNOSTIC');
    console.log('='.repeat(60));
    console.log('\n📡 Connection String:', dbUri?.replace(/:[^:@]+@/, ':****@'));

    try {
        await mongoose.connect(dbUri);
        console.log('✅ Connected to database:', mongoose.connection.name || '(default)');

        // List all collections
        const collections = await mongoose.connection.db.listCollections().toArray();
        console.log('\n📁 Collections found:', collections.length);
        collections.forEach(c => console.log('   -', c.name));

        // Check users collection specifically
        const usersCollection = mongoose.connection.collection('users');
        const totalUsers = await usersCollection.countDocuments();
        console.log('\n👥 Total users:', totalUsers);

        if (totalUsers > 0) {
            // Check for specific user
            const targetEmail = 'ss9324558@gmail.com';
            const user = await usersCollection.findOne({
                $or: [
                    { email: targetEmail },
                    { email: targetEmail.toLowerCase() },
                    { email: new RegExp(targetEmail, 'i') }
                ]
            });

            if (user) {
                console.log('\n✅ User found:');
                console.log('   Email:', user.email);
                console.log('   First Name:', user.firstName);
                console.log('   Last Name:', user.lastName);
                console.log('   Role:', user.userRole);
                console.log('   Is Active:', user.isActive);
                console.log('   Password hash exists:', !!user.password);
                console.log('   Password length:', user.password?.length || 0);
            } else {
                console.log('\n❌ User NOT found with email:', targetEmail);

                // Show sample users
                const sampleUsers = await usersCollection.find({}).limit(5).toArray();
                console.log('\n📋 Sample users:');
                sampleUsers.forEach((u, i) => {
                    console.log(`   ${i + 1}. Email: ${u.email}`);
                    console.log(`      Name: ${u.firstName} ${u.lastName}`);
                    console.log(`      Role: ${u.userRole}`);
                    console.log(`      Active: ${u.isActive}`);
                    console.log('');
                });
            }
        } else {
            // Check if there's a different database with users
            console.log('\n⚠️ No users in current database!');
            console.log('\n🔍 Checking for other database names in connection...');
        }

    } catch (error) {
        console.error('❌ Error:', error.message);
        console.error(error.stack);
    } finally {
        await mongoose.disconnect();
        console.log('\n🔌 Disconnected');
        console.log('='.repeat(60));
    }
}

checkDatabase();

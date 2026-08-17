// Script to check if user exists in database
require('dotenv').config();
const mongoose = require('mongoose');

async function checkUser() {
    const dbUri = process.env.DB_URI_PROD || process.env.DB_URI_DEV;
    console.log('Connecting to:', dbUri?.replace(/:[^:@]+@/, ':****@'));

    try {
        await mongoose.connect(dbUri);
        console.log('✅ Connected to database');

        // Get the users collection
        const usersCollection = mongoose.connection.collection('users');

        // Check for the specific user
        const targetEmail = 'ss9324558@gmail.com';
        const user = await usersCollection.findOne({ email: targetEmail.toLowerCase() });

        if (user) {
            console.log('\n✅ User found:');
            console.log('  - ID:', user._id);
            console.log('  - Email:', user.email);
            console.log('  - First Name:', user.firstName);
            console.log('  - Last Name:', user.lastName);
            console.log('  - Role:', user.userRole);
            console.log('  - Active:', user.isActive);
        } else {
            console.log('\n❌ User NOT found with email:', targetEmail);

            // Count total users
            const totalUsers = await usersCollection.countDocuments();
            console.log('\n📊 Total users in database:', totalUsers);

            // Show sample emails if any users exist
            if (totalUsers > 0) {
                const sampleUsers = await usersCollection.find({}, { projection: { email: 1, firstName: 1, lastName: 1 } }).limit(5).toArray();
                console.log('\n📋 Sample users in database:');
                sampleUsers.forEach((u, i) => {
                    console.log(`  ${i + 1}. ${u.email} (${u.firstName || ''} ${u.lastName || ''})`);
                });
            }
        }

    } catch (error) {
        console.error('❌ Error:', error.message);
    } finally {
        await mongoose.disconnect();
        console.log('\n🔌 Disconnected from database');
    }
}

checkUser();

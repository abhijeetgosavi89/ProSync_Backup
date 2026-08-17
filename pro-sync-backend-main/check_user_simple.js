// Simple user check script
require('dotenv').config();
const mongoose = require('mongoose');

async function checkUser() {
    const dbUri = process.env.DB_URI_PROD || process.env.DB_URI_DEV;

    try {
        await mongoose.connect(dbUri);
        console.log('Connected to:', mongoose.connection.name);

        const usersCollection = mongoose.connection.collection('users');
        const totalUsers = await usersCollection.countDocuments();
        console.log('Total users:', totalUsers);

        const user = await usersCollection.findOne({ email: /ss9324558@gmail.com/i });
        if (user) {
            console.log('\nUser FOUND:');
            console.log('  Email:', user.email);
            console.log('  Name:', user.firstName, user.lastName);
            console.log('  Role:', user.userRole);
            console.log('  Has password:', !!user.password);
        } else {
            console.log('User NOT found');
            const sample = await usersCollection.find({}, { projection: { email: 1 } }).limit(3).toArray();
            console.log('Sample emails:', sample.map(u => u.email));
        }
    } catch (e) {
        console.error('Error:', e.message);
    } finally {
        await mongoose.disconnect();
    }
}

checkUser();

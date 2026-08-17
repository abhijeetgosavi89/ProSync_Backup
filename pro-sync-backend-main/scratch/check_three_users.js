require('dotenv').config();
const mongoose = require('mongoose');

async function checkUsers() {
    const dbUri = process.env.DB_URI_PROD || process.env.DB_URI_DEV;
    try {
        await mongoose.connect(dbUri);
        const employeesCollection = mongoose.connection.collection('employees');
        
        // Find users with initials AA, PSK, SJ, or matching our names
        const users = await employeesCollection.find({
            $or: [
                { firstName: /Pooja|Swapnil|Arati|Yash/i },
                { initials: { $in: ['AA', 'PSK', 'YMK', 'SJ', 'PS'] } }
            ],
            isDeleted: false
        }).toArray();

        console.log('Target Users:');
        users.forEach(u => {
            console.log(`- Name: ${u.firstName} ${u.lastName} | Initials: ${u.initials} | Color: ${u.color} | Email: ${u.email}`);
        });

    } catch (e) {
        console.error(e);
    } finally {
        await mongoose.disconnect();
    }
}

checkUsers();

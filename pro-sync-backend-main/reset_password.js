// Reset password for user
require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const crypto = require('crypto');

const PROD_URI = "mongodb+srv://ss9324558:L4batyg7JixBn1HM@prosync.gpv1j.mongodb.net/task-scheduler-prod?retryWrites=true&w=majority&appName=prosync";

async function resetPassword() {
    const email = 'ss9324558@gmail.com';
    const newPassword = 'Admin@321';

    await mongoose.connect(PROD_URI);
    console.log('Connected to:', mongoose.connection.name);

    // The frontend hashes password with sha256 before sending to backend
    // The backend then hashes with bcrypt for storage
    const sha256Hash = crypto.createHash('sha256').update(newPassword).digest('hex');
    const bcryptHash = await bcrypt.hash(sha256Hash, 10);

    console.log('\nPassword processing:');
    console.log('  Original password:', newPassword);
    console.log('  SHA256 hash (first 20):', sha256Hash.substring(0, 20) + '...');
    console.log('  Bcrypt hash (first 20):', bcryptHash.substring(0, 20) + '...');

    const employeesCollection = mongoose.connection.collection('employees');

    const result = await employeesCollection.updateOne(
        { email: { $regex: new RegExp(`^${email}$`, 'i') } },
        { $set: { password: bcryptHash, updatedAt: new Date() } }
    );

    console.log('\nUpdate result:');
    console.log('  Matched:', result.matchedCount);
    console.log('  Modified:', result.modifiedCount);

    if (result.modifiedCount > 0) {
        console.log('\n✅ Password successfully updated for:', email);
        console.log('   New password: Admin@321');
    } else {
        console.log('\n❌ Failed to update password');
    }

    await mongoose.disconnect();
}

resetPassword().catch(e => console.error(e));

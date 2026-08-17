// Debug specific user login issue
require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');

const PROD_URI = "mongodb+srv://ss9324558:L4batyg7JixBn1HM@prosync.gpv1j.mongodb.net/task-scheduler-prod?retryWrites=true&w=majority&appName=prosync";

async function debugUser() {
    await mongoose.connect(PROD_URI);
    console.log('Connected to:', mongoose.connection.name);

    const employeesCollection = mongoose.connection.collection('employees');

    // Find the specific user
    const user = await employeesCollection.findOne({
        email: /ss9324558@gmail.com/i
    });

    if (!user) {
        console.log('User NOT found!');
        await mongoose.disconnect();
        return;
    }

    console.log('\n=== USER DETAILS ===');
    console.log('ID:', user._id);
    console.log('Email:', user.email);
    console.log('Name:', user.firstName, user.middleName, user.lastName);
    console.log('Role:', user.userRole);
    console.log('Department:', user.department);
    console.log('isDeleted:', user.isDeleted);
    console.log('Has password:', !!user.password);
    console.log('Password length:', user.password?.length);
    console.log('Password starts with $:', user.password?.startsWith('$'));
    console.log('Password sample (first 20 chars):', user.password?.substring(0, 20));

    // Test password hashing
    console.log('\n=== PASSWORD TEST ===');
    // The frontend hashes password with sha256 before sending
    const testPassword = 'Admin@321'; // Correct password
    const sha256 = require('crypto').createHash('sha256');
    const hashedTestPassword = sha256.update(testPassword).digest('hex');
    console.log('Test password (sha256):', hashedTestPassword);

    // Try bcrypt compare
    const isMatch = await bcrypt.compare(hashedTestPassword, user.password);
    console.log('bcrypt.compare result:', isMatch);

    await mongoose.disconnect();
}

debugUser().catch(e => console.error(e));

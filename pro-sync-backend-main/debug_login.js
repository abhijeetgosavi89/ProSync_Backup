const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const dotenv = require('dotenv');
const path = require('path');

// Load env
dotenv.config({ path: path.join(__dirname, '.env') });

const dbUri = process.env.DB_URI_PROD || process.env.DB_URI_DEV;
const email = 'it@stepron.com';
const password = 'Scitilnam$098';

async function debugLogin() {
    console.log('--- Login Debug Starting ---');
    console.log('DB_URI:', dbUri ? 'Loaded' : 'MISSING');
    
    try {
        await mongoose.connect(dbUri);
        console.log('✅ Connected to MongoDB');
        
        // Mock Employee model logic
        const Employee = mongoose.model('employees', new mongoose.Schema({}, { strict: false }));
        const Role = mongoose.model('roles', new mongoose.Schema({}, { strict: false }));

        console.log(`Searching for user: ${email}`);
        const user = await Employee.findOne({
            email: { $regex: new RegExp(`^${email}$`, 'i') }
        }).select('+password');

        if (!user) {
            console.log('❌ User not found');
            process.exit(0);
        }

        console.log('✅ User found. Verifying password...');
        const isMatch = await bcrypt.compare(password, user.password);
        console.log('Password Match:', isMatch);

        if (isMatch) {
            console.log('Updating lastLoginAt...');
            await Employee.findOneAndUpdate(
                { _id: user._id },
                { $set: { lastLoginAt: new Date() } }
            );
            console.log('✅ lastLoginAt updated');
            
            console.log('Simulating WebSocket notification check...');
            // We can't easily initialize the full WS service here, but we check if the path is clear
            console.log('Login logic reached the WS broadcast point.');
        }

    } catch (err) {
        console.error('🔥 CRASH DURING DEBUG:', err);
    } finally {
        await mongoose.disconnect();
        process.exit(0);
    }
}

debugLogin();

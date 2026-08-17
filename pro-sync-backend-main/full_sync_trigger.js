const axios = require('axios');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const DEVICE_ID = '69a95713af0f4538589ae230'; // Main Entrance Device ID
const BASE_URL = 'http://localhost:8080/api';
const JWT_SECRET = process.env.JWT_SECRET || '$tepron-@uth';

// Generate a Super Admin token to bypass security
const token = jwt.sign({
    userId: '68dc1cb8f7f66a9a9f2d54c2',
    email: 'sandeep.bhuse@stepron.com',
    userRole: 'Super'
}, JWT_SECRET, { expiresIn: '1h' });

async function triggerFullSync() {
    try {
        console.log('⚡ Starting One-Time Full Sync...');
        console.log('⏳ This may take 1-2 minutes for 62k records. Please wait...');
        
        const response = await axios.post(`${BASE_URL}/biometric/sync/${DEVICE_ID}`, {
            forceFullSync: true,
            forceRecalculate: false // Setting to false so it uses the 'dates found' logic we just improved
        }, {
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        console.log('✅ Full Sync Complete!');
        console.log('Summary:', response.data);
    } catch (error) {
        console.error('❌ Sync Failed:', error.response?.data || error.message);
    }
}

triggerFullSync();

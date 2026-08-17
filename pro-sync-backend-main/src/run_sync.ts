import * as biometricSyncService from './services/biometricSyncService';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import BiometricDevice from './models/biometricDeviceModel/biometricDevice.model';

dotenv.config();

async function debugSync() {
    try {
        await mongoose.connect(process.env.DB_URI_PROD || '');
        console.log('✅ Connected to MongoDB');
        
        const device = await BiometricDevice.findOne({ ip: '192.168.10.4' });
        if (device) {
             console.log(`Device LastSyncAt: ${device.lastSyncAt}`);
        }

        console.log('🚀 Starting Biometric Sync for all devices...');
        await biometricSyncService.syncAllDevices();
        console.log('✅ Sync Complete');
        
        process.exit(0);
    } catch (err) {
        console.error(err);
        process.exit(1);
    }
}

debugSync();

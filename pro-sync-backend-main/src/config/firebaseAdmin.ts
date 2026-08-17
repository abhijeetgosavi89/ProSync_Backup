// config/firebaseAdmin.ts
import * as admin from 'firebase-admin';
import * as path from 'path';

// ✅ Single initialization check
if (admin.apps.length === 0) {
  try {
    // Load service account
    const serviceAccountPath = path.resolve(__dirname, '../../secret.json');
    const serviceAccount = require(serviceAccountPath);
    
    // Initialize
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
    });
    
    console.log('✅ Firebase Admin initialized successfully');
  } catch (error: any) {
    console.error('❌ Failed to initialize Firebase Admin:', error.message);
    throw error;
  }
} else {
  console.log('ℹ️ Firebase Admin already initialized, skipping');
}

// Export services
export const firebaseAdmin = admin;
export const messaging = admin.messaging();
export const auth = admin.auth();
export const firestore = admin.firestore();

export default admin;

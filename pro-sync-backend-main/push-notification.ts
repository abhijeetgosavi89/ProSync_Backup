// const admin = require('firebase-admin');
// require('dotenv').config();

//   admin.initializeApp({
//     credential: admin.credential.cert({
//       projectId: process.env.FIREBASE_PROJECT_ID,
//       clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
//       privateKey: (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n'),
//     }),
//   });

//   const messaging = admin.messaging();


// interface NotificationPayload {
//     title: string;
//     body: string;
// }

// const sendNotification = async (tokenId: string, payload: NotificationPayload) => {
//     try {
//         const res =await messaging.send({
//             token: tokenId,
//             notification: { // Add this
//                 title: payload.title,
//                 body: payload.body,
//             },
//             // data: { // Optional: Add custom data if needed
//             //     customKey: 'customValue',
//             // },
//         });
//         // console.log('ressssssssssssss ',res)
//         // console.log('Notification sent successfully');
//     } catch (error) {
//         console.log('Something went wrong while sending notification', error);
//     }
// };


//   module.exports = { sendNotification };
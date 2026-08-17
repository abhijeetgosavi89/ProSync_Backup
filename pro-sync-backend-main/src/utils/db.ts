// // src/utils/db.ts

// import mongoose from 'mongoose';

// const connectToDb = async () => {
//   if (mongoose.connection.readyState >= 1) {
//     return;
//   }

//   try {
//     // await mongoose.connect(process.env.DB_URI_DEV!, {});
//     await mongoose.connect(process.env.DB_URI_PROD!, {});
//     console.log('Connected to database');
//   } catch (error) {
//     console.error('Database connection failed', error);
//     process.exit(1);
//   }
// };

// export default connectToDb;


// const userSchema = new mongoose.Schema({
//     email: { type: String, required: true },
//     password: { type: String, required: true },
//   });
  
//   const User = mongoose.model('User', userSchema);
  
//   // Save a new user
//   const createUser = async (email: string, password: string) => {
//     // const hashedPassword = await hashPassword(password);
//     // const user = new User({ email, password: hashedPassword });
//     // await user.save();
//   };

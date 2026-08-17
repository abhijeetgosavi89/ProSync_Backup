const mongoose = require('mongoose');
require('dotenv').config();

async function checkEmployees() {
    try {
        await mongoose.connect(process.env.DB_URI_PROD);
        
        const Employee = mongoose.model('employees', new mongoose.Schema({ 
            biometricId: String, 
            firstName: String, 
            lastName: String 
        }));
        
        const allEmployees = await Employee.find({ biometricId: { $ne: null } });
        console.log('Employees with Biometric IDs:');
        allEmployees.forEach(e => console.log(`ID: ${e.biometricId}, Name: ${e.firstName} ${e.lastName}`));

        process.exit(0);
    } catch (err) {
        console.error(err);
        process.exit(1);
    }
}

checkEmployees();

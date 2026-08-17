const mongoose = require('mongoose');
const employeeSchema = new mongoose.Schema({}, { strict: false });
const Employee = mongoose.model('employees', employeeSchema);

async function check() {
    await mongoose.connect('mongodb://localhost:27017/prosync');
    const e = await Employee.findOne({
        $or: [
            { firstName: /Jagruti/i },
            { lastName: /Kondvilkar/i },
            { name: /Jagruti/i }
        ]
    });
    console.log(JSON.stringify(e, null, 2));
    process.exit(0);
}

check().catch(err => {
    console.error(err);
    process.exit(1);
});

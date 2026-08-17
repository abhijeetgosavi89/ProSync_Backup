import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: 'd:/Prov1/ProSync/pro-sync-backend-main/.env' });

async function checkDb() {
  try {
    const dbUri = process.env.DB_URI_PROD;
    if (!dbUri) throw new Error("DB_URI_PROD not found");
    
    await mongoose.connect(dbUri);
    console.log("Connected to DB");

    const Employee = mongoose.connection.collection('employees');
    const SalaryStructure = mongoose.connection.collection('salarystructures');
    const EmployeeSalary = mongoose.connection.collection('employeesalaries');
    const PayrollRun = mongoose.connection.collection('payrollruns');

    const empCount = await Employee.countDocuments({ isDeleted: false });
    const structCount = await SalaryStructure.countDocuments({ isActive: true });
    const mappingCount = await EmployeeSalary.countDocuments({ isActive: true });
    const payrollCount = await PayrollRun.countDocuments();

    console.log(`Employees: ${empCount}`);
    console.log(`Salary Structures: ${structCount}`);
    console.log(`Employee-Salary Mappings: ${mappingCount}`);
    console.log(`Payroll Runs: ${payrollCount}`);

    const mappings = await EmployeeSalary.find({ isActive: true }).toArray();
    console.log("Mappings Detail:", JSON.stringify(mappings, null, 2));

    await mongoose.disconnect();
  } catch (err) {
    console.error(err);
  }
}

checkDb();

require('dotenv').config();
const mongoose = require('mongoose');

async function checkColors() {
    const dbUri = process.env.DB_URI_PROD || process.env.DB_URI_DEV;
    console.log('Connecting to:', dbUri ? dbUri.replace(/:[^:@]+@/, ':****@') : 'undefined');

    try {
        await mongoose.connect(dbUri);
        console.log('✅ Connected to database');

        const employeesCollection = mongoose.connection.collection('employees');
        const employees = await employeesCollection.find({ isDeleted: false }, { projection: { firstName: 1, lastName: 1, color: 1, email: 1 } }).toArray();

        console.log('\n📋 Employees & their Colors:');
        const colorMap = new Map();
        
        employees.forEach((emp) => {
            const name = `${emp.firstName} ${emp.lastName}`;
            const color = emp.color;
            console.log(`- ${name} (${emp.email}): ${color}`);
            
            if (!colorMap.has(color)) {
                colorMap.set(color, []);
            }
            colorMap.get(color).push(name);
        });

        console.log('\n📊 Duplicate Colors Check:');
        let duplicatesFound = false;
        for (const [color, names] of colorMap.entries()) {
            if (names.length > 1) {
                console.log(`- Color ${color} is shared by: ${names.join(', ')}`);
                duplicatesFound = true;
            }
        }
        if (!duplicatesFound) {
            console.log('No exact color duplicates found!');
        }

    } catch (error) {
        console.error('❌ Error:', error.message);
    } finally {
        await mongoose.disconnect();
        console.log('\n🔌 Disconnected from database');
    }
}

checkColors();

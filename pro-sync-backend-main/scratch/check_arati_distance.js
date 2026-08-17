require('dotenv').config();
const mongoose = require('mongoose');

function hexToRgb(hex) {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16)
    } : null;
}

async function checkAratiDistance() {
    const dbUri = process.env.DB_URI_PROD || process.env.DB_URI_DEV;
    try {
        await mongoose.connect(dbUri);
        const employeesCollection = mongoose.connection.collection('employees');
        const employees = await employeesCollection.find({ 
            isDeleted: false,
            firstName: { $nin: ['Swapnil', 'Pooja'] }
        }, { projection: { color: 1, firstName: 1, lastName: 1 } }).toArray();

        const aratiColor = '#13FA3F';
        
        let minDist = 999999;
        let closestEmp = '';
        let closestColor = '';
        const aratiRgb = hexToRgb(aratiColor);

        for (const emp of employees) {
            if (emp.firstName === 'Arati' && emp.lastName === 'Hadawale') continue;
            const ecRgb = hexToRgb(emp.color);
            if (!ecRgb) continue;
            const dist = Math.sqrt(
                Math.pow(aratiRgb.r - ecRgb.r, 2) +
                Math.pow(aratiRgb.g - ecRgb.g, 2) +
                Math.pow(aratiRgb.b - ecRgb.b, 2)
            );
            if (dist < minDist) {
                minDist = dist;
                closestEmp = `${emp.firstName} ${emp.lastName}`;
                closestColor = emp.color;
            }
        }

        console.log(`Arati Hadawale (${aratiColor}) closest employee is ${closestEmp} (${closestColor}) with distance = ${minDist.toFixed(1)}`);

    } catch (e) {
        console.error(e);
    } finally {
        await mongoose.disconnect();
    }
}

checkAratiDistance();

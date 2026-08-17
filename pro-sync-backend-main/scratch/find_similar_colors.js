require('dotenv').config();
const mongoose = require('mongoose');

// Helper to convert hex to RGB
function hexToRgb(hex) {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16)
    } : null;
}

// Helper to calculate Euclidean distance in RGB space
function colorDistance(hex1, hex2) {
    const c1 = hexToRgb(hex1);
    const c2 = hexToRgb(hex2);
    if (!c1 || !c2) return 999;
    return Math.sqrt(
        Math.pow(c1.r - c2.r, 2) +
        Math.pow(c1.g - c2.g, 2) +
        Math.pow(c1.b - c2.b, 2)
    );
}

async function findSimilarColors() {
    const dbUri = process.env.DB_URI_PROD || process.env.DB_URI_DEV;
    try {
        await mongoose.connect(dbUri);
        const employeesCollection = mongoose.connection.collection('employees');
        const employees = await employeesCollection.find({ isDeleted: false }, { projection: { firstName: 1, lastName: 1, color: 1 } }).toArray();

        const pairs = [];
        for (let i = 0; i < employees.length; i++) {
            for (let j = i + 1; j < employees.length; j++) {
                const dist = colorDistance(employees[i].color, employees[j].color);
                pairs.push({
                    emp1: `${employees[i].firstName} ${employees[i].lastName}`,
                    emp2: `${employees[j].firstName} ${employees[j].lastName}`,
                    color1: employees[i].color,
                    color2: employees[j].color,
                    distance: dist
                });
            }
        }

        // Sort by distance ascending
        pairs.sort((a, b) => a.distance - b.distance);

        console.log('Top 20 most similar employee colors:');
        pairs.slice(0, 20).forEach((p, idx) => {
            console.log(`${idx + 1}. Dist: ${p.distance.toFixed(1)} | ${p.emp1} (${p.color1}) & ${p.emp2} (${p.color2})`);
        });

    } catch (e) {
        console.error(e);
    } finally {
        await mongoose.disconnect();
    }
}

findSimilarColors();

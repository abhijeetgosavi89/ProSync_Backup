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

function getMinDistance(hex, existingColors) {
    let minDist = 999999;
    const rgb = hexToRgb(hex);
    if (!rgb) return 0;
    
    for (const ec of existingColors) {
        const ecRgb = hexToRgb(ec);
        if (!ecRgb) continue;
        const dist = Math.sqrt(
            Math.pow(rgb.r - ecRgb.r, 2) +
            Math.pow(rgb.g - ecRgb.g, 2) +
            Math.pow(rgb.b - ecRgb.b, 2)
        );
        if (dist < minDist) {
            minDist = dist;
        }
    }
    return minDist;
}

async function testColors() {
    const dbUri = process.env.DB_URI_PROD || process.env.DB_URI_DEV;
    try {
        await mongoose.connect(dbUri);
        const employeesCollection = mongoose.connection.collection('employees');
        const employees = await employeesCollection.find({ isDeleted: false }, { projection: { color: 1 } }).toArray();
        const activeColors = employees.map(e => e.color);

        const testPalette = [
            { name: 'Vibrant Orange-Red', hex: '#FF4500' },
            { name: 'Electric Purple', hex: '#8F00FF' },
            { name: 'Bright Cyan', hex: '#00F0FF' },
            { name: 'Forest/Emerald Green', hex: '#1B8A5A' },
            { name: 'Hot Neon Pink', hex: '#FF1493' },
            { name: 'Deep Crimson', hex: '#8B0000' },
            { name: 'Gold/Goldenrod', hex: '#DAA520' },
            { name: 'Vibrant Lavender', hex: '#9400D3' },
            { name: 'Bright Royal Blue', hex: '#0047AB' },
            { name: 'Deep Teal', hex: '#008080' },
            { name: 'Chocolate Brown', hex: '#7B3F00' }
        ];

        console.log('Distance of test colors to existing colors:');
        testPalette.forEach(p => {
            const dist = getMinDistance(p.hex, activeColors);
            console.log(`- ${p.name} (${p.hex}): Min Distance = ${dist.toFixed(1)}`);
        });

    } catch (e) {
        console.error(e);
    } finally {
        await mongoose.disconnect();
    }
}

testColors();

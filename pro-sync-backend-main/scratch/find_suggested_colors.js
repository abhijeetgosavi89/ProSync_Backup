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
function minDistanceToExisting(hex, existingColors) {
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

async function findBestColors() {
    const dbUri = process.env.DB_URI_PROD || process.env.DB_URI_DEV;
    try {
        await mongoose.connect(dbUri);
        const employeesCollection = mongoose.connection.collection('employees');
        const employees = await employeesCollection.find({ isDeleted: false }, { projection: { color: 1, firstName: 1, lastName: 1 } }).toArray();

        // Target users we want to update:
        const swapnil = employees.find(e => e.firstName === 'Swapnil' && e.lastName === 'Jadhav');
        const pooja = employees.find(e => e.firstName === 'Pooja' && e.lastName === 'Kondhalkar');
        const arati = employees.find(e => e.firstName === 'Arati' && e.lastName === 'Hadawale');

        const activeColors = employees.map(e => e.color);

        // Generate a grid of candidate colors
        const candidates = [];
        for (let r = 20; r <= 240; r += 20) {
            for (let g = 20; g <= 240; g += 20) {
                for (let b = 20; b <= 240; b += 20) {
                    // Check luminance to make sure it's not too light or too dark
                    const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
                    if (luminance < 60 || luminance > 190) continue;

                    const hex = '#' + [r, g, b].map(x => {
                        const h = x.toString(16);
                        return h.length === 1 ? '0' + h : h;
                    }).join('').toUpperCase();

                    candidates.push({ hex, r, g, b });
                }
            }
        }

        // We want to find 3 candidate colors that maximize the minimum distance to existing colors
        // AND are far apart from each other.
        // Let's filter out candidates that are very close to any active color (dist < 60)
        let filtered = candidates.map(c => {
            const dist = minDistanceToExisting(c.hex, activeColors);
            return { ...c, dist };
        }).filter(c => c.dist > 55);

        // Sort by distance descending
        filtered.sort((a, b) => b.dist - a.dist);

        console.log(`Found ${filtered.length} candidates with distance > 55.`);
        
        // Pick the top 3 that are also distinct from each other (distance > 70)
        const chosen = [];
        for (const c of filtered) {
            let tooCloseToChosen = false;
            for (const ch of chosen) {
                const distToChosen = Math.sqrt(
                    Math.pow(c.r - ch.r, 2) +
                    Math.pow(c.g - ch.g, 2) +
                    Math.pow(c.b - ch.b, 2)
                );
                if (distToChosen < 80) {
                    tooCloseToChosen = true;
                    break;
                }
            }
            if (!tooCloseToChosen) {
                chosen.push(c);
                if (chosen.length === 3) break;
            }
        }

        console.log('\nTop 3 suggested colors:');
        chosen.forEach((c, i) => {
            console.log(`${i+1}. Hex: ${c.hex} | Min distance to existing: ${c.dist.toFixed(1)}`);
        });

    } catch (e) {
        console.error(e);
    } finally {
        await mongoose.disconnect();
    }
}

findBestColors();

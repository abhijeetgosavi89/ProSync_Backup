const fs = require('fs');

const content = fs.readFileSync('scratch/grouped_solutions_utf8.txt', 'utf8');
const solutions = content.split('--- Solution #');

console.log(`Total solutions parsed: ${solutions.length - 1}`);

const matches = [];

for (let i = 1; i < solutions.length; i++) {
    const solText = solutions[i];
    // Check if category SHATSA has Prairie Central ES
    const lines = solText.split('\n');
    let inShaTsa = false;
    let hasPrairieCentral = false;
    
    for (const line of lines) {
        if (line.includes('=== Category: SHATSA ===')) {
            inShaTsa = true;
        } else if (line.includes('=== Category:')) {
            inShaTsa = false;
        }
        if (inShaTsa && line.includes('Prairie Central ES')) {
            hasPrairieCentral = true;
        }
    }
    
    if (hasPrairieCentral) {
        matches.push({ index: i, text: solText });
    }
}

console.log(`\nFound ${matches.length} solutions where SHA is in SHATSA:\n`);

matches.slice(0, 10).forEach(m => {
    console.log(`=== Match from Solution #${m.index} ===`);
    console.log(m.text.trim());
    console.log('\n');
});

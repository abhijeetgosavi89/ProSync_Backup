const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');
dotenv.config({ path: path.join(__dirname, '.env') });

const employeeSchema = new mongoose.Schema({
    firstName: String, lastName: String, email: String,
    biometricId: String, status: String
}, { strict: false });
const Employee = mongoose.model('employees', employeeSchema);

async function main() {
    const mongoUrl = process.env.DB_URI_PROD || process.env.DB_URI_DEV;
    await mongoose.connect(mongoUrl);
    
    // Unmapped ECodes and their names from the Excel
    const unmapped = [
        { eCode: '1', name: 'Sunil Gavekar' },
        { eCode: '15', name: 'PareshLondhe' },
        { eCode: '16', name: 'PrajotVedpathak' },
        { eCode: '22', name: 'Amolpatil' },
        { eCode: '23', name: 'SwapnilJadhav' },
        { eCode: '52', name: 'PradipJarhad' },
        { eCode: '74', name: 'Sanketjoshi' },
        { eCode: '78', name: 'Raghavendrawagh' },
        { eCode: '84', name: 'Rahulchoudhary' },
        { eCode: '117', name: 'SagarKangralkar' },
        { eCode: '118', name: 'Sushanpoojari' },
        { eCode: '119', name: 'Lokeshpatil' },
        { eCode: '120', name: 'Ravinapatil' },
        { eCode: '122', name: 'Rupaligore' },
        { eCode: '282', name: 'RahulPowar' },
        { eCode: '286', name: 'OmkarJamdade' },
        { eCode: '44', name: 'ArchanaGhenand' },
    ];
    
    const allEmps = await Employee.find({}, 'firstName lastName email biometricId status').lean();
    
    console.log('=== TRYING TO MATCH UNMAPPED EMPLOYEES BY NAME ===\n');
    
    for (const u of unmapped) {
        // Try to find by first name or combined name
        const searchStr = u.name.toLowerCase().replace(/\s/g, '');
        
        const matches = allEmps.filter(e => {
            const fullName = ((e.firstName || '') + (e.lastName || '')).toLowerCase().replace(/\s/g, '');
            const fullNameSpaced = ((e.firstName || '') + ' ' + (e.lastName || '')).toLowerCase().replace(/\s/g, '');
            return fullName.includes(searchStr) || searchStr.includes(fullName) || 
                   fullNameSpaced.includes(searchStr) || searchStr.includes(fullNameSpaced);
        });
        
        if (matches.length > 0) {
            for (const m of matches) {
                console.log('MATCH: ECode=' + u.eCode + ' "' + u.name + '" -> DB: ' + m.firstName + ' ' + m.lastName + ' (' + m.email + ') biometricId=' + (m.biometricId || 'NONE') + ' status=' + m.status);
            }
        } else {
            // Try partial match on first name
            const firstName = u.name.split(/(?=[A-Z])/)[0].toLowerCase();
            const partials = allEmps.filter(e => (e.firstName || '').toLowerCase().includes(firstName));
            if (partials.length > 0) {
                console.log('PARTIAL: ECode=' + u.eCode + ' "' + u.name + '" -> Possible:');
                partials.forEach(p => console.log('    ' + p.firstName + ' ' + p.lastName + ' (' + p.email + ') biometricId=' + (p.biometricId || 'NONE')));
            } else {
                console.log('NO MATCH: ECode=' + u.eCode + ' "' + u.name + '"');
            }
        }
    }
    
    // Also show who has NO biometricId
    console.log('\n=== EMPLOYEES WITHOUT biometricId ===');
    const noBio = allEmps.filter(e => !e.biometricId);
    noBio.forEach(e => console.log('  ' + e.firstName + ' ' + e.lastName + ' (' + e.email + ') status=' + e.status));
    
    await mongoose.disconnect();
}

main().catch(err => { console.error(err); process.exit(1); });

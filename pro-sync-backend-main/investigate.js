require('dotenv').config();
const mongoose = require('mongoose');
const fs = require('fs');

async function investigate() {
    await mongoose.connect(process.env.DB_URI_PROD);
    const db = mongoose.connection;
    
    const emp = await db.collection('employees').findOne({ email: 'it@stepron.com' });
    const output = [];
    output.push('Employee: ' + emp._id + ' ' + (emp.name || emp.firstName));
    
    // Get ALL biometric logs for March 2026
    const logs = await db.collection('biometriclogs').find({
        employeeId: emp._id,
        punchTime: {
            $gte: new Date('2026-03-01T00:00:00Z'),
            $lt: new Date('2026-04-01T00:00:00Z')
        }
    }).sort({ punchTime: 1 }).toArray();
    
    output.push('\n=== ALL Biometric Logs for March 2026 (' + logs.length + ' total) ===');
    logs.forEach(l => {
        const pt = l.punchTime;
        const istMs = pt.getTime() + (5.5 * 60 * 60 * 1000);
        const ist = new Date(istMs);
        const istStr = ist.toISOString().replace('T', ' ').substr(0, 19);
        output.push('  UTC: ' + pt.toISOString() + ' | IST: ' + istStr + ' | src: ' + l.source + ' | dev: ' + l.deviceUserId);
    });
    
    // Get attendance records for March 2026
    const attRecs = await db.collection('attendancerecords').find({
        employeeId: emp._id,
        date: {
            $gte: new Date('2026-03-01T00:00:00Z'),
            $lt: new Date('2026-04-01T00:00:00Z')
        }
    }).sort({ date: 1 }).toArray();
    
    output.push('\n=== Attendance Records for March 2026 (' + attRecs.length + ' total) ===');
    attRecs.forEach(a => {
        const dateIST = new Date(a.date.getTime() + 5.5*60*60*1000);
        const fp = a.firstPunch ? new Date(new Date(a.firstPunch).getTime() + 5.5*60*60*1000) : null;
        const lp = a.lastPunch ? new Date(new Date(a.lastPunch).getTime() + 5.5*60*60*1000) : null;
        output.push('  Date: ' + a.date.toISOString() + ' | dateIST: ' + dateIST.toISOString().substr(0,10) +
            ' | FP_IST: ' + (fp ? fp.toISOString().substr(11,5) : '-') +
            ' | LP_IST: ' + (lp ? lp.toISOString().substr(11,5) : '-') +
            ' | worked: ' + (a.workedDisplay || a.workedMinutes + 'm') +
            ' | status: ' + a.status +
            ' | punches: ' + a.totalPunches);
    });
    
    fs.writeFileSync('investigate_output.txt', output.join('\n'));
    console.log('Output written to investigate_output.txt');
    process.exit(0);
}

investigate();

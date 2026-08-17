const holidays = [
  { name: 'New Year’s Day', date: new Date('2026-01-01T00:00:00.000Z'), isRecurring: false },
  { name: 'Republic Day', date: new Date('2026-01-26T00:00:00.000Z'), isRecurring: false }
];

const day1 = new Date('2026-01-01T00:00:00.000Z');
const day2 = new Date('2026-01-01T18:30:00.000Z'); // if constructed without Z or adjusting

function testDay(loopDay) {
    console.log('Testing for:', loopDay.toString(), 'ISO:', loopDay.toISOString());
    let holiday = holidays.find(h => {
        const hDate = new Date(h.date);
        const match = h.isRecurring 
            ? (hDate.getMonth() === loopDay.getMonth() && hDate.getDate() === loopDay.getDate()) 
            : hDate.toDateString() === loopDay.toDateString();
        console.log(` Comparing hDate ${hDate.toDateString()} with loopDay ${loopDay.toDateString()} -> match: ${match}`);
        return match;
    });
    console.log(' Matched Holiday:', holiday ? holiday.name : 'None');
}

testDay(new Date('2026-01-01'));
testDay(new Date('2026-01-26'));

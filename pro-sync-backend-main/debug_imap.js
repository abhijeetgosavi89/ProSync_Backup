
const { ImapFlow } = require('imapflow');
require('dotenv').config();

async function debugImap() {
    const config = {
        host: process.env.EMAIL_HOST || 'imap.gmail.com',
        port: parseInt(process.env.EMAIL_PORT || '993'),
        secure: true,
        auth: {
            user: process.env.EMAIL_USER,
            pass: process.env.EMAIL_PASS
        },
        logger: false
    };

    const client = new ImapFlow(config);

    try {
        console.log('Connecting to IMAP...');
        await client.connect();
        console.log('Connected!');

        const lock = await client.getMailboxLock('INBOX');
        try {
            console.log('Mailbox locked. Fetching status...');
            const status = await client.status('INBOX', { messages: true, recent: true, unseen: true });
            console.log('Mailbox Status:', status);

            console.log('Fetching last 10 messages...');
            // Fetch last 10 messages
            // We use '1:*' to get everything, but rely on the iterator or range if possible.
            // imapflow fetch returns an async generator.
            const messages = client.fetch('1:*', { envelope: true, flags: true, source: false, uid: true });

            let allMessages = [];

            for await (const msg of messages) {
                allMessages.push(msg);
            }

            // Get last 10
            const recent = allMessages.slice(-10);

            console.log(`Found ${allMessages.length} total messages. Showing last ${recent.length}:`);

            for (const msg of recent) {
                console.log('------------------------------------------------');
                console.log(`UID: ${msg.uid}`);
                console.log(`Seq: ${msg.seq}`);
                console.log(`Flags: ${Array.from(msg.flags).join(', ')}`);
                console.log(`Date: ${msg.envelope.date}`); // Envelope date is from the email header
                console.log(`Subject: ${msg.envelope.subject}`);
                if (msg.envelope.from && msg.envelope.from.length > 0) {
                    console.log(`From: ${msg.envelope.from.map(f => `${f.name} <${f.address}>`).join(', ')}`);
                }
            }

        } finally {
            lock.release();
        }

        await client.logout();

    } catch (err) {
        console.error('Error:', err);
    }
}

debugImap();

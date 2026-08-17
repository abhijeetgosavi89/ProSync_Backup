/**
 * 📧 Email Integration Test Script
 * 
 * Tests IMAP connection to Gmail and reads recent emails.
 * Run with: npx ts-node src/test-email.ts
 */

const { ImapFlow } = require('imapflow');
const { simpleParser } = require('mailparser');

const GMAIL_CONFIG = {
    host: 'imap.gmail.com',
    port: 993,
    secure: true,
    auth: {
        user: process.env.EMAIL_USER || 'prosynctool@gmail.com',
        pass: process.env.EMAIL_PASS || 'kwii yivg kclk hjfc'
    },
    logger: false
};

async function testEmailConnection() {
    console.log('');
    console.log('='.repeat(60));
    console.log('📧 ProSync Email Integration - Connection Test');
    console.log('='.repeat(60));
    console.log(`📬 Account: ${GMAIL_CONFIG.auth.user}`);
    console.log(`🔌 Server:  ${GMAIL_CONFIG.host}:${GMAIL_CONFIG.port}`);
    console.log('');

    const client = new ImapFlow(GMAIL_CONFIG);

    try {
        // Step 1: Connect
        console.log('🔄 Step 1: Connecting to IMAP server...');
        await client.connect();
        console.log('✅ Connected successfully!\n');

        // Step 2: Open INBOX
        console.log('🔄 Step 2: Opening INBOX...');
        const lock = await client.getMailboxLock('INBOX');

        try {
            const mailbox = client.mailbox;
            console.log(`✅ INBOX opened!`);
            console.log(`   📊 Total messages: ${mailbox.exists}`);
            console.log(`   📨 Unseen:         ${mailbox.unseen || 'N/A'}`);
            console.log('');

            // Step 3: Fetch latest 5 emails (any status)
            console.log('🔄 Step 3: Fetching latest 10 emails...');
            console.log('-'.repeat(60));

            let count = 0;
            const totalMessages = mailbox.exists || 0;
            const startSeq = Math.max(1, totalMessages - 9); // Last 10

            if (totalMessages === 0) {
                console.log('   📭 Inbox is empty!');
            } else {
                const messages = client.fetch(`${startSeq}:*`, {
                    source: true,
                    envelope: true,
                    uid: true,
                    flags: true
                });

                const emailList: any[] = [];

                for await (const message of messages) {
                    try {
                        const parsed = await simpleParser(message.source);
                        const isUnread = !message.flags.has('\\Seen');

                        emailList.push({
                            uid: message.uid,
                            subject: parsed.subject || '(No Subject)',
                            from: parsed.from?.value?.[0]?.address || 'unknown',
                            fromName: parsed.from?.value?.[0]?.name || '',
                            date: parsed.date?.toISOString() || 'Unknown',
                            unread: isUnread,
                            hasAttachments: (parsed.attachments?.length || 0) > 0,
                            bodyPreview: (parsed.text || '').substring(0, 100).replace(/\n/g, ' '),
                            messageId: parsed.messageId || 'N/A'
                        });

                        count++;
                    } catch (parseError) {
                        console.log(`   ❌ Error parsing UID ${message.uid}`);
                    }
                }

                // Print newest first
                emailList.reverse();

                for (const email of emailList) {
                    const flag = email.unread ? '🔴 NEW' : '⚪';
                    const attach = email.hasAttachments ? '📎' : '';
                    console.log(`   ${flag} ${attach}`);
                    console.log(`   Subject:  ${email.subject}`);
                    console.log(`   From:     ${email.fromName} <${email.from}>`);
                    console.log(`   Date:     ${email.date}`);
                    console.log(`   Preview:  ${email.bodyPreview || '(empty)'}...`);
                    console.log(`   UID:      ${email.uid} | MsgID: ${email.messageId?.substring(0, 40)}`);
                    console.log('-'.repeat(60));
                }

                console.log(`\n📊 Summary: ${count} emails fetched (${emailList.filter(e => e.unread).length} unread)`);
            }

            // Step 4: Check for wildcard matches
            console.log('\n🔄 Step 4: Testing wildcard matching...');
            const wildcards = ['(Task Update)', '(New Task)', '(Task Completed)'];

            console.log(`   Wildcards to check: ${wildcards.join(', ')}`);

            // Re-fetch to check subjects for wildcards
            if (totalMessages > 0) {
                const reMessages = client.fetch(`${startSeq}:*`, { envelope: true });
                let wildcardMatches = 0;

                for await (const msg of reMessages) {
                    const subject = msg.envelope?.subject || '';
                    for (const wc of wildcards) {
                        if (subject.toLowerCase().includes(wc.toLowerCase())) {
                            console.log(`   ✅ MATCH: "${subject}" → ${wc}`);
                            wildcardMatches++;
                        }
                    }
                }

                if (wildcardMatches === 0) {
                    console.log(`   ℹ️  No wildcard matches found in recent emails.`);
                    console.log(`   💡 Tip: Send a test email with subject like "MW26-12345 (Task Update) - Test"`);
                }
            }

        } finally {
            lock.release();
        }

        // Step 5: Disconnect
        await client.logout();
        console.log('\n✅ Disconnected cleanly.');
        console.log('\n🎉 EMAIL CONNECTION TEST PASSED!');
        console.log('   The integration can successfully:');
        console.log('   ✅ Connect to Gmail via IMAP');
        console.log('   ✅ Authenticate with App Password');
        console.log('   ✅ Open and read INBOX');
        console.log('   ✅ Parse email headers, body, and attachments');
        console.log('   ✅ Check for wildcard patterns');

    } catch (error: any) {
        console.error('\n❌ CONNECTION FAILED!');
        console.error(`   Error: ${error.message}`);

        if (error.message?.includes('AUTHENTICATIONFAILED')) {
            console.error('\n   🔐 Fix: Check EMAIL_USER and EMAIL_PASS in .env');
            console.error('   💡 For Gmail, you need an App Password (not regular password)');
            console.error('   📌 Go to: https://myaccount.google.com/apppasswords');
        } else if (error.message?.includes('ECONNREFUSED') || error.message?.includes('ENOTFOUND')) {
            console.error('\n   🌐 Fix: Check your internet connection and EMAIL_HOST');
        } else {
            console.error('\n   Stack:', error.stack);
        }

        process.exit(1);
    }

    process.exit(0);
}

// Load .env
require('dotenv').config();
testEmailConnection();

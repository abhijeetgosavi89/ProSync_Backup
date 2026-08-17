const { chromium } = require('playwright');
(async () => {
    try {
        console.log('Testing Playwright launch...');
        const browser = await chromium.launch({ 
            headless: true,
            args: ['--no-sandbox', '--disable-setuid-sandbox'] 
        });
        console.log('Browser launched successfully!');
        await browser.close();
        console.log('Browser closed successfully!');
        process.exit(0);
    } catch (e) {
        console.error('Playwright launch failed:', e);
        process.exit(1);
    }
})();

require('dotenv').config();
const { createServer } = require('https');
const { parse } = require('url');
const next = require('next');
const fs = require('fs');
const path = require('path');

const dev = process.env.NODE_ENV !== 'production';
const hostname = 'localhost';
const port = parseInt(process.env.PORT || '443', 10);

// SSL Certificate paths - supports Let's Encrypt (production) and mkcert (local)
let httpsOptions = {};
try {
    // Let's Encrypt paths (production)
    const letsEncryptKey = process.env.SSL_KEY_PATH || '/etc/letsencrypt/live/prosync.stepron.com/privkey.pem';
    const letsEncryptCert = process.env.SSL_CERT_PATH || '/etc/letsencrypt/live/prosync.stepron.com/fullchain.pem';

    // Local mkcert paths (fallback)
    const localKeyPath = path.join(__dirname, 'certificates', 'localhost+3-key.pem');
    const localCertPath = path.join(__dirname, 'certificates', 'localhost+3.pem');

    if (fs.existsSync(letsEncryptKey) && fs.existsSync(letsEncryptCert)) {
        httpsOptions = {
            key: fs.readFileSync(letsEncryptKey),
            cert: fs.readFileSync(letsEncryptCert),
        };
        console.log("✅ Let's Encrypt SSL Certificates loaded successfully");
    } else if (fs.existsSync(localKeyPath) && fs.existsSync(localCertPath)) {
        httpsOptions = {
            key: fs.readFileSync(localKeyPath),
            cert: fs.readFileSync(localCertPath),
        };
        console.log("✅ Local SSL Certificates loaded successfully");
    } else {
        console.warn("⚠️ SSL Certificates not found. Falling back to HTTP error page.");
    }
} catch (err) {
    console.error("❌ Error loading SSL certificates:", err);
}


const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

app.prepare().then(() => {
    if (!httpsOptions.key || !httpsOptions.cert) {
        // Fallback to HTTP for error visibility and to prevent PM2 crash
        const { createServer: createHttpServer } = require('http');
        createHttpServer(async (req, res) => {
            res.statusCode = 503;
            res.setHeader('Content-Type', 'text/html');
            res.end(`
                <div style="font-family: sans-serif; text-align: center; padding: 50px;">
                    <h1 style="color: #dc3545;">🔒 SSL Certificates Missing</h1>
                    <p>The application is configured for HTTPS but the certificate files are missing on this machine.</p>
                    <div style="background: #f8f9fa; padding: 20px; border-radius: 5px; display: inline-block; text-align: left;">
                        <code>Missing: localhost+3.pem & localhost+3-key.pem</code><br>
                        <code>Path: step-track-main/certificates/</code>
                    </div>
                    <p>Please run the <b>mkcert</b> generation commands on the server.</p>
                </div>
            `);
        }).listen(port, () => {
            console.error(`
┌──────────────────────────────────────────────────────────┐
│ ❌ FATAL: SSL Certificates Missing                        │
│ Frontend started on HTTP port ${port} for error reporting.  │
└──────────────────────────────────────────────────────────┘
`);
        });
        return;
    }

    createServer(httpsOptions, async (req, res) => {
        try {
            const parsedUrl = parse(req.url, true);
            await handle(req, res, parsedUrl);
        } catch (err) {
            console.error('Error occurred handling', req.url, err);
            res.statusCode = 500;
            res.end('Internal Server Error');
        }
    })
        .once('error', (err) => {
            console.error(err);
            process.exit(1);
        })
        .listen(port, () => {
            console.log(`
╔══════════════════════════════════════════════════════════╗
║   🔒 HTTPS Server Ready                                  ║
║   🌐 URL: https://${hostname}:${port}                           ║
║   📌 Mode: ${dev ? 'Development' : 'Production'}                                 ║
╚══════════════════════════════════════════════════════════╝
`);
        });
});

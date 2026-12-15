const http = require('http');
const fs = require('fs');
const path = require('path');

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;

  for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const separator = trimmed.indexOf('=');
    if (separator === -1) continue;

    const key = trimmed.slice(0, separator).trim();
    let value = trimmed.slice(separator + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

loadEnvFile(path.join(__dirname, '.env'));

const PORT = process.env.PORT || 3000;
const PAYMEGATE_API_KEY = process.env.PAYMEGATE_API_KEY;
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS ||
  'https://venmoappay.github.io,http://localhost:3000')
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean);
const PAYMEGATE_API_URL = "https://api.paymegate.com/v1/orders";
const DEFAULT_BACK_URL = "https://venmo.com"; // Paymegate requires a public HTTPS URL

const MIME_TYPES = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.url === '/api/health' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      success: true,
      configured: Boolean(PAYMEGATE_API_KEY)
    }));
    return;
  }

  // API Endpoint: POST /api/create-order
  if (req.url === '/api/create-order' && req.method === 'POST') {
    if (!PAYMEGATE_API_KEY) {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        success: false,
        message: 'Payment gateway is not configured. Set PAYMEGATE_API_KEY on the server.'
      }));
      return;
    }

    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', async () => {
      try {
        const payload = JSON.parse(body || '{}');
        const amount = parseFloat(payload.amount || "0");

        if (!amount || amount <= 0) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, message: 'Please enter an amount greater than $0.00' }));
          return;
        }

        const externalId = payload.externalId || ('venmo_' + Date.now());
        
        // Ensure backUrl is a public HTTPS URL as required by Paymegate
        let backUrl = payload.backUrl;
        if (!backUrl || !backUrl.startsWith('https://')) {
          backUrl = DEFAULT_BACK_URL;
        }

        const orderData = {
          externalId: externalId,
          amount: amount.toFixed(2),
          currency: 'USD',
          paymentMethodsKeys: ['*'],
          backUrl: backUrl,
          customer: {
            email: payload.customer?.email || 'customer@example.com',
            fullName: payload.customer?.fullName || 'Valued Customer'
          },
          metadata: payload.metadata || {
            note: payload.note || 'Venmo payment',
            cartId: externalId,
            workspaceId: 'venmo_pay'
          }
        };

        const response = await fetch(PAYMEGATE_API_URL, {
          method: 'POST',
          headers: {
            'X-API-Key': PAYMEGATE_API_KEY,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(orderData)
        });

        const data = await response.json();

        if (!response.ok) {
          const detail = data.error?.details?.issues?.[0]?.message || data.error?.message || data.message || `Status ${response.status}`;
          res.writeHead(response.status, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, message: detail }));
          return;
        }

        const checkoutUrl = data.data?.checkoutUrl || data.checkoutUrl;
        const orderId = data.data?.orderUUID || data.data?.id || data.id || externalId;

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          success: true,
          checkoutUrl: checkoutUrl,
          orderId: orderId,
          data: data.data || data
        }));
      } catch (err) {
        console.error('Paymegate Gateway Error:', err);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, message: err.message || 'Server error' }));
      }
    });
    return;
  }

  // Serve static files
  let reqPath = req.url.split('?')[0];
  if (reqPath === '/' || reqPath === '' || reqPath === '/Index.html') {
    reqPath = '/index.html';
  }

  const filePath = path.join(__dirname, decodeURIComponent(reqPath));

  if (!filePath.startsWith(__dirname)) {
    res.writeHead(403);
    res.end('Access Denied');
    return;
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('404 Not Found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    res.writeHead(200, { 'Content-Type': contentType });
    fs.createReadStream(filePath).pipe(res);
  });
});

server.listen(PORT, () => {
  console.log(`\n=================================================`);
  console.log(`🚀 Venmo Pay server running at: http://localhost:${PORT}`);
  console.log(`💳 Paymegate Gateway integration ACTIVE`);
  console.log(`=================================================\n`);
});

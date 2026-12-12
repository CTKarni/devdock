const express = require('express');
const path = require('node:path');
const app = express();

app.use(express.json());
// Serve only public assets, never server code or local configuration.
app.get(['/', '/index.html'], (req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get(['/smart-grid.html', '/privacy.html', '/terms.html', '/studio.css'],
  (req, res) => res.sendFile(path.join(__dirname, req.path)));
app.use('/images', express.static(path.join(__dirname, 'images')));
app.get(['/favicon.ico', '/favicon-16x16.png', '/favicon-32x32.png',
  '/favicon-180x180.png', '/favicon-192x192.png', '/favicon-512x512.png'],
  (req, res) => res.sendFile(path.join(__dirname, req.path)));

app.post('/api/contact', async (req, res) => {
  try {
    // Dynamically import the Vercel serverless function (which uses ESM)
    const contactModule = await import('./api/contact.js');
    const handler = contactModule.default;

    // Mock the Vercel response object
    const vercelRes = {
      status: (code) => {
        res.status(code);
        return vercelRes;
      },
      json: (data) => {
        res.json(data);
        return vercelRes;
      }
    };

    await handler(req, vercelRes);
  } catch (err) {
    console.error('API Error:', err);
    res.status(500).json({ error: 'Serverless function execution failed.' });
  }
});

const PORT = process.env.PORT || 3000;
if (require.main === module) app.listen(PORT, '127.0.0.1', () => {
  console.log('==================================================');
  console.log(`DEVDOCK DEV SERVER STARTED`);
  console.log(`Access Portal: http://localhost:${PORT}`);
  console.log('==================================================');
});

module.exports = app;

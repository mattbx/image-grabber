// Tiny fixture server for the end-to-end test.
const http = require('http');
const fs = require('fs');
const path = require('path');

// A real 2x2 PNG so Chrome treats responses as images.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP4z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==',
  'base64'
);

function start() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    const p = url.pathname;
    if (p === '/' || p === '/page.html' || p === '/lightbox.html') {
      res.writeHead(200, { 'content-type': 'text/html' });
      const file = p === '/lightbox.html' ? 'lightbox.html' : 'page.html';
      return res.end(fs.readFileSync(path.join(__dirname, 'fixtures', file)));
    }
    if (p.startsWith('/img/') || p.startsWith('/images/')) {
      res.writeHead(200, { 'content-type': 'image/png' });
      return res.end(PNG);
    }
    if (p === '/attachment.php') {
      res.writeHead(200, { 'content-type': 'image/png' });
      return res.end(PNG);
    }
    if (p === '/show/7/photo.jpg') {
      res.writeHead(200, { 'content-type': 'text/html' });
      return res.end(
        '<html><head><meta property="og:image" content="/img/og-wrong.png"></head><body>' +
          '<img src="/img/logo.png"><img id="image" class="image-img" src="/images/7/photo-full.png"></body></html>'
      );
    }
    if (p === '/og/3') {
      res.writeHead(200, { 'content-type': 'text/html' });
      return res.end('<html><head><meta property="og:image" content="/images/og-full.png"></head><body>ad</body></html>');
    }
    if (p === '/blocked/pic.jpg') {
      res.writeHead(200, { 'content-type': 'text/html' });
      return res.end('<html><body>Hotlinking not allowed</body></html>');
    }
    if (p === '/thread/9') {
      res.writeHead(200, { 'content-type': 'text/html' });
      return res.end('<html><body><h1>Some thread</h1><img src="/img/smiley.png"></body></html>');
    }
    res.writeHead(404);
    res.end();
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

module.exports = { start };

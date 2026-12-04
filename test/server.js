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
    const pages = { '/': 'page.html', '/page.html': 'page.html', '/lightbox.html': 'lightbox.html', '/album.html': 'album.html' };
    if (pages[p]) {
      res.writeHead(200, { 'content-type': 'text/html' });
      return res.end(fs.readFileSync(path.join(__dirname, 'fixtures', pages[p])));
    }
    if (p.startsWith('/img/') || p.startsWith('/images/') || p.startsWith('/thumbs/')) {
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
    // Album site: photo pages, with and without the main image marked up as #zoom.
    if (p === '/photo/100') {
      res.writeHead(200, { 'content-type': 'text/html' });
      return res.end(
        '<html><head><meta property="og:image" content="http://t3.pixhost.cc/thumbs/7563/100__001.jpg"></head><body>' +
          '<div class="photoContainer"><a href="/album/1">Back to gallery</a>' +
          '<img id="zoom" src="http://img3.pixhost.cc/images/7563/100__001.jpg"></div></body></html>'
      );
    }
    if (p === '/photo/101') {
      res.writeHead(200, { 'content-type': 'text/html' });
      return res.end('<html><body><div id="ag">Are you 18?</div></body></html>');
    }
    // The lightbox iframe: the photo with a transparent decoy layer on top.
    if (p === '/iframe_image.php') {
      const decoy =
        url.searchParams.get('decoy') === 'file'
          ? '/blank.svg'
          : 'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2210%22%20height%3D%2210%22%2F%3E';
      res.writeHead(200, { 'content-type': 'text/html' });
      return res.end(
        '<html><body style="margin:0"><div style="position:relative;width:500px;height:400px">' +
          '<img id="real" src="http://img3.pixhost.cc/images/7563/100__001.jpg" style="width:100%;height:100%;display:block">' +
          `<img id="decoy" src="${decoy}" style="position:absolute;inset:0;width:100%;height:100%">` +
          '</div></body></html>'
      );
    }
    if (p === '/blank.svg' || p === '/placeholder.svg') {
      res.writeHead(200, { 'content-type': 'image/svg+xml' });
      return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>');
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

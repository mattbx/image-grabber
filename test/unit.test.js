const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../src/shared.js');

test('matchesCombo needs the exact modifiers', () => {
  const ev = (o) => ({ metaKey: false, altKey: false, ctrlKey: false, shiftKey: false, ...o });
  assert.equal(G.matchesCombo(ev({ metaKey: true }), 'meta'), true);
  assert.equal(G.matchesCombo(ev({ metaKey: true, shiftKey: true }), 'meta'), false);
  assert.equal(G.matchesCombo(ev({ metaKey: true, shiftKey: true }), 'meta+shift'), true);
  assert.equal(G.matchesCombo(ev({ altKey: true }), 'alt'), true);
  assert.equal(G.matchesCombo(ev({}), 'meta'), false);
  assert.equal(G.matchesCombo(ev({ metaKey: true }), 'off'), false);
});

test('isImageUrl looks at the path, not the query', () => {
  assert.equal(G.isImageUrl('https://a.com/x/photo.JPG'), true);
  assert.equal(G.isImageUrl('https://a.com/x/photo.webp?w=200'), true);
  assert.equal(G.isImageUrl('https://pixhost.to/show/1/abc.jpg'), true); // a page, caught later by the MIME check
  assert.equal(G.isImageUrl('https://a.com/attachment.php?id=1&x=.jpg'), false);
  assert.equal(G.isImageUrl('https://a.com/thread/123'), false);
  assert.equal(G.isImageUrl('not a url'), false);
});

test('largestFromSrcset picks the widest or densest candidate', () => {
  const base = 'https://a.com/p/';
  assert.equal(G.largestFromSrcset('s.jpg 320w, m.jpg 800w, l.jpg 1600w', base), 'https://a.com/p/l.jpg');
  assert.equal(G.largestFromSrcset('l.jpg 1600w,s.jpg 320w', base), 'https://a.com/p/l.jpg');
  assert.equal(G.largestFromSrcset('a.jpg, b.jpg 2x', base), 'https://a.com/p/b.jpg');
  assert.equal(G.largestFromSrcset('/only.png', base), 'https://a.com/only.png');
  assert.equal(G.largestFromSrcset('', base), null);
});

test('sanitizeFolder keeps a safe relative path', () => {
  assert.equal(G.sanitizeFolder('Forums'), 'Forums');
  assert.equal(G.sanitizeFolder(' Refs / Cars '), 'Refs/Cars');
  assert.equal(G.sanitizeFolder('/Users/me/Pictures'), 'Users/me/Pictures');
  assert.equal(G.sanitizeFolder('../../etc'), 'etc');
  assert.equal(G.sanitizeFolder('a:b*c?'), 'abc');
  assert.equal(G.sanitizeFolder('~/x.'), 'x');
  assert.equal(G.sanitizeFolder(''), '');
  assert.equal(G.sanitizeFolder('   '), '');
});

test('fileNameFor adds an extension from the MIME type when missing', () => {
  assert.equal(G.fileNameFor('photo.jpg', 'image/jpeg'), 'photo.jpg');
  assert.equal(G.fileNameFor('attachment', 'image/png'), 'attachment.png');
  assert.equal(G.fileNameFor('https://a.com/img/abc?x=1', 'image/webp; q=1'), 'abc.webp');
  assert.equal(G.fileNameFor('', 'image/gif'), 'image.gif');
  assert.equal(G.fileNameFor('attachment.php', 'image/jpeg'), 'attachment.jpg');
  assert.equal(G.fileNameFor('x.jpeg', 'image/jpeg'), 'x.jpeg');
});

test('hostMatches covers subdomains', () => {
  assert.equal(G.hostMatches('https://pixhost.to/show/1/a.jpg', ['pixhost.to']), true);
  assert.equal(G.hostMatches('https://img12.pixhost.to/images/1/a.jpg', ['pixhost.to']), true);
  assert.equal(G.hostMatches('https://notpixhost.to/', ['pixhost.to']), false);
  assert.equal(G.hostMatches('https://x.com/', []), false);
});

test('rewriteThumb knows pixhost and imgbox thumbnails', () => {
  assert.equal(
    G.rewriteThumb('https://t12.pixhost.to/thumbs/345/123_name.jpg'),
    'https://img12.pixhost.to/images/345/123_name.jpg'
  );
  assert.equal(
    G.rewriteThumb('https://thumbs2.imgbox.com/ab/cd/XyZ123_t.png'),
    'https://images2.imgbox.com/ab/cd/XyZ123_o.png'
  );
  assert.equal(
    G.rewriteThumb('https://t3.pixhost.cc/thumbs/7563/817828900__001.jpg'),
    'https://img3.pixhost.cc/images/7563/817828900__001.jpg'
  );
  assert.equal(G.rewriteThumb('https://a.com/x.jpg'), 'https://a.com/x.jpg');
});

test('isDecoySrc spots overlays and placeholders', () => {
  assert.equal(G.isDecoySrc('data:image/svg+xml,%3Csvg%20xmlns%3D%22http://www.w3.org/2000/svg%22/%3E'), true);
  assert.equal(G.isDecoySrc('data:image/gif;base64,R0lGODlhAQABAAAAACw='), true);
  assert.equal(G.isDecoySrc('https://a.com/static/blank.svg'), true);
  assert.equal(G.isDecoySrc('https://a.com/pix.gif', 1, 1), true);
  assert.equal(G.isDecoySrc('https://a.com/photo.jpg', 1200, 800), false);
  assert.equal(G.isDecoySrc(''), true);
});

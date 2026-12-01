// Unit tests for xoxocomic scraper parsing and URL normalization.
// Run with: npm test (from backend/)
'use strict';
const test = require('node:test');
const assert = require('node:assert');

const xoxo = require('../src/scrapers/xoxocomic');

test('xoxocomic module exports functions and class expected by server and factory', () => {
  assert.strictEqual(typeof xoxo.scrapeComic, 'function');
  assert.strictEqual(typeof xoxo.scrapeChapter, 'function');
  assert.strictEqual(typeof xoxo.XoxoComicScraper, 'function');
  assert.strictEqual(typeof xoxo.fetchChapterImageUrls, 'function');
  assert.strictEqual(typeof xoxo.fetchImageBytes, 'function');
});

test('normalizeComicUrl normalizes series, issue, and www URLs to canonical series URL', () => {
  assert.strictEqual(
    xoxo.normalizeComicUrl('https://xoxocomic.com/comic/spider-man-long-way-home'),
    'https://xoxocomic.com/comic/spider-man-long-way-home'
  );
  assert.strictEqual(
    xoxo.normalizeComicUrl('https://www.xoxocomic.com/comic/spider-man-long-way-home/issue-4/all'),
    'https://xoxocomic.com/comic/spider-man-long-way-home'
  );
  assert.strictEqual(
    xoxo.normalizeComicUrl('https://xoxocomic.com/comic/monstress?page=2'),
    'https://xoxocomic.com/comic/monstress'
  );
  assert.throws(() => xoxo.normalizeComicUrl('https://xoxocomic.com/'), /series or issue URL/i);
  assert.throws(() => xoxo.normalizeComicUrl('https://example.com/comic/foo'), /Not a xoxocomic/i);
});

test('normalizeChapterAllUrl appends /all cleanly for base, trailing slash, /all, and single-page URLs', () => {
  assert.strictEqual(
    xoxo.normalizeChapterAllUrl('https://xoxocomic.com/comic/monstress/issue-1'),
    'https://xoxocomic.com/comic/monstress/issue-1/all'
  );
  assert.strictEqual(
    xoxo.normalizeChapterAllUrl('https://xoxocomic.com/comic/monstress/issue-1/'),
    'https://xoxocomic.com/comic/monstress/issue-1/all'
  );
  assert.strictEqual(
    xoxo.normalizeChapterAllUrl('https://xoxocomic.com/comic/monstress/issue-1/all'),
    'https://xoxocomic.com/comic/monstress/issue-1/all'
  );
  assert.strictEqual(
    xoxo.normalizeChapterAllUrl('https://xoxocomic.com/comic/monstress/issue-1/5'),
    'https://xoxocomic.com/comic/monstress/issue-1/all'
  );
});

test('parseComicPageHtml extracts title, deduplicated chapters, and pagination maxPage', () => {
  const sampleHtml = `
    <html><body>
      <h1>Spider-Man &amp; Friends (2026-) Comic</h1>
      <section id="nt_listchapter">
        <div class="col-xs-5 chapter"><a href="https://xoxocomic.com/comic/spidey/issue-2">Spider-Man Issue #2</a></div>
        <div class="col-xs-5 chapter"><a href="/comic/spidey/issue-1">Spider-Man Issue #1</a></div>
        <div class="col-xs-5 chapter"><a href="https://xoxocomic.com/comic/spidey/issue-1">Spider-Man Issue #1</a></div>
        <ul class="pagination">
          <li><a href="spidey?page=2">2</a></li>
          <li><a href="spidey?page=3">3</a></li>
        </ul>
      </section>
    </body></html>
  `;
  const parsed = xoxo.parseComicPageHtml(sampleHtml, 'https://xoxocomic.com/comic/spidey');
  assert.strictEqual(parsed.comicTitle, 'Spider-Man & Friends (2026-)');
  assert.strictEqual(parsed.maxPage, 3);
  assert.deepStrictEqual(parsed.chapters, [
    { title: 'Spider-Man Issue #2', url: 'https://xoxocomic.com/comic/spidey/issue-2' },
    { title: 'Spider-Man Issue #1', url: 'https://xoxocomic.com/comic/spidey/issue-1' },
  ]);
});

test('parseChapterImagesHtml extracts data-original image URLs and ignores placeholders/site assets', () => {
  const sampleHtml = `
    <div id="page_1" class="page-chapter">
      <img class="lazy" src="data:image/png;base64,AAA" data-original="https://xoxocomic.com/comic/s/issue-1/99/1.jpg" />
    </div>
    <div id="page_2" class="page-chapter">
      <img class="lazy" src="data:image/png;base64,AAA" data-original="https://xoxocomic.com/comic/s/issue-1/99/2.jpg" />
    </div>
    <img src="https://xoxocomic.com/images/sites/logo.png" />
  `;
  const imgs = xoxo.parseChapterImagesHtml(sampleHtml, 'https://xoxocomic.com/comic/s/issue-1/all');
  assert.deepStrictEqual(imgs, [
    'https://xoxocomic.com/comic/s/issue-1/99/1.jpg',
    'https://xoxocomic.com/comic/s/issue-1/99/2.jpg',
  ]);
});

test('sniffImageMime identifies real WebP/JPEG/PNG bytes even when server header lies', () => {
  const webpBuf = Buffer.concat([Buffer.from('RIFF\x00\x00\x00\x00WEBP', 'binary'), Buffer.alloc(8)]);
  const jpgBuf = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(12)]);
  const pngBuf = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(12)]);
  assert.strictEqual(xoxo.sniffImageMime(webpBuf, 'image/jpeg'), 'image/webp');
  assert.strictEqual(xoxo.sniffImageMime(jpgBuf, 'image/png'), 'image/jpeg');
  assert.strictEqual(xoxo.sniffImageMime(pngBuf, 'image/jpeg'), 'image/png');
});

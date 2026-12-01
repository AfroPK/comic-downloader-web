// backend/src/scrapers/xoxocomic.js
// HTTP-based scraper for xoxocomic.com: parses series pages (including chapter
// pagination), extracts all-pages issue image URLs, and fetches verified image
// bytes without browser ad-redirect hijacks.

const BASE_URL = 'https://xoxocomic.com';
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36';
const MAX_PAGINATION_PAGES = 30;
const FETCH_TIMEOUT_MS = 25000;

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;|&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)))
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTags(html) {
  return decodeHtmlEntities(String(html || '').replace(/<[^>]*>/g, ' '));
}

function normalizeComicUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    throw new Error('Invalid xoxocomic.com URL.');
  }

  const host = parsed.hostname.toLowerCase();
  if (host !== 'xoxocomic.com' && !host.endsWith('.xoxocomic.com')) {
    throw new Error(`Not a xoxocomic.com URL: ${rawUrl}`);
  }

  const match = parsed.pathname.match(/^\/comic\/([^/?#]+)/i);
  if (!match) {
    throw new Error(
      'Please paste a xoxocomic.com series or issue URL (e.g. https://xoxocomic.com/comic/series-name).'
    );
  }

  return `${BASE_URL}/comic/${match[1]}`;
}

function normalizeChapterAllUrl(chapterUrl) {
  let parsed;
  try {
    parsed = new URL(String(chapterUrl || '').trim(), BASE_URL);
  } catch {
    throw new Error(`Invalid chapter URL: ${chapterUrl}`);
  }

  let pathname = parsed.pathname.replace(/\/+$/, '');
  // Strip trailing /all or single-page number (/1, /2, ...) while keeping /issue-N
  pathname = pathname.replace(/\/all$/i, '');
  pathname = pathname.replace(/(\/[^/]+)\/\d+$/, '$1');

  return `${BASE_URL}${pathname}/all`;
}

function resolveUrl(href, baseUrl = BASE_URL) {
  try {
    return new URL(href, baseUrl).toString();
  } catch {
    return '';
  }
}

function parseComicPageHtml(html, comicUrl) {
  const source = String(html || '');

  // Extract series title from <h1>
  let comicTitle = 'Unknown Comic';
  const h1Match = source.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  if (h1Match) {
    const cleaned = stripTags(h1Match[1]).replace(/\s+Comic$/i, '').trim();
    if (cleaned && cleaned !== '404!') {
      comicTitle = cleaned;
    }
  }

  // Scope chapter extraction to #nt_listchapter when present
  let listRegion = source;
  const listStart = source.search(/id=["']nt_listchapter["']/i);
  if (listStart !== -1) {
    const afterStart = source.slice(listStart);
    const sectionEnd = afterStart.search(/<\/section>|<div[^>]+id=["'](?:comments|footer)["']/i);
    listRegion = sectionEnd !== -1 ? afterStart.slice(0, sectionEnd) : afterStart;
  }

  const chapters = [];
  const seen = new Set();

  const chapterDivRegex =
    /<div[^>]+class=["'][^"']*\bchapter\b[^"']*["'][^>]*>[\s\S]*?<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match;
  while ((match = chapterDivRegex.exec(listRegion)) !== null) {
    const href = resolveUrl(match[1].trim(), comicUrl);
    const title = stripTags(match[2]);
    if (href && title && !seen.has(href)) {
      seen.add(href);
      chapters.push({ title, url: href });
    }
  }

  // Fallback: match direct issue links under /comic/<slug>/... if markup changes slightly
  if (chapters.length === 0) {
    const slugMatch = comicUrl.match(/\/comic\/([^/?#]+)/i);
    if (slugMatch) {
      const slug = slugMatch[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const linkRegex = new RegExp(
        `<a[^>]+href=["']((?:https?:\\/\\/[^"']*xoxocomic\\.com)?\\/comic\\/${slug}\\/[^"'?#]+)["'][^>]*>([\\s\\S]*?)<\\/a>`,
        'gi'
      );
      while ((match = linkRegex.exec(listRegion)) !== null) {
        const href = resolveUrl(match[1].trim(), comicUrl);
        const title = stripTags(match[2]);
        if (href && title && !seen.has(href) && !/\.(jpg|jpeg|png|webp)$/i.test(href)) {
          seen.add(href);
          chapters.push({ title, url: href });
        }
      }
    }
  }

  // Detect highest page number in pagination links (e.g. ?page=2)
  let maxPage = 1;
  const pageRegex = /[?&]page=(\d+)/gi;
  while ((match = pageRegex.exec(listRegion)) !== null) {
    const num = parseInt(match[1], 10);
    if (Number.isFinite(num) && num > maxPage) {
      maxPage = num;
    }
  }

  return { comicTitle, chapters, maxPage };
}

function parseChapterImagesHtml(html, pageUrl = BASE_URL) {
  const source = String(html || '');
  const images = [];
  const seen = new Set();

  // Primary: images inside .page-chapter containers
  const blockRegex = /<div[^>]+class=["'][^"']*page-chapter[^"']*["'][^>]*>[\s\S]*?<img([^>]+)>/gi;
  let match;
  while ((match = blockRegex.exec(source)) !== null) {
    const attrs = match[1];
    const urlMatch =
      attrs.match(/data-original=["']([^"']+)["']/i) ||
      attrs.match(/data-src=["']([^"']+)["']/i) ||
      attrs.match(/\bsrc=["']([^"']+)["']/i);
    if (!urlMatch) continue;

    const raw = urlMatch[1].trim();
    if (!raw || raw.startsWith('data:') || raw.includes('/images/sites/')) continue;

    const resolved = resolveUrl(raw, pageUrl);
    if (resolved && !seen.has(resolved)) {
      seen.add(resolved);
      images.push(resolved);
    }
  }

  // Fallback: any img[data-original] on the page excluding site UI assets
  if (images.length === 0) {
    const fallbackRegex = /<img[^>]+data-original=["']([^"']+)["'][^>]*>/gi;
    while ((match = fallbackRegex.exec(source)) !== null) {
      const raw = match[1].trim();
      if (!raw || raw.startsWith('data:') || raw.includes('/images/sites/') || raw.includes('/images/series/')) {
        continue;
      }
      const resolved = resolveUrl(raw, pageUrl);
      if (resolved && !seen.has(resolved)) {
        seen.add(resolved);
        images.push(resolved);
      }
    }
  }

  return images;
}

async function fetchHtml(url, referer = `${BASE_URL}/`) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        Referer: referer,
      },
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} loading ${url}`);
    }
    return await response.text();
  } finally {
    clearTimeout(timer);
  }
}

function sniffImageMime(buffer, fallback = 'image/jpeg') {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return fallback;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return 'image/png';
  if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (buffer.toString('ascii', 0, 4) === 'GIF8') return 'image/gif';
  return fallback;
}

async function fetchImageBytes(imgUrl, referer = `${BASE_URL}/`) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(imgUrl, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        Referer: referer,
      },
    });

    if (!response.ok) {
      return { ok: false, reason: `HTTP ${response.status}` };
    }

    const headerType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!headerType.startsWith('image/')) {
      return { ok: false, reason: 'html-response', contentType: headerType };
    }

    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length < 100) {
      return { ok: false, reason: 'too-small' };
    }

    const contentType = sniffImageMime(buffer, headerType);
    return { ok: true, buffer, contentType };
  } catch (err) {
    return { ok: false, reason: err.message };
  } finally {
    clearTimeout(timer);
  }
}

async function scrapeComic(rawUrl) {
  const comicUrl = normalizeComicUrl(rawUrl);
  console.log(`[xoxocomic] Scraping comic: ${comicUrl}`);

  const firstHtml = await fetchHtml(comicUrl);
  const firstPage = parseComicPageHtml(firstHtml, comicUrl);

  const allChapters = [...firstPage.chapters];
  const seen = new Set(allChapters.map((c) => c.url));
  const totalPages = Math.min(firstPage.maxPage, MAX_PAGINATION_PAGES);

  if (totalPages > 1) {
    console.log(`[xoxocomic] Detected ${totalPages} chapter list pages, fetching remaining pages...`);
    for (let pageNum = 2; pageNum <= totalPages; pageNum++) {
      try {
        const pageUrl = `${comicUrl}?page=${pageNum}`;
        const pageHtml = await fetchHtml(pageUrl, comicUrl);
        const parsed = parseComicPageHtml(pageHtml, comicUrl);
        for (const ch of parsed.chapters) {
          if (!seen.has(ch.url)) {
            seen.add(ch.url);
            allChapters.push(ch);
          }
        }
      } catch (err) {
        console.warn(`[xoxocomic] Failed to fetch chapter page ${pageNum}: ${err.message}`);
      }
    }
  }

  if (allChapters.length === 0) {
    throw new Error('No issues found on this xoxocomic.com page. Double-check the URL.');
  }

  // xoxocomic lists newest issues first; reverse so Issue #1 comes first.
  allChapters.reverse();

  console.log(`[xoxocomic] Found ${allChapters.length} issues for "${firstPage.comicTitle}"`);
  return {
    comicTitle: firstPage.comicTitle,
    chapters: allChapters,
  };
}

async function fetchChapterImageUrls(chapterUrl) {
  const allPagesUrl = normalizeChapterAllUrl(chapterUrl);
  console.log(`[xoxocomic] Loading chapter (all pages): ${allPagesUrl}`);
  const html = await fetchHtml(allPagesUrl, `${BASE_URL}/`);
  const imageUrls = parseChapterImagesHtml(html, allPagesUrl);
  return { allPagesUrl, imageUrls };
}

async function scrapeChapter(chapterUrl, onProgress = null) {
  const { allPagesUrl, imageUrls } = await fetchChapterImageUrls(chapterUrl);
  console.log(`[xoxocomic] Found ${imageUrls.length} image URLs on ${allPagesUrl}`);

  if (imageUrls.length === 0) {
    throw new Error('No images found for this chapter on xoxocomic.com.');
  }

  const base64Images = [];
  let htmlResponseCount = 0;

  for (let i = 0; i < imageUrls.length; i++) {
    const imgUrl = imageUrls[i];
    const res = await fetchImageBytes(imgUrl, allPagesUrl);

    if (!res.ok) {
      if (res.reason === 'html-response') {
        htmlResponseCount++;
        // Fail fast if the first 5 pages all return HTML 404 pages on xoxocomic's origin
        if (base64Images.length === 0 && htmlResponseCount >= Math.min(5, imageUrls.length)) {
          throw new Error(
            'xoxocomic.com is returning missing/404 pages for this issue on their image server. Try another issue or use batcave.biz.'
          );
        }
      }
      console.warn(`[xoxocomic] Skipped image ${i + 1}/${imageUrls.length} (${res.reason}): ${imgUrl}`);
      continue;
    }

    const b64 = res.buffer.toString('base64');
    base64Images.push(`data:${res.contentType};base64,${b64}`);
    if (onProgress) onProgress(base64Images.length, imageUrls.length);
  }

  if (base64Images.length === 0) {
    if (htmlResponseCount > 0) {
      throw new Error(
        'xoxocomic.com is returning missing/404 pages for this issue on their image server. Try another issue or use batcave.biz.'
      );
    }
    throw new Error('Failed to download any valid images for this chapter.');
  }

  console.log(`[xoxocomic] Downloaded ${base64Images.length}/${imageUrls.length} images`);
  return { images: base64Images };
}

class XoxoComicScraper {
  async scrapeComic(url) {
    return scrapeComic(url);
  }

  async scrapeChapter(chapterUrl, onProgress = null) {
    return scrapeChapter(chapterUrl, onProgress);
  }
}

module.exports = {
  XoxoComicScraper,
  scrapeComic,
  scrapeChapter,
  normalizeComicUrl,
  normalizeChapterAllUrl,
  parseComicPageHtml,
  parseChapterImagesHtml,
  fetchChapterImageUrls,
  fetchImageBytes,
  sniffImageMime,
};

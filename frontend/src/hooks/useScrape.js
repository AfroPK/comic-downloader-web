import { useState, useCallback, useEffect } from 'react';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';
const RECENT_STORAGE_KEY = 'comic_downloader_recent_v1';
const MAX_RECENT = 5;

// Poll fetches must never hit the HTTP cache: the server returns JSON with an
// ETag, and a cached "pending" body would make the poller miss the real
// "done" transition.
const NO_STORE = { cache: 'no-store' };

function loadRecentComics() {
  try {
    const raw = window.localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}

function saveRecentComic(entry) {
  try {
    const existing = loadRecentComics().filter((item) => item.url !== entry.url);
    const updated = [entry, ...existing].slice(0, MAX_RECENT);
    window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(updated));
    return updated;
  } catch {
    return [];
  }
}

function dataUrlToBlob(dataUrl) {
  const [header, base64] = dataUrl.split(',');
  const mime = header.match(/:(.*?);/)?.[1] || 'image/jpeg';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function sanitizeFileName(str) {
  return str.replace(/[^a-zA-Z0-9#_-]/g, '').slice(0, 120) || 'chapter';
}

// Re-encode a page to JPEG. Pages from these sites are often served as WebP,
// which many CBZ readers can't display — the archive then looks "empty". JPEG
// opens everywhere. Falls back to the original bytes if conversion fails.
async function toJpegBlob(blob) {
  try {
    const bmp = await createImageBitmap(blob);
    const canvas = document.createElement('canvas');
    canvas.width = bmp.width;
    canvas.height = bmp.height;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bmp, 0, 0);
    if (bmp.close) bmp.close();
    const out = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.92));
    return out || blob;
  } catch {
    return blob;
  }
}

function extForBlob(blob) {
  const t = (blob.type || '').split('/')[1] || 'jpg';
  return t === 'jpeg' ? 'jpg' : t;
}

async function createCbzBlob(images) {
  const zip = new JSZip();
  for (let i = 0; i < images.length; i++) {
    const blob = await toJpegBlob(dataUrlToBlob(images[i]));
    zip.file(`page_${String(i + 1).padStart(3, '0')}.${extForBlob(blob)}`, blob);
  }
  return zip.generateAsync({ type: 'blob' });
}

// Single-poller status poller with an in-flight guard so concurrent polls
// never race on delete-after-fetch jobs.
function pollJob(jobId, endpoint, onProgressCallback, intervalMs = 2000) {
  return new Promise((resolve, reject) => {
    let inFlight = false;
    let settled = false;
    let timer;

    const stop = () => {
      settled = true;
      if (timer) clearInterval(timer);
    };

    const tick = async () => {
      if (inFlight || settled) return;
      inFlight = true;
      try {
        const res = await fetch(`${API_BASE}${endpoint}/${jobId}`, NO_STORE);
        const data = await res.json();
        if (settled) return;

        if (data.status === 'done') {
          stop();
          resolve(data.result || data);
        } else if (data.status === 'error') {
          stop();
          reject(new Error(data.error || 'Job failed'));
        } else if (!data.status) {
          stop();
          reject(new Error('Job no longer available. Please try again.'));
        } else if (onProgressCallback && data.total > 0) {
          onProgressCallback(data.progress, data.total);
        }
      } catch (err) {
        if (!settled) {
          stop();
          reject(err);
        }
      } finally {
        inFlight = false;
      }
    };

    tick();
    timer = setInterval(tick, intervalMs);
  });
}

function useScrape() {
  const [status, setStatus] = useState('idle');
  const [comicTitle, setComicTitle] = useState('');
  const [chapters, setChapters] = useState([]);
  const [comicUrl, setComicUrl] = useState('');
  const [error, setError] = useState('');
  const [progress, setProgress] = useState(0);
  const [downloadingChapterIndex, setDownloadingChapterIndex] = useState(null);
  const [downloadedIndices, setDownloadedIndices] = useState(() => new Set());
  const [downloadProgress, setDownloadProgress] = useState({ current: 0, total: 0 });
  const [fullDownloadProgress, setFullDownloadProgress] = useState({
    currentChapter: 0,
    totalChapters: 0,
    imageCurrent: 0,
    imageTotal: 0,
    chapterTitle: '',
    phase: '',
  });
  const [recentComics, setRecentComics] = useState(() => loadRecentComics());

  useEffect(() => {
    setRecentComics(loadRecentComics());
  }, []);

  const clearError = useCallback(() => {
    setError('');
  }, []);

  const reset = useCallback(() => {
    setStatus('idle');
    setComicTitle('');
    setChapters([]);
    setComicUrl('');
    setError('');
    setProgress(0);
    setDownloadingChapterIndex(null);
    setDownloadedIndices(new Set());
    setDownloadProgress({ current: 0, total: 0 });
    setFullDownloadProgress({
      currentChapter: 0,
      totalChapters: 0,
      imageCurrent: 0,
      imageTotal: 0,
      chapterTitle: '',
      phase: '',
    });
  }, []);

  const scrape = useCallback(async (url) => {
    setStatus('scraping');
    setError('');
    setChapters([]);
    setComicTitle('');
    setComicUrl(url);
    setProgress(5);
    setDownloadedIndices(new Set());

    let progressInterval;

    try {
      progressInterval = setInterval(() => {
        setProgress((prev) => Math.min(92, prev + Math.max(1.5, (95 - prev) * 0.12)));
      }, 600);

      const response = await fetch(`${API_BASE}/scrape`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
        ...NO_STORE,
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || 'Scraping failed');
      }

      const { jobId } = await response.json();

      const result = await pollJob(
        jobId,
        '/scrape',
        (current) => {
          setProgress(Math.max(10, current));
        },
        1500
      );

      clearInterval(progressInterval);
      setComicTitle(result.comicTitle);
      setChapters(result.chapters);
      setProgress(100);
      setStatus('done');

      if (result.comicTitle && Array.isArray(result.chapters) && result.chapters.length > 0) {
        const updated = saveRecentComic({
          title: result.comicTitle,
          url,
          chapterCount: result.chapters.length,
        });
        setRecentComics(updated);
      }
    } catch (err) {
      clearInterval(progressInterval);
      setError(err.message);
      setStatus('error');
    }
  }, []);

  const downloadChapter = useCallback(async (chapterUrl, chapterTitle, index) => {
    setStatus('downloading-chapter');
    setDownloadingChapterIndex(index);
    setDownloadProgress({ current: 0, total: 0 });
    setError('');

    try {
      const response = await fetch(`${API_BASE}/scrape-chapter`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chapterUrl }),
        ...NO_STORE,
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || 'Failed to start chapter download');
      }

      const { jobId } = await response.json();

      const result = await pollJob(jobId, '/scrape-chapter', (current, total) => {
        setDownloadProgress({ current, total });
      });

      if (!result.images || result.images.length === 0) {
        throw new Error('No images received for this chapter');
      }

      const content = await createCbzBlob(result.images);
      const fileName = `${sanitizeFileName(chapterTitle || `Chapter_${index + 1}`)}.cbz`;
      saveAs(content, fileName);

      setDownloadedIndices((prev) => {
        const next = new Set(prev);
        next.add(index);
        return next;
      });
      setStatus('done');
      setDownloadingChapterIndex(null);
    } catch (err) {
      setError(`Download failed: ${err.message}`);
      setStatus('error');
      setDownloadingChapterIndex(null);
    }
  }, []);

  const downloadFullComic = useCallback(async () => {
    setStatus('downloading-full');
    setError('');
    setFullDownloadProgress({
      currentChapter: 0,
      totalChapters: chapters.length,
      imageCurrent: 0,
      imageTotal: 0,
      chapterTitle: '',
      phase: 'starting',
    });

    try {
      if (!comicUrl) {
        throw new Error('No comic URL available. Please scrape the comic first.');
      }

      const startRes = await fetch(`${API_BASE}/download-full`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ comicUrl }),
        ...NO_STORE,
      });

      if (!startRes.ok) {
        const errData = await startRes.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to start full download');
      }

      const { jobId } = await startRes.json();

      let fileName = '';
      while (true) {
        await new Promise((r) => setTimeout(r, 3000));
        const statusRes = await fetch(`${API_BASE}/download-full/${jobId}`, NO_STORE);
        const data = await statusRes.json();

        if (data.status === 'error') {
          throw new Error(data.error || 'Download failed');
        }

        if (data.status === 'done') {
          fileName = data.fileName;
          break;
        }

        setFullDownloadProgress({
          currentChapter: data.currentChapter || 0,
          totalChapters: data.totalChapters || chapters.length,
          imageCurrent: data.imageCurrent || 0,
          imageTotal: data.imageTotal || 0,
          chapterTitle: data.chapterTitle || '',
          phase: data.status || 'working',
        });
      }

      const downloadUrl = `${API_BASE}/download-file/${jobId}`;
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setStatus('done');
      setDownloadingChapterIndex(null);
    } catch (err) {
      setError(`Download failed: ${err.message}`);
      setStatus('error');
      setDownloadingChapterIndex(null);
    }
  }, [chapters, comicUrl]);

  return {
    status,
    comicTitle,
    comicUrl,
    chapters,
    error,
    progress,
    downloadingChapterIndex,
    downloadedIndices,
    downloadProgress,
    fullDownloadProgress,
    recentComics,
    scrape,
    downloadChapter,
    downloadFullComic,
    clearError,
    reset,
  };
}

export { useScrape };

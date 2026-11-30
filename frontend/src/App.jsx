import { useEffect, useState } from 'react';
import UrlInput from './components/UrlInput';
import ProgressPanel from './components/ProgressPanel';
import ChapterList from './components/ChapterList';
import FullDownloadSection from './components/FullDownloadSection';
import { useScrape } from './hooks/useScrape';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';
const THEME_STORAGE_KEY = 'comic_downloader_theme_v1';

function getInitialTheme() {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    // Ignore storage errors.
  }
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: light)').matches) {
    return 'light';
  }
  return 'dark';
}

function Topbar({ serverState, theme, onToggleTheme, onBrandClick }) {
  const statusWord =
    serverState === 'online'
      ? 'online'
      : serverState === 'offline'
        ? 'offline'
        : 'checking…';

  return (
    <header className="topbar">
      <div className="topbar__inner">
        <button type="button" className="brand" onClick={onBrandClick} aria-label="Comic Downloader home">
          <span className="brand__mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 5h11a3.5 3.5 0 0 1 3.5 3.5V19H7.5A3.5 3.5 0 0 1 4 15.5V5z" />
              <path d="M4 9h14.5" />
            </svg>
          </span>
          <span className="brand__text">
            <span className="brand__name">Comic Downloader</span>
            <span className="brand__tag">CBZ Studio</span>
          </span>
        </button>

        <div className="topbar__actions">
          <span
            className={`status-pill ${serverState === 'online' ? 'status-pill--online' : serverState === 'offline' ? 'status-pill--offline' : ''}`}
            title="Backend scraper service status"
          >
            <span className="status-pill__dot" aria-hidden="true" />
            <span>
              <span className="status-pill__prefix">Engine </span>
              <span className="status-pill__word">{statusWord}</span>
            </span>
          </span>

          <button
            type="button"
            className="icon-btn"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          >
            {theme === 'dark' ? (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2m-7.07-15.07 1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2m-15.66 6.36-1.41 1.41M19.07 4.93l-1.41 1.41" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}

function AlertError({ error, onDismiss }) {
  return (
    <div className="alert-error" role="alert">
      <div className="alert-error__body">
        <span className="alert-error__icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 8v5m0 3.5v.5" />
          </svg>
        </span>
        <div>
          <div className="alert-error__title">Request couldn’t complete</div>
          <div className="alert-error__msg">{error}</div>
        </div>
      </div>
      <button type="button" className="alert-error__close" onClick={onDismiss} aria-label="Dismiss error">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 6 6 18M6 6l12 12" />
        </svg>
      </button>
    </div>
  );
}

function FeatureStrip() {
  return (
    <section className="features-section" aria-label="Capabilities">
      <div className="features-grid">
        <article className="feature-card">
          <span className="feature-card__icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 5h12a3 3 0 0 1 3 3v11H7a3 3 0 0 1-3-3z" />
              <path d="M4 9h15" />
            </svg>
          </span>
          <h2 className="feature-card__title">Universal .cbz archives</h2>
          <p className="feature-card__desc">
            Automatically converts WebP pages into standard JPEG frames so every archive opens cleanly in Panels, Komga, Kavita, and YACReader.
          </p>
        </article>

        <article className="feature-card">
          <span className="feature-card__icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
          </span>
          <h2 className="feature-card__title">Single issue or full run</h2>
          <p className="feature-card__desc">
            Grab individual chapters in seconds with live page progress, or bundle a complete series server-side into one master .zip.
          </p>
        </article>

        <article className="feature-card">
          <span className="feature-card__icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="2" y="4" width="20" height="7" rx="2" />
              <rect x="2" y="13" width="20" height="7" rx="2" />
              <line x1="6" y1="7.5" x2="6.01" y2="7.5" />
              <line x1="6" y1="16.5" x2="6.01" y2="16.5" />
            </svg>
          </span>
          <h2 className="feature-card__title">Self-hosted homelab engine</h2>
          <p className="feature-card__desc">
            Runs privately inside Docker on your own server—no third-party trackers, account walls, or download throttles.
          </p>
        </article>
      </div>
    </section>
  );
}

function App() {
  const {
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
  } = useScrape();

  const [url, setUrl] = useState('');
  const [theme, setTheme] = useState(getInitialTheme);
  const [serverState, setServerState] = useState('checking');

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors.
    }
  }, [theme]);

  useEffect(() => {
    let active = true;
    const checkHealth = async () => {
      try {
        const res = await fetch(`${API_BASE}/health`, { cache: 'no-store' });
        if (!active) return;
        setServerState(res.ok ? 'online' : 'offline');
      } catch {
        if (active) setServerState('offline');
      }
    };
    checkHealth();
    return () => {
      active = false;
    };
  }, []);

  const handleScrape = async (targetUrl) => {
    const value = (typeof targetUrl === 'string' ? targetUrl : url).trim();
    if (!value) return;
    setUrl(value);
    await scrape(value);
  };

  const handleReset = () => {
    setUrl('');
    reset();
  };

  const isScraping = status === 'scraping';
  const isDownloadingChapter = status === 'downloading-chapter';
  const isDownloadingFull = status === 'downloading-full';
  const isBusy = isScraping || isDownloadingChapter || isDownloadingFull;
  const hasResults = chapters.length > 0 && Boolean(comicTitle);

  const activeChapterTitle =
    downloadingChapterIndex !== null && chapters[downloadingChapterIndex]
      ? chapters[downloadingChapterIndex].title || `Issue ${downloadingChapterIndex + 1}`
      : 'Issue';
  const chapterPct = downloadProgress.total
    ? Math.round((downloadProgress.current / downloadProgress.total) * 100)
    : 0;

  return (
    <div className={`app ${isBusy || hasResults ? 'app--active' : ''}`}>
      <div className="canvas-backdrop" aria-hidden="true">
        <div className="canvas-backdrop__dots" />
      </div>

      <Topbar
        serverState={serverState}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        onBrandClick={handleReset}
      />

      <section className="hero">
        <span className="hero__eyebrow">CBZ Archiver · Homelab Edition</span>
        <h1 className="hero__title">
          Archive any comic, <span className="hero__title-accent">issue by issue.</span>
        </h1>
        <p className="hero__sub">
          Paste a series or issue URL to pull every page into a clean <code>.cbz</code> archive — grab a single chapter or download the entire run in one click.
        </p>

        <UrlInput
          url={url}
          setUrl={setUrl}
          onScrape={handleScrape}
          isLoading={isScraping}
        />

        {!hasResults && !isBusy && recentComics.length > 0 && (
          <div className="recent-bar" aria-label="Recently scanned comics">
            <span className="recent-bar__label">Recent</span>
            {recentComics.map((item) => (
              <button
                key={item.url}
                type="button"
                className="recent-chip"
                onClick={() => handleScrape(item.url)}
                disabled={isBusy}
                title={item.url}
              >
                <span className="recent-chip__title">{item.title}</span>
                <span className="recent-chip__count">{item.chapterCount}</span>
              </button>
            ))}
          </div>
        )}
      </section>

      <main className="main">
        <div className="stack">
          {error && <AlertError error={error} onDismiss={clearError} />}

          {isScraping && <ProgressPanel progress={progress} />}

          {isDownloadingChapter && (
            <section className="card download-banner" aria-live="polite">
              <div className="download-banner__head">
                <span className="download-banner__title">
                  <span className="spinner" aria-hidden="true" />
                  Building .cbz · {activeChapterTitle}
                </span>
                <span className="download-banner__count">
                  {downloadProgress.total
                    ? `${downloadProgress.current} / ${downloadProgress.total} pages (${chapterPct}%)`
                    : 'Fetching pages…'}
                </span>
              </div>
              <div
                className="progress-track"
                role="progressbar"
                aria-valuenow={chapterPct}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div className="progress-fill" style={{ width: `${chapterPct}%` }} />
              </div>
            </section>
          )}

          {hasResults && (
            <>
              <FullDownloadSection
                comicTitle={comicTitle}
                comicUrl={comicUrl}
                chapters={chapters}
                onDownloadFull={downloadFullComic}
                onReset={handleReset}
                isDownloading={isDownloadingFull}
                isBusy={isBusy}
                fullDownloadProgress={fullDownloadProgress}
                downloadedCount={downloadedIndices.size}
              />

              <ChapterList
                chapters={chapters}
                onDownloadChapter={downloadChapter}
                isDownloading={isBusy}
                downloadingChapterIndex={downloadingChapterIndex}
                downloadedIndices={downloadedIndices}
                downloadProgress={downloadProgress}
              />
            </>
          )}

          {!hasResults && !isScraping && <FeatureStrip />}
        </div>
      </main>

      <footer className="footer">
        <div className="footer__inner">
          <span>Comic Downloader · Clean JPEG-backed CBZ &amp; ZIP archives</span>
          <span>Self-hosted on homelab</span>
        </div>
      </footer>
    </div>
  );
}

export default App;

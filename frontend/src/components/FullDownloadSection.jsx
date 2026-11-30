function extractHost(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function FullDownloadSection({
  comicTitle,
  comicUrl,
  chapters,
  onDownloadFull,
  onReset,
  isDownloading,
  isBusy,
  fullDownloadProgress,
  downloadedCount,
}) {
  const {
    currentChapter = 0,
    totalChapters = 0,
    imageCurrent = 0,
    imageTotal = 0,
    chapterTitle = '',
    phase = '',
  } = fullDownloadProgress || {};

  const effectiveTotal = totalChapters || chapters.length;
  const hasProgress = isDownloading && effectiveTotal > 0;

  let overallPct = 0;
  if (hasProgress) {
    if (phase === 'bundling') {
      overallPct = 98;
    } else if (currentChapter > 0) {
      const completed = Math.max(0, currentChapter - 1);
      const currentFraction = imageTotal > 0 ? imageCurrent / imageTotal : 0;
      overallPct = Math.min(97, Math.round(((completed + currentFraction) / effectiveTotal) * 100));
    }
  }

  const host = extractHost(comicUrl);

  const progressCaption = (() => {
    if (phase === 'bundling') return 'Bundling all issues into a master .zip archive…';
    if (phase === 'scraping-info' || currentChapter === 0) return 'Preparing server-side batch downloader…';
    const pageInfo = imageTotal > 0 ? ` (${imageCurrent}/${imageTotal} pages)` : '';
    const titlePart = chapterTitle ? ` · ${chapterTitle}` : '';
    return `Issue ${currentChapter} of ${effectiveTotal}${pageInfo}${titlePart}`;
  })();

  return (
    <section className="card series-card" aria-label="Series overview and bulk download">
      <div className="series-card__top">
        <div className="series-card__info">
          <div className="series-card__badges">
            <span className="pill pill--ok">
              {chapters.length} {chapters.length === 1 ? 'issue' : 'issues'} ready
            </span>
            {host && <span className="pill">{host}</span>}
            {downloadedCount > 0 && (
              <span className="pill pill--accent">
                {downloadedCount} saved this session
              </span>
            )}
          </div>
          <h2 className="series-card__title">{comicTitle}</h2>
          <p className="series-card__desc">
            Download any single issue below as a universal <code>.cbz</code>, or bundle the entire run server-side into one <code>.zip</code> archive.
          </p>
        </div>

        <div className="series-card__actions">
          <button
            type="button"
            className="btn btn--primary"
            onClick={onDownloadFull}
            disabled={isBusy}
          >
            {isDownloading ? (
              <>
                <span className="btn__fill" style={{ width: `${overallPct}%` }} />
                <span className="btn__label">
                  <span className="spinner" aria-hidden="true" />
                  {phase === 'bundling'
                    ? 'Bundling .zip…'
                    : currentChapter > 0
                      ? `Issue ${currentChapter}/${effectiveTotal} · ${overallPct}%`
                      : 'Starting batch…'}
                </span>
              </>
            ) : (
              <>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                Download full series ({chapters.length})
              </>
            )}
          </button>

          <button
            type="button"
            className="btn btn--ghost"
            onClick={onReset}
            disabled={isBusy}
          >
            New scan
          </button>
        </div>
      </div>

      {hasProgress && (
        <div className="series-progress" aria-live="polite">
          <div
            className="progress-track"
            role="progressbar"
            aria-valuenow={overallPct}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="progress-fill" style={{ width: `${overallPct}%` }} />
          </div>
          <div className="progress-meta">
            <span className="progress-meta__label">{progressCaption}</span>
            <span className="progress-meta__pct">{overallPct}%</span>
          </div>
        </div>
      )}
    </section>
  );
}

export default FullDownloadSection;

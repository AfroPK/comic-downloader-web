import { useMemo, useState } from 'react';

function issueNumber(title, fallbackIndex) {
  const hash = /#\s*(\d+(?:\.\d+)?)/.exec(title || '');
  if (hash) return hash[1].replace(/^0+(?=\d)/, '');
  const issueWord = /(?:issue|chapter|ch\.?)\s*(\d+(?:\.\d+)?)/i.exec(title || '');
  if (issueWord) return issueWord[1].replace(/^0+(?=\d)/, '');
  return String(fallbackIndex + 1);
}

function ChapterList({
  chapters,
  onDownloadChapter,
  isDownloading,
  downloadingChapterIndex,
  downloadedIndices,
  downloadProgress,
}) {
  const [query, setQuery] = useState('');
  const [reversed, setReversed] = useState(false);
  const [layout, setLayout] = useState('grid');

  const indexedChapters = useMemo(() => {
    const base = chapters.map((chapter, originalIndex) => ({
      chapter,
      originalIndex,
      issueNum: issueNumber(chapter.title, originalIndex),
    }));

    const ordered = reversed ? [...base].reverse() : base;
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return ordered;

    return ordered.filter(({ chapter, issueNum, originalIndex }) => {
      const title = (chapter.title || `Chapter ${originalIndex + 1}`).toLowerCase();
      return title.includes(trimmed) || `#${issueNum}`.includes(trimmed) || issueNum.includes(trimmed);
    });
  }, [chapters, query, reversed]);

  return (
    <section className="card issues-card" aria-label="Comic issues">
      <div className="issues-toolbar">
        <div className="issues-toolbar__left">
          <h2 className="issues-toolbar__heading">Issues</h2>
          <span className="issues-toolbar__count">
            {query.trim()
              ? `${indexedChapters.length} of ${chapters.length}`
              : `${chapters.length} total`}
          </span>
        </div>

        <div className="issues-toolbar__controls">
          <div className="search-box">
            <label htmlFor="issue-filter-input" className="sr-only">
              Filter issues
            </label>
            <span className="search-box__icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
            </span>
            <input
              id="issue-filter-input"
              type="search"
              className="search-box__input"
              placeholder="Filter issues…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => setReversed((prev) => !prev)}
            aria-pressed={reversed}
            title="Toggle issue sort order"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m3 8 4-4 4 4" />
              <path d="M7 4v16" />
              <path d="m21 16-4 4-4-4" />
              <path d="M17 20V4" />
            </svg>
            {reversed ? 'Reversed' : 'Order'}
          </button>

          <div className="segmented" role="group" aria-label="Layout mode">
            <button
              type="button"
              className={`segmented__btn ${layout === 'grid' ? 'is-selected' : ''}`}
              onClick={() => setLayout('grid')}
              aria-pressed={layout === 'grid'}
              aria-label="Grid view"
              title="Grid view"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="3" y="3" width="7" height="7" rx="1" />
                <rect x="14" y="3" width="7" height="7" rx="1" />
                <rect x="3" y="14" width="7" height="7" rx="1" />
                <rect x="14" y="14" width="7" height="7" rx="1" />
              </svg>
            </button>
            <button
              type="button"
              className={`segmented__btn ${layout === 'rows' ? 'is-selected' : ''}`}
              onClick={() => setLayout('rows')}
              aria-pressed={layout === 'rows'}
              aria-label="List view"
              title="List view"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <line x1="8" y1="6" x2="21" y2="6" />
                <line x1="8" y1="12" x2="21" y2="12" />
                <line x1="8" y1="18" x2="21" y2="18" />
                <line x1="3" y1="6" x2="3.01" y2="6" />
                <line x1="3" y1="12" x2="3.01" y2="12" />
                <line x1="3" y1="18" x2="3.01" y2="18" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      {indexedChapters.length === 0 ? (
        <div className="empty-state">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <p>No issues match “{query}”.</p>
          <button type="button" className="btn btn--secondary" onClick={() => setQuery('')}>
            Clear filter
          </button>
        </div>
      ) : (
        <div className={`chapter-list ${layout === 'rows' ? 'chapter-list--rows' : ''}`}>
          {indexedChapters.map(({ chapter, originalIndex, issueNum }) => {
            const active = downloadingChapterIndex === originalIndex;
            const saved = downloadedIndices?.has(originalIndex);
            const pct = downloadProgress.total
              ? Math.round((downloadProgress.current / downloadProgress.total) * 100)
              : 0;
            const label = chapter.title || `Issue ${originalIndex + 1}`;
            const pageMeta =
              chapter.images && chapter.images.length > 0
                ? `${chapter.images.length} pages · .cbz`
                : 'Ready · .cbz';

            return (
              <article
                className={`chapter-item ${active ? 'is-active' : ''} ${saved ? 'is-saved' : ''}`}
                key={`${originalIndex}-${chapter.url || label}`}
              >
                <div className="chapter-info">
                  <span className="issue-badge">#{issueNum}</span>
                  <div className="chapter-info__text">
                    <span className="chapter-info__title" title={label}>
                      {label}
                    </span>
                    {chapter.error ? (
                      <span className="chapter-info__meta chapter-info__meta--error">
                        {chapter.error}
                      </span>
                    ) : saved ? (
                      <span className="chapter-info__meta chapter-info__meta--saved">
                        Saved to device
                      </span>
                    ) : (
                      <span className="chapter-info__meta">{pageMeta}</span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  className={`btn btn--issue ${saved ? 'is-saved' : ''} ${active ? 'is-downloading' : ''}`}
                  onClick={() => onDownloadChapter(chapter.url, chapter.title, originalIndex)}
                  disabled={isDownloading}
                  aria-label={`Download ${label} as CBZ`}
                >
                  {active ? (
                    <>
                      <span className="btn__fill" style={{ width: `${pct}%` }} />
                      <span className="btn__label">
                        {downloadProgress.total ? `${pct}%` : '…'}
                      </span>
                    </>
                  ) : saved ? (
                    <>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                      Saved
                    </>
                  ) : (
                    <>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M12 3v12m-5-5 5 5 5-5" />
                        <path d="M5 20h14" />
                      </svg>
                      CBZ
                    </>
                  )}
                </button>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default ChapterList;

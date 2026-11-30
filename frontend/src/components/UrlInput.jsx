function UrlInput({ url, setUrl, onScrape, isLoading }) {
  const handleSubmit = (e) => {
    e.preventDefault();
    if (!isLoading && url.trim()) {
      onScrape();
    }
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text && text.trim()) {
        setUrl(text.trim());
      }
    } catch {
      // Clipboard permission denied or unsupported in non-secure context.
    }
  };

  const canPaste = typeof navigator !== 'undefined' && Boolean(navigator.clipboard?.readText);

  return (
    <form className="url-form" onSubmit={handleSubmit}>
      <label htmlFor="comic-url-input" className="sr-only">
        Comic or issue URL
      </label>
      <div className="url-bar">
        <div className="url-bar__field">
          <span className="url-bar__icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
              <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
            </svg>
          </span>
          <input
            id="comic-url-input"
            className="url-bar__input"
            type="url"
            inputMode="url"
            autoComplete="off"
            spellCheck="false"
            placeholder="https://batcave.biz/12345-series-name.html"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            disabled={isLoading}
          />
          {url ? (
            <button
              type="button"
              className="url-bar__aux"
              onClick={() => setUrl('')}
              disabled={isLoading}
              aria-label="Clear URL"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
              Clear
            </button>
          ) : canPaste ? (
            <button
              type="button"
              className="url-bar__aux"
              onClick={handlePaste}
              disabled={isLoading}
              aria-label="Paste URL from clipboard"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="9" y="9" width="13" height="13" rx="2" />
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
              </svg>
              Paste
            </button>
          ) : null}
        </div>

        <button
          type="submit"
          className="btn btn--primary"
          disabled={isLoading || !url.trim()}
        >
          {isLoading ? (
            <>
              <span className="spinner" aria-hidden="true" />
              Scanning…
            </>
          ) : (
            <>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              Scan Comic
            </>
          )}
        </button>
      </div>

      <div className="url-meta">
        <div className="url-meta__sources">
          <span>Sources:</span>
          <span className="source-chip">batcave.biz</span>
          <span className="source-chip">xoxocomic.com</span>
        </div>
        <span>
          Press <kbd className="kbd">Enter</kbd> to scan
        </span>
      </div>
    </form>
  );
}

export default UrlInput;

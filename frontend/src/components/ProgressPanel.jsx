import { useEffect, useState } from 'react';

const QUOTES = [
  { text: 'With great power comes great responsibility.', author: 'Uncle Ben' },
  { text: 'I can do this all day.', author: 'Steve Rogers' },
  { text: 'It’s not who I am underneath, but what I do that defines me.', author: 'Batman' },
  { text: 'Great Scott!', author: 'Doc Brown' },
  { text: 'Never tell me the odds.', author: 'Han Solo' },
  { text: 'Do or do not. There is no try.', author: 'Yoda' },
  { text: 'Roads? Where we’re going, we don’t need roads.', author: 'Doc Brown' },
  { text: 'This is the way.', author: 'The Mandalorian' },
  { text: 'Live long and prosper.', author: 'Spock' },
  { text: 'Whatever it takes.', author: 'Avengers' },
  { text: 'I know kung fu.', author: 'Neo' },
  { text: 'To infinity and beyond!', author: 'Buzz Lightyear' },
  { text: 'Wakanda forever!', author: 'T’Challa' },
  { text: 'Hello there.', author: 'Obi-Wan Kenobi' },
  { text: 'I understood that reference.', author: 'Captain America' },
  { text: 'The Force will be with you. Always.', author: 'Obi-Wan Kenobi' },
];

function getRandomIndex(length, current) {
  let next = Math.floor(Math.random() * length);
  while (next === current && length > 1) {
    next = Math.floor(Math.random() * length);
  }
  return next;
}

function formatElapsed(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function getStageLabel(pct) {
  if (pct < 25) return 'Launching headless browser and loading page…';
  if (pct < 60) return 'Bypassing checks and scanning series index…';
  if (pct < 90) return 'Collecting issue list and metadata…';
  return 'Finalizing chapter catalog…';
}

function ProgressPanel({ progress }) {
  const rounded = Math.max(0, Math.min(100, Math.round(progress)));
  const [quoteIdx, setQuoteIdx] = useState(() => Math.floor(Math.random() * QUOTES.length));
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const quoteTimer = setInterval(() => {
      setQuoteIdx((prev) => getRandomIndex(QUOTES.length, prev));
    }, 4500);

    const clockTimer = setInterval(() => {
      setElapsed((prev) => prev + 1);
    }, 1000);

    return () => {
      clearInterval(quoteTimer);
      clearInterval(clockTimer);
    };
  }, []);

  const quote = QUOTES[quoteIdx];

  return (
    <section className="card progress-panel" aria-live="polite" aria-busy="true">
      <div className="progress-panel__header">
        <span className="progress-panel__status">
          <span className="spinner" aria-hidden="true" />
          Scanning comic source
        </span>
        <span className="progress-panel__timer">Elapsed {formatElapsed(elapsed)}</span>
      </div>

      <blockquote className="progress-panel__quote">
        “{quote.text}”
        <cite className="progress-panel__quote-author">— {quote.author}</cite>
      </blockquote>

      <div>
        <div
          className="progress-track"
          role="progressbar"
          aria-valuenow={rounded}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className="progress-fill" style={{ width: `${rounded}%` }} />
        </div>
        <div className="progress-meta">
          <span className="progress-meta__label">{getStageLabel(rounded)}</span>
          <span className="progress-meta__pct">{rounded}%</span>
        </div>
      </div>
    </section>
  );
}

export default ProgressPanel;

import { formatGenre } from '../bookOptions.js'

/** Numbers from GET /api/stats, refreshed by App after every change. */
function StatsPanel({ status, stats, error }) {
  if (stats === null) {
    return (
      <section className="stats" aria-label="Statistics">
        <p className={status === 'error' ? 'state--error' : 'hint'} role={status === 'error' ? 'alert' : 'status'}>
          {status === 'error' ? `Could not load statistics: ${error}` : 'Loading statistics…'}
        </p>
      </section>
    )
  }

  const genres = Object.entries(stats.byGenre).toSorted(([, a], [, b]) => b - a)
  const largestGenre = genres.length > 0 ? genres[0][1] : 0

  return (
    <section className="stats" aria-label="Statistics" aria-busy={status === 'loading'}>
      <dl className="stats__numbers">
        <div>
          <dt>Books</dt>
          <dd>{stats.total}</dd>
        </div>
        <div>
          <dt>Read</dt>
          <dd>{stats.read}</dd>
        </div>
        <div>
          <dt>Unread</dt>
          <dd>{stats.unread}</dd>
        </div>
        <div>
          <dt>Avg. rating</dt>
          <dd>{stats.averageRating === null ? '–' : `${stats.averageRating.toFixed(1)} ★`}</dd>
        </div>
      </dl>

      {genres.length > 0 && (
        <ul className="stats__genres" aria-label="Books by genre">
          {genres.map(([genre, count]) => (
            <li key={genre}>
              <span className="stats__genre-name">{formatGenre(genre)}</span>
              <span className="stats__bar" aria-hidden="true">
                <span style={{ width: `${(count / largestGenre) * 100}%` }} />
              </span>
              <span className="stats__genre-count">{count}</span>
            </li>
          ))}
        </ul>
      )}

      {status === 'error' && (
        <p className="state--error" role="alert">
          Statistics may be out of date: {error}
        </p>
      )}
    </section>
  )
}

export default StatsPanel

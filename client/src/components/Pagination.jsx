/**
 * Previous / next page buttons. `total` comes from the X-Total-Count
 * header, so the number of pages is known without loading every book.
 */
function Pagination({ page, pageSize, total, isLoading, onChange }) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize))
  const hasPrevious = page > 1
  const hasNext = page < pageCount

  if (total === 0) {
    return null
  }

  return (
    <nav className="pagination" aria-label="Pages">
      <button
        type="button"
        className="button button--quiet"
        onClick={() => onChange(page - 1)}
        disabled={!hasPrevious || isLoading}
      >
        ← Previous
      </button>

      <span className="pagination__status" aria-live="polite">
        Page {page} of {pageCount} <span className="hint">({total} {total === 1 ? 'book' : 'books'})</span>
      </span>

      <button
        type="button"
        className="button button--quiet"
        onClick={() => onChange(page + 1)}
        disabled={!hasNext || isLoading}
      >
        Next →
      </button>
    </nav>
  )
}

export default Pagination

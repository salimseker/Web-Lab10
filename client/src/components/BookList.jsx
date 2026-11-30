import BookRow from './BookRow.jsx'

/** The list with its loading, error and empty states. */
function BookList({ status, books, error, hasActiveFilters, onRetry, onClearFilters, rowProps }) {
  const isFirstLoad = status === 'loading' && books.length === 0

  if (isFirstLoad) {
    return (
      <p className="state" role="status">
        Loading books…
      </p>
    )
  }

  if (status === 'error') {
    return (
      <div className="state state--error" role="alert">
        <p>Could not load the books: {error}</p>
        <button type="button" className="button" onClick={onRetry}>
          Try again
        </button>
      </div>
    )
  }

  if (books.length === 0) {
    return hasActiveFilters ? (
      <div className="state">
        <p>No books match these filters.</p>
        <button type="button" className="button button--quiet" onClick={onClearFilters}>
          Clear filters
        </button>
      </div>
    ) : (
      <p className="state">Your reading list is empty. Add your first book with the form.</p>
    )
  }

  return (
    <ul className={`books${status === 'loading' ? ' books--stale' : ''}`} aria-busy={status === 'loading'}>
      {books.map((book) => (
        <BookRow key={book.id} book={book} {...rowProps(book)} />
      ))}
    </ul>
  )
}

export default BookList

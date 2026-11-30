import { GENRES, SORT_OPTIONS, formatGenre } from '../bookOptions.js'

/**
 * Search, filter and sort controls. Each change creates a NEW filters
 * object; App turns it into a query string and asks the server again.
 */
function BookFilters({ filters, authors, onChange, onReset, hasActiveFilters }) {
  const update = (field) => (event) => onChange({ ...filters, [field]: event.target.value })

  return (
    <form className="filters" role="search" onSubmit={(event) => event.preventDefault()}>
      <div className="field field--search">
        <label htmlFor="filter-q">Search</label>
        <input
          id="filter-q"
          type="search"
          placeholder="Search in titles"
          value={filters.q}
          onChange={update('q')}
          autoComplete="off"
        />
      </div>

      <div className="field">
        <label htmlFor="filter-genre">Genre</label>
        <select id="filter-genre" value={filters.genre} onChange={update('genre')}>
          <option value="">All genres</option>
          {GENRES.map((genre) => (
            <option key={genre} value={genre}>
              {formatGenre(genre)}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor="filter-author">Author</label>
        <select id="filter-author" value={filters.author} onChange={update('author')}>
          <option value="">All authors</option>
          {authors.map((author) => (
            <option key={author.id} value={author.id}>
              {author.name}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor="filter-read">Status</label>
        <select id="filter-read" value={filters.read} onChange={update('read')}>
          <option value="">All</option>
          <option value="true">Read</option>
          <option value="false">Unread</option>
        </select>
      </div>

      <div className="field">
        <label htmlFor="filter-sort">Sort by</label>
        <select id="filter-sort" value={filters.sort} onChange={update('sort')}>
          {SORT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor="filter-order">Order</label>
        <select id="filter-order" value={filters.order} onChange={update('order')}>
          <option value="asc">Ascending</option>
          <option value="desc">Descending</option>
        </select>
      </div>

      <button type="button" className="button button--quiet" onClick={onReset} disabled={!hasActiveFilters}>
        Reset
      </button>
    </form>
  )
}

export default BookFilters

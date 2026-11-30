import { useMemo, useState } from 'react'
import { createAuthor, deleteAuthor } from './api/authors.js'
import { createBook, deleteBook, replaceBook, updateBook } from './api/books.js'
import { DEFAULT_FILTERS } from './bookOptions.js'
import AuthorsPanel from './components/AuthorsPanel.jsx'
import BookFilters from './components/BookFilters.jsx'
import BookForm from './components/BookForm.jsx'
import BookList from './components/BookList.jsx'
import Notice from './components/Notice.jsx'
import Pagination from './components/Pagination.jsx'
import StatsPanel from './components/StatsPanel.jsx'
import { useBooks } from './hooks/useBooks.js'
import { useDebouncedValue } from './hooks/useDebouncedValue.js'
import { useAuthors } from './hooks/useAuthors.js'
import { useStats } from './hooks/useStats.js'

const SEARCH_DEBOUNCE_MS = 300
// Small on purpose, so the seed data already fills two pages.
const PAGE_SIZE = 5

const hasFiltersApplied = (filters) =>
  Object.keys(DEFAULT_FILTERS).some((key) => filters[key] !== DEFAULT_FILTERS[key])

function App() {
  const [filters, setFilters] = useState(DEFAULT_FILTERS)
  const [page, setPage] = useState(1)
  const [refreshKey, setRefreshKey] = useState(0)
  const [editingBook, setEditingBook] = useState(null)
  const [pendingIds, setPendingIds] = useState([])
  const [notice, setNotice] = useState(null)

  // Typing in the search box waits a moment; the other controls apply at once.
  const debouncedQ = useDebouncedValue(filters.q, SEARCH_DEBOUNCE_MS)
  const { genre, author, read, sort, order } = filters
  const query = useMemo(
    () => ({ q: debouncedQ, genre, author, read, sort, order, limit: PAGE_SIZE, page }),
    [debouncedQ, genre, author, read, sort, order, page],
  )

  const books = useBooks(query, refreshKey)
  const stats = useStats(refreshKey)
  const authors = useAuthors(refreshKey)

  // Reloads the list (server-side filters and sort) and the statistics.
  const refresh = () => setRefreshKey((key) => key + 1)

  // New filters give a new list: start again on its first page.
  const changeFilters = (nextFilters) => {
    setFilters(nextFilters)
    setPage(1)
  }

  // After a change the current page can be past the end (e.g. its last book
  // was deleted, or no longer matches the "unread" filter): go back to the
  // last page that still has books instead of showing an empty page.
  // This is done while rendering (React's "adjust state when data changes"
  // pattern): React re-renders at once, before anything is painted.
  const pageCount = Math.max(1, Math.ceil(books.total / PAGE_SIZE))
  if (books.status === 'success' && page > pageCount) {
    setPage(pageCount)
  }

  /**
   * Runs one change for a book. The screen changes only AFTER the server
   * confirms: `applyResult` gets the server's answer, then everything reloads.
   */
  async function runRowAction(book, verb, perform, applyResult) {
    setPendingIds((ids) => [...ids, book.id])
    setNotice(null)
    try {
      const result = await perform()
      applyResult(result)
      refresh()
    } catch (error) {
      setNotice({
        type: 'error',
        text: `Could not ${verb} “${book.title}”: ${error.message}`,
        details: error.details,
      })
    } finally {
      setPendingIds((ids) => ids.filter((id) => id !== book.id))
    }
  }

  const handleToggleRead = (book) => {
    // Marking a book unread also clears its rating (only read books are rated).
    const changes = book.read ? { read: false, rating: null } : { read: true }
    runRowAction(book, 'update', () => updateBook(book.id, changes), books.replaceInList)
  }

  const handleRate = (book, rating) => {
    runRowAction(book, 'rate', () => updateBook(book.id, { rating }), books.replaceInList)
  }

  const handleDelete = (book) => {
    if (!window.confirm(`Delete “${book.title}” from your reading list?`)) {
      return
    }
    runRowAction(book, 'delete', () => deleteBook(book.id), () => {
      setEditingBook((current) => (current?.id === book.id ? null : current))
      setNotice({ type: 'success', text: `Deleted “${book.title}”.` })
    })
  }

  // Errors are NOT caught here: BookForm shows the server's message and
  // validation details itself.
  const handleSave = async (payload) => {
    if (editingBook === null) {
      const created = await createBook(payload)
      setNotice({ type: 'success', text: `Added “${created.title}”.` })
    } else {
      const saved = await replaceBook(editingBook.id, payload)
      books.replaceInList(saved)
      setEditingBook(null)
      setNotice({ type: 'success', text: `Saved “${saved.title}”.` })
    }
    refresh()
  }

  // Errors are NOT caught here: the author form and list show them (e.g. the
  // 409 for a duplicate name or for an author who still has books).
  const handleCreateAuthor = async (payload) => {
    const created = await createAuthor(payload)
    setNotice({ type: 'success', text: `Added the author “${created.name}”.` })
    refresh()
  }

  const handleDeleteAuthor = async (author) => {
    await deleteAuthor(author.id)
    // Do not keep filtering by an author who no longer exists.
    if (filters.author === author.id) {
      changeFilters({ ...filters, author: '' })
    }
    setNotice({ type: 'success', text: `Deleted the author “${author.name}”.` })
    refresh()
  }

  const rowProps = (book) => ({
    isBusy: pendingIds.includes(book.id),
    isEditing: editingBook?.id === book.id,
    onToggleRead: handleToggleRead,
    onRate: handleRate,
    onEdit: setEditingBook,
    onDelete: handleDelete,
  })

  const hasActiveFilters = hasFiltersApplied(filters)
  const resetFilters = () => changeFilters(DEFAULT_FILTERS)
  const isRefreshing = books.status === 'loading' && books.books.length > 0

  return (
    <div className="app">
      <header className="app__header">
        <h1>Reading List</h1>
        <p className="hint">Your books and authors are stored in MongoDB, so they are still here after a restart.</p>
      </header>

      <StatsPanel status={stats.status} stats={stats.stats} error={stats.error} />

      <div className="app__body">
        <section className="library" aria-labelledby="library-title">
          <div className="library__head">
            <h2 id="library-title">Books</h2>
            <span className="hint" role="status">
              {isRefreshing ? 'Updating…' : ''}
            </span>
          </div>

          <BookFilters
            filters={filters}
            authors={authors.authors}
            onChange={changeFilters}
            onReset={resetFilters}
            hasActiveFilters={hasActiveFilters}
          />

          <Notice notice={notice} onDismiss={() => setNotice(null)} />

          <BookList
            status={books.status}
            books={books.books}
            error={books.error}
            hasActiveFilters={hasActiveFilters}
            onRetry={refresh}
            onClearFilters={resetFilters}
            rowProps={rowProps}
          />

          <Pagination
            page={page}
            pageSize={PAGE_SIZE}
            total={books.total}
            isLoading={books.status === 'loading'}
            onChange={setPage}
          />
        </section>

        <aside className="app__aside">
          <BookForm
            key={editingBook?.id ?? 'new'}
            book={editingBook}
            authors={authors.authors}
            authorsStatus={authors.status}
            onSubmit={handleSave}
            onCancel={() => setEditingBook(null)}
          />

          <AuthorsPanel
            authors={authors.authors}
            status={authors.status}
            error={authors.error}
            onCreate={handleCreateAuthor}
            onDelete={handleDeleteAuthor}
          />
        </aside>
      </div>
    </div>
  )
}

export default App

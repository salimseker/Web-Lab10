import { buildQuery, request, requestWithHeaders } from './request.js'

// Book ids are MongoDB ObjectIds (strings); encode them anyway.
const bookPath = (id) => `/api/books/${encodeURIComponent(id)}`

/**
 * GET /api/books with optional genre, read, author, tag, q, sort, order,
 * limit and page. Resolves with { books, total }: the body is one page and
 * X-Total-Count is the number of matching books on all pages.
 */
export async function getBooks(filters, signal) {
  const { data, headers } = await requestWithHeaders(`/api/books${buildQuery(filters)}`, { signal })
  const totalHeader = headers.get('X-Total-Count')
  return { books: data, total: totalHeader === null ? data.length : Number(totalHeader) }
}

/** POST /api/books: resolves with the created book. */
export const createBook = (book) => request('/api/books', { method: 'POST', body: book })

/** PUT /api/books/:id: replaces the whole book. */
export const replaceBook = (id, book) => request(bookPath(id), { method: 'PUT', body: book })

/** PATCH /api/books/:id: changes only the fields sent. */
export const updateBook = (id, changes) => request(bookPath(id), { method: 'PATCH', body: changes })

/** DELETE /api/books/:id: resolves with null (204 No Content). */
export const deleteBook = (id) => request(bookPath(id), { method: 'DELETE' })

/** GET /api/stats */
export const getStats = (signal) => request('/api/stats', { signal })

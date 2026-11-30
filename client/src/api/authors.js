import { request } from './request.js'

const authorPath = (id) => `/api/authors/${encodeURIComponent(id)}`

/** GET /api/authors: every author, sorted by name. */
export const getAuthors = (signal) => request('/api/authors', { signal })

/** POST /api/authors: resolves with the created author. */
export const createAuthor = (author) => request('/api/authors', { method: 'POST', body: author })

/** DELETE /api/authors/:id: the server answers 409 if the author still has books. */
export const deleteAuthor = (id) => request(authorPath(id), { method: 'DELETE' })

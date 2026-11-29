// ---------------------------------------------------------------------------
// The ONLY place in the client that builds API URLs or calls fetch.
// Components import these functions and never talk to the network directly.
// ---------------------------------------------------------------------------

// Vite exposes variables that start with VITE_ on import.meta.env.
const BASE_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '')

const HTTP_NO_CONTENT = 204

const MISSING_URL_MESSAGE =
  'VITE_API_URL is not set. Copy client/.env.example to client/.env and restart Vite.'

/** True when the error comes from an AbortController cancelling a fetch. */
export const isAbortError = (error) => error?.name === 'AbortError'

// The server always answers errors as { "error": "message" }, but a body
// may also be empty or not JSON (e.g. a proxy error page), so read safely.
async function readJson(response) {
  try {
    return await response.json()
  } catch {
    return null
  }
}

async function sendRequest(url, options) {
  try {
    return await fetch(url, options)
  } catch (error) {
    if (isAbortError(error)) {
      throw error
    }
    // fetch only rejects on network or CORS failures, never on 4xx/5xx.
    throw new Error(
      `Cannot reach the API at ${BASE_URL}. Is the server running, and does it allow this origin (CORS)?`,
      { cause: error },
    )
  }
}

/**
 * Shared helper for every request.
 * - Sets Content-Type only when there is a body.
 * - Turns a non-2xx response into an Error carrying the server's message.
 * - Returns null for 204 No Content (there is no body to parse).
 */
async function request(path, { method = 'GET', body, signal } = {}) {
  if (BASE_URL === '') {
    throw new Error(MISSING_URL_MESSAGE)
  }

  const hasBody = body !== undefined
  const options = {
    method,
    signal,
    ...(hasBody && {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  }

  const response = await sendRequest(`${BASE_URL}${path}`, options)

  if (response.status === HTTP_NO_CONTENT) {
    return null
  }

  const data = await readJson(response)
  if (!response.ok) {
    throw new Error(data?.error ?? `Request failed with status ${response.status}`)
  }
  return data
}

const bookPath = (id) => `/api/books/${encodeURIComponent(id)}`

/**
 * Builds "?genre=fiction&q=..." from a filters object. URLSearchParams
 * encodes every value, and empty values are left out entirely.
 */
export function buildBooksQuery(filters = {}) {
  const entries = Object.entries(filters).filter(
    ([, value]) => value !== undefined && value !== null && String(value).trim() !== '',
  )
  const params = new URLSearchParams(entries.map(([key, value]) => [key, String(value).trim()]))
  const query = params.toString()
  return query === '' ? '' : `?${query}`
}

/** GET /api/books with optional genre, read, q, sort, order, limit, page. */
export const getBooks = (filters, signal) => request(`/api/books${buildBooksQuery(filters)}`, { signal })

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

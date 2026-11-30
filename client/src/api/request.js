// ---------------------------------------------------------------------------
// The shared request helper. books.js and authors.js build on it, and they
// are the ONLY files that talk to the API: components never call fetch.
// ---------------------------------------------------------------------------

// Vite exposes variables that start with VITE_ on import.meta.env.
const BASE_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '')

const HTTP_NO_CONTENT = 204

const MISSING_URL_MESSAGE =
  'VITE_API_URL is not set. Copy client/.env.example to client/.env and restart Vite.'

/**
 * An error answer from the API. Besides the message it keeps the HTTP
 * status (e.g. 409) and the `details` of a validation failure (one message
 * per field), so the page can show them all.
 */
export class ApiError extends Error {
  constructor(message, { status, details = [] } = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.details = details
  }
}

/** True when the error comes from an AbortController cancelling a fetch. */
export const isAbortError = (error) => error?.name === 'AbortError'

// The server answers errors as { "error": "...", "details"?: [...] }, but a
// body may also be empty or not JSON (e.g. a proxy error page): read safely.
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
 * Sends one request and resolves with { data, headers }.
 * - Sets Content-Type only when there is a body.
 * - Turns a non-2xx answer into an ApiError with the server's message.
 * - Gives data = null for 204 No Content (there is no body to parse).
 */
export async function requestWithHeaders(path, { method = 'GET', body, signal } = {}) {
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
  const data = response.status === HTTP_NO_CONTENT ? null : await readJson(response)

  if (!response.ok) {
    throw new ApiError(data?.error ?? `Request failed with status ${response.status}`, {
      status: response.status,
      details: Array.isArray(data?.details) ? data.details : [],
    })
  }
  return { data, headers: response.headers }
}

/** Same as requestWithHeaders, for the many calls that only need the body. */
export async function request(path, options) {
  const { data } = await requestWithHeaders(path, options)
  return data
}

/**
 * Builds "?genre=fiction&q=..." from an object. URLSearchParams encodes
 * every value, and empty values are left out entirely.
 */
export function buildQuery(params = {}) {
  const entries = Object.entries(params).filter(
    ([, value]) => value !== undefined && value !== null && String(value).trim() !== '',
  )
  const query = new URLSearchParams(entries.map(([key, value]) => [key, String(value).trim()])).toString()
  return query === '' ? '' : `?${query}`
}

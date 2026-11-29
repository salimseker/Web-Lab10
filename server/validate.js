// ---------------------------------------------------------------------------
// Hand-written validation (no schema libraries allowed).
//
// Each validator returns a result object instead of throwing:
//   { ok: true,  value: <clean data> }
//   { ok: false, error: '<message a developer can act on>' }
// ---------------------------------------------------------------------------

export const GENRES = Object.freeze(['fiction', 'non-fiction', 'science', 'history', 'fantasy', 'other']);

export const TEXT_MIN_LENGTH = 1;
export const TEXT_MAX_LENGTH = 100;
export const YEAR_MIN = 1000;
export const RATING_MIN = 1;
export const RATING_MAX = 5;

// Fields a client is allowed to send. Anything else (including `id`) is ignored.
export const BOOK_FIELDS = Object.freeze(['title', 'author', 'year', 'genre', 'read', 'rating']);

const POSITIVE_INTEGER_PATTERN = /^[1-9]\d*$/;

const success = (value) => ({ ok: true, value });
const failure = (error) => ({ ok: false, error });

// Express 5 leaves req.body undefined when the request has no JSON body.
const BODY_NOT_OBJECT_MESSAGE = 'Request body must be a JSON object (send it with "Content-Type: application/json")';

const isPlainObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

const currentYear = () => new Date().getFullYear();

/** Turns a route parameter like "12" into the number 12. */
export function parseId(rawId) {
  if (!POSITIVE_INTEGER_PATTERN.test(rawId)) {
    return failure(`"id" must be a positive integer, received "${rawId}"`);
  }
  return success(Number(rawId));
}

/** Keeps only the known book fields of an object (returns a new object). */
export function pickBookFields(source) {
  return Object.fromEntries(
    BOOK_FIELDS.filter((field) => Object.hasOwn(source, field)).map((field) => [field, source[field]]),
  );
}

// --- Single-field checks: each returns an error message or null -----------

function checkText(name, value) {
  if (typeof value !== 'string') {
    return `"${name}" is required and must be a string`;
  }
  const length = value.trim().length;
  if (length < TEXT_MIN_LENGTH || length > TEXT_MAX_LENGTH) {
    return `"${name}" must be ${TEXT_MIN_LENGTH} to ${TEXT_MAX_LENGTH} characters after trimming`;
  }
  return null;
}

function checkYear(value) {
  const maxYear = currentYear();
  if (!Number.isInteger(value) || value < YEAR_MIN || value > maxYear) {
    return `"year" must be an integer between ${YEAR_MIN} and ${maxYear}`;
  }
  return null;
}

function checkGenre(value) {
  if (!GENRES.includes(value)) {
    return `"genre" must be one of: ${GENRES.join(', ')}`;
  }
  return null;
}

function checkRead(value) {
  return typeof value === 'boolean' ? null : '"read" must be true or false';
}

function checkRating(rating, read) {
  if (rating === null) {
    return null;
  }
  if (!Number.isInteger(rating) || rating < RATING_MIN || rating > RATING_MAX) {
    return `"rating" must be an integer from ${RATING_MIN} to ${RATING_MAX}, or null`;
  }
  if (read !== true) {
    return '"rating" can only be set when "read" is true (send "rating": null otherwise)';
  }
  return null;
}

/**
 * Validates a complete book. `read` defaults to false and `rating` to null
 * when they are missing. Returns the cleaned book (trimmed text, no extra
 * fields, no id).
 */
export function validateBook(input) {
  if (!isPlainObject(input)) {
    return failure(BODY_NOT_OBJECT_MESSAGE);
  }

  const book = {
    title: input.title,
    author: input.author,
    year: input.year,
    genre: input.genre,
    read: input.read ?? false,
    rating: input.rating === undefined ? null : input.rating,
  };

  const errors = [
    checkText('title', book.title),
    checkText('author', book.author),
    checkYear(book.year),
    checkGenre(book.genre),
    checkRead(book.read),
    checkRating(book.rating, book.read),
  ].filter((message) => message !== null);

  if (errors.length > 0) {
    return failure(errors.join('; '));
  }

  return success({ ...book, title: book.title.trim(), author: book.author.trim() });
}

/**
 * Validates a PATCH: merges the known fields of `changes` into `existing`
 * and checks the merged result as a complete book.
 */
export function validatePatch(existing, changes) {
  if (!isPlainObject(changes)) {
    return failure(BODY_NOT_OBJECT_MESSAGE);
  }
  return validateBook({ ...existing, ...pickBookFields(changes) });
}

// ---------------------------------------------------------------------------
// Query options for GET /api/books
// ---------------------------------------------------------------------------

export const SORT_FIELDS = Object.freeze(['title', 'author', 'year', 'rating']);
export const SORT_ORDERS = Object.freeze(['asc', 'desc']);
export const LIMIT_MIN = 1;
export const LIMIT_MAX = 50;
export const PAGE_MIN = 1;

export const DEFAULT_LIST_OPTIONS = Object.freeze({
  genre: null,
  read: null,
  q: '',
  sort: 'id',
  order: 'asc',
  limit: LIMIT_MAX,
  page: PAGE_MIN,
});

const NON_NEGATIVE_INTEGER_PATTERN = /^\d+$/;

function parseIntegerInRange(name, raw, min, max = Number.MAX_SAFE_INTEGER) {
  const value = Number(raw);
  if (!NON_NEGATIVE_INTEGER_PATTERN.test(raw) || value < min || value > max) {
    const range = max === Number.MAX_SAFE_INTEGER ? `${min} or more` : `${min} to ${max}`;
    return failure(`Query "${name}" must be an integer ${range}, received "${raw}"`);
  }
  return success(value);
}

function parseOneOf(name, raw, allowed) {
  if (!allowed.includes(raw)) {
    return failure(`Query "${name}" must be one of: ${allowed.join(', ')}; received "${raw}"`);
  }
  return success(raw);
}

// One parser per supported query parameter. Each receives the raw string.
const QUERY_PARSERS = Object.freeze({
  genre: (raw) => parseOneOf('genre', raw, GENRES),
  read: (raw) => {
    const result = parseOneOf('read', raw, ['true', 'false']);
    return result.ok ? success(raw === 'true') : result;
  },
  q: (raw) => success(raw.trim()),
  sort: (raw) => parseOneOf('sort', raw, SORT_FIELDS),
  order: (raw) => parseOneOf('order', raw, SORT_ORDERS),
  limit: (raw) => parseIntegerInRange('limit', raw, LIMIT_MIN, LIMIT_MAX),
  page: (raw) => parseIntegerInRange('page', raw, PAGE_MIN),
});

const LIST_QUERY_PARAMS = Object.freeze(Object.keys(QUERY_PARSERS));

/**
 * Validates the query string of GET /api/books. Unknown parameters are
 * ignored. A repeated parameter (Express gives an array) is an error.
 * Returns the complete options object with defaults filled in.
 */
export function parseListQuery(query) {
  const repeated = LIST_QUERY_PARAMS.find((name) => Array.isArray(query[name]));
  if (repeated) {
    return failure(`Query parameter "${repeated}" was sent more than once; send it at most once`);
  }

  const parsed = LIST_QUERY_PARAMS.filter((name) => query[name] !== undefined).map((name) => [
    name,
    QUERY_PARSERS[name](query[name]),
  ]);

  const firstError = parsed.find(([, result]) => !result.ok);
  if (firstError) {
    return failure(firstError[1].error);
  }

  const values = Object.fromEntries(parsed.map(([name, result]) => [name, result.value]));
  return success({ ...DEFAULT_LIST_OPTIONS, ...values });
}

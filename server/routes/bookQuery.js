import { GENRES } from '../models/Book.js';
import { isValidId } from './common.js';

// ---------------------------------------------------------------------------
// Query options of GET /api/books: ?genre ?read ?author ?tag ?q ?sort
// ?order ?limit ?page. Each one is checked, then turned into a MongoDB
// filter, a sort and a page.
// ---------------------------------------------------------------------------

const QUERY_PARAMS = Object.freeze(['genre', 'read', 'author', 'tag', 'q', 'sort', 'order', 'limit', 'page']);
const SORT_FIELDS = Object.freeze(['title', 'year', 'rating', 'createdAt']);
const ORDERS = Object.freeze(['asc', 'desc']);

const MAX_LIMIT = 50;
const MAX_SEARCH_LENGTH = 100;
const MAX_TAG_LENGTH = 20;

const DEFAULT_OPTIONS = Object.freeze({ sort: 'createdAt', order: 'asc', limit: 10, page: 1 });

const ok = (value) => ({ ok: true, value });
const fail = (error) => ({ ok: false, error });

const oneOf = (name, allowed) => (text) =>
  allowed.includes(text) ? ok(text) : fail(`"${name}" must be one of: ${allowed.join(', ')}`);

const wholeNumber = (name, min, max) => (text) => {
  const number = Number(text);
  if (!/^\d+$/.test(text) || number < min || number > max) {
    const range = max === Infinity ? `${min} or more` : `from ${min} to ${max}`;
    return fail(`"${name}" must be a whole number ${range}`);
  }
  return ok(number);
};

const PARSERS = Object.freeze({
  genre: oneOf('genre', GENRES),
  read: (text) => (text === 'true' || text === 'false' ? ok(text === 'true') : fail('"read" must be true or false')),
  author: (text) => (isValidId(text) ? ok(text) : fail(`"author" must be a valid author id`)),
  // Tags are stored trimmed and in lower case, so compare them the same way.
  tag: (text) => {
    const tag = text.trim().toLowerCase();
    return tag.length >= 1 && tag.length <= MAX_TAG_LENGTH
      ? ok(tag)
      : fail(`"tag" must be 1 to ${MAX_TAG_LENGTH} characters`);
  },
  q: (text) => {
    const search = text.trim();
    return search.length >= 1 && search.length <= MAX_SEARCH_LENGTH
      ? ok(search)
      : fail(`"q" must be 1 to ${MAX_SEARCH_LENGTH} characters`);
  },
  sort: oneOf('sort', SORT_FIELDS),
  order: oneOf('order', ORDERS),
  limit: wholeNumber('limit', 1, MAX_LIMIT),
  page: wholeNumber('page', 1, Infinity),
});

/**
 * Checks req.query. Returns { ok: true, value: options } or
 * { ok: false, error }. Unknown parameters are ignored.
 */
export function parseBookQuery(query) {
  // Express gives an ARRAY for ?genre=a&genre=b: we do not guess which one.
  const repeated = QUERY_PARAMS.find((name) => Array.isArray(query[name]));
  if (repeated) {
    return fail(`Query parameter "${repeated}" was sent more than once; send it at most once`);
  }

  const results = QUERY_PARAMS.filter((name) => query[name] !== undefined).map((name) => [
    name,
    PARSERS[name](String(query[name])),
  ]);

  const invalid = results.find(([, result]) => !result.ok);
  if (invalid) {
    return fail(invalid[1].error);
  }

  const values = Object.fromEntries(results.map(([name, result]) => [name, result.value]));
  return ok({ ...DEFAULT_OPTIONS, ...values });
}

// Characters with a meaning in a regular expression get a backslash, so a
// search for "c++" or "(" looks for those characters literally.
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The MongoDB filter for the options (the same one is used for the count). */
export function toFilter({ genre, read, author, tag, q }) {
  return {
    ...(genre !== undefined && { genre }),
    ...(read !== undefined && { read }),
    ...(author !== undefined && { author }),
    // `tags` is an array: { tags: 'classic' } matches books that contain it.
    ...(tag !== undefined && { tags: tag }),
    ...(q !== undefined && { title: { $regex: escapeRegex(q), $options: 'i' } }),
  };
}

/**
 * Sort and paging. `_id` is a second sort key, so books with the same value
 * (e.g. the same year) always come in the same order and no book appears on
 * two pages or on none.
 */
export function toPaging({ sort, order, limit, page }) {
  const direction = order === 'desc' ? -1 : 1;
  return {
    sort: { [sort]: direction, _id: direction },
    skip: (page - 1) * limit,
    limit,
  };
}

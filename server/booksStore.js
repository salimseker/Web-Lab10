// ---------------------------------------------------------------------------
// In-memory data store for books.
//
// Rules followed in this file:
// - Every function is async and waits a little, to simulate a slow data
//   source (later this will be a real database).
// - Stored data is NEVER modified in place. Each change builds a new array
//   and new objects, then replaces the reference. Books are frozen so any
//   accidental mutation throws in strict mode (ES modules are strict).
// ---------------------------------------------------------------------------

const SIMULATED_DELAY_MS = 50;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const freezeBook = (book) => Object.freeze({ ...book });

const SEED_BOOKS = [
  { id: 1, title: 'The Hobbit', author: 'J.R.R. Tolkien', year: 1937, genre: 'fantasy', read: true, rating: 5 },
  { id: 2, title: '1984', author: 'George Orwell', year: 1949, genre: 'fiction', read: true, rating: 4 },
  { id: 3, title: 'A Brief History of Time', author: 'Stephen Hawking', year: 1988, genre: 'science', read: true, rating: 4 },
  { id: 4, title: 'Sapiens', author: 'Yuval Noah Harari', year: 2011, genre: 'history', read: false, rating: null },
  { id: 5, title: 'Atomic Habits', author: 'James Clear', year: 2018, genre: 'non-fiction', read: true, rating: null },
  { id: 6, title: 'The Name of the Wind', author: 'Patrick Rothfuss', year: 2007, genre: 'fantasy', read: false, rating: null },
  { id: 7, title: 'Dune', author: 'Frank Herbert', year: 1965, genre: 'fiction', read: true, rating: 5 },
];

let books = Object.freeze(SEED_BOOKS.map(freezeBook));
let nextId = SEED_BOOKS.length + 1;

const normalize = (text) => text.trim().toLowerCase();

// Builds a frozen book with `id` first; any id inside `fields` is ignored.
const buildBook = (id, fields) => {
  const { id: _ignoredId, ...rest } = fields;
  return freezeBook({ id, ...rest });
};

/** Returns the current (frozen) array of all books. */
export async function findAll() {
  await wait(SIMULATED_DELAY_MS);
  return books;
}

// --- Query helpers (pure: they never touch the stored array) --------------

const compareText = (a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' });

const COMPARATORS = Object.freeze({
  id: (a, b) => a.id - b.id,
  title: (a, b) => compareText(a.title, b.title),
  author: (a, b) => compareText(a.author, b.author),
  year: (a, b) => a.year - b.year,
  rating: (a, b) => a.rating - b.rating,
});

// Unrated books go last whatever the direction (false sorts before true).
const unratedLast = (a, b) => Number(a.rating === null) - Number(b.rating === null);

const matchesFilters = ({ genre, read, q }) => {
  const needle = q.toLowerCase();
  return (book) =>
    (genre === null || book.genre === genre) &&
    (read === null || book.read === read) &&
    (needle === '' ||
      book.title.toLowerCase().includes(needle) ||
      book.author.toLowerCase().includes(needle));
};

function sortBooks(list, sort, order) {
  const direction = order === 'desc' ? -1 : 1;
  const compare = COMPARATORS[sort];
  // toSorted returns a NEW array; the stored array keeps its order.
  return list.toSorted(
    (a, b) =>
      (sort === 'rating' ? unratedLast(a, b) : 0) ||
      direction * compare(a, b) ||
      a.id - b.id,
  );
}

const paginate = (list, limit, page) => list.slice((page - 1) * limit, page * limit);

/**
 * Returns the books that match the validated list options
 * (see parseListQuery in validate.js): filtered, sorted and paginated.
 */
export async function findMatching(options) {
  const all = await findAll();
  const filtered = all.filter(matchesFilters(options));
  const sorted = sortBooks(filtered, options.sort, options.order);
  return paginate(sorted, options.limit, options.page);
}

const RATING_DECIMALS = 1;

const roundTo = (value, decimals) => Number(value.toFixed(decimals));

const countByGenre = (list) =>
  list.reduce((counts, book) => ({ ...counts, [book.genre]: (counts[book.genre] ?? 0) + 1 }), {});

/**
 * Statistics computed from the current data on every call (never stored).
 * averageRating is null when no book has a rating; byGenre only lists
 * genres that have at least one book.
 */
export async function getStats() {
  const all = await findAll();
  const readCount = all.filter((book) => book.read).length;
  const ratings = all.map((book) => book.rating).filter((rating) => rating !== null);
  const ratingSum = ratings.reduce((sum, rating) => sum + rating, 0);

  return {
    total: all.length,
    read: readCount,
    unread: all.length - readCount,
    averageRating: ratings.length === 0 ? null : roundTo(ratingSum / ratings.length, RATING_DECIMALS),
    byGenre: countByGenre(all),
  };
}

/** Returns the book with this id, or null when it does not exist. */
export async function findById(id) {
  await wait(SIMULATED_DELAY_MS);
  return books.find((book) => book.id === id) ?? null;
}

/**
 * Returns another book with the same title and author (case-insensitive),
 * or null. `excludeId` lets a book keep its own title when it is updated.
 */
export async function findDuplicate(title, author, excludeId = null) {
  await wait(SIMULATED_DELAY_MS);
  return (
    books.find(
      (book) =>
        book.id !== excludeId &&
        normalize(book.title) === normalize(title) &&
        normalize(book.author) === normalize(author),
    ) ?? null
  );
}

/** Adds a new book. The id is always assigned here, never by the client. */
export async function create(fields) {
  await wait(SIMULATED_DELAY_MS);
  const book = buildBook(nextId, fields);
  nextId += 1;
  books = Object.freeze([...books, book]);
  return book;
}

/** Replaces the book with this id. Returns the new book, or null. */
export async function replace(id, fields) {
  await wait(SIMULATED_DELAY_MS);
  const exists = books.some((book) => book.id === id);
  if (!exists) {
    return null;
  }
  const updated = buildBook(id, fields);
  books = Object.freeze(books.map((book) => (book.id === id ? updated : book)));
  return updated;
}

/** Deletes the book with this id. Returns true when a book was removed. */
export async function remove(id) {
  await wait(SIMULATED_DELAY_MS);
  const remaining = books.filter((book) => book.id !== id);
  if (remaining.length === books.length) {
    return false;
  }
  books = Object.freeze(remaining);
  return true;
}

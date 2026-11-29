import express from 'express';
import { Author } from '../models/Author.js';
import { BOOK_DEFAULTS, Book } from '../models/Book.js';
import { handleDatabaseError, sendError } from '../errors.js';
import { isValidId, readBody, readIdParam } from './common.js';

// Fields a client may send for a book (everything else is ignored).
const BOOK_FIELDS = Object.freeze(['title', 'author', 'year', 'genre', 'read', 'rating', 'tags']);

// populate replaces the stored author ObjectId with the author document;
// only its name is loaded, so the JSON shows { "id": "...", "name": "..." }.
const AUTHOR_SUMMARY = 'name';

const notFound = (res, id) => sendError(res, 404, `Book with id ${id} not found`);

/**
 * PUT replaces the WHOLE book, so it starts from an empty book: required
 * fields that are missing stay undefined (the schema then reports them) and
 * optional fields that are missing go back to their defaults.
 */
const toReplacement = (fields) => ({
  ...Object.fromEntries(BOOK_FIELDS.map((field) => [field, undefined])),
  ...BOOK_DEFAULTS,
  tags: [...BOOK_DEFAULTS.tags],
  ...fields,
});

/**
 * A book may only point at an author that EXISTS. MongoDB does not check
 * this between collections, so we do. When `author` is missing, the schema's
 * `required` rule reports it with the other validation errors.
 * Answers 400 itself and returns false when the author is not usable.
 */
async function checkAuthorExists(res, fields) {
  if (fields.author === undefined || fields.author === null) {
    return true;
  }
  const authorId = fields.author;
  const exists = isValidId(authorId) && (await Author.exists({ _id: authorId })) !== null;
  if (!exists) {
    sendError(res, 400, `Author "${authorId}" does not exist: send the id of an existing author`);
    return false;
  }
  return true;
}

export const booksRouter = express.Router();

// GET /api/books: every book with its author, oldest first.
booksRouter.get('/', async (req, res, next) => {
  try {
    const books = await Book.find().sort({ createdAt: 1 }).populate('author', AUTHOR_SUMMARY);
    res.json(books);
  } catch (error) {
    handleDatabaseError(error, res, next);
  }
});

booksRouter.get('/:id', async (req, res, next) => {
  const id = readIdParam(req, res, 'book');
  if (id === null) {
    return;
  }
  try {
    const book = await Book.findById(id).populate('author', AUTHOR_SUMMARY);
    if (!book) {
      return notFound(res, id);
    }
    res.json(book);
  } catch (error) {
    handleDatabaseError(error, res, next);
  }
});

// POST /api/books: the schema validates, the unique index answers 409.
booksRouter.post('/', async (req, res, next) => {
  const fields = readBody(req, res, BOOK_FIELDS);
  if (fields === null) {
    return;
  }
  try {
    if (!(await checkAuthorExists(res, fields))) {
      return;
    }
    const book = await Book.create(fields);
    await book.populate('author', AUTHOR_SUMMARY);
    res.status(201).location(`/api/books/${book.id}`).json(book);
  } catch (error) {
    handleDatabaseError(error, res, next);
  }
});

/**
 * Shared body of PUT and PATCH: find -> change -> save().
 * save() validates the book AS A WHOLE, so the rating rule also works when
 * only `read` or only `rating` is sent. (findByIdAndUpdate would skip the
 * validators unless runValidators is set, and even then `this` in the
 * rating validator would not be the book.)
 */
async function changeBook(req, res, next, buildChanges) {
  const id = readIdParam(req, res, 'book');
  if (id === null) {
    return;
  }
  const fields = readBody(req, res, BOOK_FIELDS);
  if (fields === null) {
    return;
  }
  try {
    const book = await Book.findById(id);
    if (!book) {
      return notFound(res, id);
    }
    if (!(await checkAuthorExists(res, fields))) {
      return;
    }
    book.set(buildChanges(fields));
    await book.save();
    await book.populate('author', AUTHOR_SUMMARY);
    res.json(book);
  } catch (error) {
    handleDatabaseError(error, res, next);
  }
}

// PUT /api/books/:id: the body must be a complete book.
booksRouter.put('/:id', (req, res, next) => changeBook(req, res, next, toReplacement));

// PATCH /api/books/:id: only the fields sent are changed.
booksRouter.patch('/:id', (req, res, next) => changeBook(req, res, next, (fields) => fields));

booksRouter.delete('/:id', async (req, res, next) => {
  const id = readIdParam(req, res, 'book');
  if (id === null) {
    return;
  }
  try {
    const deleted = await Book.findByIdAndDelete(id);
    if (!deleted) {
      return notFound(res, id);
    }
    // 204 means "success, no content": end the response without a body.
    res.status(204).end();
  } catch (error) {
    handleDatabaseError(error, res, next);
  }
});

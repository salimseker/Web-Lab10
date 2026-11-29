import express from 'express';
import { Author } from '../models/Author.js';
import { Book, CASE_INSENSITIVE } from '../models/Book.js';
import { handleDatabaseError, sendError } from '../errors.js';
import { readBody, readIdParam } from './common.js';

// Fields a client may send for an author (everything else is ignored).
const AUTHOR_FIELDS = Object.freeze(['name', 'born']);

const notFound = (res, id) => sendError(res, 404, `Author with id ${id} not found`);

export const authorsRouter = express.Router();

// GET /api/authors: all authors, A to Z (ignoring upper/lower case).
authorsRouter.get('/', async (req, res, next) => {
  try {
    const authors = await Author.find().sort({ name: 1 }).collation(CASE_INSENSITIVE);
    res.json(authors);
  } catch (error) {
    handleDatabaseError(error, res, next);
  }
});

authorsRouter.get('/:id', async (req, res, next) => {
  const id = readIdParam(req, res, 'author');
  if (id === null) {
    return;
  }
  try {
    const author = await Author.findById(id);
    if (!author) {
      return notFound(res, id);
    }
    res.json(author);
  } catch (error) {
    handleDatabaseError(error, res, next);
  }
});

// POST /api/authors: the schema validates; the unique index answers 409.
authorsRouter.post('/', async (req, res, next) => {
  const fields = readBody(req, res, AUTHOR_FIELDS);
  if (fields === null) {
    return;
  }
  try {
    const author = await Author.create(fields);
    res.status(201).location(`/api/authors/${author.id}`).json(author);
  } catch (error) {
    handleDatabaseError(error, res, next);
  }
});

// PATCH /api/authors/:id: find -> change only the fields sent -> save().
// save() runs ALL the schema validators on the changed document.
authorsRouter.patch('/:id', async (req, res, next) => {
  const id = readIdParam(req, res, 'author');
  if (id === null) {
    return;
  }
  const fields = readBody(req, res, AUTHOR_FIELDS);
  if (fields === null) {
    return;
  }
  try {
    const author = await Author.findById(id);
    if (!author) {
      return notFound(res, id);
    }
    author.set(fields);
    await author.save();
    res.json(author);
  } catch (error) {
    handleDatabaseError(error, res, next);
  }
});

// DELETE /api/authors/:id: only an author who has no books.
// MongoDB does not check references between collections, so WE do it here;
// otherwise books would point at an author that no longer exists.
authorsRouter.delete('/:id', async (req, res, next) => {
  const id = readIdParam(req, res, 'author');
  if (id === null) {
    return;
  }
  try {
    const author = await Author.findById(id);
    if (!author) {
      return notFound(res, id);
    }
    const bookCount = await Book.countDocuments({ author: id });
    if (bookCount > 0) {
      const books = bookCount === 1 ? '1 book' : `${bookCount} books`;
      return sendError(res, 409, `Cannot delete ${author.name}: they still have ${books} in the list`);
    }
    await author.deleteOne();
    res.status(204).end();
  } catch (error) {
    handleDatabaseError(error, res, next);
  }
});

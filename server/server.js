import express from 'express';
import cors from 'cors';
import { connectToDatabase, describeDatabase } from './db.js';
import { Author } from './models/Author.js';
import { Book } from './models/Book.js';
import { sendError } from './errors.js';
import { authorsRouter } from './routes/authors.js';
import * as booksStore from './booksStore.js';
import { parseId, parseListQuery, validateBook, validatePatch } from './validate.js';

// ---------------------------------------------------------------------------
// Configuration (from environment variables, with safe local defaults)
// ---------------------------------------------------------------------------
const DEFAULT_PORT = 3000;
const DEFAULT_CLIENT_ORIGIN = 'http://localhost:5173';

const PORT = Number(process.env.PORT) || DEFAULT_PORT;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || DEFAULT_CLIENT_ORIGIN;

const app = express();

// ---------------------------------------------------------------------------
// Middleware (registered BEFORE the routes)
// ---------------------------------------------------------------------------

// CORS: only the client's exact origin may read our responses (never '*').
app.use(cors({ origin: CLIENT_ORIGIN }));

// Parse JSON request bodies into req.body.
app.use(express.json());

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const duplicateMessage = (book) => `A book titled "${book.title}" by ${book.author} already exists`;

/**
 * Reads :id and loads the book. On failure it sends the 400 or 404 response
 * itself and returns null, so the caller must stop (return) right away.
 */
async function loadBookOrRespond(req, res) {
  const idResult = parseId(req.params.id);
  if (!idResult.ok) {
    sendError(res, 400, idResult.error);
    return null;
  }

  const book = await booksStore.findById(idResult.value);
  if (!book) {
    sendError(res, 404, `Book with id ${idResult.value} not found`);
    return null;
  }

  return book;
}

/**
 * Shared end of PUT and PATCH: answers 400 for an invalid result, 409 for a
 * duplicate of another book, otherwise replaces the book and answers 200.
 */
async function saveValidatedBook(res, id, validation) {
  if (!validation.ok) {
    return sendError(res, 400, validation.error);
  }

  const fields = validation.value;
  const duplicate = await booksStore.findDuplicate(fields.title, fields.author, id);
  if (duplicate) {
    return sendError(res, 409, duplicateMessage(duplicate));
  }

  const updated = await booksStore.replace(id, fields);
  if (!updated) {
    // The book was deleted while this request was waiting.
    return sendError(res, 404, `Book with id ${id} not found`);
  }

  res.json(updated);
}

// ---------------------------------------------------------------------------
// Routes: /api/authors (in routes/authors.js)
// ---------------------------------------------------------------------------
app.use('/api/authors', authorsRouter);

// ---------------------------------------------------------------------------
// Routes: /api/books
// Express 5 forwards errors thrown inside async handlers to the error
// middleware automatically, so no try/catch is needed here.
// ---------------------------------------------------------------------------

// Supports ?genre, ?read, ?q, ?sort, ?order, ?limit and ?page (combinable).
app.get('/api/books', async (req, res) => {
  const queryResult = parseListQuery(req.query);
  if (!queryResult.ok) {
    return sendError(res, 400, queryResult.error);
  }
  const books = await booksStore.findMatching(queryResult.value);
  res.json(books);
});

app.get('/api/books/:id', async (req, res) => {
  const book = await loadBookOrRespond(req, res);
  if (!book) {
    return;
  }
  res.json(book);
});

app.post('/api/books', async (req, res) => {
  const validation = validateBook(req.body);
  if (!validation.ok) {
    return sendError(res, 400, validation.error);
  }

  const fields = validation.value;
  const duplicate = await booksStore.findDuplicate(fields.title, fields.author);
  if (duplicate) {
    return sendError(res, 409, duplicateMessage(duplicate));
  }

  const created = await booksStore.create(fields);
  res.status(201).location(`/api/books/${created.id}`).json(created);
});

// PUT replaces the whole book: the body must be a complete book.
app.put('/api/books/:id', async (req, res) => {
  const existing = await loadBookOrRespond(req, res);
  if (!existing) {
    return;
  }
  return saveValidatedBook(res, existing.id, validateBook(req.body));
});

// PATCH changes only the fields sent; the merged book is validated as a whole.
app.patch('/api/books/:id', async (req, res) => {
  const existing = await loadBookOrRespond(req, res);
  if (!existing) {
    return;
  }
  return saveValidatedBook(res, existing.id, validatePatch(existing, req.body));
});

app.delete('/api/books/:id', async (req, res) => {
  const idResult = parseId(req.params.id);
  if (!idResult.ok) {
    return sendError(res, 400, idResult.error);
  }

  const removed = await booksStore.remove(idResult.value);
  if (!removed) {
    return sendError(res, 404, `Book with id ${idResult.value} not found`);
  }

  // 204 means "success, no content": end the response without a body.
  res.status(204).end();
});

// ---------------------------------------------------------------------------
// Routes: /api/stats (computed from the current data on every request)
// ---------------------------------------------------------------------------
app.get('/api/stats', async (req, res) => {
  const stats = await booksStore.getStats();
  res.json(stats);
});

// ---------------------------------------------------------------------------
// Demo route: throws inside an async handler on purpose. Express 5 catches
// the rejected promise and passes it to the error middleware below, which
// answers 500. Kept deliberately and documented in the README.
// ---------------------------------------------------------------------------
app.get('/api/crash', async () => {
  await booksStore.findAll();
  throw new Error('Deliberate crash to test the error-handling middleware');
});

// ---------------------------------------------------------------------------
// 404 fallback: any /api request that matched no route above.
// (app.use with a path prefix, not the Express 4 '*' wildcard.)
// ---------------------------------------------------------------------------
app.use('/api', (req, res) => {
  sendError(res, 404, 'Not found');
});

// ---------------------------------------------------------------------------
// Error-handling middleware (four parameters, registered after all routes)
// ---------------------------------------------------------------------------
const HTTP_BAD_REQUEST = 400;
const HTTP_SERVER_ERROR = 500;

const isClientError = (err) =>
  Number.isInteger(err.status) && err.status >= HTTP_BAD_REQUEST && err.status < HTTP_SERVER_ERROR;

app.use((err, req, res, next) => {
  // express.json() could not parse the body: the client's fault, not ours.
  if (err.type === 'entity.parse.failed') {
    return sendError(res, HTTP_BAD_REQUEST, `Request body is not valid JSON: ${err.message}`);
  }
  // Other body-parser problems (too large, bad charset...) carry a 4xx status.
  if (isClientError(err)) {
    return sendError(res, err.status, err.message);
  }

  console.error(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl} failed:`, err);
  if (res.headersSent) {
    // Too late to send our JSON: let Express close the connection.
    return next(err);
  }
  sendError(res, HTTP_SERVER_ERROR, 'Something went wrong');
});

// ---------------------------------------------------------------------------
// Start the server: connect to MongoDB FIRST, then listen. If the database
// cannot be reached there is no point accepting requests, so we stop with a
// non-zero exit code (a clear failure for the terminal or a process manager).
// ---------------------------------------------------------------------------
async function start() {
  try {
    await connectToDatabase();
  } catch (error) {
    console.error(`Could not connect to MongoDB at ${describeDatabase()}: ${error.message}`);
    console.error('Is the database running? Start it with "docker compose up -d" in the project root.');
    process.exit(1);
  }
  console.log(`Connected to MongoDB at ${describeDatabase()}`);

  // Build the indexes (the unique author name, the unique title + author)
  // BEFORE accepting requests; otherwise the first duplicates could slip in.
  await Promise.all([Author.init(), Book.init()]);

  app.listen(PORT, () => {
    console.log(`Reading List API listening on http://localhost:${PORT}`);
    console.log(`Accepting browser requests from ${CLIENT_ORIGIN}`);
  });
}

start();

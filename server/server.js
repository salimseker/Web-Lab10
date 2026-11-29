import express from 'express';
import cors from 'cors';
import { connectToDatabase, describeDatabase } from './db.js';
import { Author } from './models/Author.js';
import { Book } from './models/Book.js';
import { sendError } from './errors.js';
import { authorsRouter } from './routes/authors.js';
import { booksRouter } from './routes/books.js';
import * as booksStore from './booksStore.js';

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
// A browser only lets the page read "simple" response headers; the paging
// total and the address of a created resource must be exposed explicitly.
app.use(cors({ origin: CLIENT_ORIGIN, exposedHeaders: ['X-Total-Count', 'Location'] }));

// Parse JSON request bodies into req.body.
app.use(express.json());

// ---------------------------------------------------------------------------
// Routes: /api/authors (in routes/authors.js)
// ---------------------------------------------------------------------------
app.use('/api/authors', authorsRouter);

// ---------------------------------------------------------------------------
// Routes: /api/books (in routes/books.js)
// ---------------------------------------------------------------------------
app.use('/api/books', booksRouter);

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
  await Book.estimatedDocumentCount();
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

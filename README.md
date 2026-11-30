# Reading List: MongoDB edition

A full-stack reading list. A React client talks to an Express 5 API, and the
API keeps **books** and **authors** in **MongoDB** (through Mongoose). The
database runs in Docker, so the data survives a server restart and a new
container.

- **Database:** MongoDB 8 in Docker Compose, data in a named volume
- **Server:** Node.js, Express 5, Mongoose 9, ES modules, `node --watch` and `--env-file`
- **Client:** React 19 + Vite 8, plain CSS, no UI library

---

## 1. Requirements

| Tool | Version | Check with |
|---|---|---|
| Node.js | 20.19 or newer (22 LTS or 24 recommended) | `node -v` |
| npm | comes with Node | `npm -v` |
| Docker Desktop (with Compose v2) | any recent version | `docker compose version` |

Docker Desktop must be **running** before step 2 (on macOS: `open -a Docker`).

## 2. Install and run

All commands start from the project root (the folder with `compose.yaml`).

```bash
# 1. Start MongoDB in the background (first time: downloads the mongo:8 image)
docker compose up -d
docker compose ps            # the "mongo" service should be "running"

# 2. Server: environment file, packages, sample data
cd server
cp .env.example .env
npm install
npm run seed                 # 7 authors and 9 books (deletes what was there)

# 3. Start the API (restarts by itself when a file changes)
npm run dev                  # http://localhost:3000
```

In a **second terminal**:

```bash
cd client
cp .env.example .env
npm install
npm run dev                  # open http://localhost:5173
```

If the server prints `Could not connect to MongoDB ...` and stops, the
database is not running: start it with `docker compose up -d` and try again.
The server waits at most 5 seconds for MongoDB (`serverSelectionTimeoutMS`)
instead of hanging.

### Stopping and resetting

| Command (project root) | What happens to the data |
|---|---|
| `docker compose stop` | container stops, data kept |
| `docker compose down` | container removed, **data kept** in the `mongo-data` volume |
| `docker compose down -v` | container **and volume** removed: the database is empty next time |
| `cd server && npm run seed` | deletes all books and authors and inserts the sample data again |

Open a MongoDB shell inside the container:

```bash
docker compose exec mongo mongosh readinglist
```

## 3. Environment variables

The real values live in `.env` files, which are in `.gitignore` and never
committed. The `.env.example` files show which variables exist.

**server/.env** (read with `node --env-file=.env`)

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `3000` | port of the API |
| `CLIENT_ORIGIN` | `http://localhost:5173` | the one browser origin CORS allows |
| `MONGODB_URI` | `mongodb://127.0.0.1:27017/readinglist` | connection string, matches `compose.yaml` |

A MongoDB Atlas string (`mongodb+srv://user:password@...`) contains a password:
put it **only** in `server/.env`. When the server logs the address, the
password part is hidden (`describeDatabase()` in `server/db.js`).

**client/.env**

| Variable | Example | Meaning |
|---|---|---|
| `VITE_API_URL` | `http://localhost:3000` | base URL of the API, no trailing slash |

## 4. npm scripts

| Folder | Script | What it does |
|---|---|---|
| server | `npm start` | `node --env-file=.env server.js` |
| server | `npm run dev` | same with `--watch` (restarts on file changes) |
| server | `npm run seed` | `node --env-file=.env seed.js`: resets the sample data |
| client | `npm run dev` | Vite dev server on port 5173 |
| client | `npm run build` | production build into `client/dist` |
| client | `npm run lint` | oxlint |

## 5. API overview

All answers are JSON. Every error has the same shape:

```json
{ "error": "Validation failed", "details": ["Year must be 1000 or later"] }
```

`details` is only present for a validation failure (one message per field).

### Authors

| Method | Path | Success | Errors |
|---|---|---|---|
| GET | `/api/authors` | 200, sorted by name | |
| GET | `/api/authors/:id` | 200 | 400 malformed id, 404 |
| POST | `/api/authors` | 201 + `Location` header | 400 validation, 409 name taken |
| PATCH | `/api/authors/:id` | 200 | 400, 404, 409 |
| DELETE | `/api/authors/:id` | 204 | 400, 404, **409 if the author still has books** |

### Books

| Method | Path | Success | Errors |
|---|---|---|---|
| GET | `/api/books` | 200 + `X-Total-Count` header | 400 bad query option |
| GET | `/api/books/:id` | 200, `author` populated | 400 malformed id, 404 |
| POST | `/api/books` | 201 + `Location` header | 400 validation or unknown author, 409 duplicate |
| PUT | `/api/books/:id` | 200, replaces the whole book | 400, 404, 409 |
| PATCH | `/api/books/:id` | 200, changes only the sent fields | 400, 404, 409 |
| DELETE | `/api/books/:id` | 204 | 400, 404 |

Every book in an answer has its author **populated**:
`"author": { "id": "...", "name": "George Orwell", "born": 1903, ... }`.
When creating or changing a book, `author` is sent as the author's **id**.

Query options of `GET /api/books` (all optional, each at most once):

| Option | Values | Default |
|---|---|---|
| `genre` | `fiction`, `non-fiction`, `science`, `history`, `fantasy`, `other` | all |
| `read` | `true` or `false` | all |
| `author` | an author id | all |
| `tag` | one tag, e.g. `classic` (case is ignored) | all |
| `q` | text to find in the title (case is ignored) | none |
| `sort` | `title`, `year`, `rating`, `createdAt` | `createdAt` |
| `order` | `asc`, `desc` | `asc` |
| `limit` | 1 to 50 | 10 |
| `page` | 1 or more | 1 |

`X-Total-Count` is the number of books that match the filters on **all**
pages, so the client can work out how many pages there are. Unknown options
are ignored.

### Other

| Method | Path | Answer |
|---|---|---|
| GET | `/api/stats` | `{ total, read, unread, averageRating, byGenre }`, built with an aggregation pipeline |
| GET | `/api/crash` | demo route: always answers 500 `{ "error": "Something went wrong" }` |
| any | other `/api/...` paths | 404 JSON |

## 6. Data model

Two collections. A book **references** its author by id (it does not copy
the author into the book).

**authors**

| Field | Type | Rules |
|---|---|---|
| `name` | String | required, trimmed, 1–100 characters, **unique** |
| `born` | Number | optional, whole number, 1000 to the current year |

**books**

| Field | Type | Rules |
|---|---|---|
| `title` | String | required, trimmed, 1–100 characters |
| `author` | ObjectId → `Author` | required, must be an existing author |
| `year` | Number | required, whole number, 1000 to the current year |
| `genre` | String | one of the six genres, default `other` |
| `read` | Boolean | default `false` |
| `rating` | Number or `null` | whole number 1–5, **only allowed when `read` is true** |
| `tags` | [String] | at most 5, each trimmed, lower case, 1–20 characters |

Both schemas have `timestamps: true` (`createdAt`, `updatedAt`) and the same
`toJSON` transform: answers have `id` instead of `_id` and no `__v`.

Indexes: `authors.name` is unique, and `books` has a unique compound index on
`{ author: 1, title: 1 }` with a case-insensitive collation, so one author
cannot have "Dune" and "dune".

## 7. File organization

```
.
├── compose.yaml            MongoDB 8 service, 127.0.0.1:27017, named volume mongo-data
├── server/
│   ├── server.js           Express app: CORS, JSON body, routers, 404, error middleware, start()
│   ├── db.js               connection string from MONGODB_URI, connectToDatabase()
│   ├── errors.js           sendError() and THE translation of database errors (400 / 409)
│   ├── seed.js             resets the sample data (npm run seed)
│   ├── models/
│   │   ├── shared.js       schema options (timestamps, toJSON transform), field rules
│   │   ├── Author.js       Author schema and model
│   │   └── Book.js         Book schema, genres, defaults, unique compound index
│   └── routes/
│       ├── common.js       id check and body whitelist used by both routers
│       ├── authors.js      /api/authors
│       ├── books.js        /api/books (populate, PUT vs PATCH, author check)
│       ├── bookQuery.js    query options → MongoDB filter, sort and page
│       └── stats.js        /api/stats (aggregation)
└── client/
    └── src/
        ├── main.jsx, App.jsx    App holds the filters, page and notices
        ├── bookOptions.js       genres, ratings, sort options, default filters
        ├── api/                 the ONLY code that calls fetch
        │   ├── request.js       shared helper, ApiError (status + details), buildQuery
        │   ├── books.js         book calls, reads X-Total-Count
        │   └── authors.js       author calls
        ├── hooks/               useServerData (AbortController), useBooks, useAuthors,
        │                        useStats, useDebouncedValue
        ├── components/          BookList, BookRow, BookForm, BookFilters, Pagination,
        │                        RatingControl, StatsPanel, Notice, ErrorMessage,
        │                        AuthorsPanel, AuthorForm, AuthorList
        └── index.css            all styles (plain CSS, light and dark theme)
```

How a request travels: a component calls a function in `client/src/api/`.
That function calls `request()`, which calls `fetch`. On the server, a router
in `server/routes/` handles the request and uses a Mongoose model from
`server/models/` to talk to MongoDB. If the database refuses something
(validation, bad id, duplicate key), the router's `catch` passes the error to
`handleDatabaseError` in `server/errors.js`, which turns it into a 400 or 409
answer.

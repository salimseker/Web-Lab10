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

Every book in an answer has its author **populated** with the author's id and
name: `"author": { "id": "...", "name": "George Orwell" }`. (The routes call
`populate('author', 'name')`, so the list does not carry fields it never
shows.) When creating or changing a book, `author` is sent as the author's
**id**.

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
are ignored. With `sort=rating`, books without a rating come first in
ascending and last in descending order (explained in section 8).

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

## 8. Testing evidence (curl)

These are real outputs. To produce them I ran `npm run seed`, started the
server with `npm start` and sent the requests below **in this order** (so the
book created in request 4 is the one deleted in requests 12 and 13). The ids
are different after every seed. The headers are shown as the server sent
them; `Access-Control-*` and `Vary` come from the `cors` middleware.

| # | Case asked for | Status |
|---|---|---|
| 1, 15 | `GET /api/stats` before and after a change | 200 |
| 2 | list with a combination of query options, `X-Total-Count` | 200 |
| 3 | one book with the populated author | 200 |
| 4 | a new book with the `Location` header | 201 |
| 5 | invalid body, with `details` | 400 |
| 6 | `rating` for a book that is not read | 400 |
| 7 / 8 | malformed id / well-formed id that does not exist | 400 / 404 |
| 9 | author id that does not exist | 400 |
| 10 | duplicate book | 409 |
| 11 | deleting an author who still has books | 409 |
| 12 → 13 | delete, then the same delete repeated | 204 → 404 |
| 14 | the change between the two stats requests (PATCH) | 200 |
| 16–19 | extra: repeated query option, malformed JSON, unknown route, server error | 400, 400, 404, 500 |
| 20 | sorting by rating (see the next part) | 200 |

#### 1. GET /api/stats (before any change)

The statistics of the sample data, to compare with request 15.

```http
$ curl --include http://localhost:3000/api/stats
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 111
ETag: W/"6f-j+sK4cZpOwcR+B1lw/4iRUPtBgI"
Date: Mon, 30 Nov 2026 17:12:59 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"total":9,"read":6,"unread":3,"averageRating":4.2,"byGenre":{"fantasy":3,"fiction":3,"science":2,"history":1}}
```

#### 2. 200: a list with three query options and X-Total-Count

Fantasy books, newest first, two per page. The body has 2 books, but `X-Total-Count: 3` says that 3 books match the filter: the client knows there is a second page.

```http
$ curl --include 'http://localhost:3000/api/books?genre=fantasy&sort=year&order=desc&limit=2'
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
X-Total-Count: 3
Content-Type: application/json; charset=utf-8
Content-Length: 575
ETag: W/"23f-T3qaU/jqxbyU4agEB9vREl3RjU0"
Date: Mon, 30 Nov 2026 17:12:59 GMT
Connection: keep-alive
Keep-Alive: timeout=5

[{"id":"6b0dae9b221312ca652f45d6","title":"A Wizard of Earthsea","author":{"id":"6b0dae9b221312ca652f45cd","name":"Ursula K. Le Guin"},"year":1968,"genre":"fantasy","read":true,"rating":null,"tags":[],"createdAt":"2026-11-30T17:12:59.084Z","updatedAt":"2026-11-30T17:12:59.084Z"},{"id":"6b0dae9b221312ca652f45d0","title":"The Fellowship of the Ring","author":{"id":"6b0dae9b221312ca652f45c8","name":"J.R.R. Tolkien"},"year":1954,"genre":"fantasy","read":true,"rating":4,"tags":["classic","epic"],"createdAt":"2026-11-30T17:12:59.084Z","updatedAt":"2026-11-30T17:12:59.084Z"}]
```

#### 3. 200: one book with its author populated

In the database the book only stores the author's id (see `db.books.findOne()` below); `populate` replaced it with the author's `id` and `name` (the route asks only for `name`).

```http
$ curl --include http://localhost:3000/api/books/6b0dae9b221312ca652f45d1
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 275
ETag: W/"113-H7g/MpkZndPRye0LmhCVSIfYoMs"
Date: Mon, 30 Nov 2026 17:12:59 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"id":"6b0dae9b221312ca652f45d1","title":"1984","author":{"id":"6b0dae9b221312ca652f45c9","name":"George Orwell"},"year":1949,"genre":"fiction","read":true,"rating":5,"tags":["classic","dystopia"],"createdAt":"2026-11-30T17:12:59.084Z","updatedAt":"2026-11-30T17:12:59.084Z"}
```

#### 4. 201: a new book, with the Location header

The tags are saved trimmed and in lower case (`" Classic "` became `"classic"`), `read` and `rating` got their defaults, and `Location` gives the address of the new book.

```http
$ curl --include -X POST -H 'Content-Type: application/json' -d '{"title":"Foundation","author":"6b0dae9b221312ca652f45ce","year":1951,"genre":"fiction","tags":["Space"," Classic "]}' http://localhost:3000/api/books
HTTP/1.1 201 Created
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Location: /api/books/6b0dae9b485b3008abbb4e45
Content-Type: application/json; charset=utf-8
Content-Length: 281
ETag: W/"119-m2pDsK+Jy++t0Eal5/mErelMa5E"
Date: Mon, 30 Nov 2026 17:12:59 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"id":"6b0dae9b485b3008abbb4e45","title":"Foundation","author":{"id":"6b0dae9b221312ca652f45ce","name":"Isaac Asimov"},"year":1951,"genre":"fiction","read":false,"rating":null,"tags":["space","classic"],"createdAt":"2026-11-30T17:12:59.273Z","updatedAt":"2026-11-30T17:12:59.273Z"}
```

#### 5. 400: an invalid body, with details

Mongoose checks every field and reports all failures at once; `errors.js` turns the `ValidationError` into one message per field.

```http
$ curl --include -X POST -H 'Content-Type: application/json' -d '{"title":"  ","author":"6b0dae9b221312ca652f45ce","year":3000,"genre":"poetry","tags":["a","b","c","d","e","f"]}' http://localhost:3000/api/books
HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 206
ETag: W/"ce-vqj3fAHHUYiI1oBGuCfBvrp1iy8"
Date: Mon, 30 Nov 2026 17:12:59 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Validation failed","details":["Title is required","Year cannot be later than 2026","Genre must be one of: fiction, non-fiction, science, history, fantasy, other","A book can have at most 5 tags"]}
```

#### 6. 400: a rating for a book that is not read

The rating validator is a regular `function`, so it can read `this.read` from the same document.

```http
$ curl --include -X POST -H 'Content-Type: application/json' -d '{"title":"I, Robot","author":"6b0dae9b221312ca652f45ce","year":1950,"read":false,"rating":4}' http://localhost:3000/api/books
HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 92
ETag: W/"5c-jN2rXDgmvNIqaMOWKMEQ74vHfac"
Date: Mon, 30 Nov 2026 17:12:59 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Validation failed","details":["Only a book that has been read can have a rating"]}
```

#### 7. 400: a malformed id

`abc` cannot be an ObjectId, so the route answers 400 before asking the database.

```http
$ curl --include http://localhost:3000/api/books/abc
HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 42
ETag: W/"2a-IKJG/+BarVjXzv8JlDwR8wQ8wlw"
Date: Mon, 30 Nov 2026 17:12:59 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"\"abc\" is not a valid book id"}
```

#### 8. 404: a well-formed id that does not exist

The id has the right format (24 hex characters), the database is asked, and no book has it.

```http
$ curl --include http://localhost:3000/api/books/6750f1c2a1b2c3d4e5f60718
HTTP/1.1 404 Not Found
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 59
ETag: W/"3b-oWLawPoxBWncduan0aMeU+6Q6m4"
Date: Mon, 30 Nov 2026 17:12:59 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Book with id 6750f1c2a1b2c3d4e5f60718 not found"}
```

#### 9. 400: a book with an author id that does not exist

A reference is not checked by MongoDB itself, so the route looks the author up before saving.

```http
$ curl --include -X POST -H 'Content-Type: application/json' -d '{"title":"Ghost Book","author":"6750f1c2a1b2c3d4e5f60718","year":2000}' http://localhost:3000/api/books
HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 97
ETag: W/"61-fvQ8P0aCVIjRLioNXVTJYwo3llU"
Date: Mon, 30 Nov 2026 17:12:59 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Author \"6750f1c2a1b2c3d4e5f60718\" does not exist: send the id of an existing author"}
```

#### 10. 409: a duplicate book

Frank Herbert already has "Dune". The title is sent in lower case: the unique index on `{ author, title }` has a case-insensitive collation, so MongoDB still refuses it with error code 11000.

```http
$ curl --include -X POST -H 'Content-Type: application/json' -d '{"title":"dune","author":"6b0dae9b221312ca652f45ca","year":1965}' http://localhost:3000/api/books
HTTP/1.1 409 Conflict
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 88
ETag: W/"58-KPEKYjRc3K2Ev5mp/OYigKhRQ4g"
Date: Mon, 30 Nov 2026 17:12:59 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"This author already has a book with this title (upper/lower case is ignored)"}
```

#### 11. 409: deleting an author who still has books

George Orwell has two books, so the author is not deleted (otherwise those books would point to an author that no longer exists).

```http
$ curl --include -X DELETE http://localhost:3000/api/authors/6b0dae9b221312ca652f45c9
HTTP/1.1 409 Conflict
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 76
ETag: W/"4c-WTMphLErOYPNRjsZFx3CxJcqWgI"
Date: Mon, 30 Nov 2026 17:12:59 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Cannot delete George Orwell: they still have 2 books in the list"}
```

#### 12. 204: deleting a book

The book created in request 4 is deleted. 204 has no body.

```http
$ curl --include -X DELETE http://localhost:3000/api/books/6b0dae9b485b3008abbb4e45
HTTP/1.1 204 No Content
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Date: Mon, 30 Nov 2026 17:12:59 GMT
Connection: keep-alive
Keep-Alive: timeout=5


```

#### 13. 404: the same delete repeated

The book is gone, so the second delete finds nothing.

```http
$ curl --include -X DELETE http://localhost:3000/api/books/6b0dae9b485b3008abbb4e45
HTTP/1.1 404 Not Found
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 59
ETag: W/"3b-LRJnhW0QFCprK6HZJaDOMBKXrVY"
Date: Mon, 30 Nov 2026 17:12:59 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Book with id 6b0dae9b485b3008abbb4e45 not found"}
```

#### 14. 200: a change (PATCH)

Animal Farm is marked as read and rated. Only the sent fields change; `updatedAt` is set again by `timestamps`.

```http
$ curl --include -X PATCH -H 'Content-Type: application/json' -d '{"read":true,"rating":5}' http://localhost:3000/api/books/6b0dae9b221312ca652f45d2
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 262
ETag: W/"106-BILyBuWbR5R/jzebY9axC9MnXJU"
Date: Mon, 30 Nov 2026 17:12:59 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"id":"6b0dae9b221312ca652f45d2","title":"Animal Farm","author":{"id":"6b0dae9b221312ca652f45c9","name":"George Orwell"},"year":1945,"genre":"fiction","read":true,"rating":5,"tags":[],"createdAt":"2026-11-30T17:12:59.084Z","updatedAt":"2026-11-30T17:12:59.445Z"}
```

#### 15. GET /api/stats (after the change)

Compared with request 1: `read` went from 6 to 7, `unread` from 3 to 2, and the average rating from 4.2 to 4.3 (the ratings now add up to 26 over 6 rated books instead of 21 over 5).

```http
$ curl --include http://localhost:3000/api/stats
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 111
ETag: W/"6f-yyyQYclqk5qCrFawUxh173SQTCo"
Date: Mon, 30 Nov 2026 17:12:59 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"total":9,"read":7,"unread":2,"averageRating":4.3,"byGenre":{"fantasy":3,"fiction":3,"science":2,"history":1}}
```

#### 16. 400: a query option sent twice

The server does not guess which value was meant.

```http
$ curl --include 'http://localhost:3000/api/books?genre=fiction&genre=history'
HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 83
ETag: W/"53-4cNwmR3pVzG4ct60KlfqfdRz9WU"
Date: Mon, 30 Nov 2026 17:12:59 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Query parameter \"genre\" was sent more than once; send it at most once"}
```

#### 17. 400: malformed JSON

`express.json()` cannot parse the body; the error middleware answers JSON instead of Express's HTML error page.

```http
$ curl --include -X POST -H 'Content-Type: application/json' -d '{"title": "Broken",' http://localhost:3000/api/books
HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 122
ETag: W/"7a-0Cj1tAxdfs9C7SyCEU8tr2wq+K4"
Date: Mon, 30 Nov 2026 17:12:59 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Request body is not valid JSON: Expected double-quoted property name in JSON at position 19 (line 1 column 20)"}
```

#### 18. 404: an /api path that matches no route

The 404 fallback is registered after all routers, so it only answers when nothing else matched.

```http
$ curl --include http://localhost:3000/api/nothing-here
HTTP/1.1 404 Not Found
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 21
ETag: W/"15-bm7tJgu8FHlq5QU+Y6gDxOGPfRc"
Date: Mon, 30 Nov 2026 17:12:59 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Not found"}
```

#### 19. 500: an unexpected error

`/api/crash` throws on purpose. The server logs the full error in its terminal; the client only gets a short message.

```http
$ curl --include http://localhost:3000/api/crash
HTTP/1.1 500 Internal Server Error
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 32
ETag: W/"20-cI8B1wZuBEyTE5ClDvphKZx7wd0"
Date: Mon, 30 Nov 2026 17:12:59 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Something went wrong"}
```

#### 20. Sorting by rating: unrated books come first in ascending order

See "Where do books without a rating appear?" below.

```http
$ curl --include 'http://localhost:3000/api/books?sort=rating&order=asc&limit=4'
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
X-Total-Count: 9
Content-Type: application/json; charset=utf-8
Content-Length: 1140
ETag: W/"474-lw/V9U0uFG/d6zMQen7WpACiS14"
Date: Mon, 30 Nov 2026 17:12:59 GMT
Connection: keep-alive
Keep-Alive: timeout=5

[{"id":"6b0dae9b221312ca652f45d5","title":"Sapiens","author":{"id":"6b0dae9b221312ca652f45cc","name":"Yuval Noah Harari"},"year":2011,"genre":"history","read":false,"rating":null,"tags":["humanity"],"createdAt":"2026-11-30T17:12:59.084Z","updatedAt":"2026-11-30T17:12:59.084Z"},{"id":"6b0dae9b221312ca652f45d6","title":"A Wizard of Earthsea","author":{"id":"6b0dae9b221312ca652f45cd","name":"Ursula K. Le Guin"},"year":1968,"genre":"fantasy","read":true,"rating":null,"tags":[],"createdAt":"2026-11-30T17:12:59.084Z","updatedAt":"2026-11-30T17:12:59.084Z"},{"id":"6b0dae9b221312ca652f45d7","title":"The Left Hand of Darkness","author":{"id":"6b0dae9b221312ca652f45cd","name":"Ursula K. Le Guin"},"year":1969,"genre":"science","read":false,"rating":null,"tags":[],"createdAt":"2026-11-30T17:12:59.084Z","updatedAt":"2026-11-30T17:12:59.084Z"},{"id":"6b0dae9b221312ca652f45d4","title":"A Brief History of Time","author":{"id":"6b0dae9b221312ca652f45cb","name":"Stephen Hawking"},"year":1988,"genre":"science","read":true,"rating":3,"tags":["physics","cosmology"],"createdAt":"2026-11-30T17:12:59.084Z","updatedAt":"2026-11-30T17:12:59.084Z"}]
```

### Where do books without a rating appear?

When sorting by `rating`, books **without a rating come first** with
`order=asc` (request 20: Sapiens, A Wizard of Earthsea and The Left Hand of
Darkness, all `"rating": null`, before the 3-star book) and **last** with
`order=desc`. The server does nothing special for this: it is MongoDB's sort
order. When MongoDB compares values of different types, `null` (and a missing
field) is **smaller than any number**, so ascending puts it first and
descending puts it last. Books with the same rating (for example the three
`null`s) are ordered by `_id`, the second sort key, so the order never changes
between two requests and no book can show up on two pages.


## 9. The database seen from mongosh

Run inside the container with `docker compose exec mongo mongosh readinglist`,
right after the requests above (same seed, so the ids match).

### `db.books.findOne()`

```js
readinglist> db.books.findOne()
{
  _id: ObjectId('6b0dae9b221312ca652f45cf'),
  title: 'The Hobbit',
  author: ObjectId('6b0dae9b221312ca652f45c8'),
  year: 1937,
  genre: 'fantasy',
  read: true,
  rating: 5,
  tags: [ 'classic', 'adventure', 'dragons' ],
  __v: 0,
  createdAt: ISODate('2026-11-30T17:12:59.084Z'),
  updatedAt: ISODate('2026-11-30T17:12:59.084Z')
}
```

- The **author is stored as an `ObjectId`** only: no name, no birth year. It
  is the same value as Tolkien's `_id` in the next output. The name in the API
  answers comes from `populate`, which runs a second query on `authors`.
- The **tags are embedded**: a plain array of strings inside the book.
- This is the raw document, so it still has `_id` and `__v` (the version key
  Mongoose adds). The API hides them with the `toJSON` transform and sends
  `id` instead.
- `createdAt` and `updatedAt` were added by `timestamps: true`.

### `db.authors.findOne()`

```js
readinglist> db.authors.findOne()
{
  _id: ObjectId('6b0dae9b221312ca652f45c8'),
  name: 'J.R.R. Tolkien',
  born: 1892,
  __v: 0,
  createdAt: ISODate('2026-11-30T17:12:59.077Z'),
  updatedAt: ISODate('2026-11-30T17:12:59.077Z')
}
```

An author document knows nothing about its books: the link only goes from
book to author. To find an author's books the server asks
`Book.countDocuments({ author: id })` (used before deleting an author) or
`Book.find({ author: id })` (the `?author=` filter).

### `db.books.getIndexes()`

```js
readinglist> db.books.getIndexes()
[
  { v: 2, key: { _id: 1 }, name: '_id_' },
  {
    v: 2,
    key: { author: 1, title: 1 },
    name: 'author_1_title_1',
    unique: true,
    collation: {
      locale: 'en',
      caseLevel: false,
      caseFirst: 'off',
      strength: 2,
      numericOrdering: false,
      alternate: 'non-ignorable',
      maxVariable: 'punct',
      normalization: false,
      backwards: false,
      version: '57.1'
    }
  }
]
```

- `_id_` is the index every collection has.
- `author_1_title_1` is **my unique index**: the pair (author, title) must be
  unique, so two authors can both have a book called "Collected Poems", but
  one author cannot have the same title twice.
- `collation` with `strength: 2` compares letters **without case**: "Dune"
  and "dune" count as equal, which is why request 10 got a 409. MongoDB
  filled in the other collation options with their defaults.
- Mongoose created this index when the server started (`Book.init()` in
  `server.js` waits for it before `listen`), from
  `bookSchema.index({ author: 1, title: 1 }, { unique: true, collation: ... })`.

The authors collection has its own unique index on `name`, from
`unique: true` in the schema:

```js
readinglist> db.authors.getIndexes()
[
  { v: 2, key: { _id: 1 }, name: '_id_' },
  { v: 2, key: { name: 1 }, name: 'name_1', unique: true }
]
```

It has no collation, so this one **is** case-sensitive: "George Orwell" and
"george orwell" would be two different authors.

## 10. Reasoning questions

### 1. Persistence

**Experiment.** I seeded the database, added one more book ("Foundation") through
the API, and checked `GET /api/stats` and `GET /api/authors` after each step
(without seeding again):

| Step | Books | Authors |
|---|---|---|
| before | 10 | 7 |
| stop and start the server (`npm start`) | 10 | 7 |
| `docker compose down`, then `docker compose up -d` | 10 | 7 |
| `docker compose down -v`, then `docker compose up -d` | **0** | **0** |

Restarting the server changes nothing, because the data is in MongoDB and
not in the server's memory any more. `docker compose down` removes the
container, but the data survives, because of the `volumes:` part of
`compose.yaml`: `mongo-data:/data/db` keeps MongoDB's files in a **named
volume** that lives outside the container, and the new container mounts the
same volume. `down -v` also deletes that volume (Compose printed
`Volume assignment-10_mongo-data Removed`), so the next container started
with an empty database. One detail: even in the empty database,
`db.books.getIndexes()` showed `author_1_title_1` again, because the server
recreates the indexes when it starts (`Book.init()`).

### 2. `unique`

**Experiment.** In a scratch script I called `Book.create()` twice with the same
author and title. The second call failed with:

```
name: MongoServerError
code: 11000
message: E11000 duplicate key error collection: readinglist_scratch.books index: author_1_title_1 collation: { locale: "en", ... strength: 2, ... } dup key: { author: ObjectId('6b0db90ef6a0639f5e80286d'), title: "CollationKey(0x2f5143310108)" }
keyPattern: { author: 1, title: 1 }
```

It is a `MongoServerError` from the **database**, not a Mongoose
`ValidationError`. `unique` is not a validator: it only tells Mongoose to
create a unique **index**, and the check happens inside MongoDB when the
document is written (a validator running before the write could not prevent
two requests arriving at the same time). In `server/errors.js`,
`translateDatabaseError` looks for `error.code === 11000` and answers `409`;
it uses `keyPattern` to choose the message (title index or name index).

### 3. Update validators

**Experiment.** In a scratch script:

| What I ran | Result |
|---|---|
| `findByIdAndUpdate(id, { year: 3000 })`, no options | **saved**: year 3000 in the database, no error |
| same with `runValidators: true` | `ValidationError: Year cannot be later than 2026`, nothing saved |
| `findByIdAndUpdate(id, { rating: 5 }, { runValidators: true })` on a book that **is read** | `ValidationError: Only a book that has been read can have a rating`, a **wrong** rejection |
| `findById` → `set({ rating: 5 })` → `save()` on the same book | saved, rating 5 |

By default `findByIdAndUpdate` sends the update straight to MongoDB and
skips the schema validators. `runValidators: true` fixes the simple rules,
but it validates only the fields in the update, and inside an update
validator `this` is **not the document**. I logged it: during `save()`
`this` was the model document with `this.read = true`, but during the
update it was a `Query`, and `this.read` was the Query's `read()`
**function**. So my rating rule, which needs `this.read`, cannot work
there. With find → change → `save()`, Mongoose has the whole document, runs
every validator with the right `this`, and only then writes.

### 4. Not found vs invalid

A **malformed** id is a value that cannot be an ObjectId at all, like `abc`.
A **well-formed** id has the right format (24 hex characters), but no
document has it. In my scratch script `Book.findById('abc')` threw a
`CastError` ("Cast to ObjectId failed for value "abc""), while
`Book.findById('6750f1c2a1b2c3d4e5f60718')` simply returned `null`. My API
checks the id first (`readIdParam` in `routes/common.js`) and answers
**400** for a malformed one without asking the database. For a well-formed
one it asks, and answers **404** when the result is `null` (requests 7 and 8
in section 8).

### 5. Embedding vs referencing

The tags are **embedded** because they belong to one book only: they are
short strings with no data of their own, there are at most five, and they
are always read together with the book. The author is **referenced**
because many books share one author, and an author has data of their own
(`born`) and is listed, added and deleted on their own: with a reference a
change to the author is made in one place, not copied into every book. If
tags became real objects, for example with a description and a colour, or
renaming a tag had to change it on every book, I would move them into a
`tags` collection and reference them like the author.

### 6. Integrity and `populate`

**Experiment.** I temporarily switched off the book count check in
`DELETE /api/authors/:id` (then restored the file with `git checkout`).
Deleting George Orwell now answered **204**. Then:

- `GET /api/books/<1984 id>` answered 200 with **`"author": null`**.
- In mongosh the book still had `author: ObjectId('6b0db943e2bbbaade66318eb')`,
  the id of an author that no longer exists.
- `GET /api/books?author=<Orwell's old id>` still found **2** books.

MongoDB does not check references between collections, so nothing stopped
the delete. `populate` looked for the author, found nothing, and put `null`
in its place. The book is still in the list and the stats, but its author is
gone (the client would print "Unknown author"). That is why the check returns
409.

**What `populate` sends for ten books:** with `mongoose.set('debug', true)`
I saw exactly **two** queries, not eleven:

```
Mongoose: books.find({}, { limit: 10 })
Mongoose: authors.find({ _id: { '$in': [ ObjectId("..."), ObjectId("..."), ObjectId("..."), ObjectId("...") ] }}, { projection: { name: 1 } })
```

First it loads the ten books. Then it collects the **different** author ids
(four here) and loads all of them in **one** query with `$in`, asking only
for `name`. Finally it puts each author into the right books in JavaScript.

### 7. Secrets and configuration

The connection string is only read from `process.env.MONGODB_URI` in
`server/db.js`. The real value lives in **`server/.env`**, which is in
`.gitignore` and was never committed. The committed files that contain a
connection string are `server/.env.example`, `server/db.js` (the default)
and this README, and all three only have the local, password-free
`mongodb://127.0.0.1:27017/readinglist` (I checked with
`git grep "mongodb://"`). A classmate copies `.env.example` to `.env` and
changes `MONGODB_URI` (for example to an Atlas `mongodb+srv://` string).
A hosting platform sets `MONGODB_URI` as an environment variable in its
settings: a variable that is already set in the environment wins over
the one in the `.env` file, so no code changes either way. The server also
hides the password when it logs the address.

## 11. Self-study

**Case-insensitive titles (collation).** A normal unique index compares the
exact bytes, so "Dune" and "dune" would both be allowed. I read about
**collations** in the MongoDB manual: `{ locale: 'en', strength: 2 }`
compares letters and accents but **ignores case** (strength 1 would also
ignore accents). I gave the unique index this collation in `models/Book.js`
and tested it with request 10 in section 8 ("dune" for Frank Herbert → 409).
I also use the same collation in the list query (`.collation(...)`), so
sorting by title does not put all capital letters before lower-case ones.
A side effect I found: in the duplicate error, `keyValue.title` is not the
text but a binary `CollationKey(...)`, so my 409 message cannot quote the
title.

**Statistics with the aggregation pipeline.** I chose `aggregate()` instead
of loading every book into JavaScript, because the database does the
counting and only a few numbers travel to the server. One pipeline uses
`$group` with `$sum` / `$cond` for total, read and unread and `$avg` for
the rating, and `$round` to one decimal. A second pipeline groups by `genre`.
Both run with `Promise.all`. I learned that `$avg` **skips `null`**: with
the sample data the average is 4.2 (21 / 5 rated books), not 21 / 9. On an
empty database it gives `null`, which is what I saw after `down -v`.

**`isValidObjectId` vs `isObjectIdOrHexString`.** The Mongoose
documentation says that `isValidObjectId` returns `true` for anything Mongoose
can turn into an ObjectId, "any string of length 12, and any number", while
`isObjectIdOrHexString` only accepts an ObjectId or a 24-character hex
string. I tested this with my installed versions (Mongoose 9.13.1, bson
7.3.4) and got a surprise:

| Value | `isValidObjectId` | `isObjectIdOrHexString` |
|---|---|---|
| `'6750f1c2a1b2c3d4e5f60718'` | true | true |
| `'0123456789ab'` (12 characters) | **false** | false |
| `6` (a number) | **false** | false |
| a Mongoose document | **true** | false |
| `'abc'` | false | false |

So with bson 7 the 12-character and number cases are gone, and the
documentation comment is out of date on that point. A document still passes
`isValidObjectId`. I use `isObjectIdOrHexString`, because it says exactly
what I mean ("a 24-hex id") and does not depend on the bson version.

**Logging the queries.** `mongoose.set('debug', true)` prints every query
Mongoose sends. I used it in question 6 to count the `populate` queries
(two). It also showed that populate uses `$in` and a projection.

**`lean()`.** A normal query returns Mongoose **documents** (with methods like
`save()`). `lean()` returns plain JavaScript objects, which is faster, but
they are not documents, so the schema's `toJSON` transform never runs:

```
JSON of normal: {"id":"6b0db90ef6a0639f5e80286e","title":"Dune",...,"updatedAt":"..."}
JSON of lean:   {"_id":"6b0db90ef6a0639f5e80286e","title":"Dune",...,"updatedAt":"...","__v":0}
```

With `lean()` the API would send `_id` and `__v` instead of `id`. That is why
my routes do not use `lean()`. The aggregation in `stats.js` also returns plain
objects, but it only returns numbers I build myself.

**Reading the MongoDB logs.** `docker compose logs mongo` (add `--tail 20`
for the last lines or `-f` to follow) prints the container's output. MongoDB 8
writes one **JSON object per line**. In mine I found `"Waiting for
connections"` on port 27017, `"Connection accepted"` from `172.19.0.1`
(my Node server, seen from inside Docker's network), and `"Index build"` lines
for `readinglist.books` right when the server started and `Book.init()`
created the unique index.

## 12. Challenges

- **The duplicate message.** My first 409 message quoted the title from
  `keyValue`, but because of the collation it printed something like
  `CollationKey(0x2f51...)`. I changed it to a fixed message
  ("This author already has a book with this title").
- **Mongoose's `CastError` text** is long and technical
  (`Cast to Number failed for value "abc" (type string) at path "year"...`).
  I wrote a short message from `error.path` and `error.kind`, for example
  `Year must be a valid number`.
- **PUT and the tags.** PUT replaces the whole book and resets missing
  optional fields to their defaults. Before the edit form had a tags input,
  saving a book from the form would have deleted its tags. I kept sending
  the existing tags until the input was added.
- **Update validators.** I wanted to use `findByIdAndUpdate` for PATCH, but
  question 3 showed that my rating rule fails there. find → change →
  `save()` was the fix.
- **The empty page.** My first version went back one page in a `useEffect`.
  The linter warned about setting state inside an effect, so I followed the
  React docs ("adjusting state when a prop changes") and do it during render.
- **A layout bug.** Between about 860 and 1000 px wide, the book list sits next
  to the form and gets very narrow, and the five-column rows squeezed each
  title into one letter per line. A **container query** on the list fixed it:
  the rows now depend on the list's own width, not the window's.
- **Docker not running.** More than once I started the server while Docker
  Desktop was still closed. Mongoose waits 30 seconds by default before it
  gives up, which looks like a frozen server. I set
  `serverSelectionTimeoutMS: 5000`, and `start()` exits with a hint. I tested it
  with `MONGODB_URI` pointing at a closed port: after 5 seconds it printed
  `connect ECONNREFUSED` and `Start it with "docker compose up -d"`, then
  stopped with exit code 1.
- **Known limitations.** Author names are unique but **case-sensitive**: there
  is no collation on that index. The author delete checks the books first and
  deletes afterwards, in two steps. A book added for that author between the
  two steps would still be left without an author. A transaction would close
  that gap, but MongoDB only supports transactions on a replica set, and my
  Docker setup is a single server.

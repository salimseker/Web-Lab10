import { useState } from 'react'
import { GENRES, RATINGS, formatGenre } from '../bookOptions.js'
import ErrorMessage from './ErrorMessage.jsx'

const EMPTY_VALUES = Object.freeze({
  title: '',
  author: '',
  year: '',
  genre: 'fiction',
  read: false,
  rating: '',
  tags: '',
})

// "Classic, space , " -> ["Classic", "space"]. The server trims the tags,
// makes them lower case and checks the rules (at most 5, 1 to 20 characters).
const toTagList = (text) =>
  text
    .split(',')
    .map((tag) => tag.trim())
    .filter((tag) => tag !== '')

// Form fields hold strings; the API expects numbers, ids and null.
// `author` holds the chosen author's id ('' = none chosen yet).
const toFormValues = (book) => ({
  title: book.title,
  author: book.author?.id ?? '',
  year: String(book.year),
  genre: book.genre,
  read: book.read,
  rating: book.rating === null ? '' : String(book.rating),
  tags: book.tags.join(', '),
})

const toPayload = (values) => ({
  title: values.title,
  author: values.author === '' ? null : values.author,
  year: values.year.trim() === '' ? null : Number(values.year),
  genre: values.genre,
  read: values.read,
  rating: values.rating === '' ? null : Number(values.rating),
  tags: toTagList(values.tags),
})

/**
 * Add form, or edit form when `book` is given (App remounts it with a new
 * key for each book). Only light checks happen here: the server validates
 * everything; when it rejects the book its message and the `details` of a
 * failed validation (one line per field) are shown under the form.
 */
function BookForm({ book, authors, authorsStatus, onSubmit, onCancel }) {
  const isEditing = book !== null
  const [values, setValues] = useState(isEditing ? toFormValues(book) : EMPTY_VALUES)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState(null)

  const setField = (field, value) => setValues((previous) => ({ ...previous, [field]: value }))

  const handleReadChange = (event) => {
    const isRead = event.target.checked
    // An unread book cannot keep a rating.
    setValues((previous) => ({ ...previous, read: isRead, rating: isRead ? previous.rating : '' }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (values.title.trim() === '' || values.author === '') {
      setError({ message: 'Please enter a title and choose an author.' })
      return
    }

    setIsSubmitting(true)
    setError(null)
    try {
      await onSubmit(toPayload(values))
      if (!isEditing) {
        setValues(EMPTY_VALUES)
      }
    } catch (submitError) {
      setError(submitError)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form className="book-form" onSubmit={handleSubmit} noValidate aria-labelledby="book-form-title">
      <h2 id="book-form-title">{isEditing ? 'Edit book' : 'Add a book'}</h2>

      <div className="field">
        <label htmlFor="book-title">Title</label>
        <input
          id="book-title"
          value={values.title}
          onChange={(event) => setField('title', event.target.value)}
          autoFocus={isEditing}
          maxLength={100}
        />
      </div>

      <div className="field">
        <label htmlFor="book-author">Author</label>
        <select
          id="book-author"
          value={values.author}
          onChange={(event) => setField('author', event.target.value)}
          disabled={authorsStatus === 'loading' && authors.length === 0}
        >
          <option value="">{authorsStatus === 'error' ? 'Could not load the authors' : 'Choose an author…'}</option>
          {authors.map((author) => (
            <option key={author.id} value={author.id}>
              {author.name}
            </option>
          ))}
        </select>
        {authorsStatus === 'success' && authors.length === 0 && (
          <p className="hint">There are no authors yet: add one first.</p>
        )}
      </div>

      <div className="book-form__row">
        <div className="field">
          <label htmlFor="book-year">Year</label>
          <input
            id="book-year"
            type="number"
            inputMode="numeric"
            value={values.year}
            onChange={(event) => setField('year', event.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="book-genre">Genre</label>
          <select id="book-genre" value={values.genre} onChange={(event) => setField('genre', event.target.value)}>
            {GENRES.map((genre) => (
              <option key={genre} value={genre}>
                {formatGenre(genre)}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="book-form__row">
        <label className="checkbox" htmlFor="book-read">
          <input id="book-read" type="checkbox" checked={values.read} onChange={handleReadChange} />
          I have read it
        </label>

        <div className="field">
          <label htmlFor="book-rating">Rating</label>
          <select
            id="book-rating"
            value={values.rating}
            onChange={(event) => setField('rating', event.target.value)}
            disabled={!values.read}
          >
            <option value="">No rating</option>
            {RATINGS.map((rating) => (
              <option key={rating} value={rating}>
                {rating} of 5
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="field">
        <label htmlFor="book-tags">Tags</label>
        <input
          id="book-tags"
          value={values.tags}
          onChange={(event) => setField('tags', event.target.value)}
          placeholder="classic, adventure"
          aria-describedby="book-tags-hint"
        />
        <p id="book-tags-hint" className="hint">
          Separate tags with commas (at most 5).
        </p>
      </div>

      <ErrorMessage error={error} />

      <div className="book-form__actions">
        <button type="submit" className="button button--primary" disabled={isSubmitting}>
          {isSubmitting ? 'Saving…' : isEditing ? 'Save changes' : 'Add book'}
        </button>
        {isEditing && (
          <button type="button" className="button button--quiet" onClick={onCancel} disabled={isSubmitting}>
            Cancel
          </button>
        )}
      </div>
    </form>
  )
}

export default BookForm

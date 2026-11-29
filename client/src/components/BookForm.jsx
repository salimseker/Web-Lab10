import { useState } from 'react'
import { GENRES, RATINGS, formatGenre } from '../bookOptions.js'

const EMPTY_VALUES = Object.freeze({
  title: '',
  author: '',
  year: '',
  genre: 'fiction',
  read: false,
  rating: '',
})

// Form fields hold strings; the API expects numbers and null.
const toFormValues = (book) => ({
  title: book.title,
  author: book.author,
  year: String(book.year),
  genre: book.genre,
  read: book.read,
  rating: book.rating === null ? '' : String(book.rating),
})

const toPayload = (values) => ({
  title: values.title,
  author: values.author,
  year: values.year.trim() === '' ? null : Number(values.year),
  genre: values.genre,
  read: values.read,
  rating: values.rating === '' ? null : Number(values.rating),
})

/**
 * Add form, or edit form when `book` is given (App remounts it with a new
 * key for each book). Only light checks happen here: the server validates
 * everything and its message is shown when it rejects the book.
 */
function BookForm({ book, onSubmit, onCancel }) {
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
    if (values.title.trim() === '' || values.author.trim() === '') {
      setError('Please enter a title and an author.')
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
      setError(submitError.message)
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
        <input
          id="book-author"
          value={values.author}
          onChange={(event) => setField('author', event.target.value)}
          maxLength={100}
        />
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

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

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

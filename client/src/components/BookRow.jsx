import { formatGenre } from '../bookOptions.js'
import RatingControl from './RatingControl.jsx'

/**
 * One book. The read checkbox and the stars are controlled by the book
 * from the server, so nothing changes on screen until the server confirms.
 */
function BookRow({ book, isBusy, isEditing, onToggleRead, onRate, onEdit, onDelete }) {
  const readId = `read-${book.id}`

  return (
    <li className={`book${isEditing ? ' book--editing' : ''}`} aria-busy={isBusy}>
      <div className="book__main">
        <h3 className="book__title">{book.title}</h3>
        <p className="book__meta">
          {book.author?.name ?? 'Unknown author'} <span aria-hidden="true">·</span> {book.year}
        </p>
        {book.tags.length > 0 && (
          <ul className="chips" aria-label="Tags">
            {book.tags.map((tag) => (
              <li key={tag} className="chip">
                #{tag}
              </li>
            ))}
          </ul>
        )}
      </div>

      <span className={`tag tag--${book.genre}`}>{formatGenre(book.genre)}</span>

      <label className="book__read" htmlFor={readId}>
        <input
          id={readId}
          type="checkbox"
          checked={book.read}
          disabled={isBusy}
          onChange={() => onToggleRead(book)}
        />
        Read
      </label>

      <RatingControl
        title={book.title}
        rating={book.rating}
        isReadBook={book.read}
        isBusy={isBusy}
        onRate={(rating) => onRate(book, rating)}
      />

      <div className="book__actions">
        <button type="button" className="button button--quiet" disabled={isBusy} onClick={() => onEdit(book)}>
          Edit
        </button>
        <button type="button" className="button button--danger" disabled={isBusy} onClick={() => onDelete(book)}>
          Delete
        </button>
      </div>
    </li>
  )
}

export default BookRow

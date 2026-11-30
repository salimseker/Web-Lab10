import { useState } from 'react'

/**
 * The authors with a delete button each. The server refuses to delete an
 * author who still has books (409); its message is shown under the list.
 * Nothing disappears before the server has confirmed the delete.
 */
function AuthorList({ authors, status, error, onDelete }) {
  const [deletingId, setDeletingId] = useState(null)
  const [message, setMessage] = useState(null)

  const handleDelete = async (author) => {
    if (!window.confirm(`Delete the author “${author.name}”?`)) {
      return
    }
    setDeletingId(author.id)
    setMessage(null)
    try {
      await onDelete(author)
    } catch (deleteError) {
      setMessage(deleteError.message)
    } finally {
      setDeletingId(null)
    }
  }

  if (status === 'error' && authors.length === 0) {
    return (
      <p className="form-error" role="alert">
        Could not load the authors: {error}
      </p>
    )
  }

  if (status === 'loading' && authors.length === 0) {
    return (
      <p className="hint" role="status">
        Loading authors…
      </p>
    )
  }

  return (
    <>
      {authors.length === 0 ? (
        <p className="hint">No authors yet.</p>
      ) : (
        <ul className="authors" aria-label="Authors">
          {authors.map((author) => (
            <li key={author.id} className="authors__item">
              <span>
                {author.name}
                {author.born != null && <span className="hint"> (born {author.born})</span>}
              </span>
              <button
                type="button"
                className="button button--danger button--small"
                disabled={deletingId !== null}
                onClick={() => handleDelete(author)}
                aria-label={`Delete ${author.name}`}
              >
                {deletingId === author.id ? 'Deleting…' : 'Delete'}
              </button>
            </li>
          ))}
        </ul>
      )}

      {message && (
        <p className="form-error" role="alert">
          {message}
        </p>
      )}
    </>
  )
}

export default AuthorList

/**
 * Result of the last change: a success line, or the server's error message
 * with the `details` of a failed validation when there are any.
 */
function Notice({ notice, onDismiss }) {
  if (notice === null) {
    return null
  }

  const isError = notice.type === 'error'
  const details = notice.details ?? []
  return (
    <div className={`notice notice--${notice.type}`} role={isError ? 'alert' : 'status'}>
      <div>
        <p>{notice.text}</p>
        {details.length > 0 && (
          <ul className="notice__details">
            {details.map((detail) => (
              <li key={detail}>{detail}</li>
            ))}
          </ul>
        )}
      </div>
      <button type="button" className="notice__close" onClick={onDismiss} aria-label="Dismiss message">
        ×
      </button>
    </div>
  )
}

export default Notice

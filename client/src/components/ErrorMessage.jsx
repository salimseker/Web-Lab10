/**
 * Shows an error under a form: the message, and for a 400 "Validation
 * failed" also the server's `details` (one line per field that failed).
 * `error` is an ApiError, a plain Error, or { message } for a local check.
 */
function ErrorMessage({ error }) {
  if (error === null) {
    return null
  }

  const details = Array.isArray(error.details) ? error.details : []
  return (
    <div className="form-error" role="alert">
      <p>{error.message}</p>
      {details.length > 0 && (
        <ul className="form-error__details">
          {details.map((detail) => (
            <li key={detail}>{detail}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default ErrorMessage

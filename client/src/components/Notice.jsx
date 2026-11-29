/** Result of the last change: a success line or the server's error message. */
function Notice({ notice, onDismiss }) {
  if (notice === null) {
    return null
  }

  const isError = notice.type === 'error'
  return (
    <div className={`notice notice--${notice.type}`} role={isError ? 'alert' : 'status'}>
      <p>{notice.text}</p>
      <button type="button" className="notice__close" onClick={onDismiss} aria-label="Dismiss message">
        ×
      </button>
    </div>
  )
}

export default Notice

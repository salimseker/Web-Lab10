import { RATINGS } from '../bookOptions.js'

/**
 * Five star buttons. Clicking the current rating again clears it (null).
 * Only read books can be rated; the server enforces the same rule.
 */
function RatingControl({ title, rating, isReadBook, isBusy, onRate }) {
  const isDisabled = isBusy || !isReadBook

  return (
    <div
      className="rating"
      role="group"
      aria-label={`Rating for ${title}`}
      title={isReadBook ? 'Click the current star again to clear the rating' : 'Mark the book as read to rate it'}
    >
      {RATINGS.map((value) => {
        const isFilled = rating !== null && value <= rating
        const isCurrent = value === rating
        return (
          <button
            key={value}
            type="button"
            className={`rating__star${isFilled ? ' rating__star--filled' : ''}`}
            aria-label={isCurrent ? `Clear rating (${value} of 5)` : `Rate ${value} of 5`}
            aria-pressed={isCurrent}
            disabled={isDisabled}
            onClick={() => onRate(isCurrent ? null : value)}
          >
            {isFilled ? '★' : '☆'}
          </button>
        )
      })}
    </div>
  )
}

export default RatingControl

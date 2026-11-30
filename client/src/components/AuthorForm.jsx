import { useState } from 'react'
import ErrorMessage from './ErrorMessage.jsx'

const EMPTY_VALUES = Object.freeze({ name: '', born: '' })

// `born` is optional: it is only sent when the user typed a year.
const toPayload = (values) => ({
  name: values.name,
  ...(values.born.trim() !== '' && { born: Number(values.born) }),
})

/**
 * Small form to add an author. The server validates the values and its
 * unique index refuses a second author with the same name (409); that
 * message, or the `details` of a failed validation, is shown here.
 */
function AuthorForm({ onSubmit }) {
  const [values, setValues] = useState(EMPTY_VALUES)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState(null)

  const setField = (field) => (event) => setValues((previous) => ({ ...previous, [field]: event.target.value }))

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (values.name.trim() === '') {
      setError({ message: 'Please enter the author’s name.' })
      return
    }

    setIsSubmitting(true)
    setError(null)
    try {
      await onSubmit(toPayload(values))
      setValues(EMPTY_VALUES)
    } catch (submitError) {
      setError(submitError)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form className="author-form" onSubmit={handleSubmit} noValidate aria-label="Add an author">
      <div className="author-form__row">
        <div className="field">
          <label htmlFor="author-name">Name</label>
          <input id="author-name" value={values.name} onChange={setField('name')} maxLength={100} />
        </div>
        <div className="field">
          <label htmlFor="author-born">Born (optional)</label>
          <input id="author-born" type="number" inputMode="numeric" value={values.born} onChange={setField('born')} />
        </div>
      </div>

      <ErrorMessage error={error} />

      <button type="submit" className="button" disabled={isSubmitting}>
        {isSubmitting ? 'Adding…' : 'Add author'}
      </button>
    </form>
  )
}

export default AuthorForm

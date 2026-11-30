import AuthorForm from './AuthorForm.jsx'
import AuthorList from './AuthorList.jsx'

/** The "Authors" box: add an author, and the list with delete buttons. */
function AuthorsPanel({ authors, status, error, onCreate, onDelete }) {
  return (
    <section className="panel" aria-labelledby="authors-title">
      <h2 id="authors-title">Authors</h2>
      <AuthorForm onSubmit={onCreate} />
      <AuthorList authors={authors} status={status} error={error} onDelete={onDelete} />
    </section>
  )
}

export default AuthorsPanel

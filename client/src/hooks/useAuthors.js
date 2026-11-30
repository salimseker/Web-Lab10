import { getAuthors } from '../api/authors.js'
import { useServerData } from './useServerData.js'

const NO_AUTHORS = Object.freeze([])

/** GET /api/authors (sorted by name), loaded again when `refreshKey` changes. */
export function useAuthors(refreshKey) {
  const { status, data, error } = useServerData(getAuthors, `authors#${refreshKey}`, NO_AUTHORS)
  return { status, authors: data, error }
}

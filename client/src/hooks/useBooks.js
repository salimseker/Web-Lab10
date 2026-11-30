import { useCallback } from 'react'
import { getBooks } from '../api/books.js'
import { buildQuery } from '../api/request.js'
import { useServerData } from './useServerData.js'

const NO_BOOKS = Object.freeze({ books: Object.freeze([]), total: 0 })

/**
 * One page of books for this query, plus the total from X-Total-Count.
 * Reloads when the query or `refreshKey` changes.
 */
export function useBooks(query, refreshKey) {
  const requestKey = `${buildQuery(query)}#${refreshKey}`
  const { status, data, error, updateData } = useServerData(
    (signal) => getBooks(query, signal),
    requestKey,
    NO_BOOKS,
  )

  // Returns a NEW page object with a NEW array; the old ones are never changed.
  const replaceInList = useCallback(
    (updated) =>
      updateData((page) => ({ ...page, books: page.books.map((book) => (book.id === updated.id ? updated : book)) })),
    [updateData],
  )

  return { status, books: data.books, total: data.total, error, replaceInList }
}

import { useCallback } from 'react'
import { buildBooksQuery, getBooks } from '../api/books.js'
import { useServerData } from './useServerData.js'

const NO_BOOKS = Object.freeze([])

/** The book list for these filters; reloads when they or `refreshKey` change. */
export function useBooks(query, refreshKey) {
  const requestKey = `${buildBooksQuery(query)}#${refreshKey}`
  const { status, data, error, updateData } = useServerData(
    (signal) => getBooks(query, signal),
    requestKey,
    NO_BOOKS,
  )

  // Both return NEW arrays; the old list is never changed.
  const replaceInList = useCallback(
    (updated) => updateData((books) => books.map((book) => (book.id === updated.id ? updated : book))),
    [updateData],
  )

  const removeFromList = useCallback(
    (id) => updateData((books) => books.filter((book) => book.id !== id)),
    [updateData],
  )

  return { status, books: data, error, replaceInList, removeFromList }
}

// Choices shown in the UI. The server stays the source of truth: it
// validates every value again and its error message is shown to the user.

export const GENRES = Object.freeze(['fiction', 'non-fiction', 'science', 'history', 'fantasy', 'other'])

export const SORT_OPTIONS = Object.freeze([
  { value: '', label: 'Added' },
  { value: 'title', label: 'Title' },
  { value: 'author', label: 'Author' },
  { value: 'year', label: 'Year' },
  { value: 'rating', label: 'Rating' },
])

export const RATINGS = Object.freeze([1, 2, 3, 4, 5])

export const DEFAULT_FILTERS = Object.freeze({
  q: '',
  genre: '',
  read: '',
  sort: '',
  order: 'asc',
})

export const formatGenre = (genre) => genre.charAt(0).toUpperCase() + genre.slice(1)

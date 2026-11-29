import { getStats } from '../api/books.js'
import { useServerData } from './useServerData.js'

/** GET /api/stats, loaded again every time `refreshKey` changes. */
export function useStats(refreshKey) {
  const { status, data, error } = useServerData(getStats, `stats#${refreshKey}`, null)
  return { status, stats: data, error }
}

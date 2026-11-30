import { useCallback, useEffect, useState } from 'react'
import { isAbortError } from '../api/request.js'

/**
 * Loads data with `load(signal)` every time `requestKey` changes.
 *
 * - The effect cleanup aborts the previous request, so a slow old response
 *   can never overwrite a newer one (its AbortError is ignored).
 * - `status` is derived during render: while the stored result belongs to an
 *   older key, the new request is still running ("loading"). The previous
 *   data stays available so the screen does not flash empty.
 */
export function useServerData(load, requestKey, initialData) {
  const [result, setResult] = useState({ key: null, data: initialData, error: null })

  useEffect(() => {
    const controller = new AbortController()

    load(controller.signal)
      .then((data) => setResult({ key: requestKey, data, error: null }))
      .catch((error) => {
        if (isAbortError(error)) {
          return
        }
        setResult((previous) => ({ ...previous, key: requestKey, error: error.message }))
      })

    return () => controller.abort()
    // `load` is a new function each render; the key alone decides when to reload.
  }, [requestKey]) // eslint-disable-line react-hooks/exhaustive-deps

  /** Applies a change the server has ALREADY confirmed (never in place). */
  const updateData = useCallback((updater) => {
    setResult((previous) => ({ ...previous, data: updater(previous.data) }))
  }, [])

  const status = result.key !== requestKey ? 'loading' : result.error === null ? 'success' : 'error'
  return { status, data: result.data, error: result.error, updateData }
}

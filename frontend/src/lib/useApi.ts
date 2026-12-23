import { useEffect, useState } from 'react'
import { api, ApiError } from './api'

export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    if (!path) return
    let active = true
    setLoading(true)
    setError(null)
    api
      .get<T>(path)
      .then((d) => active && setData(d))
      .catch((e: ApiError) => active && setError(e))
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [path])
  return { data, error, loading }
}

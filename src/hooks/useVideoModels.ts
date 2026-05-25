import { useCallback, useEffect, useState } from 'react'
import { openrouterClient } from '../services/openrouterClient'
import type { VideoModel } from '../types/openrouter'

export const useVideoModels = (apiKey: string) => {
  const [models, setModels] = useState<VideoModel[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const loadModels = useCallback(async () => {
    if (!apiKey.trim()) {
      setModels([])
      setError('')
      return
    }

    setLoading(true)
    setError('')

    try {
      const nextModels = await openrouterClient.getVideoModels(apiKey)
      setModels(nextModels)
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load models.')
    } finally {
      setLoading(false)
    }
  }, [apiKey])

  useEffect(() => {
    void loadModels()
  }, [loadModels])

  return { models, loading, error, reload: loadModels }
}

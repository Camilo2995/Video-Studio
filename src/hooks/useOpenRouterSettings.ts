import { useMemo, useState } from 'react'
import { storage } from '../services/storage'
import type { OpenRouterSettings } from '../types/openrouter'

export const useOpenRouterSettings = () => {
  const [apiKey, setApiKeyState] = useState(() => storage.getApiKey())

  const setApiKey = (nextApiKey: string) => {
    setApiKeyState(nextApiKey)
    storage.setApiKey(nextApiKey)
  }

  const settings = useMemo<OpenRouterSettings>(
    () => ({
      apiKey,
      appTitle: 'AI Video Workspace',
      referer: window.location.origin,
    }),
    [apiKey],
  )

  return {
    apiKey,
    hasApiKey: Boolean(apiKey.trim()),
    settings,
    setApiKey,
  }
}

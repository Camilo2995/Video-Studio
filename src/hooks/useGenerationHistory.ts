import { useState } from 'react'
import { storage } from '../services/storage'
import type { GenerationHistoryItem } from '../types/openrouter'

export const useGenerationHistory = () => {
  const [history, setHistoryState] = useState<GenerationHistoryItem[]>(() =>
    storage.getHistory(),
  )

  const upsertHistoryItem = (item: GenerationHistoryItem) => {
    setHistoryState((currentHistory) => {
      const nextHistory = [
        item,
        ...currentHistory.filter((historyItem) => historyItem.id !== item.id),
      ]
      storage.setHistory(nextHistory)
      return nextHistory
    })
  }

  const clearHistory = () => {
    setHistoryState([])
    storage.setHistory([])
  }

  return {
    history,
    upsertHistoryItem,
    clearHistory,
  }
}

import type {
  GenerationHistoryItem,
  LastSettings,
  SavedSoraPromptDraft,
  SoraOptimizationState,
} from '../types/openrouter'

const API_KEY_STORAGE = 'openrouter_api_key'
const HISTORY_STORAGE = 'video_workspace_history'
const LAST_SETTINGS_STORAGE = 'video_workspace_last_settings'
const SORA_OPTIMIZER_STORAGE = 'video_workspace_sora_optimizer'
const SORA_SAVED_PROMPTS_STORAGE = 'video_workspace_sora_saved_prompts'
const MAX_HISTORY_ITEMS = 24
const MAX_SORA_SAVED_PROMPTS = 24

const canUseStorage = () => typeof window !== 'undefined' && 'localStorage' in window

const readJson = <T,>(key: string, fallback: T): T => {
  if (!canUseStorage()) return fallback

  try {
    const value = window.localStorage.getItem(key)
    return value ? (JSON.parse(value) as T) : fallback
  } catch {
    return fallback
  }
}

const writeJson = (key: string, value: unknown) => {
  if (!canUseStorage()) return
  window.localStorage.setItem(key, JSON.stringify(value))
}

export const storage = {
  getApiKey() {
    return canUseStorage() ? window.localStorage.getItem(API_KEY_STORAGE) ?? '' : ''
  },

  setApiKey(apiKey: string) {
    if (!canUseStorage()) return

    if (apiKey.trim()) {
      window.localStorage.setItem(API_KEY_STORAGE, apiKey.trim())
      return
    }

    window.localStorage.removeItem(API_KEY_STORAGE)
  },

  getHistory() {
    return readJson<GenerationHistoryItem[]>(HISTORY_STORAGE, [])
  },

  setHistory(history: GenerationHistoryItem[]) {
    writeJson(HISTORY_STORAGE, history.slice(0, MAX_HISTORY_ITEMS))
  },

  getLastSettings() {
    return readJson<LastSettings | null>(LAST_SETTINGS_STORAGE, null)
  },

  setLastSettings(settings: LastSettings) {
    writeJson(LAST_SETTINGS_STORAGE, settings)
  },

  getSoraOptimizationDraft() {
    return readJson<SoraOptimizationState | null>(SORA_OPTIMIZER_STORAGE, null)
  },

  setSoraOptimizationDraft(draft: SoraOptimizationState) {
    writeJson(SORA_OPTIMIZER_STORAGE, draft)
  },

  getSavedSoraPromptDrafts() {
    return readJson<SavedSoraPromptDraft[]>(SORA_SAVED_PROMPTS_STORAGE, [])
  },

  setSavedSoraPromptDrafts(drafts: SavedSoraPromptDraft[]) {
    writeJson(SORA_SAVED_PROMPTS_STORAGE, drafts.slice(0, MAX_SORA_SAVED_PROMPTS))
  },
}

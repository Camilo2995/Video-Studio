export type JobStatus =
  | 'idle'
  | 'pending'
  | 'queued'
  | 'running'
  | 'processing'
  | 'completed'
  | 'succeeded'
  | 'failed'
  | 'cancelled'
  | 'error'

export type Resolution = string
export type AspectRatio = string
export type SoraQualityMode = 'explore' | 'production'
export type PromptImageRole = 'reference' | 'first_frame' | 'last_frame'
export type PromptImageProviderUse = 'input_reference' | 'first_frame' | 'last_frame' | 'prompt_only'
export type PromptImageUploadStatus = 'uploading' | 'uploaded' | 'error'
export type PromptImageInfluenceStrength = 'light' | 'medium' | 'strong'
export type MarketingCampaignType =
  | 'product_launch'
  | 'luxury_brand'
  | 'app_demo'
  | 'restaurant_real_estate'
  | 'event_teaser'
  | 'nonprofit_awareness'
  | 'founder_story'
export type MarketingPlatformTarget =
  | 'tiktok_reels'
  | 'youtube_shorts'
  | 'landing_page_hero'
  | 'horizontal_ad'

export interface PromptTextBlock {
  id: string
  type: 'text'
  content: string
}

export interface PromptImageBlock {
  id: string
  type: 'image'
  previewUrl: string
  uploadedUrl?: string
  key?: string
  mime: string
  size: number
  status: PromptImageUploadStatus
  role: PromptImageRole
  providerUse?: PromptImageProviderUse
  sceneIntent?: string
  replicateElements?: string
  avoidElements?: string
  influenceStrength?: PromptImageInfluenceStrength
  error?: string
}

export type PromptBlock = PromptTextBlock | PromptImageBlock

export interface OpenRouterSettings {
  apiKey: string
  appTitle: string
  referer: string
}

export interface VideoModel {
  id: string
  name?: string
  canonical_slug?: string
  description?: string
  created?: number
  pricing?: Record<string, unknown>
  pricing_skus?: Record<string, unknown>
  supported_aspect_ratios?: AspectRatio[]
  supported_durations?: number[]
  supported_resolutions?: Resolution[]
  allowed_passthrough_parameters?: string[]
  supported_parameters?: string[]
  architecture?: Record<string, unknown>
  top_provider?: Record<string, unknown>
  context_length?: number
}

export interface VideoGenerationRequest {
  model: string
  prompt: string
  promptBlocks?: PromptBlock[]
  duration: number
  resolution: Resolution
  aspect_ratio: AspectRatio
  generate_audio: boolean
  seed?: number
}

export interface VideoJob {
  id: string
  generation_id?: string
  status: JobStatus
  polling_url?: string
  unsigned_urls?: string[]
  usage?: Record<string, unknown>
  error?: string
  createdAt: string
  completedAt?: string
}

export interface GenerationHistoryItem {
  id: string
  prompt: string
  settings: VideoGenerationRequest
  job: VideoJob
  resultUrl?: string
  createdAt: string
}

export interface LastSettings {
  model: string
  duration: number
  resolution: Resolution
  aspect_ratio: AspectRatio
  generate_audio: boolean
  seed: string
}

export interface SoraOptimizationState {
  sourcePrompt: string
  promptBlocks?: PromptBlock[]
  optimizedPrompt: string
  targetModel: string
  qualityMode: SoraQualityMode
  deliveryTarget: string
  campaignType: MarketingCampaignType
  brandBible: string
  scenePlan: string
  cta: string
  audience: string
  platformTarget: MarketingPlatformTarget
  duration: number
  resolution: Resolution
  aspectRatio: AspectRatio
  generateAudio: boolean
  preflightWarnings: string[]
  estimatedCostLabel: string
}

export interface SavedSoraPromptDraft {
  id: string
  title: string
  apiKey?: string
  draft: SoraOptimizationState
  createdAt: string
  updatedAt: string
}

export interface SoraOptimizationRequest {
  prompt: string
  promptBlocks?: PromptBlock[]
  targetModel: string
  qualityMode: SoraQualityMode
  deliveryTarget: string
  campaignType: MarketingCampaignType
  brandBible: string
  scenePlan: string
  cta: string
  audience: string
  platformTarget: MarketingPlatformTarget
  duration: number
  resolution: Resolution
  aspectRatio: AspectRatio
  generateAudio: boolean
}

export interface SoraOptimizationResult {
  optimizedPrompt: string
  shotRecipe: string
  cameraMotionNotes: string
  lightingStyleNotes: string
  audioNotes: string
  sceneBreakdown: string[]
  referenceMap: string[]
  consistencyChecklist: string[]
  marketingNotes: string[]
  riskWarnings: string[]
  recommendedSettings?: Partial<{
    duration: number
    resolution: Resolution
    aspectRatio: AspectRatio
    generateAudio: boolean
  }>
}

export interface ApiErrorShape {
  message?: string
  error?: string | { message?: string; code?: string }
  code?: string
}

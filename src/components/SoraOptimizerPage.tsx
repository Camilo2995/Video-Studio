import {
  AlertTriangle,
  ArrowLeft,
  AudioLines,
  CheckCircle2,
  Clapperboard,
  Code2,
  FolderOpen,
  Gauge,
  Maximize2,
  Save,
  Sparkles,
  Timer,
  Trash2,
  WandSparkles,
  PlayCircle,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { openrouterClient } from '../services/openrouterClient'
import {
  blocksFromText,
  blocksToText,
  compilePromptBlocksToStoryboard,
  ensurePromptBlocks,
  getImageBlocks,
  hasImageUploadBlockers,
  MAX_INPUT_REFERENCE_IMAGES,
  mergePromptTextIntoBlocks,
  serializePromptBlocksForVideo,
} from '../services/promptBlocks'
import { storage } from '../services/storage'
import type {
  MarketingCampaignType,
  MarketingPlatformTarget,
  PromptBlock,
  SavedSoraPromptDraft,
  SoraOptimizationResult,
  SoraOptimizationState,
  SoraQualityMode,
  VideoGenerationRequest,
  VideoJob,
  VideoModel,
} from '../types/openrouter'
import { JobStatus } from './JobStatus'
import { ProviderPanel } from './ProviderPanel'
import { SoraPromptComposer } from './SoraPromptComposer'
import { VideoPreview } from './VideoPreview'

interface SoraOptimizerPageProps {
  apiKey: string
  hasApiKey: boolean
  models: VideoModel[]
  loadingModels: boolean
  modelError: string
  onApiKeyChange: (apiKey: string) => void
  onReloadModels: () => void
  onBackToWorkspace: () => void
  onApplyToWorkspace: (draft: SoraOptimizationState) => void
  activeJob: VideoJob | null
  generationError: string
  isSubmitting: boolean
  onGenerateVideo: (request: VideoGenerationRequest) => void
}

interface PreflightCheck {
  label: string
  passed: boolean
}

const SORA_TARGETS = [
  {
    id: 'openai/sora-2-pro',
    name: 'Sora 2 Pro',
    mode: 'production' as const,
    summary: 'Production fidelity, slower renders, higher cost.',
  },
  {
    id: 'openai/sora-2',
    name: 'Sora 2',
    mode: 'explore' as const,
    summary: 'Faster exploration for rough cuts and style tests.',
  },
]

const CAMPAIGN_PRESETS: Array<{
  id: MarketingCampaignType
  label: string
  cta: string
  deliveryTarget: string
}> = [
  {
    id: 'product_launch',
    label: 'Product launch',
    cta: 'Discover the product today',
    deliveryTarget: 'High-converting product launch ad',
  },
  {
    id: 'luxury_brand',
    label: 'Luxury brand spot',
    cta: 'Experience the collection',
    deliveryTarget: 'Premium brand film with polished restraint',
  },
  {
    id: 'app_demo',
    label: 'App demo',
    cta: 'Try the app now',
    deliveryTarget: 'Clear app demo with benefit-first storytelling',
  },
  {
    id: 'restaurant_real_estate',
    label: 'Restaurant/real estate',
    cta: 'Book a visit',
    deliveryTarget: 'Atmospheric local business promo',
  },
  {
    id: 'event_teaser',
    label: 'Event teaser',
    cta: 'Reserve your spot',
    deliveryTarget: 'Fast teaser video that builds anticipation',
  },
  {
    id: 'nonprofit_awareness',
    label: 'Nonprofit awareness',
    cta: 'Learn more and support the mission',
    deliveryTarget: 'Cause-awareness message without political targeting',
  },
  {
    id: 'founder_story',
    label: 'Founder/story ad',
    cta: 'Join the journey',
    deliveryTarget: 'Founder-led brand story without real-person impersonation',
  },
]

const PLATFORM_PRESETS: Array<{
  id: MarketingPlatformTarget
  label: string
  duration: number
  aspectRatio: string
  resolution: string
  note: string
}> = [
  {
    id: 'tiktok_reels',
    label: 'TikTok/Reels',
    duration: 8,
    aspectRatio: '9:16',
    resolution: '720x1280',
    note: 'Fast hook, vertical pacing, early product visibility.',
  },
  {
    id: 'youtube_shorts',
    label: 'YouTube Shorts',
    duration: 12,
    aspectRatio: '9:16',
    resolution: '720x1280',
    note: 'Clear setup, payoff, and CTA in a vertical sequence.',
  },
  {
    id: 'landing_page_hero',
    label: 'Landing hero',
    duration: 8,
    aspectRatio: '16:9',
    resolution: '1920x1080',
    note: 'Premium horizontal hero with clean brand readability.',
  },
  {
    id: 'horizontal_ad',
    label: 'Horizontal ad',
    duration: 12,
    aspectRatio: '16:9',
    resolution: '1920x1080',
    note: 'Cinematic campaign pacing for paid media or presentation.',
  },
]

const DEFAULT_DRAFT: SoraOptimizationState = {
  sourcePrompt: '',
  promptBlocks: blocksFromText(''),
  optimizedPrompt: '',
  targetModel: 'openai/sora-2-pro',
  qualityMode: 'production',
  deliveryTarget: 'Professional social or campaign video',
  campaignType: 'product_launch',
  brandBible: '',
  scenePlan: '',
  cta: 'Discover the product today',
  audience: 'Prospective customers who value quality, clarity, and visual polish',
  platformTarget: 'horizontal_ad',
  duration: 8,
  resolution: '1280x720',
  aspectRatio: '16:9',
  generateAudio: true,
  preflightWarnings: [],
  estimatedCostLabel: 'Load OpenRouter model capabilities to estimate pricing.',
}

const getInitialDraft = () => {
  const storedDraft = storage.getSoraOptimizationDraft()
  const mergedDraft = {
    ...DEFAULT_DRAFT,
    ...storedDraft,
  }

  return {
    ...mergedDraft,
    promptBlocks: ensurePromptBlocks(mergedDraft.sourcePrompt, mergedDraft.promptBlocks),
  }
}

const getPromptDraftTitle = (draft: SoraOptimizationState) => {
  const source = draft.sourcePrompt || blocksToText(draft.promptBlocks ?? [])
  const firstLine = source
    .split('\n')
    .map((line) => line.trim())
    .find(Boolean)

  if (firstLine) {
    return firstLine.length > 52 ? `${firstLine.slice(0, 49)}...` : firstLine
  }

  return draft.deliveryTarget || 'Untitled Sora prompt'
}

const formatSavedPromptDate = (value: string) =>
  new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value))

const getCampaignLabel = (campaignType: MarketingCampaignType) =>
  CAMPAIGN_PRESETS.find((campaign) => campaign.id === campaignType)?.label ?? campaignType

const getPlatformLabel = (platformTarget: MarketingPlatformTarget) =>
  PLATFORM_PRESETS.find((platform) => platform.id === platformTarget)?.label ?? platformTarget

const buildDirectProviderPrompt = (
  draft: SoraOptimizationState,
  promptBlocks: PromptBlock[],
) => {
  const storyboard = compilePromptBlocksToStoryboard(promptBlocks, draft.sourcePrompt)
  const sections = [
    `Delivery target: ${draft.deliveryTarget}`,
    `Campaign preset: ${getCampaignLabel(draft.campaignType)}`,
    `Platform target: ${getPlatformLabel(draft.platformTarget)}.`,
    `Audience: ${draft.audience}`,
    `CTA: ${draft.cta}`,
    draft.brandBible.trim() ? `Brand / consistency bible: ${draft.brandBible.trim()}` : '',
    draft.scenePlan.trim() ? `Scene plan override: ${draft.scenePlan.trim()}` : '',
    'Ordered prompt and visual references:',
    storyboard.prompt,
  ].filter(Boolean)

  return sections.join('\n\n').trim()
}

const SORA_FALLBACK_DURATIONS = [4, 8, 12]
const SORA_FALLBACK_RESOLUTIONS = ['1280x720', '720x1280']
const SORA_PRO_FALLBACK_RESOLUTIONS = ['1280x720', '1792x1024', '1920x1080']
const SORA_FALLBACK_ASPECT_RATIOS = ['16:9', '9:16']

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const includesAny = (value: string, terms: string[]) =>
  terms.some((term) => new RegExp(`\\b${escapeRegExp(term)}\\b`, 'i').test(value))

const toArray = <Value,>(value: Value[] | undefined, fallback: Value[]) =>
  value && value.length ? value : fallback

const findSoraModel = (models: VideoModel[], modelId: string) =>
  models.find((model) => model.id === modelId || model.canonical_slug === modelId)

const getSupportedDurations = (model: VideoModel | undefined) =>
  toArray(model?.supported_durations, SORA_FALLBACK_DURATIONS)

const getSupportedResolutions = (model: VideoModel | undefined, modelId: string) =>
  toArray(
    model?.supported_resolutions,
    modelId.includes('pro') ? SORA_PRO_FALLBACK_RESOLUTIONS : SORA_FALLBACK_RESOLUTIONS,
  )

const getSupportedAspectRatios = (model: VideoModel | undefined) =>
  toArray(model?.supported_aspect_ratios, SORA_FALLBACK_ASPECT_RATIOS)

const collectNumbers = (value: unknown): number[] => {
  if (typeof value === 'number' && Number.isFinite(value)) return [value]
  if (typeof value === 'string') {
    const match = value.match(/\d+(?:\.\d+)?/)
    return match ? [Number(match[0])] : []
  }
  if (!value || typeof value !== 'object') return []
  if (Array.isArray(value)) return value.flatMap(collectNumbers)
  return Object.values(value).flatMap(collectNumbers)
}

const getCostLabel = (model: VideoModel | undefined, duration: number) => {
  if (!model) return 'Unavailable until OpenRouter confirms this Sora model.'

  const values = [
    ...collectNumbers(model.pricing),
    ...collectNumbers(model.pricing_skus),
  ].filter((value) => value > 0)

  if (!values.length) return 'Pricing metadata is not exposed for this model yet.'

  const low = Math.min(...values) * duration
  const high = Math.max(...values) * duration

  if (low === high) return `Estimated model cost: $${low.toFixed(2)} for ${duration}s.`
  return `Estimated model cost: $${low.toFixed(2)}-$${high.toFixed(2)} for ${duration}s.`
}

export const getSoraMarketingPreflight = (
  prompt: string,
  generateAudio: boolean,
  cta: string,
  brandBible: string,
  imageBlocks: ReturnType<typeof getImageBlocks>,
) => {
  const normalizedPrompt = prompt.toLowerCase()
  const normalizedBrand = brandBible.toLowerCase()
  const checks: PreflightCheck[] = [
    {
      label: 'Subject or product is explicit',
      passed: prompt.trim().split(/\s+/).length >= 4,
    },
    {
      label: 'Action or motion is described',
      passed: includesAny(normalizedPrompt, [
        'walks',
        'moves',
        'turns',
        'reveals',
        'tracks',
        'flies',
        'drives',
        'opens',
        'rises',
        'falls',
        'glides',
      ]),
    },
    {
      label: 'Setting or environment is named',
      passed: includesAny(normalizedPrompt, [
        'studio',
        'street',
        'room',
        'city',
        'forest',
        'desert',
        'beach',
        'lab',
        'market',
        'kitchen',
        'stage',
      ]),
    },
    {
      label: 'Shot type is specified',
      passed: includesAny(normalizedPrompt, [
        'close-up',
        'wide shot',
        'medium shot',
        'macro',
        'aerial',
        'tracking shot',
        'portrait',
      ]),
    },
    {
      label: 'Camera movement is specified',
      passed: includesAny(normalizedPrompt, [
        'dolly',
        'pan',
        'tilt',
        'orbit',
        'push-in',
        'pull-back',
        'handheld',
        'tracking',
      ]),
    },
    {
      label: 'Lighting and look are specified',
      passed: includesAny(normalizedPrompt, [
        'golden hour',
        'backlight',
        'soft light',
        'neon',
        'cinematic',
        'moody',
        'high contrast',
        'diffused',
      ]),
    },
    {
      label: 'Timing is clear',
      passed: includesAny(normalizedPrompt, [
        'slow',
        'quick',
        'gradually',
        'suddenly',
        'over',
        'seconds',
        'beat',
      ]),
    },
    {
      label: 'Audio intent is set',
      passed:
        !generateAudio ||
        includesAny(normalizedPrompt, [
          'sound',
          'audio',
          'music',
          'dialogue',
          'ambient',
          'voice',
          'foley',
        ]),
    },
    {
      label: 'Marketing CTA is defined',
      passed: Boolean(cta.trim()) || includesAny(normalizedPrompt, ['shop', 'buy', 'book', 'try', 'learn', 'subscribe']),
    },
    {
      label: 'Brand anchors are documented',
      passed:
        brandBible.trim().split(/\s+/).length >= 6 ||
        includesAny(normalizedPrompt, ['brand', 'logo', 'palette', 'color', 'slogan']),
    },
    {
      label: 'Image references are production-ready',
      passed: !imageBlocks.length || imageBlocks.every((block) => block.status === 'uploaded' && Boolean(block.uploadedUrl)),
    },
  ]

  const warnings: string[] = []

  if (
    includesAny(`${normalizedPrompt} ${normalizedBrand}`, [
      'political campaign',
      'vote for',
      'vote against',
      'election',
      'opponent',
      'candidate',
      'party propaganda',
    ])
  ) {
    warnings.push('This workspace is configured for commercial marketing, not political persuasion.')
  }

  if (
    includesAny(normalizedPrompt, [
      'elon musk',
      'taylor swift',
      'beyonce',
      'messi',
      'ronaldo',
      'president',
      'public figure',
      'celebrity',
    ])
  ) {
    warnings.push('Sora can reject generations involving real people or public figures.')
  }

  if (
    includesAny(normalizedPrompt, [
      'mario',
      'pikachu',
      'disney',
      'marvel',
      'star wars',
      'batman',
      'superman',
      'spider-man',
      'harry potter',
    ])
  ) {
    warnings.push('Copyrighted characters or protected franchises can trigger rejection.')
  }

  if (
    includesAny(normalizedPrompt, [
      'beatles',
      'drake',
      'swift song',
      'copyrighted music',
      'use the song',
    ])
  ) {
    warnings.push('Copyrighted music requests should be replaced with original audio direction.')
  }

  if (
    includesAny(normalizedPrompt, [
      'my face',
      'face reference',
      'human face',
      'make me look',
      'use this selfie',
    ])
  ) {
    warnings.push('Image references with human faces are currently restricted for Sora.')
  }

  if (
    includesAny(normalizedPrompt, [
      'exact text',
      'readable fine print',
      'tiny logo',
      'legal disclaimer',
      'perfect lettering',
    ])
  ) {
    warnings.push('Avoid relying on exact small text or tiny logo rendering in generated video.')
  }

  if (prompt.trim().split(/[.!?]+/).filter(Boolean).length > 6) {
    warnings.push('The prompt may be overloaded; split complex campaigns into fewer, clearer scenes.')
  }

  if (!warnings.length) {
    warnings.push('No obvious Sora policy risks detected in the current prompt.')
  }

  return { checks, warnings }
}

const normalizeRecommendedValue = <Value,>(
  recommended: Value | undefined,
  supported: Value[],
  fallback: Value,
) => (recommended && supported.includes(recommended) ? recommended : fallback)

export const SoraOptimizerPage = ({
  apiKey,
  hasApiKey,
  models,
  loadingModels,
  modelError,
  onApiKeyChange,
  onReloadModels,
  onBackToWorkspace,
  onApplyToWorkspace,
  activeJob,
  generationError,
  isSubmitting,
  onGenerateVideo,
}: SoraOptimizerPageProps) => {
  const [draft, setDraft] = useState<SoraOptimizationState>(getInitialDraft)
  const [result, setResult] = useState<SoraOptimizationResult | null>(null)
  const [savedPrompts, setSavedPrompts] = useState<SavedSoraPromptDraft[]>(
    storage.getSavedSoraPromptDrafts,
  )
  const [saveTitle, setSaveTitle] = useState('')
  const [selectedSavedPromptId, setSelectedSavedPromptId] = useState('')
  const [savedPromptMessage, setSavedPromptMessage] = useState('')
  const [optimizing, setOptimizing] = useState(false)
  const [optimizerError, setOptimizerError] = useState('')
  const promptBlocks = draft.promptBlocks ?? blocksFromText(draft.sourcePrompt)
  const sourcePromptText = useMemo(() => blocksToText(promptBlocks), [promptBlocks])
  const imageBlocks = useMemo(() => getImageBlocks(promptBlocks), [promptBlocks])
  const hasPromptContent = Boolean(sourcePromptText.trim() || imageBlocks.length)
  const blockedByUploads = hasImageUploadBlockers(promptBlocks)

  const selectedModel = useMemo(
    () => findSoraModel(models, draft.targetModel),
    [draft.targetModel, models],
  )
  const supportedDurations = useMemo(
    () => getSupportedDurations(selectedModel),
    [selectedModel],
  )
  const supportedResolutions = useMemo(
    () => getSupportedResolutions(selectedModel, draft.targetModel),
    [draft.targetModel, selectedModel],
  )
  const supportedAspectRatios = useMemo(
    () => getSupportedAspectRatios(selectedModel),
    [selectedModel],
  )
  const preflight = useMemo(
    () =>
      getSoraMarketingPreflight(
        sourcePromptText,
        draft.generateAudio,
        draft.cta,
        draft.brandBible,
        imageBlocks,
      ),
    [draft.brandBible, draft.cta, draft.generateAudio, imageBlocks, sourcePromptText],
  )
  const estimatedCostLabel = useMemo(
    () => getCostLabel(selectedModel, draft.duration),
    [draft.duration, selectedModel],
  )

  const completeDraft = useMemo<SoraOptimizationState>(
    () => ({
      ...draft,
      sourcePrompt: sourcePromptText,
      promptBlocks,
      preflightWarnings: preflight.warnings,
      estimatedCostLabel,
    }),
    [draft, estimatedCostLabel, preflight.warnings, promptBlocks, sourcePromptText],
  )
  const directProviderPrompt = useMemo(
    () => buildDirectProviderPrompt(completeDraft, promptBlocks),
    [completeDraft, promptBlocks],
  )
  const providerPromptBlocks = useMemo(
    () => mergePromptTextIntoBlocks(promptBlocks, draft.optimizedPrompt || directProviderPrompt),
    [draft.optimizedPrompt, directProviderPrompt, promptBlocks],
  )
  const directGenerationRequest = useMemo<VideoGenerationRequest>(
    () => ({
      model: draft.targetModel,
      prompt: draft.optimizedPrompt || directProviderPrompt,
      promptBlocks: providerPromptBlocks,
      duration: draft.duration,
      resolution: draft.resolution,
      aspect_ratio: draft.aspectRatio,
      generate_audio: draft.generateAudio,
    }),
    [
      directProviderPrompt,
      draft.aspectRatio,
      draft.duration,
      draft.generateAudio,
      draft.optimizedPrompt,
      draft.resolution,
      draft.targetModel,
      providerPromptBlocks,
    ],
  )
  const providerVideoPayload = useMemo(
    () => ({
      model: directGenerationRequest.model,
      ...serializePromptBlocksForVideo(
        directGenerationRequest.promptBlocks,
        directGenerationRequest.prompt,
      ),
      duration: directGenerationRequest.duration,
      resolution: directGenerationRequest.resolution,
      aspect_ratio: directGenerationRequest.aspect_ratio,
      generate_audio: directGenerationRequest.generate_audio,
    }),
    [directGenerationRequest],
  )
  const providerPayloadPreview = useMemo(
    () => JSON.stringify(providerVideoPayload, null, 2),
    [providerVideoPayload],
  )
  const hasLocalProviderImages = useMemo(
    () =>
      [...(providerVideoPayload.input_references ?? []), ...(providerVideoPayload.frame_images ?? [])]
        .some((image) => /https?:\/\/(localhost|127\.0\.0\.1|\[::1\])/i.test(image.image_url.url)),
    [providerVideoPayload],
  )
  const referenceImageCount = imageBlocks.filter((image) => {
    const providerUse =
      image.providerUse ??
      (image.role === 'first_frame' || image.role === 'last_frame'
        ? image.role
        : 'input_reference')

    return providerUse === 'input_reference'
  }).length
  const omittedReferenceImageCount = Math.max(
    0,
    referenceImageCount - MAX_INPUT_REFERENCE_IMAGES,
  )

  useEffect(() => {
    storage.setSoraOptimizationDraft(completeDraft)
  }, [completeDraft])

  useEffect(() => {
    storage.setSavedSoraPromptDrafts(savedPrompts)
  }, [savedPrompts])

  useEffect(() => {
    const proModel = findSoraModel(models, 'openai/sora-2-pro')
    const selectedAvailable = findSoraModel(models, draft.targetModel)

    if (!selectedAvailable && proModel) {
      setDraft((currentDraft) => ({
        ...currentDraft,
        targetModel: 'openai/sora-2-pro',
        qualityMode: 'production',
      }))
    }
  }, [draft.targetModel, models])

  useEffect(() => {
    setDraft((currentDraft) => ({
      ...currentDraft,
      duration: normalizeRecommendedValue(
        currentDraft.duration,
        supportedDurations,
        supportedDurations[0] ?? currentDraft.duration,
      ),
      resolution: normalizeRecommendedValue(
        currentDraft.resolution,
        supportedResolutions,
        supportedResolutions[0] ?? currentDraft.resolution,
      ),
      aspectRatio: normalizeRecommendedValue(
        currentDraft.aspectRatio,
        supportedAspectRatios,
        supportedAspectRatios[0] ?? currentDraft.aspectRatio,
      ),
    }))
  }, [supportedAspectRatios, supportedDurations, supportedResolutions])

  const updateDraft = <Key extends keyof SoraOptimizationState>(
    key: Key,
    value: SoraOptimizationState[Key],
  ) => {
    setDraft((currentDraft) => ({ ...currentDraft, [key]: value }))
  }

  const updatePromptBlocks = (
    updater: (blocks: PromptBlock[]) => PromptBlock[],
    options: { clearResult?: boolean } = { clearResult: true },
  ) => {
    setDraft((currentDraft) => {
      const currentBlocks = ensurePromptBlocks(
        currentDraft.sourcePrompt,
        currentDraft.promptBlocks,
      )
      const nextBlocks = updater(currentBlocks)

      return {
        ...currentDraft,
        sourcePrompt: blocksToText(nextBlocks),
        promptBlocks: nextBlocks,
        optimizedPrompt:
          options.clearResult === false ? currentDraft.optimizedPrompt : '',
      }
    })

    if (options.clearResult !== false) {
      setResult(null)
      setOptimizerError('')
    }
  }

  const selectTarget = (targetModel: string, qualityMode: SoraQualityMode) => {
    setDraft((currentDraft) => ({ ...currentDraft, targetModel, qualityMode }))
  }

  const selectCampaignPreset = (campaignType: MarketingCampaignType) => {
    const preset = CAMPAIGN_PRESETS.find((campaign) => campaign.id === campaignType)
    setDraft((currentDraft) => ({
      ...currentDraft,
      campaignType,
      cta: preset?.cta ?? currentDraft.cta,
      deliveryTarget: preset?.deliveryTarget ?? currentDraft.deliveryTarget,
    }))
  }

  const selectPlatformPreset = (platformTarget: MarketingPlatformTarget) => {
    const preset = PLATFORM_PRESETS.find((platform) => platform.id === platformTarget)
    setDraft((currentDraft) => ({
      ...currentDraft,
      platformTarget,
      duration: preset?.duration ?? currentDraft.duration,
      aspectRatio: preset?.aspectRatio ?? currentDraft.aspectRatio,
      resolution: preset?.resolution ?? currentDraft.resolution,
    }))
  }

  const handleSavePrompt = () => {
    if (!hasPromptContent) return

    const now = new Date().toISOString()
    const title = saveTitle.trim() || getPromptDraftTitle(completeDraft)
    const savedDraft: SavedSoraPromptDraft = {
      id: crypto.randomUUID(),
      title,
      apiKey: apiKey.trim() || undefined,
      draft: completeDraft,
      createdAt: now,
      updatedAt: now,
    }

    setSavedPrompts((currentPrompts) => [savedDraft, ...currentPrompts])
    setSelectedSavedPromptId(savedDraft.id)
    setSaveTitle('')
    setSavedPromptMessage('Saved for later.')
  }

  const handleLoadSavedPrompt = () => {
    const savedPrompt = savedPrompts.find((prompt) => prompt.id === selectedSavedPromptId)
    if (!savedPrompt) return

    setDraft({
      ...DEFAULT_DRAFT,
      ...savedPrompt.draft,
      promptBlocks: ensurePromptBlocks(
        savedPrompt.draft.sourcePrompt,
        savedPrompt.draft.promptBlocks,
      ),
    })
    if (savedPrompt.apiKey) {
      onApiKeyChange(savedPrompt.apiKey)
    }
    setResult(null)
    setOptimizerError('')
    setSavedPromptMessage(
      savedPrompt.apiKey
        ? `Loaded "${savedPrompt.title}" with its saved key.`
        : `Loaded "${savedPrompt.title}".`,
    )
  }

  const handleDeleteSavedPrompt = () => {
    const savedPrompt = savedPrompts.find((prompt) => prompt.id === selectedSavedPromptId)
    if (!savedPrompt) return

    setSavedPrompts((currentPrompts) =>
      currentPrompts.filter((prompt) => prompt.id !== selectedSavedPromptId),
    )
    setSelectedSavedPromptId('')
    setSavedPromptMessage(`Deleted "${savedPrompt.title}".`)
  }

  const handleOptimize = async () => {
    if (!apiKey.trim() || !hasPromptContent || !selectedModel || blockedByUploads) return

    setOptimizing(true)
    setOptimizerError('')

    try {
      const nextResult = await openrouterClient.optimizeSoraPrompt(apiKey, {
        prompt:
          sourcePromptText ||
          'Use the supplied visual references as the source for a cinematic Sora video.',
        promptBlocks,
        targetModel: draft.targetModel,
        qualityMode: draft.qualityMode,
        deliveryTarget: draft.deliveryTarget,
        campaignType: draft.campaignType,
        brandBible: draft.brandBible,
        scenePlan: draft.scenePlan,
        cta: draft.cta,
        audience: draft.audience,
        platformTarget: draft.platformTarget,
        duration: draft.duration,
        resolution: draft.resolution,
        aspectRatio: draft.aspectRatio,
        generateAudio: draft.generateAudio,
      })

      setResult(nextResult)
      setDraft((currentDraft) => ({
        ...currentDraft,
        optimizedPrompt: nextResult.optimizedPrompt,
        duration: normalizeRecommendedValue(
          nextResult.recommendedSettings?.duration,
          supportedDurations,
          currentDraft.duration,
        ),
        resolution: normalizeRecommendedValue(
          nextResult.recommendedSettings?.resolution,
          supportedResolutions,
          currentDraft.resolution,
        ),
        aspectRatio: normalizeRecommendedValue(
          nextResult.recommendedSettings?.aspectRatio,
          supportedAspectRatios,
          currentDraft.aspectRatio,
        ),
        generateAudio:
          typeof nextResult.recommendedSettings?.generateAudio === 'boolean'
            ? nextResult.recommendedSettings.generateAudio
            : currentDraft.generateAudio,
      }))
    } catch (error) {
      setOptimizerError(
        error instanceof Error ? error.message : 'Unable to optimize this Sora prompt.',
      )
    } finally {
      setOptimizing(false)
    }
  }

  const passedChecks = preflight.checks.filter((check) => check.passed).length
  const canOptimize =
    hasApiKey && Boolean(selectedModel) && hasPromptContent && !blockedByUploads && !optimizing
  const canApply = hasPromptContent && !blockedByUploads && Boolean(selectedModel)
  const canGenerateDirect =
    hasApiKey &&
    Boolean(selectedModel) &&
    hasPromptContent &&
    !blockedByUploads &&
    !isSubmitting

  return (
    <div className="app-shell optimizer-shell">
      <header className="topbar">
        <div className="brand-block">
          <div className="brand-mark">
            <Sparkles size={18} />
          </div>
          <div>
            <span className="eyebrow">Sora mode</span>
            <h1>Optimization Workbench</h1>
          </div>
        </div>
        <div className="topbar-actions">
          <button className="ghost-button" type="button" onClick={onBackToWorkspace}>
            <ArrowLeft size={16} />
            Workspace
          </button>
          <button
            className="primary-action"
            type="button"
            disabled={!canApply}
            onClick={() =>
              onApplyToWorkspace({
                ...completeDraft,
                sourcePrompt: draft.optimizedPrompt || directProviderPrompt,
                promptBlocks: providerPromptBlocks,
                optimizedPrompt: draft.optimizedPrompt || directProviderPrompt,
              })
            }
          >
            <CheckCircle2 size={17} />
            Apply
          </button>
          <button
            className="primary-action"
            type="button"
            disabled={!canGenerateDirect}
            onClick={() => onGenerateVideo(directGenerationRequest)}
          >
            <PlayCircle size={17} />
            {isSubmitting ? 'Submitting' : 'Generate'}
          </button>
        </div>
      </header>

      <div className="optimizer-grid">
        <aside className="sidebar-stack">
          <ProviderPanel
            apiKey={apiKey}
            hasApiKey={hasApiKey}
            loadingModels={loadingModels}
            modelError={modelError}
            onApiKeyChange={onApiKeyChange}
            onReloadModels={onReloadModels}
          />

          <section className="panel optimizer-panel saved-prompts-panel">
            <div className="panel-heading">
              <div>
                <span className="eyebrow">Library</span>
                <h2>Saved prompts</h2>
              </div>
              <Save size={18} className="panel-icon" />
            </div>
            <label className="field compact-field">
              <span>Save current construction</span>
              <input
                className="solo-input"
                value={saveTitle}
                onChange={(event) => setSaveTitle(event.target.value)}
                placeholder={getPromptDraftTitle(completeDraft)}
              />
            </label>
            <div className="saved-prompt-actions">
              <button
                className="primary-action"
                type="button"
                disabled={!hasPromptContent}
                onClick={handleSavePrompt}
              >
                <Save size={15} />
                Save
              </button>
            </div>

            {savedPrompts.length ? (
              <>
                <label className="field compact-field">
                  <span>Continue saved prompt</span>
                  <select
                    className="solo-input"
                    value={selectedSavedPromptId}
                    onChange={(event) => setSelectedSavedPromptId(event.target.value)}
                  >
                    <option value="">Choose a saved prompt</option>
                    {savedPrompts.map((savedPrompt) => (
                      <option key={savedPrompt.id} value={savedPrompt.id}>
                        {savedPrompt.title} - {formatSavedPromptDate(savedPrompt.updatedAt)}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="saved-prompt-actions">
                  <button
                    className="ghost-button"
                    type="button"
                    disabled={!selectedSavedPromptId}
                    onClick={handleLoadSavedPrompt}
                  >
                    <FolderOpen size={15} />
                    Continue
                  </button>
                  <button
                    className="icon-button danger"
                    type="button"
                    title="Delete saved prompt"
                    disabled={!selectedSavedPromptId}
                    onClick={handleDeleteSavedPrompt}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </>
            ) : (
              <div className="empty-mini saved-prompt-empty">
                Saved prompt constructions will appear here.
              </div>
            )}

            {savedPromptMessage ? (
              <div className="inline-state success">{savedPromptMessage}</div>
            ) : null}
          </section>

          <section className="panel optimizer-panel">
            <div className="panel-heading">
              <div>
                <span className="eyebrow">Model</span>
                <h2>Sora target</h2>
              </div>
              <Gauge size={18} className="panel-icon" />
            </div>
            <div className="model-list">
              {SORA_TARGETS.map((target) => {
                const available = Boolean(findSoraModel(models, target.id))
                const active = draft.targetModel === target.id

                return (
                  <button
                    key={target.id}
                    className={`model-chip ${active ? 'is-active' : ''}`}
                    type="button"
                    disabled={!available}
                    onClick={() => selectTarget(target.id, target.mode)}
                  >
                    <span>{target.name}</span>
                    <small>{available ? target.summary : 'Unavailable in live OpenRouter models'}</small>
                  </button>
                )
              })}
              {!hasApiKey ? (
                <div className="empty-mini">Add an OpenRouter key to load Sora capabilities.</div>
              ) : null}
              {hasApiKey && loadingModels ? (
                <div className="empty-mini">Loading OpenRouter video model capabilities...</div>
              ) : null}
            </div>
          </section>

          <section className="panel lifecycle-panel">
            <div className="inline-state warning">
              <AlertTriangle size={15} />
              Sora API is scheduled to discontinue September 24, 2026; OpenRouter
              availability should be checked from live model capabilities.
            </div>
          </section>
        </aside>

        <main className="main-stack">
          <section className="composer panel optimizer-panel" aria-label="Sora prompt optimizer">
            <div className="panel-heading">
              <div>
                <span className="eyebrow">Prompt</span>
                <h2>Professional preflight</h2>
              </div>
              <button
                className="ghost-button"
                type="button"
                disabled={!canOptimize}
                onClick={handleOptimize}
              >
                <WandSparkles size={16} />
                {optimizing ? 'Optimizing' : 'Optimize'}
              </button>
            </div>

            <label className="field optimizer-field">
              <span>Delivery target</span>
              <input
                className="solo-input"
                value={draft.deliveryTarget}
                onChange={(event) => updateDraft('deliveryTarget', event.target.value)}
              />
            </label>

            <div className="recipe-grid">
              <label className="field optimizer-field">
                <span>Campaign preset</span>
                <select
                  className="solo-input"
                  value={draft.campaignType}
                  onChange={(event) =>
                    selectCampaignPreset(event.target.value as MarketingCampaignType)
                  }
                >
                  {CAMPAIGN_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field optimizer-field">
                <span>Platform target</span>
                <select
                  className="solo-input"
                  value={draft.platformTarget}
                  onChange={(event) =>
                    selectPlatformPreset(event.target.value as MarketingPlatformTarget)
                  }
                >
                  {PLATFORM_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="inline-state">
              {
                PLATFORM_PRESETS.find((platform) => platform.id === draft.platformTarget)
                  ?.note
              }
            </div>

            <div className="recipe-grid">
              <label className="field optimizer-field">
                <span>Audience</span>
                <input
                  className="solo-input"
                  value={draft.audience}
                  onChange={(event) => updateDraft('audience', event.target.value)}
                  placeholder="Example: busy founders, premium skincare buyers"
                />
              </label>

              <label className="field optimizer-field">
                <span>CTA</span>
                <input
                  className="solo-input"
                  value={draft.cta}
                  onChange={(event) => updateDraft('cta', event.target.value)}
                  placeholder="Example: Book a demo today"
                />
              </label>
            </div>

            <label className="field optimizer-field">
              <span>Brand / consistency bible</span>
              <textarea
                className="prompt-input optimizer-prompt"
                value={draft.brandBible}
                onChange={(event) => updateDraft('brandBible', event.target.value)}
                placeholder="Brand colors, product traits, forbidden deviations, tone, typography, recurring mascot/object, slogan..."
              />
            </label>

            <label className="field optimizer-field">
              <span>Scene plan override</span>
              <textarea
                className="prompt-input optimizer-prompt"
                value={draft.scenePlan}
                onChange={(event) => updateDraft('scenePlan', event.target.value)}
                placeholder="Optional: define exact scene beats, e.g. Hook -> product macro -> lifestyle proof -> CTA."
              />
            </label>

            <div className="inline-state warning">
              <AlertTriangle size={15} />
              Reference images guide composition, product design, palette, and mood strongly,
              but Sora may reinterpret details unless the image is used as first or last frame.
            </div>

            <SoraPromptComposer blocks={promptBlocks} onBlocksChange={updatePromptBlocks} />

            {blockedByUploads ? (
              <div className="inline-state warning">
                <AlertTriangle size={15} />
                Wait for pasted images to upload before optimizing or applying.
              </div>
            ) : null}

            {optimizerError ? (
              <div className="inline-state error">{optimizerError}</div>
            ) : null}

            {draft.optimizedPrompt ? (
              <div className="improved-prompt">
                <div className="improved-header">
                  <span>
                    <Sparkles size={15} />
                    Sora optimized prompt
                  </span>
                  <button
                    className="text-button"
                    type="button"
                    onClick={() =>
                      updatePromptBlocks((currentBlocks) =>
                        mergePromptTextIntoBlocks(currentBlocks, draft.optimizedPrompt),
                      )
                    }
                  >
                    Use as source
                  </button>
                </div>
                <p>{draft.optimizedPrompt}</p>
              </div>
            ) : null}
          </section>

          {result ? (
            <section className="panel optimizer-panel">
              <div className="panel-heading">
                <div>
                  <span className="eyebrow">Direction</span>
                  <h2>Shot recipe</h2>
                </div>
                <Clapperboard size={18} className="panel-icon" />
              </div>
              <div className="recipe-grid">
                <div>
                  <strong>Shot</strong>
                  <p>{result.shotRecipe || 'No separate shot recipe returned.'}</p>
                </div>
                <div>
                  <strong>Camera</strong>
                  <p>{result.cameraMotionNotes || 'No separate camera notes returned.'}</p>
                </div>
                <div>
                  <strong>Lighting</strong>
                  <p>{result.lightingStyleNotes || 'No separate lighting notes returned.'}</p>
                </div>
                <div>
                  <strong>Audio</strong>
                  <p>{result.audioNotes || 'No separate audio notes returned.'}</p>
                </div>
              </div>
              <div className="recipe-grid">
                <div>
                  <strong>Scenes</strong>
                  <p>
                    {result.sceneBreakdown.length
                      ? result.sceneBreakdown.join(' ')
                      : 'No separate scene breakdown returned.'}
                  </p>
                </div>
                <div>
                  <strong>References</strong>
                  <p>
                    {result.referenceMap.length
                      ? result.referenceMap.join(' ')
                      : 'No separate reference map returned.'}
                  </p>
                </div>
                <div>
                  <strong>Consistency</strong>
                  <p>
                    {result.consistencyChecklist.length
                      ? result.consistencyChecklist.join(' ')
                      : 'No separate consistency checklist returned.'}
                  </p>
                </div>
                <div>
                  <strong>Marketing</strong>
                  <p>
                    {result.marketingNotes.length
                      ? result.marketingNotes.join(' ')
                      : 'No separate marketing notes returned.'}
                  </p>
                </div>
              </div>
              {result.riskWarnings.length ? (
                <div className="warning-list">
                  {result.riskWarnings.map((warning) => (
                    <span key={warning}>{warning}</span>
                  ))}
                </div>
              ) : null}
            </section>
          ) : null}

          <VideoPreview job={activeJob} apiKey={apiKey} />
        </main>

        <aside className="control-stack">
          <section className="panel controls-panel optimizer-panel">
            <div className="panel-heading">
              <div>
                <span className="eyebrow">Parameters</span>
                <h2>Sora render fit</h2>
              </div>
              <Gauge size={18} className="panel-icon" />
            </div>

            <div className="field">
              <span>
                <Sparkles size={15} />
                Quality mode
              </span>
              <div className="segmented two">
                <button
                  type="button"
                  className={draft.qualityMode === 'production' ? 'is-active' : ''}
                  onClick={() => selectTarget('openai/sora-2-pro', 'production')}
                  disabled={!findSoraModel(models, 'openai/sora-2-pro')}
                >
                  Production
                </button>
                <button
                  type="button"
                  className={draft.qualityMode === 'explore' ? 'is-active' : ''}
                  onClick={() => selectTarget('openai/sora-2', 'explore')}
                  disabled={!findSoraModel(models, 'openai/sora-2')}
                >
                  Explore
                </button>
              </div>
            </div>

            <div className="field">
              <span>
                <Timer size={15} />
                Duration
              </span>
              <div className="segmented">
                {supportedDurations.map((duration) => (
                  <button
                    key={duration}
                    type="button"
                    className={draft.duration === duration ? 'is-active' : ''}
                    onClick={() => updateDraft('duration', duration)}
                  >
                    {duration}s
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <span>
                <Maximize2 size={15} />
                Resolution
              </span>
              <div className="segmented wrap">
                {supportedResolutions.map((resolution) => (
                  <button
                    key={resolution}
                    type="button"
                    className={draft.resolution === resolution ? 'is-active' : ''}
                    onClick={() => updateDraft('resolution', resolution)}
                  >
                    {resolution}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <span>
                <Clapperboard size={15} />
                Aspect
              </span>
              <div className="segmented two">
                {supportedAspectRatios.map((aspectRatio) => (
                  <button
                    key={aspectRatio}
                    type="button"
                    className={draft.aspectRatio === aspectRatio ? 'is-active' : ''}
                    onClick={() => updateDraft('aspectRatio', aspectRatio)}
                  >
                    {aspectRatio}
                  </button>
                ))}
              </div>
            </div>

            <label className="toggle-row">
              <span>
                <AudioLines size={15} />
                Generate audio
              </span>
              <input
                type="checkbox"
                checked={draft.generateAudio}
                onChange={(event) => updateDraft('generateAudio', event.target.checked)}
              />
            </label>
          </section>

          <JobStatus
            job={activeJob}
            error={generationError}
            isSubmitting={isSubmitting}
          />

          <section className="panel optimizer-panel">
            <div className="panel-heading">
              <div>
                <span className="eyebrow">Preflight</span>
                <h2>
                  {passedChecks}/{preflight.checks.length} ready
                </h2>
              </div>
              {passedChecks === preflight.checks.length ? (
                <CheckCircle2 size={18} className="ok" />
              ) : (
                <AlertTriangle size={18} className="panel-icon" />
              )}
            </div>
            <div className="check-list">
              {preflight.checks.map((check) => (
                <span key={check.label} className={check.passed ? 'passed' : ''}>
                  {check.passed ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
                  {check.label}
                </span>
              ))}
            </div>
            <div className="warning-list">
              {preflight.warnings.map((warning) => (
                <span key={warning}>{warning}</span>
              ))}
            </div>
          </section>

          <section className="panel optimizer-panel">
            <div className="panel-heading">
              <div>
                <span className="eyebrow">Provider payload</span>
                <h2>Direct Sora request</h2>
              </div>
              <Code2 size={18} className="panel-icon" />
            </div>
            <dl className="job-meta optimizer-meta">
              <div>
                <dt>Image notes</dt>
                <dd>Compiled into the prompt text, in the order shown in the composer.</dd>
              </div>
              <div>
                <dt>Reference images</dt>
                <dd>{providerVideoPayload.input_references?.length ?? 0} sent through input_references.</dd>
              </div>
              <div>
                <dt>Frame images</dt>
                <dd>{providerVideoPayload.frame_images?.length ?? 0} sent through frame_images.</dd>
              </div>
            </dl>
            {hasLocalProviderImages ? (
              <div className="inline-state warning">
                <AlertTriangle size={15} />
                Local image URLs must be publicly reachable before OpenRouter can fetch them.
              </div>
            ) : null}
            {omittedReferenceImageCount ? (
              <div className="inline-state warning">
                <AlertTriangle size={15} />
                OpenRouter Sora accepts one input reference image. {omittedReferenceImageCount}
                {' '}extra reference image{omittedReferenceImageCount === 1 ? '' : 's'} will stay
                described in the prompt but will not be sent as input_references.
              </div>
            ) : null}
            <pre className="provider-payload-preview">{providerPayloadPreview}</pre>
          </section>

          <section className="panel optimizer-panel">
            <div className="panel-heading">
              <div>
                <span className="eyebrow">Launch readout</span>
                <h2>Cost and latency</h2>
              </div>
              <Timer size={18} className="panel-icon" />
            </div>
            <dl className="job-meta optimizer-meta">
              <div>
                <dt>Model</dt>
                <dd>{selectedModel?.name ?? draft.targetModel}</dd>
              </div>
              <div>
                <dt>Cost</dt>
                <dd>{estimatedCostLabel}</dd>
              </div>
              <div>
                <dt>Latency</dt>
                <dd>
                  {draft.qualityMode === 'production'
                    ? 'Expect slower renders for higher fidelity.'
                    : 'Optimized for quicker iteration.'}
                </dd>
              </div>
            </dl>
          </section>
        </aside>
      </div>
    </div>
  )
}

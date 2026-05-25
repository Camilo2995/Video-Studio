import type {
  ApiErrorShape,
  SoraOptimizationRequest,
  SoraOptimizationResult,
  VideoGenerationRequest,
  VideoJob,
  VideoModel,
} from '../types/openrouter'
import {
  buildOptimizerContentParts,
  serializePromptBlocksForVideo,
} from './promptBlocks'

const API_BASE = 'https://openrouter.ai/api/v1'
const DEFAULT_PROMPT_MODEL = 'openai/gpt-5.2'

const makeHeaders = (apiKey: string) => ({
  Authorization: `Bearer ${apiKey}`,
  'Content-Type': 'application/json',
  'HTTP-Referer': window.location.origin,
  'X-Title': 'AI Video Workspace',
})

const normalizeUrl = (pathOrUrl: string) => {
  if (pathOrUrl.startsWith('http')) return pathOrUrl
  if (pathOrUrl.startsWith('/api/v1')) return `https://openrouter.ai${pathOrUrl}`
  return `${API_BASE}${pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`}`
}

const getErrorMessage = async (response: Response) => {
  const fallback = `${response.status} ${response.statusText}`.trim()

  try {
    const body = (await response.json()) as ApiErrorShape
    if (typeof body.error === 'string') return body.error
    if (body.error?.message) return body.error.message
    if (body.message) return body.message
    if (body.code) return `${fallback}: ${body.code}`
  } catch {
    const text = await response.text().catch(() => '')
    if (text) return text
  }

  if (response.status === 401) return 'OpenRouter rejected the API key.'
  if (response.status === 402) return 'OpenRouter reported insufficient credits.'
  if (response.status === 429) return 'Rate limit reached. Wait a moment and retry.'

  return fallback
}

const request = async <T,>(pathOrUrl: string, apiKey: string, init?: RequestInit) => {
  const response = await fetch(normalizeUrl(pathOrUrl), {
    ...init,
    headers: {
      ...makeHeaders(apiKey),
      ...init?.headers,
    },
  })

  if (!response.ok) {
    throw new Error(await getErrorMessage(response))
  }

  return (await response.json()) as T
}

const toVideoModels = (payload: { data?: VideoModel[] } | VideoModel[]) =>
  Array.isArray(payload) ? payload : payload.data ?? []

const getMessageContent = (payload: {
  choices?: Array<{ message?: { content?: string } }>
}) => payload.choices?.[0]?.message?.content?.trim() ?? ''

const parseSoraOptimization = (
  content: string,
  fallbackPrompt: string,
): SoraOptimizationResult => {
  const jsonMatch = content.match(/\{[\s\S]*\}/)
  const candidate = jsonMatch?.[0] ?? content

  try {
    const parsed = JSON.parse(candidate) as Partial<SoraOptimizationResult>
    return {
      optimizedPrompt: String(parsed.optimizedPrompt ?? fallbackPrompt).trim(),
      shotRecipe: String(parsed.shotRecipe ?? '').trim(),
      cameraMotionNotes: String(parsed.cameraMotionNotes ?? '').trim(),
      lightingStyleNotes: String(parsed.lightingStyleNotes ?? '').trim(),
      audioNotes: String(parsed.audioNotes ?? '').trim(),
      sceneBreakdown: Array.isArray(parsed.sceneBreakdown)
        ? parsed.sceneBreakdown.map(String).filter(Boolean)
        : [],
      referenceMap: Array.isArray(parsed.referenceMap)
        ? parsed.referenceMap.map(String).filter(Boolean)
        : [],
      consistencyChecklist: Array.isArray(parsed.consistencyChecklist)
        ? parsed.consistencyChecklist.map(String).filter(Boolean)
        : [],
      marketingNotes: Array.isArray(parsed.marketingNotes)
        ? parsed.marketingNotes.map(String).filter(Boolean)
        : [],
      riskWarnings: Array.isArray(parsed.riskWarnings)
        ? parsed.riskWarnings.map(String).filter(Boolean)
        : [],
      recommendedSettings:
        typeof parsed.recommendedSettings === 'object' && parsed.recommendedSettings
          ? parsed.recommendedSettings
          : undefined,
    }
  } catch {
    return {
      optimizedPrompt: content || fallbackPrompt,
      shotRecipe: '',
      cameraMotionNotes: '',
      lightingStyleNotes: '',
      audioNotes: '',
      sceneBreakdown: [],
      referenceMap: [],
      consistencyChecklist: [],
      marketingNotes: [],
      riskWarnings: [],
    }
  }
}

const coerceJob = (payload: Partial<VideoJob> & Record<string, unknown>): VideoJob => {
  const id =
    String(payload.id ?? payload.generation_id ?? payload.job_id ?? crypto.randomUUID())
  const status = String(payload.status ?? 'pending') as VideoJob['status']

  return {
    id,
    generation_id: payload.generation_id ? String(payload.generation_id) : undefined,
    status,
    polling_url: payload.polling_url ? String(payload.polling_url) : undefined,
    unsigned_urls: Array.isArray(payload.unsigned_urls)
      ? payload.unsigned_urls.map(String)
      : undefined,
    usage: typeof payload.usage === 'object' && payload.usage ? payload.usage : undefined,
    error:
      typeof payload.error === 'string'
        ? payload.error
        : typeof payload.error === 'object' && payload.error && 'message' in payload.error
          ? String((payload.error as { message: unknown }).message)
          : undefined,
    createdAt: payload.createdAt ? String(payload.createdAt) : new Date().toISOString(),
    completedAt: payload.completedAt ? String(payload.completedAt) : undefined,
  }
}

export const openrouterClient = {
  async getVideoModels(apiKey: string) {
    const payload = await request<{ data?: VideoModel[] } | VideoModel[]>(
      '/videos/models',
      apiKey,
    )

    return toVideoModels(payload)
  },

  async createVideo(apiKey: string, generation: VideoGenerationRequest) {
    const videoPromptPayload = serializePromptBlocksForVideo(
      generation.promptBlocks,
      generation.prompt,
    )
    const body: Record<string, unknown> = {
      model: generation.model,
      ...videoPromptPayload,
      duration: generation.duration,
      resolution: generation.resolution,
      aspect_ratio: generation.aspect_ratio,
      generate_audio: generation.generate_audio,
    }

    if (typeof generation.seed === 'number') {
      body.seed = generation.seed
    }

    const payload = await request<Partial<VideoJob> & Record<string, unknown>>(
      '/videos',
      apiKey,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    )

    return coerceJob(payload)
  },

  async getVideoJob(apiKey: string, job: VideoJob) {
    const path = job.polling_url ?? `/videos/${job.id}`
    const payload = await request<Partial<VideoJob> & Record<string, unknown>>(path, apiKey)
    const nextJob = coerceJob({ ...job, ...payload })

    if (
      ['completed', 'succeeded', 'failed', 'cancelled', 'error'].includes(nextJob.status) &&
      !nextJob.completedAt
    ) {
      return { ...nextJob, completedAt: new Date().toISOString() }
    }

    return nextJob
  },

  async improvePrompt(apiKey: string, prompt: string) {
    const payload = await request<{
      choices?: Array<{ message?: { content?: string } }>
    }>('/chat/completions', apiKey, {
      method: 'POST',
      body: JSON.stringify({
        model: DEFAULT_PROMPT_MODEL,
        messages: [
          {
            role: 'system',
            content:
              'Rewrite the user prompt as a concise, cinematic AI video prompt. Preserve intent, add visual direction, motion, lighting, camera language, and keep it under 120 words.',
          },
          { role: 'user', content: prompt },
        ],
      }),
    })

    return getMessageContent(payload) || prompt
  },

  async optimizeSoraPrompt(apiKey: string, optimization: SoraOptimizationRequest) {
    const content = buildOptimizerContentParts(optimization.promptBlocks, optimization.prompt, {
      task: 'Optimize this prompt for Sora 2 / Sora 2 Pro video generation.',
      targetModel: optimization.targetModel,
      qualityMode: optimization.qualityMode,
      deliveryTarget: optimization.deliveryTarget,
      campaignType: optimization.campaignType,
      brandBible: optimization.brandBible,
      scenePlan: optimization.scenePlan,
      cta: optimization.cta,
      audience: optimization.audience,
      platformTarget: optimization.platformTarget,
      duration: optimization.duration,
      resolution: optimization.resolution,
      aspectRatio: optimization.aspectRatio,
      generateAudio: optimization.generateAudio,
    })

    const payload = await request<{
      choices?: Array<{ message?: { content?: string } }>
    }>('/chat/completions', apiKey, {
      method: 'POST',
      body: JSON.stringify({
        model: DEFAULT_PROMPT_MODEL,
        messages: [
          {
            role: 'system',
            content:
              'You are a professional Sora 2 Pro marketing video director. Return strict JSON only with keys optimizedPrompt, shotRecipe, cameraMotionNotes, lightingStyleNotes, audioNotes, sceneBreakdown, referenceMap, consistencyChecklist, marketingNotes, riskWarnings, recommendedSettings. Optimize for commercial marketing videos only: product clarity, brand consistency, memorable visual hooks, concise CTA, platform pacing, and policy-aware persuasion. Respect compiledStoryboard order exactly. Treat image references as strong design inspiration at their exact sequence position, not exact scene guarantees unless marked first_frame or last_frame. Keep optimizedPrompt under 170 words, cinematic, concrete, and ready for video generation. Avoid political persuasion, real people/public figures, copyrighted characters, copyrighted music, deceptive claims, and requests for exact small text rendering.',
          },
          {
            role: 'user',
            content,
          },
        ],
      }),
    })

    return parseSoraOptimization(getMessageContent(payload), optimization.prompt)
  },
}

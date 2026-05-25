import { useEffect, useRef, useState } from 'react'
import { openrouterClient } from '../services/openrouterClient'
import type {
  GenerationHistoryItem,
  VideoGenerationRequest,
  VideoJob,
} from '../types/openrouter'

const TERMINAL_STATUSES = ['completed', 'succeeded', 'failed', 'cancelled', 'error']
const POLL_INTERVAL_MS = 10000
const MAX_POLLS = 120

export const useVideoGeneration = (
  apiKey: string,
  onHistoryItem: (item: GenerationHistoryItem) => void,
) => {
  const [activeJob, setActiveJob] = useState<VideoJob | null>(null)
  const [activeRequest, setActiveRequest] = useState<VideoGenerationRequest | null>(null)
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const pollCountRef = useRef(0)

  const saveHistoryItem = (job: VideoJob, request: VideoGenerationRequest) => {
    const item: GenerationHistoryItem = {
      id: job.id,
      prompt: request.prompt,
      settings: request,
      job,
      resultUrl: job.unsigned_urls?.[0],
      createdAt: job.createdAt,
    }

    onHistoryItem(item)
  }

  const generate = async (request: VideoGenerationRequest) => {
    if (!apiKey.trim()) {
      setError('Add an OpenRouter API key before generating.')
      return
    }

    if (!request.model.trim()) {
      setError('Choose or enter a video model.')
      return
    }

    if (!request.prompt.trim()) {
      setError('Write a prompt before generating.')
      return
    }

    setIsSubmitting(true)
    setError('')
    setActiveRequest(request)
    pollCountRef.current = 0

    try {
      const job = await openrouterClient.createVideo(apiKey, request)
      setActiveJob(job)
      saveHistoryItem(job, request)
    } catch (generationError) {
      setError(
        generationError instanceof Error
          ? generationError.message
          : 'Unable to create video job.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  useEffect(() => {
    if (!activeJob || !activeRequest) return
    if (TERMINAL_STATUSES.includes(activeJob.status)) return

    const timeout = window.setTimeout(async () => {
      pollCountRef.current += 1

      if (pollCountRef.current > MAX_POLLS) {
        const timedOutJob: VideoJob = {
          ...activeJob,
          status: 'error',
          error: 'Polling timed out after several minutes.',
          completedAt: new Date().toISOString(),
        }

        setActiveJob(timedOutJob)
        saveHistoryItem(timedOutJob, activeRequest)
        return
      }

      try {
        const nextJob = await openrouterClient.getVideoJob(apiKey, activeJob)
        setActiveJob(nextJob)
        saveHistoryItem(nextJob, activeRequest)
      } catch (pollError) {
        const erroredJob: VideoJob = {
          ...activeJob,
          status: 'error',
          error: pollError instanceof Error ? pollError.message : 'Unable to poll job.',
          completedAt: new Date().toISOString(),
        }

        setActiveJob(erroredJob)
        saveHistoryItem(erroredJob, activeRequest)
      }
    }, POLL_INTERVAL_MS)

    return () => window.clearTimeout(timeout)
  }, [activeJob, activeRequest, apiKey])

  const openHistoryItem = (item: GenerationHistoryItem) => {
    setActiveJob(item.job)
    setActiveRequest(item.settings)
    setError('')
  }

  return {
    activeJob,
    activeRequest,
    error,
    isSubmitting,
    generate,
    openHistoryItem,
  }
}

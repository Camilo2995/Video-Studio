import { Download, Film, PlayCircle } from 'lucide-react'
import { useState } from 'react'
import type { VideoJob } from '../types/openrouter'

interface VideoPreviewProps {
  job: VideoJob | null
  apiKey: string
}

const getResultUrl = (job: VideoJob | null) => job?.unsigned_urls?.[0]
const getContentUrl = (job: VideoJob | null) =>
  job ? `https://openrouter.ai/api/v1/videos/${encodeURIComponent(job.id)}/content` : ''
const isComplete = (job: VideoJob | null) =>
  job?.status === 'completed' || job?.status === 'succeeded'

const getProxiedUrl = (url: string, apiKey: string, route: 'video-proxy' | 'download-video') =>
  `/api/${route}?url=${encodeURIComponent(url)}&apiKey=${encodeURIComponent(apiKey)}`

export const VideoPreview = ({ job, apiKey }: VideoPreviewProps) => {
  const complete = isComplete(job)
  const resultUrl = getResultUrl(job) || (complete ? getContentUrl(job) : '')
  const previewUrl = resultUrl ? getProxiedUrl(resultUrl, apiKey, 'video-proxy') : ''
  const [downloading, setDownloading] = useState(false)
  const [downloadError, setDownloadError] = useState('')

  const handleDownload = async () => {
    if (!resultUrl || downloading) return

    setDownloading(true)
    setDownloadError('')

    try {
      const response = await fetch(getProxiedUrl(resultUrl, apiKey, 'download-video'))
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null
        throw new Error(body?.error ?? 'Unable to download video.')
      }

      const blob = await response.blob()
      const objectUrl = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = objectUrl
      link.download = `sora-video-${job?.id ?? Date.now()}.mp4`
      document.body.append(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(objectUrl)
    } catch (error) {
      setDownloadError(
        error instanceof Error ? error.message : 'Unable to download video.',
      )
    } finally {
      setDownloading(false)
    }
  }

  return (
    <section className="preview-shell panel" aria-label="Video preview">
      <div className="preview-stage">
        {resultUrl ? (
          <video src={previewUrl} controls playsInline />
        ) : (
          <div className="empty-preview">
            <div className="preview-mark">
              {complete ? <PlayCircle size={36} /> : <Film size={36} />}
            </div>
            <h2>{complete ? 'Render complete' : 'Awaiting frames'}</h2>
            <p>
              {complete
                ? 'OpenRouter completed the job, but no unsigned video URL was returned.'
                : 'Generated video will appear here when the job finishes.'}
            </p>
          </div>
        )}
      </div>

      <div className="preview-toolbar">
        <div>
          <span className="eyebrow">Output</span>
          <strong>{resultUrl ? 'Video ready' : 'No video yet'}</strong>
        </div>
        <button
          className={`primary-action ${resultUrl ? '' : 'is-disabled'}`}
          type="button"
          disabled={!resultUrl || downloading}
          aria-disabled={!resultUrl}
          onClick={handleDownload}
        >
          <Download size={16} />
          {downloading ? 'Downloading' : 'Download'}
        </button>
      </div>
      {downloadError ? <div className="inline-state error">{downloadError}</div> : null}
    </section>
  )
}

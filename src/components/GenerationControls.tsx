import { AudioLines, Clapperboard, Dice5, Gauge, Maximize2, Timer } from 'lucide-react'
import type { AspectRatio, Resolution } from '../types/openrouter'

interface GenerationControlsProps {
  duration: number
  resolution: Resolution
  aspectRatio: AspectRatio
  generateAudio: boolean
  seed: string
  supportedDurations?: number[]
  supportedResolutions?: Resolution[]
  supportedAspectRatios?: AspectRatio[]
  onDurationChange: (duration: number) => void
  onResolutionChange: (resolution: Resolution) => void
  onAspectRatioChange: (aspectRatio: AspectRatio) => void
  onGenerateAudioChange: (generateAudio: boolean) => void
  onSeedChange: (seed: string) => void
}

const defaultDurations = [4, 8, 12]
const defaultResolutions: Resolution[] = ['480p', '720p', '1080p']
const defaultAspectRatios: AspectRatio[] = ['16:9', '9:16', '1:1', '4:3', '3:4']

export const GenerationControls = ({
  duration,
  resolution,
  aspectRatio,
  generateAudio,
  seed,
  supportedDurations = defaultDurations,
  supportedResolutions = defaultResolutions,
  supportedAspectRatios = defaultAspectRatios,
  onDurationChange,
  onResolutionChange,
  onAspectRatioChange,
  onGenerateAudioChange,
  onSeedChange,
}: GenerationControlsProps) => (
  <section className="panel controls-panel" aria-label="Generation controls">
    <div className="panel-heading">
      <div>
        <span className="eyebrow">Parameters</span>
        <h2>Render setup</h2>
      </div>
      <Gauge size={18} className="panel-icon" aria-hidden="true" />
    </div>

    <label className="field">
      <span>
        <Timer size={15} />
        Duration
      </span>
      <div className="segmented">
        {supportedDurations.map((nextDuration) => (
          <button
            key={nextDuration}
            type="button"
            className={duration === nextDuration ? 'is-active' : ''}
            onClick={() => onDurationChange(nextDuration)}
          >
            {nextDuration}s
          </button>
        ))}
      </div>
    </label>

    <div className="field">
      <span>
        <Maximize2 size={15} />
        Resolution
      </span>
      <div className="segmented">
        {supportedResolutions.map((nextResolution) => (
          <button
            key={nextResolution}
            type="button"
            className={resolution === nextResolution ? 'is-active' : ''}
            onClick={() => onResolutionChange(nextResolution)}
          >
            {nextResolution}
          </button>
        ))}
      </div>
    </div>

    <div className="field">
      <span>
        <Clapperboard size={15} />
        Aspect
      </span>
      <div className="segmented wrap">
        {supportedAspectRatios.map((nextAspectRatio) => (
          <button
            key={nextAspectRatio}
            type="button"
            className={aspectRatio === nextAspectRatio ? 'is-active' : ''}
            onClick={() => onAspectRatioChange(nextAspectRatio)}
          >
            {nextAspectRatio}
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
        checked={generateAudio}
        onChange={(event) => onGenerateAudioChange(event.target.checked)}
      />
    </label>

    <label className="field">
      <span>
        <Dice5 size={15} />
        Seed
      </span>
      <input
        className="solo-input"
        inputMode="numeric"
        value={seed}
        placeholder="Optional"
        onChange={(event) => onSeedChange(event.target.value.replace(/[^\d]/g, ''))}
      />
    </label>
  </section>
)

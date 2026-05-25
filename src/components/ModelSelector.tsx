import { Bot, RefreshCcw } from 'lucide-react'
import type { VideoModel } from '../types/openrouter'

interface ModelSelectorProps {
  models: VideoModel[]
  selectedModel: string
  loading: boolean
  onModelChange: (model: string) => void
  onReload: () => void
}

export const ModelSelector = ({
  models,
  selectedModel,
  loading,
  onModelChange,
  onReload,
}: ModelSelectorProps) => (
  <section className="panel model-panel" aria-label="Model selection">
    <div className="panel-heading">
      <div>
        <span className="eyebrow">Model</span>
        <h2>Video engine</h2>
      </div>
      <button
        className="icon-button"
        type="button"
        title="Refresh models"
        aria-label="Refresh models"
        onClick={onReload}
      >
        <RefreshCcw size={16} className={loading ? 'spin' : ''} />
      </button>
    </div>

    <label className="field">
      <span>Selected model</span>
      <div className="input-with-actions">
        <Bot size={16} aria-hidden="true" />
        <input
          list="video-models"
          value={selectedModel}
          placeholder="google/veo-3.1"
          onChange={(event) => onModelChange(event.target.value)}
        />
        <datalist id="video-models">
          {models.map((model) => (
            <option key={model.id} value={model.id}>
              {model.name ?? model.id}
            </option>
          ))}
        </datalist>
      </div>
    </label>

    <div className="model-list">
      {models.slice(0, 5).map((model) => (
        <button
          key={model.id}
          className={`model-chip ${selectedModel === model.id ? 'is-active' : ''}`}
          type="button"
          onClick={() => onModelChange(model.id)}
        >
          <span>{model.name ?? model.id}</span>
          <small>{model.id}</small>
        </button>
      ))}
      {!models.length ? (
        <div className="empty-mini">
          {loading ? 'Loading video models...' : 'Enter a model manually or load models.'}
        </div>
      ) : null}
    </div>
  </section>
)

import { CheckCircle2, Eye, EyeOff, KeyRound, RefreshCcw, Trash2 } from 'lucide-react'
import { useState } from 'react'

interface ProviderPanelProps {
  apiKey: string
  hasApiKey: boolean
  loadingModels: boolean
  modelError: string
  onApiKeyChange: (apiKey: string) => void
  onReloadModels: () => void
}

export const ProviderPanel = ({
  apiKey,
  hasApiKey,
  loadingModels,
  modelError,
  onApiKeyChange,
  onReloadModels,
}: ProviderPanelProps) => {
  const [visible, setVisible] = useState(false)

  return (
    <section className="panel provider-panel" aria-label="OpenRouter provider">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">Provider</span>
          <h2>OpenRouter</h2>
        </div>
        <span className={`status-pill ${hasApiKey ? 'is-ready' : ''}`}>
          {hasApiKey ? 'Ready' : 'Key needed'}
        </span>
      </div>

      <label className="field">
        <span>API key</span>
        <div className="input-with-actions">
          <KeyRound size={16} aria-hidden="true" />
          <input
            type={visible ? 'text' : 'password'}
            value={apiKey}
            placeholder="sk-or-v1..."
            autoComplete="off"
            onChange={(event) => onApiKeyChange(event.target.value)}
          />
          <button
            className="icon-button"
            type="button"
            title={visible ? 'Hide API key' : 'Reveal API key'}
            aria-label={visible ? 'Hide API key' : 'Reveal API key'}
            onClick={() => setVisible((nextVisible) => !nextVisible)}
          >
            {visible ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>
      </label>

      <div className="provider-actions">
        <button
          className="ghost-button"
          type="button"
          disabled={!hasApiKey || loadingModels}
          onClick={onReloadModels}
        >
          <RefreshCcw size={15} />
          {loadingModels ? 'Testing' : 'Test key'}
        </button>
        <button
          className="icon-button danger"
          type="button"
          title="Forget API key"
          aria-label="Forget API key"
          disabled={!hasApiKey}
          onClick={() => onApiKeyChange('')}
        >
          <Trash2 size={16} />
        </button>
      </div>

      <p className="microcopy">
        Stored only in this browser. Requests are sent directly to OpenRouter.
      </p>

      {hasApiKey && !modelError ? (
        <div className="inline-state success">
          <CheckCircle2 size={15} />
          Video workspace connected
        </div>
      ) : null}

      {modelError ? <div className="inline-state error">{modelError}</div> : null}
    </section>
  )
}

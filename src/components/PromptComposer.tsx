import { Sparkles, WandSparkles } from 'lucide-react'

interface PromptComposerProps {
  prompt: string
  improvedPrompt: string
  improving: boolean
  canImprove: boolean
  onPromptChange: (prompt: string) => void
  onUseImproved: () => void
  onImprovePrompt: () => void
}

export const PromptComposer = ({
  prompt,
  improvedPrompt,
  improving,
  canImprove,
  onPromptChange,
  onUseImproved,
  onImprovePrompt,
}: PromptComposerProps) => (
  <section className="composer panel" aria-label="Prompt composer">
    <div className="panel-heading">
      <div>
        <span className="eyebrow">Prompt</span>
        <h2>Direct the shot</h2>
      </div>
      <button
        className="ghost-button"
        type="button"
        disabled={!canImprove || improving}
        onClick={onImprovePrompt}
      >
        <WandSparkles size={16} />
        {improving ? 'Improving' : 'Improve'}
      </button>
    </div>

    <textarea
      className="prompt-input"
      value={prompt}
      placeholder="A cinematic product reveal of a matte black device floating in a neon-lit lab, slow dolly-in, atmospheric haze, crisp reflections..."
      onChange={(event) => onPromptChange(event.target.value)}
    />

    {improvedPrompt ? (
      <div className="improved-prompt">
        <div className="improved-header">
          <span>
            <Sparkles size={15} />
            Refined prompt
          </span>
          <button className="text-button" type="button" onClick={onUseImproved}>
            Use this
          </button>
        </div>
        <p>{improvedPrompt}</p>
      </div>
    ) : null}
  </section>
)

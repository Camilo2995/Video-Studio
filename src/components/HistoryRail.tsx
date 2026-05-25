import { History, Trash2 } from 'lucide-react'
import type { GenerationHistoryItem } from '../types/openrouter'

interface HistoryRailProps {
  history: GenerationHistoryItem[]
  onOpenItem: (item: GenerationHistoryItem) => void
  onClearHistory: () => void
}

export const HistoryRail = ({
  history,
  onOpenItem,
  onClearHistory,
}: HistoryRailProps) => (
  <section className="panel history-panel" aria-label="Generation history">
    <div className="panel-heading">
      <div>
        <span className="eyebrow">Archive</span>
        <h2>History</h2>
      </div>
      <button
        className="icon-button danger"
        type="button"
        title="Clear history"
        aria-label="Clear history"
        disabled={!history.length}
        onClick={onClearHistory}
      >
        <Trash2 size={16} />
      </button>
    </div>

    <div className="history-list">
      {history.map((item) => (
        <button
          key={item.id}
          className="history-card"
          type="button"
          onClick={() => onOpenItem(item)}
        >
          <span className={`dot ${item.job.status}`} />
          <strong>{item.prompt}</strong>
          <small>
            {item.settings.model} - {new Date(item.createdAt).toLocaleString()}
          </small>
        </button>
      ))}

      {!history.length ? (
        <div className="empty-mini history-empty">
          <History size={18} />
          Finished and active jobs will land here.
        </div>
      ) : null}
    </div>
  </section>
)

import { Rocket, Sparkles } from 'lucide-react'
import type { ReactNode } from 'react'

interface WorkspaceShellProps {
  sidebar: ReactNode
  main: ReactNode
  controls: ReactNode
  navActions?: ReactNode
  canGenerate: boolean
  isSubmitting: boolean
  onGenerate: () => void
}

export const WorkspaceShell = ({
  sidebar,
  main,
  controls,
  navActions,
  canGenerate,
  isSubmitting,
  onGenerate,
}: WorkspaceShellProps) => (
  <div className="app-shell">
    <header className="topbar">
      <div className="brand-block">
        <div className="brand-mark">
          <Sparkles size={18} />
        </div>
        <div>
          <span className="eyebrow">Zeothium Labs</span>
          <h1>AI Video Workspace</h1>
        </div>
      </div>
      <div className="topbar-actions">
        {navActions}
        <button
          className="primary-action"
          type="button"
          disabled={!canGenerate || isSubmitting}
          onClick={onGenerate}
        >
          <Rocket size={17} />
          {isSubmitting ? 'Launching' : 'Generate'}
        </button>
      </div>
    </header>

    <div className="workspace-grid">
      <aside className="sidebar-stack">{sidebar}</aside>
      <main className="main-stack">{main}</main>
      <aside className="control-stack">{controls}</aside>
    </div>
  </div>
)

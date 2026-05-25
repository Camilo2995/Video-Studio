import { AlertTriangle, CheckCircle2, Clock3, Loader2, RadioTower } from 'lucide-react'
import type { VideoJob } from '../types/openrouter'

interface JobStatusProps {
  job: VideoJob | null
  error: string
  isSubmitting: boolean
}

const isComplete = (status: string) => status === 'completed' || status === 'succeeded'
const isFailed = (status: string) =>
  status === 'failed' || status === 'cancelled' || status === 'error'

export const JobStatus = ({ job, error, isSubmitting }: JobStatusProps) => {
  const status = job?.status ?? (isSubmitting ? 'pending' : 'idle')
  const complete = job ? isComplete(job.status) : false
  const failed = job ? isFailed(job.status) : false

  return (
    <section className="panel job-panel" aria-label="Job status">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">Status</span>
          <h2>Generation</h2>
        </div>
        {complete ? <CheckCircle2 size={18} className="ok" /> : null}
        {failed || error ? <AlertTriangle size={18} className="bad" /> : null}
        {!complete && !failed && (job || isSubmitting) ? (
          <Loader2 size={18} className="spin" />
        ) : null}
        {!job && !isSubmitting && !error ? <Clock3 size={18} className="muted-icon" /> : null}
      </div>

      <div className={`job-state ${complete ? 'done' : ''} ${failed || error ? 'bad' : ''}`}>
        <RadioTower size={16} />
        <span>{status}</span>
      </div>

      {job ? (
        <dl className="job-meta">
          <div>
            <dt>Job</dt>
            <dd>{job.id}</dd>
          </div>
          <div>
            <dt>Created</dt>
            <dd>{new Date(job.createdAt).toLocaleTimeString()}</dd>
          </div>
          {job.usage ? (
            <div>
              <dt>Usage</dt>
              <dd>{JSON.stringify(job.usage)}</dd>
            </div>
          ) : null}
        </dl>
      ) : (
        <p className="microcopy">No active render. Compose a prompt and generate.</p>
      )}

      {error || job?.error ? <div className="inline-state error">{error || job?.error}</div> : null}
    </section>
  )
}

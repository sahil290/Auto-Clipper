'use client';
import { useState } from 'react';
import Link from 'next/link';

const STATUS = {
  pending:          { label: 'Queued',          color: 'var(--muted)',   bg: 'rgba(100,100,100,0.1)',  dot: '#888'       },
  downloading:      { label: 'Downloading',     color: '#60a5fa',        bg: 'rgba(96,165,250,0.1)',   dot: '#60a5fa'    },
  extracting_audio: { label: 'Extracting',      color: '#60a5fa',        bg: 'rgba(96,165,250,0.1)',   dot: '#60a5fa'    },
  transcribing:     { label: 'Transcribing',    color: '#c084fc',        bg: 'rgba(192,132,252,0.1)',  dot: '#c084fc'    },
  analyzing:        { label: 'Analyzing',       color: '#c084fc',        bg: 'rgba(192,132,252,0.1)',  dot: '#c084fc'    },
  clipping:         { label: 'Clipping',        color: 'var(--amber)',   bg: 'rgba(245,158,11,0.1)',   dot: '#f59e0b'    },
  adding_music:     { label: 'Adding Music',    color: 'var(--amber)',   bg: 'rgba(245,158,11,0.1)',   dot: '#f59e0b'    },
  done:             { label: 'Done',            color: '#4ade80',        bg: 'rgba(74,222,128,0.1)',   dot: '#4ade80'    },
  failed:           { label: 'Failed',          color: '#f87171',        bg: 'rgba(248,113,113,0.1)',  dot: '#f87171'    },
};

export function JobCard({ job, onRefresh, onDelete }) {
  const [confirmDelete, setConfirm] = useState(false);
  const [deleting, setDeleting]     = useState(false);

  const st       = STATUS[job.status] ?? STATUS.pending;
  const isActive = !['done','failed'].includes(job.status);
  const dur      = job.duration_seconds
    ? `${Math.floor(job.duration_seconds/60)}m ${job.duration_seconds%60}s` : null;

  async function handleDelete(e) {
    e.preventDefault(); e.stopPropagation();
    if (!confirmDelete) { setConfirm(true); return; }
    setDeleting(true);
    try {
      const res = await fetch(`/api/jobs/${job.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
      });
      if (res.ok) onDelete?.(job.id);
    } catch (err) { console.error(err); }
    finally { setDeleting(false); setConfirm(false); }
  }

  return (
    <div className="card rounded-2xl overflow-hidden group"
      onMouseLeave={() => setConfirm(false)}>
      <div className="flex items-center gap-4 px-5 py-4">

        {/* Icon / thumbnail */}
        <div className="w-12 h-12 rounded-xl flex-shrink-0 flex items-center justify-center text-xl"
          style={{ background: 'var(--surface2)', border: '1px solid var(--border2)' }}>
          {job.source_type === 'youtube' ? '▶' : '🎬'}
        </div>

        {/* Info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <p className="font-semibold text-sm truncate" style={{ fontFamily: 'Syne, sans-serif' }}>
              {job.title ?? job.source_url ?? 'Uploaded Video'}
            </p>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            {/* Status badge */}
            <span className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg"
              style={{ background: st.bg, color: st.color, fontFamily: 'Syne, sans-serif', fontWeight: 600 }}>
              <span className="w-1.5 h-1.5 rounded-full inline-block flex-shrink-0"
                style={{ background: st.dot, animation: isActive ? 'status-pulse 1.5s ease-in-out infinite' : 'none' }} />
              {st.label}
            </span>
            {dur && <span className="text-xs" style={{ color: 'var(--muted)' }}>{dur}</span>}
            {job.clip_count > 0 && (
              <span className="text-xs" style={{ color: 'var(--muted)' }}>
                {job.clip_count} clip{job.clip_count !== 1 ? 's' : ''}
              </span>
            )}
            {job.created_at && (
              <span className="text-xs hidden md:block" style={{ color: 'var(--muted2)' }}>
                {new Date(job.created_at).toLocaleDateString()}
              </span>
            )}
          </div>

          {/* Progress bar */}
          {isActive && job.progress > 0 && (
            <div className="mt-2.5 rounded-full overflow-hidden h-1"
              style={{ background: 'var(--border)' }}>
              <div className="h-full rounded-full transition-all duration-700"
                style={{
                  width: `${job.progress}%`,
                  background: 'linear-gradient(90deg, #f59e0b, #ea580c)',
                }} />
            </div>
          )}

          {isActive && (
            <p className="text-xs mt-1.5" style={{ color: 'var(--muted2)' }}>
              📧 You'll get an email when clips are ready
            </p>
          )}
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
          {job.status === 'done' && (
            <Link href={`/clips/${job.id}`}
              className="text-xs px-3 py-2 rounded-xl transition-all"
              style={{ background: 'rgba(245,158,11,0.1)', color: 'var(--amber)', border: '1px solid rgba(245,158,11,0.2)', fontFamily: 'Syne, sans-serif', fontWeight: 700 }}
              onClick={e => e.stopPropagation()}>
              View Clips →
            </Link>
          )}
          {job.status === 'failed' && (
            <span className="text-xs max-w-32 truncate" style={{ color: '#f87171' }} title={job.error_message}>
              {job.error_message ?? 'Failed'}
            </span>
          )}
          <button onClick={handleDelete} disabled={deleting}
            className="text-xs px-3 py-2 rounded-xl transition-all"
            style={{
              background: confirmDelete ? 'rgba(248,113,113,0.15)' : 'var(--surface2)',
              color: confirmDelete ? '#f87171' : 'var(--muted)',
              border: `1px solid ${confirmDelete ? 'rgba(248,113,113,0.3)' : 'var(--border2)'}`,
            }}>
            {deleting ? '...' : confirmDelete ? 'Confirm?' : '✕'}
          </button>
        </div>
      </div>
    </div>
  );
}
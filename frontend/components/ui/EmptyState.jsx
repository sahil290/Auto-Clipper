'use client';
export function EmptyState({ onAction }) {
  return (
    <div className="flex flex-col items-center justify-center py-24 fade-up">
      <div className="relative mb-6">
        <div className="w-20 h-20 rounded-2xl flex items-center justify-center text-4xl"
          style={{ background: 'var(--surface)', border: '1px solid var(--border2)' }}>
          🎬
        </div>
        <div className="absolute -top-2 -right-2 w-6 h-6 rounded-full flex items-center justify-center text-black text-xs font-black btn-amber">
          <span>+</span>
        </div>
      </div>
      <h3 className="text-xl font-black mb-2" style={{ fontFamily: 'Syne, sans-serif' }}>
        No clips yet
      </h3>
      <p className="text-sm text-center mb-8 max-w-xs" style={{ color: 'var(--muted)' }}>
        Paste a YouTube link or upload a video to generate your first viral clips.
      </p>
      <button onClick={onAction} className="btn-amber px-6 py-3 rounded-xl text-sm">
        <span>Create Your First Clip →</span>
      </button>
    </div>
  );
}
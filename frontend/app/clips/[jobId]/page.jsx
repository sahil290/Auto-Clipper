'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ContentModal } from '../../../components/clips/contentModal';

export default function ClipsPage() {
  const { jobId } = useParams();
  const router    = useRouter();
  const [job, setJob]               = useState(null);
  const [clips, setClips]           = useState([]);
  const [loading, setLoading]       = useState(true);
  const [error, setError]           = useState(null);
  const [playing, setPlaying]       = useState(null);
  const [contentClip, setContentClip] = useState(null); // clip for ContentModal

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) { router.push('/'); return; }
    fetchJob(token);
  }, [jobId]);

  async function fetchJob(token) {
    try {
      const res = await fetch(`/api/jobs/${jobId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) { router.push('/'); return; }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? `Server error (${res.status})`);
      setJob(data);
      setClips(data.clips ?? []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function toggleFavorite(clipId, current) {
    const token = localStorage.getItem('token');
    await fetch(`/api/clips/${clipId}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_favorite: !current }),
    });
    setClips(clips.map(c => c.id === clipId ? { ...c, is_favorite: !current } : c));
  }

  function updateClip(clipId, updates) {
    setClips(clips.map(c => c.id === clipId ? { ...c, ...updates } : c));
  }

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--bg)' }}>
      <div className="text-center space-y-3">
        <div className="w-8 h-8 rounded-full animate-spin mx-auto" style={{ border: '2px solid var(--border2)', borderTopColor: 'var(--amber)' }} />
        <p className="text-sm" style={{ color: 'var(--muted)' }}>Loading clips...</p>
      </div>
    </div>
  );

  if (error) return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--bg)' }}>
      <div className="text-center max-w-sm px-6">
        <div className="text-5xl mb-4">⚠️</div>
        <p className="font-black text-lg mb-2" style={{ fontFamily: 'Syne, sans-serif' }}>Something went wrong</p>
        <p className="text-sm mb-6 px-4 py-3 rounded-xl" style={{ color: '#f87171', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.2)' }}>
          {error}
        </p>
        <div className="flex gap-3 justify-center">
          <button onClick={() => { setError(null); setLoading(true); fetchJob(localStorage.getItem('token')); }}
            className="btn-amber px-5 py-2.5 rounded-xl text-sm"><span>↺ Retry</span></button>
          <Link href="/dashboard" className="btn-ghost px-5 py-2.5 rounded-xl text-sm">← Dashboard</Link>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg)' }}>
      <div className="orb orb-1" style={{ opacity: 0.4 }} />
      {/* Header */}
      <div className="sticky top-0 z-40 backdrop-blur-xl" style={{ borderBottom: '1px solid var(--border)', background: 'rgba(8,8,8,0.85)' }}>
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center gap-4">
          <Link href="/dashboard" className="transition-colors text-sm font-semibold"
            style={{ color: 'var(--muted)', fontFamily: 'Syne, sans-serif' }}
            onMouseEnter={e => e.target.style.color='var(--amber)'}
            onMouseLeave={e => e.target.style.color='var(--muted)'}>
            ← Dashboard
          </Link>
          <div className="h-4 w-px" style={{ background: 'var(--border2)' }} />
          <div className="flex-1 min-w-0">
            <h1 className="font-black truncate" style={{ fontFamily: 'Syne, sans-serif' }}>{job?.title ?? 'Clips'}</h1>
            <p className="text-xs mt-0.5" style={{ color: 'var(--muted)' }}>
              {clips.length} clip{clips.length !== 1 ? 's' : ''} generated
              {job?.duration_seconds && ` · ${Math.floor(job.duration_seconds/60)}m ${job.duration_seconds%60}s source`}
            </p>
          </div>
          {job?.source_url && (
            <a href={job.source_url} target="_blank" rel="noopener noreferrer"
              className="btn-ghost text-xs px-3 py-1.5 rounded-xl">
              Source ↗
            </a>
          )}
        </div>
      </div>

      {/* Clips grid */}
      <div className="max-w-7xl mx-auto px-6 py-8">
        {clips.length === 0 ? (
          <div className="text-center py-20 fade-up">
            <div className="text-5xl mb-4">🎬</div>
            <p style={{ color: 'var(--muted)' }}>No clips found for this job.</p>
            <Link href="/dashboard" className="btn-ghost text-sm px-4 py-2 rounded-xl mt-4 inline-block">← Go back</Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {clips.map((clip, i) => (
              <ClipCard
                key={clip.id}
                clip={clip}
                index={i}
                isPlaying={playing === clip.id}
                onPlay={() => setPlaying(playing === clip.id ? null : clip.id)}
                onToggleFavorite={() => toggleFavorite(clip.id, clip.is_favorite)}
                onClipUpdated={(updates) => updateClip(clip.id, updates)}
                onGenerateContent={() => setContentClip(clip)}
              />
            ))}
          </div>
        )}
      </div>

      {contentClip && (
        <ContentModal clip={contentClip} onClose={() => setContentClip(null)} />
      )}
    </div>
  );
}
function pathToUrl(absPath) {
  if (!absPath) return null;
  if (absPath.startsWith('http')) return absPath; // already a URL (R2)
  const p = absPath.replace(/\\/g, '/');
  const idx = p.indexOf('outputs/');
  if (idx !== -1) return '/' + p.slice(idx);
  return null;
}

function getVideoUrl(clip) {
  if (clip.r2_video_url) return clip.r2_video_url;
  return pathToUrl(clip.clip_vertical_path) ?? pathToUrl(clip.clip_path);
}

function getThumbUrl(clip) {
  if (clip.r2_thumb_url) return clip.r2_thumb_url;
  return pathToUrl(clip.thumbnail_path);
}

async function downloadBlob(url, filename) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(blobUrl);
  } catch (err) {
    alert('Download failed: ' + err.message);
  }
}

function DownloadButton({ url, filename }) {
  const [downloading, setDownloading] = useState(false);
  async function handleClick() {
    setDownloading(true);
    await downloadBlob(url, filename);
    setDownloading(false);
  }
  return (
    <button onClick={handleClick} disabled={downloading}
      className="flex-1 text-center text-xs py-2 rounded-xl transition-all font-bold disabled:opacity-40"
      style={{ background: downloading ? 'var(--surface2)' : 'linear-gradient(135deg,#f59e0b,#ea580c)', color: downloading ? 'var(--muted)' : '#000', fontFamily: 'Syne, sans-serif' }}>
      {downloading ? '...' : '↓ Save'}
    </button>
  );
}

// ── Caption Style Button ──────────────────────────────────
const STYLES = [
  { id: 'karaoke', label: '🎤 Karaoke', desc: 'Words highlight yellow as spoken' },
  { id: 'classic', label: '📝 Classic', desc: 'Plain white bold text' },
];

function CaptionStyleButton({ clip, onClipUpdated }) {
  const [open, setOpen]         = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError]       = useState(null);
  const [applied, setApplied]   = useState(null);
  const [progress, setProgress] = useState('');

  async function applyStyle(styleId) {
    setApplying(true);
    setError(null);
    setOpen(false);
    setProgress('Starting...');

    try {
      const token = localStorage.getItem('token');

      // Kick off async encoding
      const res = await fetch(`/api/captions/${clip.id}/apply`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ style: styleId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to start');

      // Poll for completion
      setProgress('Encoding...');
      let attempts = 0;
      const maxAttempts = 120; // 4 min max (2s intervals)

      await new Promise((resolve, reject) => {
        const interval = setInterval(async () => {
          attempts++;
          if (attempts > maxAttempts) {
            clearInterval(interval);
            reject(new Error('Timed out after 4 minutes'));
            return;
          }
          try {
            const poll = await fetch(`/api/captions/${clip.id}/status`, {
              headers: { Authorization: `Bearer ${token}` },
            });
            const pollData = await poll.json();

            if (pollData.status === 'done') {
              clearInterval(interval);
              setApplied(styleId);
              onClipUpdated({
                clip_vertical_path: pollData.clip_vertical_path,
                thumbnail_path:     pollData.thumbnail_path,
              });
              resolve();
            } else if (pollData.status === 'failed') {
              clearInterval(interval);
              reject(new Error(pollData.error || 'Encoding failed'));
            } else {
              // still processing — update progress estimate
              const elapsed = Math.round(attempts * 2);
              setProgress(`Encoding... ${elapsed}s`);
            }
          } catch (e) { /* ignore poll errors */ }
        }, 2000);
      });

    } catch (err) {
      setError(err.message);
    } finally {
      setApplying(false);
      setProgress('');
    }
  }

  return (
    <div className="relative">
      <button
        onClick={() => !applying && setOpen(!open)}
        disabled={false}
        title="Change caption style"
        className={`px-2.5 py-1.5 rounded-lg text-xs transition-colors border ${
          applied
            ? 'bg-green-600/20 text-green-400 border-green-700'
            : applying
            ? 'bg-zinc-800 text-zinc-400 border-zinc-700 cursor-wait'
            : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700 border-zinc-700'
        }`}
      >
        {applying ? `⏳ ${progress}` : applied ? '✓ Styled' : '✨ Style'}
      </button>

      {/* Dropdown */}
      {open && !applying && (
        <div className="absolute bottom-full mb-2 right-0 w-52 bg-zinc-900 border border-zinc-700 rounded-xl shadow-2xl z-20 overflow-hidden">
          <div className="px-3 py-2 border-b border-zinc-800">
            <p className="text-xs text-zinc-400 font-medium">Caption Style</p>
          </div>
          {STYLES.map(s => (
            <button key={s.id} onClick={() => applyStyle(s.id)}
              className="w-full text-left px-3 py-2.5 hover:bg-zinc-800 transition-colors">
              <p className="text-sm text-white">{s.label}</p>
              <p className="text-xs text-zinc-500 mt-0.5">{s.desc}</p>
            </button>
          ))}
        </div>
      )}

      {error && (
        <p className="absolute bottom-full mb-1 right-0 text-xs text-red-400 bg-zinc-900 border border-red-800 rounded px-2 py-1 w-48 z-30">
          {error}
        </p>
      )}
    </div>
  );
}

function ClipCard({ clip, index, isPlaying, onPlay, onToggleFavorite, onClipUpdated, onGenerateContent }) {
  const videoUrl = getVideoUrl(clip);
  const thumbUrl = getThumbUrl(clip);

  const duration = clip.duration_seconds
    ? `${Math.round(clip.duration_seconds)}s`
    : clip.end_seconds && clip.start_seconds
      ? `${Math.round(clip.end_seconds - clip.start_seconds)}s`
      : null;

  const scoreColor =
    clip.viral_score >= 75 ? 'bg-green-600' :
    clip.viral_score >= 50 ? 'bg-yellow-600' : 'bg-zinc-600';

  return (
    <div className="rounded-2xl overflow-hidden group transition-all hover:scale-[1.02] hover:shadow-2xl"
      style={{ background: 'var(--surface)', border: '1px solid var(--border)', animationDelay: `${index*0.05}s` }}
      onMouseEnter={e => e.currentTarget.style.borderColor='var(--border2)'}
      onMouseLeave={e => e.currentTarget.style.borderColor='var(--border)'}>
      {/* Video / Thumbnail */}
      <div className="aspect-[9/16] relative" style={{ background: 'var(--surface2)' }}>
        {isPlaying && videoUrl ? (
          <video src={videoUrl} autoPlay controls className="w-full h-full object-cover" onEnded={onPlay} />
        ) : (
          <>
            {thumbUrl ? (
              <img src={thumbUrl} alt={`Clip ${index + 1}`} className="w-full h-full object-cover"
                onError={e => { e.target.style.display = 'none'; }} />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-4xl" style={{ color: 'var(--muted2)' }}>🎬</div>
            )}
            <button onClick={onPlay}
              className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity">
              <div className="w-12 h-12 rounded-full flex items-center justify-center backdrop-blur"
                style={{ background: 'rgba(245,158,11,0.3)', border: '2px solid var(--amber)' }}>
                <span className="text-xl ml-0.5" style={{ color: 'var(--amber)' }}>▶</span>
              </div>
            </button>
          </>
        )}
        {/* Badges */}
        <div className="absolute top-2 left-2 right-2 flex justify-between pointer-events-none">
          {clip.viral_score != null && (
            <span className="text-xs px-1.5 py-0.5 rounded-lg font-black"
              style={{ fontFamily: 'Syne, sans-serif', background: clip.viral_score>=75?'rgba(34,197,94,0.3)':clip.viral_score>=50?'rgba(245,158,11,0.3)':'rgba(100,100,100,0.3)', color: clip.viral_score>=75?'#4ade80':clip.viral_score>=50?'var(--amber)':'var(--muted)' }}>
              {Math.round(clip.viral_score)}
            </span>
          )}
          {duration && (
            <span className="text-xs px-1.5 py-0.5 rounded-lg ml-auto" style={{ background: 'rgba(0,0,0,0.6)', color: 'var(--text)' }}>
              {duration}
            </span>
          )}
        </div>
      </div>

      {/* Info */}
      <div className="p-3">
        <p className="text-xs line-clamp-2 leading-relaxed min-h-[2.5rem]" style={{ color: 'var(--muted)' }}>
          {clip.highlight_reason ?? clip.transcript_excerpt ?? `Clip ${index + 1}`}
        </p>

        {clip.score_breakdown && (
          <div className="mt-2 flex gap-1 flex-wrap">
            {Object.entries(typeof clip.score_breakdown === 'string' ? JSON.parse(clip.score_breakdown) : clip.score_breakdown)
              .slice(0, 3).map(([k, v]) => (
                <span key={k} className="text-[10px] px-1.5 py-0.5 rounded-md"
                  style={{ background: 'var(--surface2)', color: 'var(--muted2)', border: '1px solid var(--border)' }}>
                  {k}: {Math.round(v)}
                </span>
              ))}
          </div>
        )}

        {/* Actions */}
        <div className="mt-3 space-y-2">
          {/* ✨ Content Generator */}
          <button onClick={onGenerateContent}
            className="w-full text-xs py-2 rounded-xl font-bold transition-all flex items-center justify-center gap-1.5"
            style={{ background: 'rgba(245,158,11,0.1)', color: 'var(--amber)', border: '1px solid rgba(245,158,11,0.2)', fontFamily: 'Syne, sans-serif' }}
            onMouseEnter={e => e.currentTarget.style.background='rgba(245,158,11,0.2)'}
            onMouseLeave={e => e.currentTarget.style.background='rgba(245,158,11,0.1)'}>
            ✨ Generate Content
          </button>
          <div className="flex gap-2">
            {videoUrl
              ? <DownloadButton url={videoUrl} filename={`clip-${index + 1}.mp4`} />
              : <span className="flex-1 text-center text-xs py-2 rounded-xl" style={{ background: 'var(--surface2)', color: 'var(--muted2)' }}>No file</span>
            }
            <button onClick={onToggleFavorite}
              className="px-2.5 py-2 rounded-xl text-sm transition-all"
              style={{ background: clip.is_favorite ? 'rgba(245,158,11,0.15)' : 'var(--surface2)', color: clip.is_favorite ? 'var(--amber)' : 'var(--muted)', border: `1px solid ${clip.is_favorite ? 'rgba(245,158,11,0.3)' : 'var(--border2)'}` }}>
              {clip.is_favorite ? '★' : '☆'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Instagram Post Button ─────────────────────────────────
function InstagramPostButton({ clip }) {
  const [open, setOpen]                     = useState(false);
  const [caption, setCaption]               = useState('');
  const [loadingCaption, setLoadingCaption] = useState(false);
  const [scheduling, setScheduling]         = useState(false);
  const [scheduleDate, setScheduleDate]     = useState('');
  const [scheduleTime, setScheduleTime]     = useState('');
  const [posting, setPosting]               = useState(false);
  const [status, setStatus]                 = useState(clip.ig_status ?? null);
  const [permalink, setPermalink]           = useState(clip.ig_permalink ?? null);
  const [error, setError]                   = useState(null);

  async function loadCaption() {
    setLoadingCaption(true);
    try {
      const token = localStorage.getItem('token');
      const res   = await fetch(`/api/instagram/caption/${clip.id}`, {
        method:  'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setCaption(data.caption);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingCaption(false);
    }
  }

  async function handlePost(isScheduled) {
    setPosting(true);
    setError(null);
    try {
      const token = localStorage.getItem('token');
      let scheduledAt = null;
      if (isScheduled) {
        if (!scheduleDate || !scheduleTime) { setError('Please select date and time'); setPosting(false); return; }
        scheduledAt = new Date(`${scheduleDate}T${scheduleTime}`).toISOString();
      }
      const res = await fetch(`/api/instagram/post/${clip.id}`, {
        method:  'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body:    JSON.stringify({ caption, scheduledAt }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setStatus(data.status);
      if (data.status === 'scheduled') { setOpen(false); return; }
      // Poll for immediate post completion
      const interval = setInterval(async () => {
        const poll     = await fetch(`/api/instagram/post-status/${clip.id}`, { headers: { Authorization: `Bearer ${token}` } });
        const pollData = await poll.json();
        setStatus(pollData.status);
        if (pollData.status === 'posted')  { setPermalink(pollData.permalink); clearInterval(interval); setOpen(false); }
        if (pollData.status === 'failed')  { setError(pollData.error); clearInterval(interval); }
      }, 5000);
    } catch (err) {
      setError(err.message);
    } finally {
      setPosting(false);
    }
  }

  const minDT   = new Date(Date.now() + 11 * 60 * 1000);
  const minDate = minDT.toISOString().split('T')[0];
  const minTime = minDT.toTimeString().slice(0, 5);

  const btnLabel = status === 'posted' ? '✓ Posted ↗' : status === 'scheduled' ? '🕐 Scheduled' : status === 'posting' ? '⏳ Posting...' : '📸 Instagram';
  const btnColor = status === 'posted' ? 'bg-green-600/20 text-green-400 border-green-700' : status === 'scheduled' ? 'bg-blue-600/20 text-blue-400 border-blue-700' : 'bg-gradient-to-r from-purple-600/20 to-pink-600/20 text-pink-400 border-pink-700 hover:opacity-80';

  return (
    <div className="relative">
      <button onClick={() => { if (status === 'posted' && permalink) { window.open(permalink, '_blank'); return; } if (!open) loadCaption(); setOpen(!open); }}
        className={`w-full text-xs py-1.5 rounded-lg border transition-all ${btnColor}`}>
        {btnLabel}
      </button>

      {open && (
        <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 bg-zinc-900 border border-zinc-700 rounded-xl shadow-2xl z-30 p-4 w-72">
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm font-medium text-white">📸 Post to Instagram</p>
            <button onClick={() => setOpen(false)} className="text-zinc-500 hover:text-white text-lg">×</button>
          </div>

          <label className="text-xs text-zinc-400 mb-1 block">Caption & Hashtags</label>
          {loadingCaption
            ? <div className="bg-zinc-800 rounded-lg p-3 text-xs text-zinc-500 animate-pulse mb-2">Generating AI caption...</div>
            : <textarea value={caption} onChange={e => setCaption(e.target.value)} rows={5}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-violet-500 resize-none mb-1" />
          }
          <button onClick={loadCaption} className="text-[10px] text-violet-400 hover:text-violet-300 mb-3 block">↺ Regenerate</button>

          <label className="flex items-center gap-2 cursor-pointer mb-2">
            <input type="checkbox" checked={scheduling} onChange={e => setScheduling(e.target.checked)} className="accent-violet-500" />
            <span className="text-xs text-zinc-400">Schedule for later</span>
          </label>

          {scheduling && (
            <div className="flex gap-2 mb-3">
              <input type="date" min={minDate} value={scheduleDate} onChange={e => setScheduleDate(e.target.value)}
                className="flex-1 bg-zinc-800 border border-zinc-700 rounded-lg px-2 py-1.5 text-xs text-zinc-200 focus:outline-none" />
              <input type="time" value={scheduleTime} onChange={e => setScheduleTime(e.target.value)}
                className="flex-1 bg-zinc-800 border border-zinc-700 rounded-lg px-2 py-1.5 text-xs text-zinc-200 focus:outline-none" />
            </div>
          )}

          {error && <p className="text-xs text-red-400 mb-2">{error}</p>}

          <button onClick={() => handlePost(scheduling)} disabled={posting || loadingCaption || !caption}
            className="w-full bg-gradient-to-r from-purple-600 to-pink-600 hover:opacity-90 disabled:opacity-50 text-white py-2 rounded-lg text-xs font-medium transition-all">
            {posting ? '⏳ Posting...' : scheduling ? '🕐 Schedule Reel' : '📸 Post Reel Now'}
          </button>
        </div>
      )}
    </div>
  );
}

// ── Music Button ──────────────────────────────────────────
const MOODS = [
  { id: 'hype',       label: '🔥 Hype',       tracks: ['hype_1', 'hype_2'] },
  { id: 'cinematic',  label: '🎬 Cinematic',   tracks: ['cinematic_1', 'cinematic_2'] },
  { id: 'chill',      label: '😌 Chill',       tracks: ['chill_1', 'chill_2'] },
  { id: 'emotional',  label: '💫 Emotional',   tracks: ['emotional_1', 'emotional_2'] },
  { id: 'trap',       label: '🎵 Trap',        tracks: ['trap_1', 'trap_2'] },
];

const TRACK_NAMES = {
  hype_1: 'Epic Stomp', hype_2: 'Sport Motivation',
  cinematic_1: 'Powerful Trailer', cinematic_2: 'Epic Battle',
  chill_1: 'Lofi Study', chill_2: 'Chill Vibes',
  emotional_1: 'Inspiring Piano', emotional_2: 'Rise Up',
  trap_1: 'Dark Trap', trap_2: 'Hip Hop Beat',
};

function MusicButton({ clip, onClipUpdated }) {
  const [open, setOpen]       = useState(false);
  const [applying, setApplying] = useState(false);
  const [progress, setProgress] = useState('');
  const [applied, setApplied] = useState(clip.music_track_id ?? null);
  const [error, setError]     = useState(null);
  const [selectedMood, setSelectedMood] = useState(null);

  async function applyMusic(trackId) {
    setApplying(true);
    setError(null);
    setOpen(false);
    setProgress('Starting...');

    try {
      const token = localStorage.getItem('token');

      const res = await fetch(`/api/music/${clip.id}/apply`, {
        method:  'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body:    JSON.stringify({ trackId: trackId || null }), // null = auto-select
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed');

      setProgress(`Mixing "${data.trackName}"...`);

      // Poll for completion
      let attempts = 0;
      await new Promise((resolve, reject) => {
        const iv = setInterval(async () => {
          if (++attempts > 90) { clearInterval(iv); reject(new Error('Timed out')); return; }
          try {
            const poll = await fetch(`/api/music/${clip.id}/status`, {
              headers: { Authorization: `Bearer ${token}` },
            });
            const pd = await poll.json();
            if (pd.status === 'done') {
              clearInterval(iv);
              setApplied(pd.trackId);
              onClipUpdated({ clip_vertical_path: pd.clip_vertical_path, thumbnail_path: pd.thumbnail_path, music_track_id: pd.trackId });
              resolve();
            } else if (pd.status === 'failed') {
              clearInterval(iv);
              reject(new Error(pd.error || 'Music mixing failed'));
            } else {
              setProgress(`Mixing "${pd.trackName}"... ${attempts * 2}s`);
            }
          } catch {}
        }, 2000);
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setApplying(false);
      setProgress('');
    }
  }

  const btnLabel = applying ? `🎵 ${progress}` : applied ? `🎵 ${TRACK_NAMES[applied] ?? 'Music'}` : '🎵 Music';
  const btnColor = applied
    ? 'bg-emerald-600/20 text-emerald-400 border-emerald-700'
    : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700 border-zinc-700';

  return (
    <div className="relative">
      <button onClick={() => !applying && setOpen(!open)}
        className={`px-2.5 py-1.5 rounded-lg text-xs border transition-colors ${btnColor} ${applying ? 'cursor-wait' : ''}`}>
        {btnLabel}
      </button>

      {open && !applying && (
        <div className="absolute bottom-full mb-2 right-0 w-56 bg-zinc-900 border border-zinc-700 rounded-xl shadow-2xl z-20 overflow-hidden">
          <div className="px-3 py-2 border-b border-zinc-800">
            <p className="text-xs text-zinc-400 font-medium">Background Music</p>
          </div>

          {/* Auto select */}
          <button onClick={() => applyMusic(null)}
            className="w-full text-left px-3 py-2.5 hover:bg-zinc-800 transition-colors border-b border-zinc-800">
            <p className="text-sm text-white">✨ Auto-select</p>
            <p className="text-xs text-zinc-500">Best match for clip energy</p>
          </button>

          {/* Mood groups */}
          {!selectedMood ? (
            MOODS.map(mood => (
              <button key={mood.id} onClick={() => setSelectedMood(mood.id)}
                className="w-full text-left px-3 py-2 hover:bg-zinc-800 transition-colors flex items-center justify-between">
                <span className="text-sm text-white">{mood.label}</span>
                <span className="text-zinc-600 text-xs">›</span>
              </button>
            ))
          ) : (
            <>
              <button onClick={() => setSelectedMood(null)}
                className="w-full text-left px-3 py-2 hover:bg-zinc-800 text-xs text-zinc-500 border-b border-zinc-800">
                ‹ Back
              </button>
              {MOODS.find(m => m.id === selectedMood)?.tracks.map(tid => (
                <button key={tid} onClick={() => applyMusic(tid)}
                  className="w-full text-left px-3 py-2.5 hover:bg-zinc-800 transition-colors">
                  <p className="text-sm text-white">{TRACK_NAMES[tid]}</p>
                </button>
              ))}
            </>
          )}
        </div>
      )}

      {error && (
        <p className="absolute bottom-full mb-1 right-0 text-xs text-red-400 bg-zinc-900 border border-red-800 rounded px-2 py-1 w-48 z-30">
          {error}
        </p>
      )}
    </div>
  );
}
'use client';
import { useState, useRef } from 'react';

const CAPTION_STYLES = [
  { id: 'classic',  name: 'Classic',   desc: 'Clean white text' },
  { id: 'karaoke',  name: 'Karaoke',   desc: 'Word-by-word highlight' },
  { id: 'bold',     name: 'Bold',      desc: 'Big chunky text' },
  { id: 'neon',     name: 'Neon',      desc: 'Glowing neon effect' },
  { id: 'minimal',  name: 'Minimal',   desc: 'Subtle & clean' },
  { id: 'shadow',   name: 'Shadow',    desc: 'Deep drop shadow' },
  { id: 'fire',     name: 'Fire 🔥',   desc: 'Red-orange glow' },
  { id: 'boxed',    name: 'Boxed',     desc: 'Text in a box' },
];

const MUSIC_OPTIONS = [
  { id: null,        name: 'No Music',   emoji: '🔇', desc: 'Original audio only',       color: '#6b7280' },
  { id: 'auto',      name: 'Auto',       emoji: '✨', desc: 'Best match for clip energy', color: '#f59e0b' },
  { id: 'hype',      name: 'Hype',       emoji: '🔥', desc: 'Upbeat & energetic',         color: '#ea580c' },
  { id: 'cinematic', name: 'Cinematic',  emoji: '🎬', desc: 'Epic & dramatic',             color: '#3b82f6' },
  { id: 'chill',     name: 'Chill',      emoji: '😌', desc: 'Lo-fi & relaxed',             color: '#10b981' },
  { id: 'emotional', name: 'Emotional',  emoji: '💫', desc: 'Inspiring & moving',          color: '#ec4899' },
  { id: 'trap',      name: 'Trap',       emoji: '🎵', desc: 'Hip-hop & trap beats',        color: '#a855f7' },
];

function CaptionPreview({ id }) {
  const base = { fontFamily: 'DM Sans, sans-serif', lineHeight: 1.2 };
  if (id === 'karaoke')  return <p style={{ ...base, fontSize: 13 }}><span style={{ color: '#fff' }}>Going </span><span style={{ color: '#f59e0b', fontWeight: 700 }}>INSANE</span><span style={{ color: '#fff' }}> right now</span></p>;
  if (id === 'neon')     return <p style={{ ...base, fontSize: 13, fontWeight: 700, color: '#22d3ee', textShadow: '0 0 8px #22d3ee, 0 0 20px #22d3ee' }}>Going INSANE<br/>right now</p>;
  if (id === 'fire')     return <p style={{ ...base, fontSize: 13, fontWeight: 900, color: '#fb923c', textShadow: '0 0 8px #f97316, 0 0 16px #ef4444' }}>Going INSANE<br/>right now</p>;
  if (id === 'shadow')   return <p style={{ ...base, fontSize: 13, fontWeight: 600, color: '#fff', textShadow: '3px 3px 6px #000, 3px 3px 8px #000' }}>Going INSANE<br/>right now</p>;
  if (id === 'boxed')    return <p style={{ ...base, fontSize: 12, fontWeight: 600, color: '#fff', background: 'rgba(0,0,0,0.75)', padding: '4px 8px', borderRadius: 4, display: 'inline-block' }}>Going INSANE<br/>right now</p>;
  if (id === 'bold')     return <p style={{ ...base, fontSize: 17, fontWeight: 900, color: '#fff', textShadow: '2px 2px 0 #000' }}>Going<br/>INSANE</p>;
  if (id === 'minimal')  return <p style={{ ...base, fontSize: 11, fontWeight: 300, color: '#d4d4d8', letterSpacing: '0.05em' }}>Going absolutely<br/>INSANE right now</p>;
  return <p style={{ ...base, fontSize: 13, color: '#fff', filter: 'drop-shadow(1px 1px 2px #000)' }}>Going INSANE<br/>right now</p>;
}

function StyleCard({ style, selected, onClick }) {
  return (
    <button onClick={onClick} className="relative rounded-xl overflow-hidden aspect-[9/14] flex flex-col items-center justify-end pb-3 px-2 transition-all"
      style={{
        background: 'linear-gradient(180deg, #1a1a2e 0%, #0d0d0d 100%)',
        border: selected ? '2px solid var(--amber)' : '2px solid var(--border2)',
        boxShadow: selected ? '0 0 16px rgba(245,158,11,0.3)' : 'none',
        transform: selected ? 'scale(1.03)' : 'scale(1)',
      }}>
      {/* Fake scene bg */}
      <div className="absolute inset-0 flex items-center justify-center opacity-10 text-5xl select-none">🎬</div>
      <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg, transparent 50%, rgba(0,0,0,0.8) 100%)' }} />

      {/* Caption */}
      <div className="relative z-10 text-center w-full">
        <CaptionPreview id={style.id} />
      </div>

      {/* Name badge */}
      <div className="absolute top-2 inset-x-2 text-center">
        <span className="text-xs px-2 py-0.5 rounded-full" style={{
          fontFamily: 'Syne, sans-serif', fontWeight: 700,
          background: selected ? 'var(--amber)' : 'rgba(0,0,0,0.7)',
          color: selected ? '#000' : 'var(--muted)',
        }}>{style.name}</span>
      </div>

      {/* Check */}
      {selected && (
        <div className="absolute top-2 right-2 w-5 h-5 rounded-full flex items-center justify-center text-black text-xs font-black"
          style={{ background: 'var(--amber)' }}>✓</div>
      )}
    </button>
  );
}

export function NewJobModal({ onClose, onCreated }) {
  const [step, setStep]             = useState(1);
  const [tab, setTab]               = useState('youtube');
  const [url, setUrl]               = useState('');
  const [file, setFile]             = useState(null);
  const [clipCount, setClipCount]   = useState(5);
  const [captionStyle, setCaptionStyle] = useState('classic');
  const [musicMood, setMusicMood]   = useState('auto');
  const [error, setError]           = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [done, setDone]             = useState(false);
  const [dragOver, setDragOver]     = useState(false);
  const fileRef = useRef();
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : '';

  function validateStep1() {
    if (tab === 'youtube') {
      if (!url.includes('youtube.com') && !url.includes('youtu.be')) {
        setError('Please enter a valid YouTube URL'); return false;
      }
    } else {
      if (!file) { setError('Please select a video file'); return false; }
    }
    setError(''); return true;
  }

  async function handleSubmit() {
    setSubmitting(true); setError('');
    try {
      let jobBody = { clip_count: clipCount, caption_style: captionStyle, music_mood: musicMood };
      if (tab === 'youtube') {
        jobBody = { ...jobBody, source_type: 'youtube', source_url: url };
      } else {
        const formData = new FormData();
        formData.append('video', file);
        const uploadRes = await new Promise((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open('POST', '/api/uploads');
          xhr.setRequestHeader('Authorization', `Bearer ${token}`);
          xhr.upload.onprogress = e => { if (e.lengthComputable) setUploadProgress(Math.round(e.loaded / e.total * 100)); };
          xhr.onload  = () => resolve(JSON.parse(xhr.responseText));
          xhr.onerror = () => reject(new Error('Upload failed'));
          xhr.send(formData);
        });
        jobBody = { ...jobBody, source_type: 'upload', upload_id: uploadRes.id };
      }
      const res = await fetch('/api/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(jobBody),
      });
      if (!res.ok) { const d = await res.json(); throw new Error(d.error ?? 'Submission failed'); }
      setDone(true);
      onCreated();
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  }

  function resetModal() {
    setDone(false); setStep(1); setUrl(''); setFile(null);
    setError(''); setCaptionStyle('classic'); setMusicMood('auto');
    setUploadProgress(0);
  }

  const stepLabels = ['Video', 'Captions', 'Music'];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(8px)' }}>
      <div className="w-full max-w-2xl flex flex-col max-h-[92vh] rounded-2xl overflow-hidden shadow-2xl"
        style={{ background: 'var(--surface)', border: '1px solid var(--border2)' }}>

        {/* ── Header ── */}
        <div className="flex items-center justify-between px-6 py-4 shrink-0"
          style={{ borderBottom: '1px solid var(--border)' }}>
          <div className="flex items-center gap-4">
            <h2 className="text-base font-black" style={{ fontFamily: 'Syne, sans-serif' }}>New Clip Job</h2>
            {!done && (
              <div className="flex items-center gap-1">
                {stepLabels.map((label, i) => {
                  const s = i + 1;
                  const active  = s === step;
                  const done_s  = s < step;
                  return (
                    <div key={s} className="flex items-center gap-1">
                      <div className="flex items-center gap-1.5">
                        <div className="w-5 h-5 rounded-full flex items-center justify-center text-xs font-black transition-all"
                          style={{
                            fontFamily: 'Syne, sans-serif',
                            background: active ? 'var(--amber)' : done_s ? 'rgba(245,158,11,0.2)' : 'var(--surface2)',
                            color: active ? '#000' : done_s ? 'var(--amber)' : 'var(--muted)',
                            border: active ? 'none' : done_s ? '1px solid rgba(245,158,11,0.4)' : '1px solid var(--border2)',
                          }}>
                          {done_s ? '✓' : s}
                        </div>
                        <span className="text-xs hidden sm:block"
                          style={{ fontFamily: 'Syne, sans-serif', fontWeight: 600, color: active ? 'var(--text)' : 'var(--muted2)' }}>
                          {label}
                        </span>
                      </div>
                      {i < stepLabels.length - 1 && (
                        <div className="w-6 h-px mx-1" style={{ background: done_s ? 'rgba(245,158,11,0.4)' : 'var(--border2)' }} />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-xl flex items-center justify-center text-lg transition-all"
            style={{ color: 'var(--muted)', background: 'var(--surface2)' }}
            onMouseEnter={e => { e.currentTarget.style.color='var(--text)'; e.currentTarget.style.background='var(--border2)'; }}
            onMouseLeave={e => { e.currentTarget.style.color='var(--muted)'; e.currentTarget.style.background='var(--surface2)'; }}>
            ×
          </button>
        </div>

        {/* ── Body ── */}
        <div className="overflow-y-auto flex-1 p-6">

          {/* DONE */}
          {done ? (
            <div className="text-center py-8 space-y-4 fade-up">
              <div className="w-16 h-16 rounded-2xl flex items-center justify-center text-3xl mx-auto"
                style={{ background: 'rgba(74,222,128,0.15)', border: '1px solid rgba(74,222,128,0.3)' }}>
                🚀
              </div>
              <div>
                <p className="text-xl font-black" style={{ fontFamily: 'Syne, sans-serif' }}>Job submitted!</p>
                <p className="text-sm mt-1" style={{ color: 'var(--muted)' }}>
                  Processing in background — we'll email you when clips are ready.
                </p>
              </div>
              <div className="rounded-xl p-4 text-left text-sm space-y-2"
                style={{ background: 'var(--surface2)', border: '1px solid var(--border2)' }}>
                <p className="text-xs font-bold tracking-widest uppercase mb-3" style={{ color: 'var(--muted)', fontFamily: 'Syne, sans-serif' }}>Your settings</p>
                {[
                  ['🎨', 'Style', CAPTION_STYLES.find(s => s.id === captionStyle)?.name],
                  ['🎵', 'Music', MUSIC_OPTIONS.find(m => m.id === musicMood)?.name ?? 'No Music'],
                  ['✂️', 'Clips', clipCount],
                ].map(([icon, label, val]) => (
                  <div key={label} className="flex items-center justify-between">
                    <span style={{ color: 'var(--muted)' }}>{icon} {label}</span>
                    <span className="font-bold text-xs px-2 py-0.5 rounded-lg"
                      style={{ fontFamily: 'Syne, sans-serif', background: 'rgba(245,158,11,0.15)', color: 'var(--amber)' }}>{val}</span>
                  </div>
                ))}
              </div>
              <div className="flex gap-3">
                <button onClick={onClose} className="flex-1 py-2.5 rounded-xl text-sm font-bold btn-ghost">
                  Close
                </button>
                <button onClick={resetModal} className="flex-1 py-2.5 rounded-xl text-sm btn-amber">
                  <span>+ Another</span>
                </button>
              </div>
            </div>

          /* STEP 1 */
          ) : step === 1 ? (
            <div className="space-y-5 fade-up">
              <div>
                <h3 className="text-lg font-black mb-1" style={{ fontFamily: 'Syne, sans-serif' }}>Add your video</h3>
                <p className="text-sm" style={{ color: 'var(--muted)' }}>Paste a YouTube URL or upload a video file</p>
              </div>

              {/* Tab toggle */}
              <div className="flex rounded-xl p-1" style={{ background: 'var(--bg)' }}>
                {[['youtube','🔗 YouTube URL'],['upload','📁 Upload File']].map(([t, label]) => (
                  <button key={t} onClick={() => { setTab(t); setError(''); }}
                    className="flex-1 py-2.5 rounded-lg text-sm transition-all"
                    style={{
                      fontFamily: 'Syne, sans-serif', fontWeight: 600,
                      background: tab === t ? 'var(--surface2)' : 'transparent',
                      color: tab === t ? 'var(--text)' : 'var(--muted)',
                      border: tab === t ? '1px solid var(--border2)' : '1px solid transparent',
                    }}>
                    {label}
                  </button>
                ))}
              </div>

              {tab === 'youtube' ? (
                <input type="url" value={url} onChange={e => setUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=..."
                  className="input-field w-full px-4 py-3 rounded-xl text-sm" />
              ) : (
                <div
                  onClick={() => fileRef.current?.click()}
                  onDragOver={e => { e.preventDefault(); setDragOver(true); }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={e => { e.preventDefault(); setDragOver(false); const f = e.dataTransfer.files[0]; if (f) setFile(f); }}
                  className="rounded-xl p-8 text-center cursor-pointer transition-all"
                  style={{
                    border: `2px dashed ${dragOver ? 'var(--amber)' : file ? 'rgba(74,222,128,0.5)' : 'var(--border2)'}`,
                    background: dragOver ? 'rgba(245,158,11,0.05)' : 'var(--surface2)',
                  }}>
                  {file ? (
                    <div>
                      <p className="text-sm font-bold" style={{ fontFamily: 'Syne, sans-serif', color: '#4ade80' }}>✓ {file.name}</p>
                      <p className="text-xs mt-1" style={{ color: 'var(--muted)' }}>{(file.size/1024/1024).toFixed(1)} MB</p>
                    </div>
                  ) : (
                    <>
                      <p className="text-2xl mb-2">📁</p>
                      <p className="text-sm font-bold" style={{ fontFamily: 'Syne, sans-serif', color: 'var(--muted)' }}>Click or drag & drop</p>
                      <p className="text-xs mt-1" style={{ color: 'var(--muted2)' }}>MP4, MOV, MKV up to 5GB</p>
                    </>
                  )}
                  <input ref={fileRef} type="file" accept="video/*" className="hidden" onChange={e => setFile(e.target.files[0])} />
                </div>
              )}

              {/* Clip count slider */}
              <div className="rounded-xl p-4" style={{ background: 'var(--surface2)', border: '1px solid var(--border)' }}>
                <div className="flex items-center justify-between mb-3">
                  <label className="text-xs font-bold tracking-widest uppercase" style={{ fontFamily: 'Syne, sans-serif', color: 'var(--muted)' }}>
                    Number of clips
                  </label>
                  <span className="text-xl font-black px-3 py-0.5 rounded-lg"
                    style={{ fontFamily: 'Syne, sans-serif', background: 'rgba(245,158,11,0.15)', color: 'var(--amber)' }}>
                    {clipCount}
                  </span>
                </div>
                <input type="range" min={1} max={10} value={clipCount}
                  onChange={e => setClipCount(Number(e.target.value))}
                  className="w-full" style={{ accentColor: 'var(--amber)' }} />
                <div className="flex justify-between text-xs mt-1" style={{ color: 'var(--muted2)' }}>
                  <span>1 clip</span><span>5</span><span>10 clips</span>
                </div>
              </div>
            </div>

          /* STEP 2 */
          ) : step === 2 ? (
            <div className="space-y-4 fade-up">
              <div>
                <h3 className="text-lg font-black mb-1" style={{ fontFamily: 'Syne, sans-serif' }}>Caption style</h3>
                <p className="text-sm" style={{ color: 'var(--muted)' }}>Pick how subtitles will look on your clips</p>
              </div>
              <div className="grid grid-cols-4 gap-3">
                {CAPTION_STYLES.map(style => (
                  <StyleCard key={style.id} style={style} selected={captionStyle === style.id} onClick={() => setCaptionStyle(style.id)} />
                ))}
              </div>
              <p className="text-xs text-center" style={{ color: 'var(--muted2)' }}>
                Selected: <span style={{ color: 'var(--amber)', fontWeight: 700 }}>{CAPTION_STYLES.find(s => s.id === captionStyle)?.name}</span>
                {' — '}{CAPTION_STYLES.find(s => s.id === captionStyle)?.desc}
              </p>
            </div>

          /* STEP 3 */
          ) : step === 3 ? (
            <div className="space-y-4 fade-up">
              <div>
                <h3 className="text-lg font-black mb-1" style={{ fontFamily: 'Syne, sans-serif' }}>Background music</h3>
                <p className="text-sm" style={{ color: 'var(--muted)' }}>Plays softly under your original audio at 35% volume</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {MUSIC_OPTIONS.map(opt => {
                  const sel = musicMood === opt.id;
                  return (
                    <button key={String(opt.id)} onClick={() => setMusicMood(opt.id)}
                      className="rounded-xl p-4 text-left transition-all"
                      style={{
                        background: sel ? `rgba(${opt.color === 'var(--amber)' ? '245,158,11' : '100,100,100'}, 0.1)` : 'var(--surface2)',
                        border: sel ? `2px solid ${opt.color}` : `2px solid var(--border2)`,
                        boxShadow: sel ? `0 0 12px ${opt.color}30` : 'none',
                      }}>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-2xl">{opt.emoji}</span>
                        <span className="font-black text-sm" style={{ fontFamily: 'Syne, sans-serif', color: sel ? opt.color : 'var(--text)' }}>
                          {opt.name}
                        </span>
                        {sel && <span className="ml-auto text-xs font-black px-1.5 py-0.5 rounded" style={{ background: opt.color, color: '#000', fontFamily: 'Syne, sans-serif' }}>✓</span>}
                      </div>
                      <p className="text-xs" style={{ color: 'var(--muted)' }}>{opt.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* Error */}
          {error && (
            <div className="mt-4 text-sm px-4 py-3 rounded-xl"
              style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)', color: '#f87171' }}>
              {error}
            </div>
          )}
        </div>

        {/* ── Footer ── */}
        {!done && (
          <div className="px-6 py-4 shrink-0 flex gap-3" style={{ borderTop: '1px solid var(--border)' }}>
            {step > 1 && (
              <button onClick={() => { setStep(s => s - 1); setError(''); }}
                className="btn-ghost px-5 py-2.5 rounded-xl text-sm">
                ← Back
              </button>
            )}
            {step < 3 ? (
              <button onClick={() => { if (step === 1 && !validateStep1()) return; setStep(s => s + 1); setError(''); }}
                className="flex-1 btn-amber py-2.5 rounded-xl text-sm">
                <span>Next →</span>
              </button>
            ) : (
              <button onClick={handleSubmit} disabled={submitting}
                className="flex-1 btn-amber py-2.5 rounded-xl text-sm disabled:opacity-40 disabled:cursor-not-allowed">
                <span>{submitting
                  ? (uploadProgress > 0 ? `Uploading ${uploadProgress}%...` : 'Submitting...')
                  : '🚀 Generate Clips'}</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
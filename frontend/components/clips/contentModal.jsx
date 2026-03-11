'use client';
import { useState, useEffect } from 'react';

const PLATFORMS = [
  { id: 'tiktok',    label: 'TikTok',    emoji: '🎵', color: '#ff0050' },
  { id: 'instagram', label: 'Instagram', emoji: '📸', color: '#e1306c' },
  { id: 'youtube',   label: 'Shorts',    emoji: '▶',  color: '#ff0000' },
  { id: 'linkedin',  label: 'LinkedIn',  emoji: '💼', color: '#0077b5' },
];

const BEST_PLATFORM_COLORS = {
  tiktok:    '#ff0050',
  instagram: '#e1306c',
  youtube:   '#ff0000',
  linkedin:  '#0077b5',
};

function CopyButton({ text, label = 'Copy' }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { }
  }
  return (
    <button onClick={copy}
      className="text-xs px-3 py-1.5 rounded-lg font-bold transition-all shrink-0"
      style={{
        fontFamily: 'Syne, sans-serif',
        background: copied ? 'rgba(74,222,128,0.15)' : 'var(--surface2)',
        color: copied ? '#4ade80' : 'var(--muted)',
        border: `1px solid ${copied ? 'rgba(74,222,128,0.3)' : 'var(--border2)'}`,
      }}>
      {copied ? '✓ Copied!' : label}
    </button>
  );
}

function Section({ label, children, action }) {
  return (
    <div className="rounded-xl p-4" style={{ background: 'var(--surface2)', border: '1px solid var(--border)' }}>
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-bold tracking-widest uppercase" style={{ color: 'var(--muted)', fontFamily: 'Syne, sans-serif' }}>{label}</span>
        {action}
      </div>
      {children}
    </div>
  );
}

function HashtagPills({ tags }) {
  const [copiedAll, setCopiedAll] = useState(false);
  function copyAll() {
    navigator.clipboard.writeText(tags.map(t => `#${t.replace(/^#/, '')}`).join(' '));
    setCopiedAll(true);
    setTimeout(() => setCopiedAll(false), 2000);
  }
  return (
    <div>
      <div className="flex flex-wrap gap-1.5 mb-2">
        {tags.map((tag, i) => (
          <span key={i} className="text-xs px-2 py-0.5 rounded-full cursor-pointer transition-all"
            style={{ background: 'rgba(245,158,11,0.1)', color: 'var(--amber)', border: '1px solid rgba(245,158,11,0.2)', fontFamily: 'DM Sans, sans-serif' }}
            onClick={() => navigator.clipboard.writeText(`#${tag.replace(/^#/, '')}`)}
            title="Click to copy">
            #{tag.replace(/^#/, '')}
          </span>
        ))}
      </div>
      <button onClick={copyAll} className="text-xs font-bold transition-all"
        style={{ color: copiedAll ? '#4ade80' : 'var(--muted)', fontFamily: 'Syne, sans-serif' }}>
        {copiedAll ? '✓ All copied!' : '📋 Copy all hashtags'}
      </button>
    </div>
  );
}

export function ContentModal({ clip, onClose }) {
  const [content, setContent]   = useState(null);
  const [loading, setLoading]   = useState(false);
  const [platform, setPlatform] = useState('tiktok');
  const [error, setError]       = useState(null);
  const [generated, setGenerated] = useState(false);

  useEffect(() => {
    // Try to load cached content first
    loadCached();
  }, []);

  async function loadCached() {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`/api/content/${clip.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data && (data.clip_title || data.title)) {
        const normalized = normalizeContent(data);
        setContent(normalized);
        setPlatform(normalized.best_platform ?? 'tiktok');
      }
    } catch { /* no cache, that's fine */ }
  }

  async function generate() {
    setLoading(true); setError(null);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`/api/content/generate/${clip.id}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error ?? 'Generation failed');
      }
      const data = await res.json();
      const normalized = normalizeContent(data);
      setContent(normalized);
      setPlatform(normalized.best_platform ?? 'tiktok');
      setGenerated(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  // Normalize API response — backend returns {title, hooks[], tiktok, instagram, youtube}
  // Modal expects {clip_title, hook, best_platform, platforms: {tiktok, instagram, youtube}}
  function normalizeContent(data) {
    if (data.clip_title && data.platforms) return data; // already normalized
    return {
      clip_title:          data.clip_title  ?? data.title ?? 'Untitled',
      hook:                data.hook        ?? (Array.isArray(data.hooks) ? data.hooks[0] : null) ?? '',
      hooks:               data.hooks       ?? (data.hook ? [data.hook] : []),
      best_platform:       data.best_platform       ?? 'tiktok',
      best_platform_reason: data.best_platform_reason ?? null,
      posting_tip:         data.posting_tip         ?? null,
      platforms: data.platforms ?? {
        tiktok:    data.tiktok    ?? { caption: '', hashtags: [] },
        instagram: data.instagram ?? { caption: '', hashtags: [] },
        youtube:   data.youtube   ?? { title: '', description: '' },
        linkedin:  data.linkedin  ?? { caption: '', hashtags: [] },
      },
    };
  }

  const activePlatform = PLATFORMS.find(p => p.id === platform);
  const platformData   = content?.platforms?.[platform];

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      style={{ background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(8px)' }}
      onClick={e => e.target === e.currentTarget && onClose()}>

      <div className="w-full sm:max-w-2xl flex flex-col max-h-[92vh] sm:rounded-2xl overflow-hidden"
        style={{ background: 'var(--surface)', border: '1px solid var(--border2)', borderBottom: 'none', borderBottomLeftRadius: 0, borderBottomRightRadius: 0 }}
        onClick={e => e.stopPropagation()}>

        {/* Handle bar for mobile */}
        <div className="flex justify-center pt-3 pb-1 sm:hidden">
          <div className="w-10 h-1 rounded-full" style={{ background: 'var(--border2)' }} />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 shrink-0"
          style={{ borderBottom: '1px solid var(--border)' }}>
          <div>
            <h2 className="font-black text-base" style={{ fontFamily: 'Syne, sans-serif' }}>
              ✨ Content Generator
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--muted)' }}>
              AI-generated titles, captions & hashtags
            </p>
          </div>
          <button onClick={onClose}
            className="w-8 h-8 rounded-xl flex items-center justify-center text-lg transition-all"
            style={{ color: 'var(--muted)', background: 'var(--surface2)' }}
            onMouseEnter={e => { e.currentTarget.style.color='var(--text)'; }}
            onMouseLeave={e => { e.currentTarget.style.color='var(--muted)'; }}>
            ×
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto flex-1 p-6 space-y-4">

          {/* Not generated yet */}
          {!content && !loading && (
            <div className="text-center py-10">
              <div className="text-5xl mb-4">✨</div>
              <p className="font-black text-lg mb-2" style={{ fontFamily: 'Syne, sans-serif' }}>Generate content for this clip</p>
              <p className="text-sm mb-6 max-w-sm mx-auto" style={{ color: 'var(--muted)' }}>
                Claude AI will write a title, hook, captions for every platform, and hashtags — ready to copy and post.
              </p>
              <button onClick={generate} className="btn-amber px-8 py-3 rounded-xl text-sm">
                <span>🚀 Generate Now</span>
              </button>
              {error && (
                <p className="text-sm mt-4" style={{ color: '#f87171' }}>{error}</p>
              )}
            </div>
          )}

          {/* Loading */}
          {loading && (
            <div className="text-center py-10 space-y-4">
              <div className="w-10 h-10 rounded-full animate-spin mx-auto"
                style={{ border: '2px solid var(--border2)', borderTopColor: 'var(--amber)' }} />
              <div>
                <p className="font-black" style={{ fontFamily: 'Syne, sans-serif' }}>Claude is writing your content...</p>
                <p className="text-sm mt-1" style={{ color: 'var(--muted)' }}>Analysing clip and crafting platform-specific copy</p>
              </div>
              <div className="flex justify-center gap-1 mt-2">
                {['TikTok', 'Instagram', 'Shorts', 'LinkedIn'].map((p, i) => (
                  <span key={p} className="text-xs px-2 py-1 rounded-lg"
                    style={{ background: 'var(--surface2)', color: 'var(--muted)', border: '1px solid var(--border2)', animationDelay: `${i*0.2}s` }}>
                    {p}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Content ready */}
          {content && !loading && (
            <div className="space-y-4 fade-up">

              {/* Best platform banner — only show if generator returned a reason */}
              {content.best_platform_reason && (
                <div className="rounded-xl px-4 py-3 flex items-center gap-3"
                  style={{ background: `${BEST_PLATFORM_COLORS[content.best_platform]}15`, border: `1px solid ${BEST_PLATFORM_COLORS[content.best_platform]}30` }}>
                  <span className="text-xl">{PLATFORMS.find(p => p.id === content.best_platform)?.emoji}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-black" style={{ fontFamily: 'Syne, sans-serif', color: BEST_PLATFORM_COLORS[content.best_platform] }}>
                      Best for {PLATFORMS.find(p => p.id === content.best_platform)?.label}
                    </p>
                    <p className="text-xs truncate" style={{ color: 'var(--muted)' }}>{content.best_platform_reason}</p>
                  </div>
                </div>
              )}

              {/* Title */}
              <Section label="Title" action={<CopyButton text={content.clip_title} />}>
                <p className="font-black text-sm" style={{ fontFamily: 'Syne, sans-serif', color: 'var(--text)' }}>
                  {content.clip_title}
                </p>
              </Section>

              {/* Hooks */}
              <Section label="🪝 Scroll-stopping hooks">
                <div className="space-y-2">
                  {(content.hooks?.length ? content.hooks : [content.hook]).filter(Boolean).map((h, i) => (
                    <div key={i} className="flex items-start gap-2 rounded-lg px-3 py-2"
                      style={{ background: 'var(--surface2)', border: '1px solid var(--border2)' }}>
                      <span className="text-xs font-black shrink-0 mt-0.5" style={{ color: 'var(--amber)', fontFamily: 'Syne, sans-serif' }}>{i + 1}</span>
                      <p className="text-sm italic flex-1" style={{ color: 'var(--amber)' }}>"{h}"</p>
                      <CopyButton text={h} />
                    </div>
                  ))}
                </div>
              </Section>

              {/* Platform tabs */}
              <div>
                <div className="flex gap-2 mb-3 overflow-x-auto pb-1">
                  {PLATFORMS.map(p => (
                    <button key={p.id} onClick={() => setPlatform(p.id)}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold shrink-0 transition-all"
                      style={{
                        fontFamily: 'Syne, sans-serif',
                        background: platform === p.id ? `${p.color}20` : 'var(--surface2)',
                        color: platform === p.id ? p.color : 'var(--muted)',
                        border: `1px solid ${platform === p.id ? p.color + '50' : 'var(--border2)'}`,
                      }}>
                      <span>{p.emoji}</span> {p.label}
                      {content.best_platform === p.id && (
                        <span className="text-[10px] px-1 rounded" style={{ background: p.color, color: '#fff' }}>Best</span>
                      )}
                    </button>
                  ))}
                </div>

                {platformData && (
                  <div className="space-y-3 fade-up">
                    {/* Caption */}
                    <Section label={`${activePlatform?.emoji} ${activePlatform?.label} Caption`}
                      action={<CopyButton text={platformData.caption} />}>
                      <p className="text-sm leading-relaxed" style={{ color: 'var(--text)' }}>
                        {platformData.caption}
                      </p>
                    </Section>

                    {/* Hashtags */}
                    <Section label="Hashtags">
                      <HashtagPills tags={platformData.hashtags ?? []} />
                    </Section>

                    {/* Full copy */}
                    <Section label="Full post (caption + hashtags)"
                      action={<CopyButton text={`${platformData.caption}\n\n${(platformData.hashtags ?? []).map(t => `#${t.replace(/^#/,'')}`).join(' ')}`} label="Copy all" />}>
                      <p className="text-xs leading-relaxed" style={{ color: 'var(--muted)', whiteSpace: 'pre-line' }}>
                        {platformData.caption}{'\n\n'}{(platformData.hashtags ?? []).map(t => `#${t.replace(/^#/,'')}`).join(' ')}
                      </p>
                    </Section>
                  </div>
                )}
              </div>

              {/* Posting tip */}
              {content.posting_tip && (
                <div className="rounded-xl px-4 py-3 flex items-start gap-3"
                  style={{ background: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.15)' }}>
                  <span className="text-lg shrink-0">💡</span>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
                    <span className="font-bold" style={{ color: 'var(--amber)', fontFamily: 'Syne, sans-serif' }}>Posting tip: </span>
                    {content.posting_tip}
                  </p>
                </div>
              )}

              {/* Regenerate */}
              <div className="flex justify-end pt-2">
                <button onClick={generate}
                  className="text-xs font-bold px-4 py-2 rounded-xl transition-all btn-ghost">
                  ↻ Regenerate
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
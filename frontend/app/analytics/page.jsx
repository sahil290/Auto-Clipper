'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Footer } from '../page';

function useAnalytics() {
  const [data, setData]       = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState(null);
  useEffect(() => {
    fetch('/api/analytics', { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } })
      .then(r => r.json()).then(setData).catch(e => setError(e.message)).finally(() => setLoading(false));
  }, []);
  return { data, loading, error };
}

function BarChart({ data, valueKey, labelKey, height = 100 }) {
  if (!data?.length) return <p className="text-center py-6 text-sm" style={{ color: 'var(--muted)' }}>No data yet</p>;
  const max = Math.max(...data.map(d => d[valueKey]), 1);
  return (
    <div className="flex items-end gap-0.5 w-full" style={{ height }}>
      {data.map((d, i) => (
        <div key={i} className="flex-1 group relative flex flex-col justify-end">
          <div className="w-full rounded-sm transition-all group-hover:opacity-70 cursor-pointer"
            style={{ height: `${Math.max(3, (d[valueKey]/max)*(height-8))}px`, background: 'linear-gradient(180deg, #f59e0b, #ea580c)' }} />
          <div className="absolute bottom-full mb-1 left-1/2 -translate-x-1/2 text-xs px-2 py-1 rounded whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-10"
            style={{ background: 'var(--surface2)', border: '1px solid var(--border2)', color: 'var(--text)' }}>
            {d[labelKey]}: {d[valueKey]}
          </div>
        </div>
      ))}
    </div>
  );
}

function DonutChart({ data, nameKey, valueKey, colors }) {
  if (!data?.length) return <p className="text-center py-6 text-sm" style={{ color: 'var(--muted)' }}>No data yet</p>;
  const total = data.reduce((s, d) => s + d[valueKey], 0);
  if (!total) return <p className="text-center py-6 text-sm" style={{ color: 'var(--muted)' }}>No data yet</p>;
  const size = 120, cx = 60, cy = 60, r = 46, inner = 28;
  let angle = -Math.PI / 2;
  const slices = data.map((d, i) => {
    const pct = d[valueKey] / total;
    const s = angle; angle += pct * 2 * Math.PI; const e = angle;
    const lg = pct > 0.5 ? 1 : 0;
    const p = `M${cx+inner*Math.cos(s)},${cy+inner*Math.sin(s)} L${cx+r*Math.cos(s)},${cy+r*Math.sin(s)} A${r},${r},0,${lg},1,${cx+r*Math.cos(e)},${cy+r*Math.sin(e)} L${cx+inner*Math.cos(e)},${cy+inner*Math.sin(e)} A${inner},${inner},0,${lg},0,${cx+inner*Math.cos(s)},${cy+inner*Math.sin(s)} Z`;
    return { p, color: colors[i % colors.length], name: d[nameKey], value: d[valueKey], pct: Math.round(pct*100) };
  });
  return (
    <div className="flex items-center gap-4">
      <svg width={size} height={size} className="shrink-0">
        {slices.map((s, i) => <path key={i} d={s.p} fill={s.color} className="hover:opacity-75 transition-opacity cursor-pointer"><title>{s.name}: {s.value} ({s.pct}%)</title></path>)}
      </svg>
      <div className="space-y-1.5 flex-1 min-w-0">
        {slices.map((s, i) => (
          <div key={i} className="flex items-center gap-2 text-xs">
            <div className="w-2 h-2 rounded-sm shrink-0" style={{ background: s.color }} />
            <span className="truncate" style={{ color: 'var(--muted)' }}>{s.name}</span>
            <span className="ml-auto font-mono font-bold" style={{ color: 'var(--text)' }}>{s.pct}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function StatCard({ label, value, sub, icon, accent = 'var(--amber)' }) {
  return (
    <div className="card rounded-2xl p-5 fade-up">
      <div className="flex items-start justify-between mb-3">
        <span className="text-2xl">{icon}</span>
        <span className="text-2xl font-black font-mono" style={{ fontFamily: 'Syne, sans-serif', color: accent }}>{value}</span>
      </div>
      <p className="text-sm font-semibold" style={{ fontFamily: 'Syne, sans-serif', color: 'var(--text)' }}>{label}</p>
      {sub && <p className="text-xs mt-0.5" style={{ color: 'var(--muted)' }}>{sub}</p>}
    </div>
  );
}

function fmtBytes(b) {
  b = parseInt(b ?? 0);
  if (b < 1024*1024) return `${(b/1024).toFixed(0)}KB`;
  if (b < 1024**3)   return `${(b/1024/1024).toFixed(1)}MB`;
  return `${(b/1024**3).toFixed(2)}GB`;
}
function fmtDur(s) {
  s = parseInt(s ?? 0);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s/60)}m`;
  return `${Math.floor(s/3600)}h ${Math.floor((s%3600)/60)}m`;
}
function fillDays(rows, key) {
  const map = {}; rows.forEach(r => { map[r.date] = r[key]; });
  return Array.from({ length: 30 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (29 - i));
    const date = d.toISOString().split('T')[0];
    return { date: date.slice(5), [key]: map[date] ?? 0 };
  });
}
function pathToThumb(clip) {
  if (clip.r2_thumb_url) return clip.r2_thumb_url;
  if (!clip.thumbnail_path) return null;
  const p = clip.thumbnail_path.replace(/\\/g, '/');
  const idx = p.indexOf('outputs/');
  return idx !== -1 ? '/' + p.slice(idx) : null;
}

const SCORE_COLORS = ['#22c55e','#84cc16','#f59e0b','#ef4444'];
const STYLE_COLORS = ['#f59e0b','#ea580c','#06b6d4','#10b981','#8b5cf6','#ec4899','#f97316','#6366f1'];
const MUSIC_COLORS = ['#6b7280','#f59e0b','#f97316','#3b82f6','#10b981','#ec4899','#a855f7'];

export default function Analytics() {
  const { data, loading, error } = useAnalytics();

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--bg)' }}>
      <div className="text-center space-y-3">
        <div className="w-8 h-8 rounded-full animate-spin mx-auto" style={{ border: '2px solid var(--border2)', borderTopColor: 'var(--amber)' }} />
        <p className="text-sm" style={{ color: 'var(--muted)' }}>Loading analytics...</p>
      </div>
    </div>
  );
  if (error) return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--bg)' }}>
      <p style={{ color: '#f87171' }}>{error}</p>
    </div>
  );

  const { overview, clipsPerDay, jobsPerDay, scoreDistribution, styleBreakdown, musicBreakdown, topClips, recentJobs } = data;

  return (
    <div className="min-h-screen flex flex-col" style={{ background: 'var(--bg)' }}>
      <div className="orb orb-1" style={{ opacity: 0.5 }} />

      {/* Header */}
      <header className="sticky top-0 z-40 backdrop-blur-xl" style={{ borderBottom: '1px solid var(--border)', background: 'rgba(8,8,8,0.85)' }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <Link href="/" className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center text-black text-xs font-black btn-amber"><span>CZ</span></div>
              <span style={{ fontFamily: 'Syne, sans-serif', fontWeight: 800 }} className="text-base">Clipzy</span>
            </Link>
            <nav className="hidden md:flex items-center gap-1">
              {[['Dashboard','/dashboard',false],['Analytics','/analytics',true]].map(([label,href,active]) => (
                <Link key={href} href={href} className="px-3 py-1.5 rounded-lg text-sm transition-all"
                  style={{ fontFamily:'Syne, sans-serif', fontWeight:600, color: active?'var(--text)':'var(--muted)', background: active?'var(--surface2)':'transparent', border: active?'1px solid var(--border2)':'1px solid transparent' }}>
                  {label}
                </Link>
              ))}
            </nav>
          </div>
          <Link href="/dashboard" className="btn-ghost px-4 py-2 rounded-xl text-sm">← Dashboard</Link>
        </div>
      </header>

      <main className="flex-1 max-w-6xl mx-auto w-full px-6 py-10 space-y-8">
        <div className="fade-up fade-up-1">
          <h1 className="text-4xl font-black tracking-tight" style={{ fontFamily: 'Syne, sans-serif' }}>Analytics</h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--muted)' }}>Your clip performance at a glance</p>
        </div>

        {/* Overview */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatCard icon="🎬" label="Videos Processed" value={overview.total_jobs} accent="var(--amber)" />
          <StatCard icon="✂️" label="Clips Generated"  value={overview.total_clips} accent="#06b6d4" />
          <StatCard icon="⭐" label="Avg Viral Score"  value={Math.round(overview.avg_viral_score ?? 0)} sub="out of 100" accent="#fbbf24" />
          <StatCard icon="❤️" label="Favourites"       value={overview.total_favorites} accent="#f472b6" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <StatCard icon="💾" label="Storage Used"    value={fmtBytes(overview.total_bytes)} accent="#4ade80" />
          <StatCard icon="⏱️" label="Source Processed" value={fmtDur(overview.total_source_seconds)} sub="total runtime" accent="#f97316" />
          <StatCard icon="🎞️" label="Clip Content"    value={fmtDur(overview.total_clip_seconds)} sub="total clips duration" accent="#60a5fa" />
        </div>

        {/* Bar Charts */}
        <div className="grid md:grid-cols-2 gap-6">
          {[
            { title: 'Clips Generated', key: 'count', rows: clipsPerDay },
            { title: 'Videos Processed', key: 'count', rows: jobsPerDay },
          ].map(({ title, key, rows }) => (
            <div key={title} className="card rounded-2xl p-6">
              <div className="flex justify-between items-center mb-5">
                <h2 className="font-bold" style={{ fontFamily: 'Syne, sans-serif' }}>{title}</h2>
                <span className="text-xs px-2 py-1 rounded-lg" style={{ background: 'var(--surface2)', color: 'var(--muted)', border: '1px solid var(--border2)' }}>Last 30 days</span>
              </div>
              <BarChart data={fillDays(rows, key)} valueKey={key} labelKey="date" />
              <div className="flex justify-between text-xs mt-2" style={{ color: 'var(--muted2)' }}>
                <span>30 days ago</span><span>Today</span>
              </div>
            </div>
          ))}
        </div>

        {/* Donut Charts */}
        <div className="grid md:grid-cols-3 gap-6">
          {[
            { title: 'Viral Score', data: scoreDistribution, nk: 'bucket', colors: SCORE_COLORS },
            { title: 'Caption Styles', data: styleBreakdown.map(s => ({ ...s, style: s.style[0].toUpperCase()+s.style.slice(1) })), nk: 'style', colors: STYLE_COLORS },
            { title: 'Music Moods', data: musicBreakdown.map(m => ({ ...m, mood: m.mood[0].toUpperCase()+m.mood.slice(1) })), nk: 'mood', colors: MUSIC_COLORS },
          ].map(({ title, data, nk, colors }) => (
            <div key={title} className="card rounded-2xl p-6">
              <h2 className="font-bold mb-5" style={{ fontFamily: 'Syne, sans-serif' }}>{title}</h2>
              <DonutChart data={data} nameKey={nk} valueKey="count" colors={colors} />
            </div>
          ))}
        </div>

        {/* Top Clips */}
        {topClips?.length > 0 && (
          <div className="card rounded-2xl p-6">
            <h2 className="font-bold mb-5" style={{ fontFamily: 'Syne, sans-serif' }}>🏆 Top Clips by Viral Score</h2>
            <div className="grid grid-cols-3 md:grid-cols-5 gap-3">
              {topClips.map((clip, i) => (
                <Link key={clip.id} href={`/clips/${clip.job_id}`}
                  className="group relative rounded-xl overflow-hidden aspect-[9/16] transition-all hover:scale-105"
                  style={{ background: 'var(--surface2)' }}>
                  {pathToThumb(clip)
                    ? <img src={pathToThumb(clip)} className="w-full h-full object-cover" alt="" />
                    : <div className="w-full h-full flex items-center justify-center text-3xl">🎬</div>}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                  <div className="absolute top-2 left-2 text-xs font-black" style={{ color: 'var(--amber)', fontFamily: 'Syne, sans-serif' }}>#{i+1}</div>
                  <div className="absolute bottom-2 left-2 right-2">
                    <span className="text-xs px-1.5 py-0.5 rounded font-bold"
                      style={{ background: clip.viral_score>=80?'rgba(34,197,94,0.3)':clip.viral_score>=60?'rgba(245,158,11,0.3)':'rgba(100,100,100,0.3)', color: clip.viral_score>=80?'#4ade80':clip.viral_score>=60?'var(--amber)':'var(--muted)', fontFamily: 'Syne, sans-serif' }}>
                      {Math.round(clip.viral_score)}
                    </span>
                    <p className="text-xs mt-1 line-clamp-2 leading-tight" style={{ color: '#d4d0cc' }}>{clip.highlight_reason}</p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* Recent Jobs */}
        {recentJobs?.length > 0 && (
          <div className="card rounded-2xl overflow-hidden">
            <div className="px-6 py-4" style={{ borderBottom: '1px solid var(--border)' }}>
              <h2 className="font-bold" style={{ fontFamily: 'Syne, sans-serif' }}>Recent Videos</h2>
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)' }}>
                  {['Title','Clips','Avg Score','Duration','Status'].map((h, i) => (
                    <th key={h} className={`py-3 text-xs font-bold tracking-widest uppercase ${i===0?'text-left px-6':'text-center px-4'} ${i===4?'text-right px-6':''}`}
                      style={{ color: 'var(--muted)', fontFamily: 'Syne, sans-serif' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {recentJobs.map(job => (
                  <tr key={job.id} className="transition-colors" style={{ borderBottom: '1px solid var(--border)' }}
                    onMouseEnter={e => e.currentTarget.style.background='var(--surface2)'}
                    onMouseLeave={e => e.currentTarget.style.background='transparent'}>
                    <td className="px-6 py-3">
                      <Link href={`/clips/${job.id}`} className="font-semibold truncate block max-w-xs transition-colors"
                        style={{ fontFamily: 'Syne, sans-serif', color: 'var(--text)' }}
                        onMouseEnter={e => e.target.style.color='var(--amber)'}
                        onMouseLeave={e => e.target.style.color='var(--text)'}>
                        {job.title ?? 'Untitled'}
                      </Link>
                      <p className="text-xs" style={{ color: 'var(--muted2)' }}>{new Date(job.created_at).toLocaleDateString()}</p>
                    </td>
                    <td className="text-center px-4 py-3" style={{ color: 'var(--muted)' }}>{job.clip_count}</td>
                    <td className="text-center px-4 py-3">
                      {job.avg_score
                        ? <span className="text-xs px-2 py-0.5 rounded-lg font-bold" style={{ fontFamily: 'Syne, sans-serif', background: job.avg_score>=80?'rgba(34,197,94,0.15)':job.avg_score>=60?'rgba(245,158,11,0.15)':'var(--surface2)', color: job.avg_score>=80?'#4ade80':job.avg_score>=60?'var(--amber)':'var(--muted)' }}>{job.avg_score}</span>
                        : <span style={{ color: 'var(--muted2)' }}>—</span>}
                    </td>
                    <td className="text-center px-4 py-3 text-xs" style={{ color: 'var(--muted)' }}>{job.duration_seconds ? fmtDur(job.duration_seconds) : '—'}</td>
                    <td className="text-right px-6 py-3">
                      <span className="text-xs px-2 py-0.5 rounded-lg font-bold" style={{ fontFamily: 'Syne, sans-serif', background: job.status==='done'?'rgba(74,222,128,0.15)':job.status==='failed'?'rgba(248,113,113,0.15)':'var(--surface2)', color: job.status==='done'?'#4ade80':job.status==='failed'?'#f87171':'var(--muted)' }}>
                        {job.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
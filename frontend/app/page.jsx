'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

export default function Home() {
  const router = useRouter();
  const [mode, setMode]       = useState('login');
  const [email, setEmail]     = useState('');
  const [password, setPassword] = useState('');
  const [error, setError]     = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit() {
    setError(''); setLoading(true);
    try {
      const res  = await fetch(`/api/auth/${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Something went wrong');
      localStorage.setItem('token', data.token);
      router.push('/dashboard');
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }

  return (
    <div className="min-h-screen flex flex-col" style={{ background: 'var(--bg)' }}>
      {/* Orbs */}
      <div className="orb orb-1" />
      <div className="orb orb-2" />
      <div className="orb orb-3" />

      {/* Nav */}
      <nav className="relative z-10 flex items-center justify-between px-8 py-5 border-b" style={{ borderColor: 'var(--border)' }}>
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center text-black text-xs font-black btn-amber">
            <span>CZ</span>
          </div>
          <span style={{ fontFamily: 'Syne, sans-serif', fontWeight: 800, letterSpacing: '-0.02em' }} className="text-lg">
            Clipzy
          </span>
        </div>
        <div className="flex items-center gap-6 text-sm" style={{ color: 'var(--muted)' }}>
          <a href="#features" className="hover:text-white transition-colors">Features</a>
          <a href="#how" className="hover:text-white transition-colors">How it works</a>
          <button onClick={() => setMode('register')} className="btn-amber px-4 py-2 rounded-lg text-xs">
            <span>Get Started</span>
          </button>
        </div>
      </nav>

      <main className="relative z-10 flex flex-col lg:flex-row flex-1">

        {/* ── Left: Hero ── */}
        <div className="flex-1 flex flex-col justify-center px-8 lg:px-20 py-16 lg:py-0">
          <div className="max-w-xl">
            <div className="fade-up fade-up-1 inline-flex items-center gap-2 text-xs px-3 py-1.5 rounded-full mb-6"
              style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.2)', color: 'var(--amber)', fontFamily: 'Syne, sans-serif', fontWeight: 600 }}>
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 status-active inline-block" />
              AI-Powered Video Clipping
            </div>

            <h1 className="fade-up fade-up-2 text-5xl lg:text-6xl font-black leading-[1.05] tracking-tight mb-6"
              style={{ fontFamily: 'Syne, sans-serif' }}>
              Turn any video into<br />
              <span style={{ background: 'linear-gradient(135deg, #f59e0b, #ea580c)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
                viral clips
              </span>
              <br />automatically.
            </h1>

            <p className="fade-up fade-up-3 text-base leading-relaxed mb-8" style={{ color: 'var(--muted)', maxWidth: '440px' }}>
              Paste a YouTube link or upload a video. Clipzy finds the best moments, adds captions, mixes music, and exports 9:16 clips ready for TikTok, Reels & Shorts.
            </p>

            <div className="fade-up fade-up-4 flex items-center gap-4">
              <button onClick={() => setMode('register')} className="btn-amber px-6 py-3 rounded-xl text-sm">
                <span>Start Clipping Free →</span>
              </button>
              <a href="#how" className="btn-ghost px-6 py-3 rounded-xl text-sm">
                See how it works
              </a>
            </div>

            {/* Stats */}
            <div className="fade-up fade-up-5 flex items-center gap-8 mt-12 pt-8" style={{ borderTop: '1px solid var(--border)' }}>
              {[['8', 'Caption Styles'], ['5', 'Music Moods'], ['100%', 'Free & Local']].map(([n, l]) => (
                <div key={l}>
                  <div className="text-2xl font-black" style={{ fontFamily: 'Syne, sans-serif', color: 'var(--amber)' }}>{n}</div>
                  <div className="text-xs mt-0.5" style={{ color: 'var(--muted)' }}>{l}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── Right: Auth Card ── */}
        <div className="lg:w-[480px] flex items-center justify-center px-8 py-16 lg:py-0">
          <div className="w-full max-w-sm">
            <div className="rounded-2xl p-8" style={{ background: 'var(--surface)', border: '1px solid var(--border2)' }}>
              {/* Tabs */}
              <div className="flex rounded-xl p-1 mb-7" style={{ background: 'var(--bg)' }}>
                {[['login','Sign In'],['register','Create Account']].map(([m, label]) => (
                  <button key={m} onClick={() => { setMode(m); setError(''); }}
                    className="flex-1 py-2.5 rounded-lg text-sm transition-all"
                    style={{
                      fontFamily: 'Syne, sans-serif', fontWeight: 600,
                      background: mode === m ? 'var(--surface2)' : 'transparent',
                      color: mode === m ? 'var(--text)' : 'var(--muted)',
                      border: mode === m ? '1px solid var(--border2)' : '1px solid transparent',
                    }}>
                    {label}
                  </button>
                ))}
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs mb-2" style={{ color: 'var(--muted)', fontFamily: 'Syne, sans-serif', fontWeight: 600, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                    Email
                  </label>
                  <input type="email" value={email} onChange={e => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="input-field w-full px-4 py-3 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs mb-2" style={{ color: 'var(--muted)', fontFamily: 'Syne, sans-serif', fontWeight: 600, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                    Password
                  </label>
                  <input type="password" value={password} onChange={e => setPassword(e.target.value)}
                    placeholder="••••••••"
                    onKeyDown={e => e.key === 'Enter' && handleSubmit()}
                    className="input-field w-full px-4 py-3 rounded-xl text-sm" />
                </div>

                {error && (
                  <div className="text-sm px-4 py-3 rounded-xl" style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.2)', color: '#f87171' }}>
                    {error}
                  </div>
                )}

                <button onClick={handleSubmit} disabled={loading || !email || !password}
                  className="btn-amber w-full py-3 rounded-xl text-sm disabled:opacity-40 disabled:cursor-not-allowed">
                  <span>{loading ? 'Please wait...' : mode === 'login' ? 'Sign In →' : 'Create Account →'}</span>
                </button>
              </div>

              <p className="text-center text-xs mt-6" style={{ color: 'var(--muted2)' }}>
                {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
                <button onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
                  className="transition-colors" style={{ color: 'var(--amber)' }}
                  onMouseEnter={e => e.target.style.color='var(--amber-glow)'}
                  onMouseLeave={e => e.target.style.color='var(--amber)'}>
                  {mode === 'login' ? 'Sign up free' : 'Sign in'}
                </button>
              </p>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}

export function Footer() {
  return (
    <footer className="relative z-10 mt-auto" style={{ borderTop: '1px solid var(--border)', background: 'var(--surface)' }}>
      <div className="max-w-6xl mx-auto px-8 py-10">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8 mb-8">
          {/* Brand */}
          <div className="col-span-2 md:col-span-1">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-7 h-7 rounded-md flex items-center justify-center text-black text-xs font-black btn-amber">
                <span>CZ</span>
              </div>
              <span style={{ fontFamily: 'Syne, sans-serif', fontWeight: 800 }} className="text-sm">Clipzy</span>
            </div>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
              AI-powered video clipping tool. Turn long-form content into viral short clips automatically.
            </p>
          </div>

          {/* Product */}
          <div>
            <h4 className="text-xs font-bold mb-3 tracking-widest uppercase" style={{ color: 'var(--muted)', fontFamily: 'Syne, sans-serif' }}>Product</h4>
            <ul className="space-y-2">
              {[['Dashboard', '/dashboard'], ['Analytics', '/analytics'], ['New Clip', '/dashboard']].map(([label, href]) => (
                <li key={label}>
                  <Link href={href} className="text-xs transition-colors" style={{ color: 'var(--muted)' }}
                    onMouseEnter={e => e.target.style.color='var(--text)'}
                    onMouseLeave={e => e.target.style.color='var(--muted)'}>
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Features */}
          <div>
            <h4 className="text-xs font-bold mb-3 tracking-widest uppercase" style={{ color: 'var(--muted)', fontFamily: 'Syne, sans-serif' }}>Features</h4>
            <ul className="space-y-2">
              {['AI Transcription', 'Auto Captions', 'Background Music', 'Viral Scoring', 'Cloud Storage'].map(f => (
                <li key={f} className="text-xs" style={{ color: 'var(--muted2)' }}>{f}</li>
              ))}
            </ul>
          </div>

          {/* Tech */}
          <div>
            <h4 className="text-xs font-bold mb-3 tracking-widest uppercase" style={{ color: 'var(--muted)', fontFamily: 'Syne, sans-serif' }}>Built With</h4>
            <ul className="space-y-2">
              {['Next.js', 'FFmpeg', 'Whisper AI', 'Cloudflare R2', 'PostgreSQL'].map(t => (
                <li key={t} className="text-xs" style={{ color: 'var(--muted2)' }}>{t}</li>
              ))}
            </ul>
          </div>
        </div>

        <div className="flex flex-col md:flex-row items-center justify-between pt-6 gap-4" style={{ borderTop: '1px solid var(--border)' }}>
          <p className="text-xs" style={{ color: 'var(--muted2)' }}>
            © {new Date().getFullYear()} Clipzy. Built for creators.
          </p>
          <div className="flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-green-400 status-active inline-block" />
            <span className="text-xs" style={{ color: 'var(--muted2)' }}>All systems operational</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
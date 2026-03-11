'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { JobCard } from '../../components/clips/JobCard';
import { NewJobModal } from '../../components/upload/NewJobModal';
import { EmptyState } from '../../components/ui/EmptyState';
import { Footer } from '../page';

export default function Dashboard() {
  const [jobs, setJobs]         = useState([]);
  const [loading, setLoading]   = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [userEmail, setUserEmail] = useState('');

  useEffect(() => {
    fetchJobs();
    // Decode email from JWT for greeting
    try {
      const token = localStorage.getItem('token');
      if (token) {
        const payload = JSON.parse(atob(token.split('.')[1]));
        setUserEmail(payload.email ?? '');
      }
    } catch {}
    const interval = setInterval(() => {
      fetchJobs();
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  async function fetchJobs() {
    try {
      const res = await fetch('/api/jobs', {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
      });
      if (res.status === 401) { window.location.href = '/'; return; }
      const data = await res.json();
      setJobs(data.jobs ?? []);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  }

  const activeJobs = jobs.filter(j => !['done','failed'].includes(j.status));
  const doneJobs   = jobs.filter(j => j.status === 'done');

  return (
    <div className="min-h-screen flex flex-col" style={{ background: 'var(--bg)' }}>
      {/* Ambient orb top-right */}
      <div className="orb orb-1" style={{ opacity: 0.6 }} />

      {/* ── Header ── */}
      <header className="sticky top-0 z-40 backdrop-blur-xl"
        style={{ borderBottom: '1px solid var(--border)', background: 'rgba(8,8,8,0.85)' }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <Link href="/" className="flex items-center gap-2.5 group">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center text-black text-xs font-black btn-amber transition-transform group-hover:scale-105">
                <span>CZ</span>
              </div>
              <span style={{ fontFamily: 'Syne, sans-serif', fontWeight: 800, letterSpacing: '-0.02em' }} className="text-base">
                Clipzy
              </span>
            </Link>
            {/* Nav links */}
            <nav className="hidden md:flex items-center gap-1">
              {[['Dashboard', '/dashboard', true], ['Analytics', '/analytics', false]].map(([label, href, active]) => (
                <Link key={href} href={href}
                  className="px-3 py-1.5 rounded-lg text-sm transition-all"
                  style={{
                    fontFamily: 'Syne, sans-serif', fontWeight: 600,
                    color: active ? 'var(--text)' : 'var(--muted)',
                    background: active ? 'var(--surface2)' : 'transparent',
                    border: active ? '1px solid var(--border2)' : '1px solid transparent',
                  }}>
                  {label}
                </Link>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            {userEmail && (
              <span className="hidden md:block text-xs" style={{ color: 'var(--muted)' }}>
                {userEmail}
              </span>
            )}
            <button onClick={() => setShowModal(true)}
              className="btn-amber px-4 py-2 rounded-xl text-sm flex items-center gap-2 pulse-glow">
              <span style={{ fontSize: '16px', lineHeight: 1 }}>+</span>
              <span>New Clip</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl mx-auto w-full px-6 py-10">

        {/* ── Page title + stats ── */}
        <div className="fade-up fade-up-1 flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div>
            <h1 className="text-4xl font-black tracking-tight" style={{ fontFamily: 'Syne, sans-serif' }}>
              Your Clips
            </h1>
            <p className="mt-1 text-sm" style={{ color: 'var(--muted)' }}>
              {jobs.length === 0 ? 'No videos yet — create your first clip' : `${jobs.length} video${jobs.length !== 1 ? 's' : ''} · ${doneJobs.length} completed`}
            </p>
          </div>

          {/* Mini stats */}
          {jobs.length > 0 && (
            <div className="flex items-center gap-4">
              {activeJobs.length > 0 && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs"
                  style={{ background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.15)', color: 'var(--amber)' }}>
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 status-active inline-block" />
                  <span style={{ fontFamily: 'Syne, sans-serif', fontWeight: 700 }}>{activeJobs.length} processing</span>
                </div>
              )}
              <Link href="/analytics" className="btn-ghost px-3 py-2 rounded-xl text-xs">
                View Analytics →
              </Link>
            </div>
          )}
        </div>

        {/* ── Job list ── */}
        {loading ? (
          <div className="space-y-3">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="h-24 rounded-2xl animate-pulse" style={{ background: 'var(--surface)', animationDelay: `${i*0.1}s` }} />
            ))}
          </div>
        ) : jobs.length === 0 ? (
          <EmptyState onAction={() => setShowModal(true)} />
        ) : (
          <div className="space-y-3">
            {jobs.map((job, i) => (
              <div key={job.id} className="fade-up" style={{ animationDelay: `${i * 0.05}s` }}>
                <JobCard job={job} onRefresh={fetchJobs} onDelete={id => setJobs(jobs.filter(j => j.id !== id))} />
              </div>
            ))}
          </div>
        )}
      </main>

      <Footer />

      {showModal && (
        <NewJobModal onClose={() => setShowModal(false)} onCreated={() => { setShowModal(false); fetchJobs(); }} />
      )}
    </div>
  );
}
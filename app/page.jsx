'use client';
import { useEffect, useRef, useState } from 'react';

const STYLES = [['auto', 'Auto'], ['discipline', 'Dark grind'], ['neon', 'Neon night'], ['clean', 'Clean minimal'], ['luxe', 'Black & gold'], ['car', '3D car']];
const LENGTHS = [12, 15, 20, 25];
const EXAMPLES = [
  'dark gym edit: "Nobody is coming to save you. Wake up. They sleep, you build. Discipline."',
  'neon night drive edit about chasing your dreams at 2am',
  'money mindset edit for young entrepreneurs',
  'clean minimal launch reel for my new app called Pranayam Pro',
  '"We never stop. We own the road. Legends."',
];
const ICON = { slam: 'SLAM', rise: 'LINE', lockup: 'END', kicker: 'LABEL', counter: 'COUNT', cine: 'TITLE', bar: 'STRIKE', bgword: 'BG' };

function beatsToSec(v, bpm) {
  if (typeof v === 'number') return v;
  let t = 0;
  for (const term of String(v || '').match(/[+-]?[^+-]+/g) || []) {
    const s = term[0] === '-' ? -1 : 1, b = term.replace(/^[+-]/, '');
    t += s * (b.endsWith('b') ? parseFloat(b) * 60 / bpm : parseFloat(b) || 0);
  }
  return t;
}

export default function Home() {
  const [prompt, setPrompt] = useState('');
  const [style, setStyle] = useState('auto');
  const [seconds, setSeconds] = useState(15);
  const [phase, setPhase] = useState('idle');
  const [plan, setPlan] = useState(null);
  const [info, setInfo] = useState(null);
  const [html, setHtml] = useState('');
  const [err, setErr] = useState('');
  const [t, setT] = useState({ t: 0, dur: 1 });
  const [playing, setPlaying] = useState(false);
  const [job, setJob] = useState(null);
  const [edit, setEdit] = useState(false);
  const [json, setJson] = useState('');
  const frame = useRef(null), box = useRef(null);
  const [scale, setScale] = useState(0.33);

  useEffect(() => {
    const ro = new ResizeObserver(() => box.current && setScale(box.current.clientWidth / 1080));
    if (box.current) ro.observe(box.current);
    const onMsg = (e) => {
      const d = e.data || {};
      if (d.cr === 'time') setT({ t: d.t, dur: d.dur });
      if (d.cr === 'ended') setPlaying(false);
    };
    window.addEventListener('message', onMsg);
    return () => { ro.disconnect(); window.removeEventListener('message', onMsg); };
  }, []);

  async function compose(p) {
    setPhase('composing');
    const r = await fetch('/api/compose', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ plan: p }) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || 'Preview failed');
    setPlan(j.plan); setJson(JSON.stringify(j.plan, null, 1)); setHtml(j.html); setPlaying(false); setT({ t: 0, dur: j.dur });
    setPhase('ready');
  }

  async function make() {
    if (!prompt.trim()) return;
    setErr(''); setJob(null); setPhase('planning');
    try {
      const r = await fetch('/api/plan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt, style, seconds }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Director failed');
      setInfo({ director: j.director, note: j.note });
      await compose(j.plan);
    } catch (e) { setErr(String(e.message || e)); setPhase('idle'); }
  }

  function play() {
    frame.current?.contentWindow?.postMessage({ cr: 'play', from: 0 }, '*');
    setPlaying(true);
  }

  async function renderMp4() {
    if (!plan) return;
    setErr(''); setJob({ state: 'sending', pct: 0 });
    try {
      const r = await fetch('/api/render', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ plan }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Render failed to start');
      setJob({ id: j.id, state: 'starting', pct: 1 });
      const t0 = Date.now();
      while (true) {
        await new Promise((res) => setTimeout(res, 3000));
        const s = await fetch(`/api/render/${j.id}`).then((x) => x.json()).catch(() => null);
        if (!s) continue;
        setJob({ id: j.id, ...s, elapsed: Math.round((Date.now() - t0) / 1000) });
        if (['done', 'error', 'gone'].includes(s.state)) break;
      }
    } catch (e) { setErr(String(e.message || e)); setJob(null); }
  }

  async function applyJson() {
    try { await compose(JSON.parse(json)); setEdit(false); } catch (e) { setErr('Plan error: ' + (e.message || e)); }
  }

  const busy = phase === 'planning' || phase === 'composing';
  const outline = (plan?.layers || []).filter((l) => ICON[l.type]).map((l) => ({ k: ICON[l.type], txt: l.text || l.title || (l.type === 'counter' ? `${l.from} → ${l.to} ${l.unit || ''}` : ''), at: beatsToSec(l.at ?? l.from, plan.bpm) })).sort((a, b) => a.at - b.at);

  return (
    <main className="wrap">
      <div className="top">
        <div className="logo">CODE<b>REEL</b></div>
        <div className="tag">Type an idea. Get a full-code edit. No AI video, no footage — every frame is code.</div>
      </div>
      <div className="grid">
        <section className="card">
          <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder={'What’s the edit? Give a topic, or your exact words in quotes.\ne.g. dark gym edit: "Nobody is coming to save you. Wake up."'} />
          <div className="ex" style={{ marginTop: 8 }}>Try: {EXAMPLES.map((x, i) => <button key={i} onClick={() => { setPrompt(x); if (i === 4) setStyle('car'); }}>{['gym', 'neon', 'money', 'launch', '3D car'][i]}</button>)}</div>
          <div className="label">Style</div>
          <div className="chips">{STYLES.map(([k, v]) => <button key={k} className={'chip' + (style === k ? ' on' : '')} onClick={() => setStyle(k)}>{v}</button>)}</div>
          <div className="label">Length</div>
          <div className="chips">{LENGTHS.map((s) => <button key={s} className={'chip' + (seconds === s ? ' on' : '')} onClick={() => setSeconds(s)}>{s}s</button>)}</div>
          <button className="go" disabled={busy || !prompt.trim()} onClick={make}>{phase === 'planning' ? 'Directing…' : phase === 'composing' ? 'Building preview…' : 'Make it'}</button>
          {err && <div className="err">{err}</div>}
          {info && plan && (
            <div className="note">
              <span className="badge">{info.director === 'ai' ? 'AI director' : info.director.startsWith('template') ? '3D template' : 'Built-in director'}</span>
              {plan.pack} · {plan.bpm} bpm · {Number(t.dur || plan.dur).toFixed(1)}s
              {info.director !== 'ai' && !info.director.startsWith('template') && <div style={{ marginTop: 6 }}>The AI director is off, so the built-in one wrote this from fixed rules. Switch on AI Gateway in Vercel to get fully custom edits for any prompt.</div>}
            </div>
          )}
          {plan && (
            <>
              <div className="outline">{outline.map((o, i) => <div className="oi" key={i}><i>{o.k}</i><b>{o.txt}</b><span>{o.at.toFixed(1)}s</span></div>)}</div>
              <div className="row">
                <button className="btn primary" disabled={!!job && !['done', 'error', 'gone'].includes(job.state)} onClick={renderMp4}>Render MP4</button>
                <button className="btn" onClick={() => setEdit(!edit)}>{edit ? 'Close plan' : 'Edit plan'}</button>
                <button className="btn" disabled={busy} onClick={make}>New take</button>
              </div>
              {edit && (
                <>
                  <textarea className="json" value={json} onChange={(e) => setJson(e.target.value)} spellCheck={false} />
                  <div className="row"><button className="btn primary" onClick={applyJson}>Apply changes</button></div>
                </>
              )}
              {job && (
                <div className="prog">
                  <div className="bar"><i style={{ width: `${job.pct || 0}%` }} /></div>
                  <div className="txt">{job.state === 'done' ? `done in ${job.secs || job.elapsed}s` : job.state === 'error' ? 'render failed' : `${job.state}… ${job.pct || 0}%${job.elapsed ? ` · ${job.elapsed}s` : ''}`}</div>
                  {job.state === 'error' && <div className="err">{job.message}{job['job.log'] ? '\n' + job['job.log'] : ''}</div>}
                  {job.state === 'gone' && <div className="err">{job.message}</div>}
                </div>
              )}
            </>
          )}
        </section>
        <section className="stage">
          <div className="phone" ref={box}>
            {job?.state === 'done' && job.url ? (
              <video src={job.url} controls autoPlay playsInline loop />
            ) : html ? (
              <>
                <iframe ref={frame} srcDoc={html} title="preview" style={{ transform: `scale(${scale})` }} />
                {!playing && <button className="play" onClick={play} aria-label="Play"><span /></button>}
              </>
            ) : (
              <div className="empty">{busy ? 'DIRECTING YOUR EDIT…' : 'YOUR EDIT SHOWS UP HERE'}</div>
            )}
          </div>
          {html && !(job?.state === 'done') && (
            <>
              <div className="scrub"><i style={{ width: `${Math.min(100, (t.t / (t.dur || 1)) * 100)}%` }} /></div>
              <div className="ctl">
                <button className="btn" onClick={play}>{playing ? 'Restart' : 'Play'}</button>
                <button className="btn" onClick={() => { frame.current?.contentWindow?.postMessage({ cr: 'pause' }, '*'); setPlaying(false); }}>Pause</button>
              </div>
            </>
          )}
          {job?.state === 'done' && job.url && (
            <>
              <a className="dl" href={job.url} download>Download MP4</a>
              <div className="row"><button className="btn" onClick={() => setJob(null)}>Back to preview</button></div>
            </>
          )}
        </section>
      </div>
      <div className="foot">CODEREEL · HYPERFRAMES + GSAP + CODE-MADE SOUND · RENDERED ON VERCEL SANDBOX</div>
    </main>
  );
}

'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { STYLES, STYLE, KIND_LABEL } from '../lib/styles.mjs';
import { synth } from '../kits/_canvas/sound.mjs';

const LENGTHS = [20, 30, 45, 60];
const DIRECTOR = { ai: 'AI director', rules: 'Built-in rules', sample: 'Style sample', off: 'AI director off' };
const RENDER_TIME = { canvas: 'under a minute', blender: 'about 5 minutes (3D on servers)', ai: 'a few minutes' };

// best format this browser can record: MP4 in Chrome, Edge and Safari, WebM in Firefox
function recordType() {
  const R = typeof window !== 'undefined' && window.MediaRecorder;
  if (!R) return null;
  // H.264 first (plays everywhere, uploads anywhere); AAC where the browser has it, else Opus; plain 'video/mp4' can mean VP9
  return ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4;codecs=avc1.640028,opus', 'video/mp4;codecs=avc1,opus',
    'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
    .find((t) => { try { return R.isTypeSupported(t); } catch { return false; } }) || null;
}
const slug = (s) => String(s || 'codereel').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'codereel';

// Live preview for code-drawn kits: the kit's own engine runs in a same-origin iframe and we draw
// frames from here, clocked by the audio so picture and sound stay together.
function CanvasPlayer({ style, spec }) {
  const frame = useRef(null);
  const [doc, setDoc] = useState('');
  const [dur, setDur] = useState(0);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [err, setErr] = useState('');
  const [rec, setRec] = useState(null); // in-browser recording: { state: 'rec' | 'done' | 'err', url, ext, size, msg }
  const A = useRef({ ctx: null, buf: null, src: null, startAt: 0, offset: 0, raf: 0, G: null, mr: null });

  useEffect(() => {
    let off = false;
    setDur(0); setT(0); setPlaying(false); setErr('');
    setRec((r) => { if (r?.url) URL.revokeObjectURL(r.url); return null; });
    stop();
    (async () => {
      const html = await (await fetch(`/kits/${style.id}/engine/index.html`)).text();
      const fonts = [400, 700, 800, 900].map((w) => `@font-face{font-family:"Inter";font-weight:${w};src:url("/kits/_fonts/inter-latin-${w}-normal.woff2")}`).join('');
      const d = html
        .replace('<head>', `<head><base href="/kits/${style.id}/engine/">`)
        .replace('</head>', `<style>${fonts}html,body{height:100%;overflow:hidden;background:#000}canvas{width:100%!important;height:100%!important;object-fit:contain}</style></head>`)
        .replace('<script src="spec.js"></script>', `<script>window.SPEC=${JSON.stringify(spec).replace(/</g, '\\u003c')};</script>`);
      if (!off) setDoc(d);
    })().catch((e) => setErr(String(e)));
    return () => { off = true; stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [style.id, spec]);

  function stop() {
    const a = A.current;
    cancelAnimationFrame(a.raf);
    try { a.src && a.src.stop(); } catch {}
    a.src = null;
    if (a.mr) { a.mr.cancelled = true; try { a.mr.stop(); } catch {} }
  }
  async function onLoad() {
    const w = frame.current?.contentWindow;
    for (let i = 0; i < 100 && w && !w[style.global]; i++) await new Promise((r) => setTimeout(r, 50));
    const G = w && w[style.global];
    if (!G) { setErr('The style engine did not start for this plan.'); return; }
    try { await w.document.fonts.ready; } catch {}
    A.current.G = G; A.current.buf = null; A.current.offset = 0;
    setDur(G.duration);
    G.draw(Math.min(1.2, G.duration / 2));
  }
  function ensureAudio() {
    const a = A.current;
    if (!a.ctx) a.ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (!a.buf && a.G) {
      const samples = synth(style.id, a.G.events || [], a.G.duration, 44100, { music: !spec?.music });
      a.buf = a.ctx.createBuffer(1, samples.length, 44100);
      a.buf.copyToChannel(samples, 0);
    }
  }
  function tick() {
    const a = A.current;
    const now = a.ctx.currentTime - a.startAt;
    if (now >= dur) { a.G.draw(dur - 0.001); setT(dur); setPlaying(false); stop(); a.offset = 0; return; }
    a.G.draw(now); setT(now);
    a.raf = requestAnimationFrame(tick);
  }
  async function play(from) {
    const a = A.current;
    if (!a.G) return;
    ensureAudio();
    await a.ctx.resume();
    stop();
    const off = from ?? a.offset;
    a.src = a.ctx.createBufferSource(); a.src.buffer = a.buf; a.src.connect(a.ctx.destination); a.src.start(0, off);
    a.startAt = a.ctx.currentTime - off;
    setPlaying(true);
    a.raf = requestAnimationFrame(tick);
  }
  function pause() { const a = A.current; a.offset = a.ctx ? a.ctx.currentTime - a.startAt : 0; stop(); setPlaying(false); }
  function seek(v) { const a = A.current; a.offset = v; setT(v); if (playing) play(v); else a.G && a.G.draw(v); }

  // Save the video without a server: play the kit once in real time and record the canvas + sound.
  async function save() {
    const a = A.current, w = frame.current?.contentWindow;
    const cv = w && w.document.querySelector('canvas');
    const type = recordType();
    if (!a.G || !cv || !cv.captureStream || !type) { setRec({ state: 'err', msg: 'This browser can’t record video. Try Chrome, Edge or Safari.' }); return; }
    ensureAudio();
    await a.ctx.resume();
    stop(); setPlaying(false); a.offset = 0;
    setRec((r) => { if (r?.url) URL.revokeObjectURL(r.url); return { state: 'rec' }; });
    const dest = a.ctx.createMediaStreamDestination();
    const video = cv.captureStream(30);
    const mr = new MediaRecorder(new MediaStream([...video.getVideoTracks(), ...dest.stream.getAudioTracks()]), { mimeType: type, videoBitsPerSecond: 8e6, audioBitsPerSecond: 160e3 });
    const chunks = [];
    mr.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    const ended = new Promise((r) => { mr.onstop = r; });
    a.mr = mr;
    a.G.draw(0); setT(0);
    mr.start(1000);
    await new Promise((r) => setTimeout(r, 100)); // the recorder grabs the first frame before the sound starts
    a.src = a.ctx.createBufferSource(); a.src.buffer = a.buf;
    a.src.connect(dest); a.src.connect(a.ctx.destination);
    a.src.start(0, 0);
    a.startAt = a.ctx.currentTime;
    const D = a.G.duration;
    const loop = () => {
      const now = a.ctx.currentTime - a.startAt;
      if (now >= D) { a.G.draw(D - 0.001); setT(D); setTimeout(() => { try { mr.state !== 'inactive' && mr.stop(); } catch {} }, 250); return; }
      a.G.draw(now); setT(now);
      a.raf = requestAnimationFrame(loop);
    };
    a.raf = requestAnimationFrame(loop);
    await ended;
    a.mr = null;
    video.getTracks().forEach((tr) => tr.stop());
    if (mr.cancelled) { setRec(null); return; }
    const blob = new Blob(chunks, { type: type.split(';')[0] });
    if (!blob.size) { setRec({ state: 'err', msg: 'The recording came out empty. Try again and keep this tab in front.' }); return; }
    setRec({ state: 'done', url: URL.createObjectURL(blob), ext: type.startsWith('video/mp4') ? 'mp4' : 'webm', size: blob.size });
  }

  const recording = rec?.state === 'rec';
  return (
    <div>
      <div className="phone">
        {doc ? <iframe ref={frame} srcDoc={doc} onLoad={onLoad} title="preview" /> : <div className="empty">Loading preview…</div>}
      </div>
      {err && <div className="note">{err}</div>}
      <div className="ctrl">
        <button className="play" onClick={() => (playing ? pause() : play())} disabled={!dur || recording}>{playing ? '❚❚' : '▶'}</button>
        <input type="range" min={0} max={dur || 1} step={0.01} value={t} disabled={recording} onChange={(e) => seek(+e.target.value)} />
        <span className="muted" style={{ minWidth: 70, textAlign: 'right' }}>{t.toFixed(1)} / {dur.toFixed(1)}s</span>
      </div>
      <div className="row">
        <button className="ghost" onClick={save} disabled={!dur || recording}>{recording ? 'Recording…' : 'Save video'}</button>
        {recording && <span className="muted">Playing it once to record. Keep this tab open.</span>}
        {rec?.state === 'done' && (
          <a className="ghost save" href={rec.url} download={`${slug(spec?.title || style.id)}.${rec.ext}`}>Download {rec.ext.toUpperCase()} · {(rec.size / 1048576).toFixed(1)} MB</a>
        )}
        {!rec && <span className="muted">Records right in your browser, no server needed.</span>}
      </div>
      {rec?.state === 'err' && <div className="note">{rec.msg}</div>}
    </div>
  );
}

function PlanView({ plan }) {
  const st = STYLE[plan.style];
  if (st.kind === 'canvas') return null;
  const shots = st.kind === 'blender' ? plan.spec?.shots || [] : plan.shots || [];
  return (
    <div className="card" style={{ marginTop: 16 }}>
      {plan.title && <h2>{plan.title}</h2>}
      {plan.script && <><div className="label">Script</div><div className="story">{plan.script}</div></>}
      {!!shots.length && (
        <>
          <div className="label">{shots.length} shots</div>
          <ul className="shots">
            {shots.map((s, i) => (
              <li key={i}><b>{String(i + 1).padStart(2, '0')}</b> {st.kind === 'blender' ? `${s.set || ''} · ${(s.cast || []).map((c) => c.who).join(', ')} · ${s.camera?.type || ''} · ${s.duration || ''}s` : `${s.line || ''} — ${String(s.image_prompt || '').slice(0, 110)}…`}</li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

export default function Page() {
  const [styleId, setStyleId] = useState('bite-force');
  const st = STYLE[styleId];
  const [prompt, setPrompt] = useState('');
  const [secs, setSecs] = useState(30);
  const [plan, setPlan] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [job, setJob] = useState(null);
  const [renderErr, setRenderErr] = useState('');
  const [showJson, setShowJson] = useState(false);
  const poll = useRef(0);

  useEffect(() => () => clearTimeout(poll.current), []);
  function pick(id) { setStyleId(id); setPlan(null); setJob(null); setError(''); setRenderErr(''); clearTimeout(poll.current); }

  async function make(useSample = false) {
    setBusy(true); setError(''); setRenderErr(''); setPlan(null); setJob(null); clearTimeout(poll.current);
    try {
      const r = await fetch('/api/plan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ style: styleId, prompt: useSample ? '' : prompt, seconds: secs, useSample }) });
      const j = await r.json();
      if (!r.ok || j.error) throw new Error(j.error || 'Could not make a plan');
      setPlan(j);
    } catch (e) { setError(String(e.message || e)); }
    setBusy(false);
  }
  async function render() {
    setRenderErr(''); setJob({ state: 'starting', pct: 0 });
    try {
      const r = await fetch('/api/render', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ plan }) });
      const j = await r.json();
      if (!r.ok || j.error) throw new Error(j.error || 'Render did not start');
      const id = j.id;
      const step = async () => {
        try {
          const s = await (await fetch(`/api/render/${id}`)).json();
          setJob(s);
          if (s.state === 'done' || s.state === 'error' || s.state === 'gone') return;
        } catch {}
        poll.current = setTimeout(step, 3000);
      };
      step();
    } catch (e) { setRenderErr(String(e.message || e)); setJob(null); }
  }

  const canRender = plan && !plan.needsAI && (st.kind !== 'ai' || plan.shots?.length);
  const GRAD = { canvas: 'linear-gradient(135deg,#1f3b2c,#0f1a14)', blender: 'linear-gradient(135deg,#1d2f4a,#0e1522)', ai: 'linear-gradient(135deg,#4a3a12,#1d160a)' };
  const thumbs = useMemo(() => Object.fromEntries(STYLES.map((s) => [s.id, s.thumb ? `url(/thumbs/${s.id}.jpg)` : GRAD[s.kind]])), []);

  return (
    <main className="wrap">
      <div className="top">
        <div className="logo">CODE<b>REEL</b></div>
        <div className="tag">Pick a style. Type an idea. Get a finished short.</div>
      </div>

      <div className="label">Styles</div>
      <div className="styles">
        {STYLES.map((s) => (
          <button key={s.id} className={`sc${s.id === styleId ? ' on' : ''}`} onClick={() => pick(s.id)}>
            <div className="th" style={{ backgroundImage: `linear-gradient(180deg,rgba(0,0,0,0) 40%,rgba(0,0,0,.75)), ${thumbs[s.id]}` }}>
              <span className="ph">{s.name}</span>
            </div>
            <span className={`badge ${s.kind}`}>{KIND_LABEL[s.kind]}</span>
            <div className="meta"><div className="bl">{s.blurb}</div></div>
          </button>
        ))}
      </div>

      <div className="grid">
        <section>
          <div className="card">
            <h2>{st.name}</h2>
            <div className="muted">{st.blurb}</div>
            <div className="label">Your idea</div>
            <textarea value={prompt} placeholder={`e.g. ${st.placeholder}`} onChange={(e) => setPrompt(e.target.value)} />
            <div className="label">Length</div>
            <div className="chips">{LENGTHS.map((n) => <button key={n} className={`chip${secs === n ? ' on' : ''}`} onClick={() => setSecs(n)}>{n}s</button>)}</div>
            <button className="go" disabled={busy || !prompt.trim()} onClick={() => make(false)}>{busy ? 'Writing…' : 'Make it'}</button>
            <div className="row">
              <button className="ghost" onClick={() => make(true)} disabled={busy}>Show this style's sample</button>
              <span className="muted">Render time: {RENDER_TIME[st.kind]}</span>
            </div>
            {error && <div className="note">{error}</div>}
            {plan && (
              <div className={`note${plan.needsAI ? '' : ' ok'}`}>
                <span className={`dir ${plan.director}`}>{DIRECTOR[plan.director] || plan.director}</span>
                {plan.note || (plan.director === 'ai' ? 'Written for your prompt by the AI director.' : '')}
              </div>
            )}
          </div>
          {plan && !plan.needsAI && <PlanView plan={plan} />}
          {plan && !plan.needsAI && (plan.spec || plan.shots) && (
            <div className="row">
              <button className="ghost" onClick={() => setShowJson((v) => !v)}>{showJson ? 'Hide plan' : 'Show plan JSON'}</button>
            </div>
          )}
          {showJson && plan && <pre className="json">{JSON.stringify(plan.spec || plan.shots, null, 2)}</pre>}
        </section>

        <section>
          {job?.state === 'done' && job.url ? (
            <div className="phone"><video src={job.url} controls autoPlay playsInline /></div>
          ) : plan && st.kind === 'canvas' && plan.spec ? (
            <CanvasPlayer style={st} spec={plan.spec} />
          ) : (
            <div className="phone"><div className="empty">{plan ? (plan.needsAI ? 'Needs the AI director' : 'Preview shows after render') : 'Your short shows up here'}</div></div>
          )}
          {canRender && (
            <div className="card" style={{ marginTop: 14 }}>
              {!job && <button className="go" style={{ marginTop: 0 }} onClick={render}>{st.kind === 'canvas' ? 'Render MP4 on the server' : 'Render MP4'}</button>}
              {!job && renderErr && <div className="note">{renderErr}</div>}
              {job && job.state !== 'done' && job.state !== 'error' && job.state !== 'gone' && (
                <>
                  <div className="muted">{job.state === 'setting up' ? 'Setting up the render server…' : job.state === 'starting' ? 'Starting the render server…' : job.state === 'uploading' ? 'Uploading…' : `Rendering… ${job.pct || 0}%`}</div>
                  <div className="bar"><i style={{ width: `${job.pct || 2}%` }} /></div>
                </>
              )}
              {job?.state === 'done' && (
                <div className="row" style={{ marginTop: 0 }}>
                  <a className="go" style={{ textAlign: 'center', textDecoration: 'none', marginTop: 0 }} href={job.url} download>Download MP4</a>
                  <span className="muted">{job.dur ? `${Number(job.dur).toFixed(1)}s` : ''} · rendered in {job.secs}s</span>
                </div>
              )}
              {(job?.state === 'error' || job?.state === 'gone') && <div className="note">{job.message || 'The render failed.'}</div>}
            </div>
          )}
        </section>
      </div>
      <div className="foot">CodeReel · styles from code kits · Bite Force, Mind Explained, Pixel Mechanics draw in code · Blender styles render 3D sets · AI-picture styles use an image model</div>
    </main>
  );
}

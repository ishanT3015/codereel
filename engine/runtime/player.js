/* Live preview: drives the paused timeline from the audio clock (or a wall clock if audio is blocked). */
(function () {
  var tl = window.__timelines && window.__timelines.main, a = document.getElementById('music'), v = document.getElementById('plate');
  if (!tl) return;
  var dur = tl.duration(), playing = false, t0 = 0, base = 0;
  function now() { return a && !a.paused ? a.currentTime : base + (performance.now() - t0) / 1000; }
  function post(m) { try { parent.postMessage(m, '*'); } catch (e) {} }
  function frame() {
    if (playing) {
      var t = now();
      if (t >= dur) { t = dur; playing = false; post({ cr: 'ended' }); }
      tl.seek(t, false);
      if (v && Math.abs(v.currentTime - t) > 0.15) v.currentTime = t;
      post({ cr: 'time', t: t, dur: dur });
    }
    requestAnimationFrame(frame);
  }
  function play(from) {
    base = from || 0; t0 = performance.now(); playing = true; tl.seek(base, false);
    if (v) { v.currentTime = base; v.play().catch(function () {}); }
    if (a) { a.currentTime = base; a.play().catch(function () {}); }
  }
  function pause() { base = now(); playing = false; if (a) a.pause(); if (v) v.pause(); }
  window.addEventListener('message', function (e) {
    var d = e.data || {};
    if (d.cr === 'play') play(d.from || 0);
    if (d.cr === 'pause') pause();
    if (d.cr === 'seek') { pause(); base = d.t; tl.seek(d.t, false); if (v) v.currentTime = d.t; }
  });
  tl.seek(0.001, false);
  requestAnimationFrame(frame);
  post({ cr: 'ready', dur: dur });
})();

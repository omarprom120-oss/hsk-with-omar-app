'use strict';
// Mic practice stop for HSK lesson videos.
// Pauses the lesson at the cue, records the learner, compares his pitch curve to the
// native model with the same engine the offline check uses, and only lets the lesson
// continue on a match. A miss says which part drifted and which way, and replays the model.
function bindVideoPractice(video, opts) {
  const cfg = Object.assign({ cue: 238.49, typeCue: 318.38, duration: 880.44, word: '你好', model: '/practice-nihao.wav', configUrl: null }, opts || {});
  const panel = document.createElement('section');
  panel.className = 'card mic-practice';
  panel.dir = 'rtl'; panel.hidden = true;
  const HW = cfg.word || '你好', HWPY = cfg.pinyin || (cfg.word ? '' : 'nǐ hǎo');
  // the writing stop teaches its own character, which is not always the mic word
  const TW = cfg.typeWord || HW, TWPY = cfg.typePinyin || (cfg.typeWord ? '' : HWPY);
  panel.innerHTML = `<h2>دورك: <b lang="zh">${HW}</b> <bdi>${HWPY}</bdi></h2>
    <p class="mut">اسمع الموديل، وبعدين دوس على الزرار واتكلم. المنحنى الأخضر هو الموديل، والأصفر صوتك.</p>
    <div class="mic-controls"><button class="btn sm g" data-a="model">اسمع الموديل</button><button class="btn sm" data-a="record">سجّل صوتك</button><button class="btn sm g" data-a="continue" disabled>كمّل الدرس</button><button class="btn sm g" data-a="skip">تخطّي</button></div>
    <audio preload="auto" src="` + cfg.model + `"></audio>
    <p class="mut" data-status role="status" aria-live="polite">جاهز.</p>
    <canvas width="760" height="168" aria-label="منحنى النغمة: الموديل وصوتك"></canvas>
    <p class="mut" data-attempt></p>`;
  const tpanel = document.createElement('section');
  tpanel.className = 'card type-practice';
  tpanel.dir = 'rtl'; tpanel.hidden = true;
  tpanel.innerHTML = `<h2>اكتبها: <b lang="zh">${TW}</b> <bdi>${TWPY}</bdi></h2>
    <p class="mut">ارسم الحرف بإصبعك أو الماوس في المربع، خطوة خطوة. لو الخط في مكانه الغلط هنقولك.</p>
    <div class="hw-row" data-hw style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin:10px 0"></div>
    <p class="mut" data-hwstatus role="status" aria-live="polite">جاهز للرسم.</p>
    <p class="mut">أو اكتبها على الكيبورد.</p>
    <input class="type-in" dir="ltr" lang="zh" autocapitalize="off" autocorrect="off" spellcheck="false" inputmode="text" aria-label="اكتب الكلمة بالصيني">
    <p class="mut" data-tstatus role="status" aria-live="polite">مستني كتابتك.</p>
    <div class="mic-controls"><button class="btn sm g" data-t="submit">إنتر</button><button class="btn sm g" data-t="continue" disabled>كمّل الدرس</button><button class="btn sm g" data-t="skip">تخطّي</button></div>`;
  video.parentElement.after(panel);
  video.parentElement.after(tpanel);
  const $ = s => panel.querySelector(s), btn = k => $('[data-a=' + k + ']');
  const model = $('audio'), cv = $('canvas'), ctx = cv.getContext('2d');
  let armBlocked = false;
  let state = 'armed', micDone = false, typeDone = false, dead = false, gen = 0, stream, proc, ac, chunks = [], timer, refShape = null, cmp = null, attempts = 0;
  if (cfg.configUrl) {
    fetch(cfg.configUrl).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (c) {
      Object.assign(cfg, c, { configUrl: cfg.configUrl });
      try {
        const w = cfg.word || '你好', py = cfg.pinyin || (cfg.word ? '' : 'nǐ hǎo');
        const tw = cfg.typeWord || w, tpy = cfg.typePinyin || (cfg.typeWord ? '' : py);
        const h1 = panel.querySelector('h2'), h2 = tpanel.querySelector('h2');
        if (h1) h1.innerHTML = 'دورك: <b lang="zh">' + w + '</b> <bdi>' + py + '</bdi>';
        if (h2) h2.innerHTML = 'اكتبها: <b lang="zh">' + tw + '</b> <bdi>' + tpy + '</bdi>';
      } catch (_) {}
      if (c.model) model.src = c.model;
      checkDuration();
    }).catch(function (e) {
      armBlocked = true; panel.hidden = true; tpanel.hidden = true;
      console.error('[practice] config ' + cfg.configUrl + ' could not be loaded (' + e.message + '), so this lesson shows no practice stops.');
    });
  }
  const status = t => { $('[data-status]').textContent = t; };
  const attempt = () => { $('[data-attempt]').textContent = attempts ? 'محاولة ' + attempts : ''; };

  fetch(cfg.model).then(r => r.arrayBuffer()).then(b => {
    const w = HSK.readWav(new Uint8Array(b));
    refShape = HSK.contour(w.pcm, w.rate, 12, {}).shape;
    draw();
  }).catch(() => {});

  function draw() {
    const w = cv.width, h = cv.height;
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = '#455370'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(8, h / 2); ctx.lineTo(w - 8, h / 2); ctx.stroke();
    function line(shape, color, width) {
      if (!shape || !shape.length) return;
      let mn = Math.min.apply(null, shape), mx = Math.max.apply(null, shape);
      if (cmp) { mn = Math.min(mn, Math.min.apply(null, cmp.ref)); mx = Math.max(mx, Math.max.apply(null, cmp.ref)); }
      const sp = (mx - mn) || 1;
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath();
      shape.forEach((v, i) => {
        const x = 8 + (i / (shape.length - 1)) * (w - 16), y = h - 8 - ((v - mn) / sp) * (h - 16);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }
    line(refShape, '#4be08a', 4);
    if (cmp) line(cmp.user, '#ffd166', 4);
  }

  function stopRec() {
    try { stopRecBody() } catch (e) {
      console.error('[practice] stopRec failed:', e && e.message);
      state = 'stop'; attempts++;
      try { if (proc) { proc.onaudioprocess = null; proc.disconnect() } } catch (_) {}
      try { if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null } } catch (_) {}
      try { btn('record').disabled = false } catch (_) {}
      if (attempts >= 2) { try { btn('continue').disabled = false } catch (_) {} }
      try { status('حصلت مشكلة في التسجيل. جرّب تاني' + (attempts >= 2 ? '، أو كمّل الدرس.' : '.')) } catch (_) {}
    }
  }
  function stopRecBody() {
    if (state !== 'recording') return;
    clearTimeout(timer); state = 'stop';
    if (proc) { try { proc.onaudioprocess = null; proc.disconnect(); } catch (_) {} proc = null; }
    const rate = ac ? ac.sampleRate : 44100;
    const n = chunks.reduce((a, c) => a + c.length, 0), pcm = new Float32Array(n);
    let o = 0; for (const c of chunks) { pcm.set(c, o); o += c.length; }
    chunks = [];
    if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
    btn('record').disabled = false; btn('record').textContent = attempts ? 'جرّب تاني' : 'سجّل صوتك';
    if (!n) { status('مسجلتش حاجة. جرّب تاني.'); return; }
    // span from first to last voiced frame
    const fr = Math.max(1, Math.round(rate * 0.02)); let pk = 0; const frms = [];
    for (let i = 0; i + fr <= pcm.length; i += fr) { let s = 0; for (let j = i; j < i + fr; j++) s += pcm[j] * pcm[j]; const r = Math.sqrt(s / fr); frms.push(r); if (r > pk) pk = r; }
    const th = pk * 0.06; let a = 0, b = frms.length - 1;
    while (a < b && frms[a] < th) a++; while (b > a && frms[b] < th) b--;
    const voiced = pcm.slice(a * fr, Math.min(pcm.length, (b + 1) * fr));
    if (voiced.length < rate * 0.15) { attempts++; attempt(); if (attempts >= 2) btn('continue').disabled = false; status('مسمعتش صوت. جرّب تاني' + (attempts >= 2 ? '، أو كمّل الدرس.' : '.')); return; }
    if (!refShape) { status('الموديل لسه بيتحمّل. جرّب تاني بعد لحظة.'); return; }
    const c = HSK.contour(voiced, rate, 12, {});
    if (!c) { attempts++; attempt(); if (attempts >= 2) btn('continue').disabled = false; status('مسمعتش نغمة واضحة. جرّب تاني' + (attempts >= 2 ? '، أو كمّل الدرس.' : '.')); return; }
    const res = HSK.compare(c.shape, refShape, {});
    const fb = HSK.feedback(cfg.word, res);
    cmp = { user: res.user, ref: res.ref }; attempts++; attempt(); draw();
    status(fb.text);
    if (res.verdict === 'good') { btn('continue').disabled = false; status('مظبوط، منحناك زي الموديل. كمّل الدرس.'); }
    else { if (attempts >= 2) { btn('continue').disabled = false; status(fb.text + ' تقدر تجرّب تاني، أو تكمّل الدرس.'); } setTimeout(() => { if (!dead && state === 'stop') { model.currentTime = 0; model.play().catch(() => {}); } }, 400); }
  }

  async function startRec() {
    if (state === 'recording' || dead) return;
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('unsupported');
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (dead || state !== 'stop') { stream.getTracks().forEach(t => t.stop()); stream = null; return; }
      ac = new (window.AudioContext || window.webkitAudioContext)();
      await ac.resume();
      const src = ac.createMediaStreamSource(stream);
      proc = ac.createScriptProcessor(4096, 1, 1); chunks = [];
      proc.onaudioprocess = e => { if (state === 'recording') chunks.push(new Float32Array(e.inputBuffer.getChannelData(0))); };
      src.connect(proc); proc.connect(ac.destination);
      state = 'recording'; btn('record').disabled = true; status('بسمعك…');
      timer = setTimeout(stopRec, 2600);
    } catch (_) {
      state = 'stop'; btn('continue').disabled = false; status('الميكروفون مش متاح. اسمح باستخدامه، أو اكتبها، أو كمّل الدرس.');
    }
  }

  btn('model').onclick = () => { if (state === 'recording') return; model.currentTime = 0; model.play().catch(() => status('صوت الموديل مش متاح.')); };
  btn('record').onclick = startRec;
  panel.addEventListener('pointerdown', e => { if (state === 'stop' && !e.target.closest('button')) startRec(); });

  function resume() {
    state = 'armed'; micDone = true; panel.hidden = true; video.controls = true; video.play().catch(() => {});
  }
  btn('continue').onclick = resume;
  btn('skip').onclick = () => { status('اتخطّى.'); resume(); };

  const t$ = s => tpanel.querySelector(s), tbtn = k => tpanel.querySelector('[data-t=' + k + ']');
  let hwStarted = false;
  function startDrawing() {
    if (hwStarted || dead) return; hwStarted = true;
    const row = t$('[data-hw]'), hs = t$('[data-hwstatus]');
    if (!row) return;
    const words = [...String(cfg.typeWord || cfg.word || '')].filter(ch => /[\u4e00-\u9fff]/.test(ch));
    if (!words.length) { row.hidden = true; return; }
    const ready = typeof hw === 'function' ? hw() : Promise.resolve();
    ready.then(() => {
      if (dead || !window.HanziWriter) { hs.textContent = 'الرسم مش متاح دلوقتي، اكتبها على الكيبورد.'; row.hidden = true; return; }
      let doneCount = 0;
      words.forEach((ch, idx) => {
        const box = document.createElement('div');
        box.style.cssText = 'background:#fff;border-radius:12px;touch-action:none';
        row.appendChild(box);
        const w = HanziWriter.create(box, ch, { width: 160, height: 160, padding: 10, strokeColor: '#222', outlineColor: '#ddd', drawingColor: '#1a7f37', showCharacter: false, showOutline: true, strokeAnimationSpeed: 1.2, delayBetweenStrokes: 150 });
        w.quiz({
          leniency: 2,
          showHintAfterMisses: 1,
          onMistake: d => { hs.textContent = 'الخط رقم ' + (d.strokeNum + 1) + ' في حرف ' + ch + ' مش في مكانه أو اتجاهه. شوف التلميح وجرّب تاني.'; },
          onCorrectStroke: d => { hs.textContent = 'صح، الخط ' + (d.strokeNum + 1) + ' من ' + ch + (d.strokesRemaining ? '، فاضل ' + d.strokesRemaining : '') + '.'; },
          onComplete: () => { doneCount++; if (doneCount === words.length) { tbtn('continue').disabled = false; hs.textContent = '✅ رسمت ' + (cfg.typeWord || cfg.word) + ' صح. كمّل الدرس.'; } }
        });
      });
    }).catch(() => { hs.textContent = 'الرسم مش متاح دلوقتي، اكتبها على الكيبورد.'; });
  }

  const tin = t$('.type-in'), tstatus = t$('[data-tstatus]');
  function submitType() {
    const val = tin.value.replace(/\s+/g, '');
    if (!val) { tstatus.textContent = 'لسه مكتبتش حاجة.'; return; }
    if (val === (cfg.typeWord || cfg.word)) { tbtn('continue').disabled = false; tstatus.textContent = 'مظبوط. كمّل الدرس.'; }
    else { tbtn('continue').disabled = true; tstatus.textContent = 'دي مش الكلمة اللي في الدرس. اكتب ' + (cfg.typeWord || cfg.word) + ' زي ما هي في الكارت.'; }
  }
  tbtn('submit').onclick = submitType;
  tin.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submitType(); } });
  tbtn('continue').onclick = () => { state = 'armed'; typeDone = true; tpanel.hidden = true; video.controls = true; video.play().catch(() => {}); };
  tbtn('skip').onclick = () => { tstatus.textContent = 'اتخطّى.'; tbtn('continue').onclick(); };

  // The player only arms when the video is the file the config was generated from. A mismatch
  // used to fail silently, which left a lesson playing with stops that could never fire.
  function checkDuration() {
    if (armBlocked) return false;
    if (!Number.isFinite(video.duration)) return false;
    if (Math.abs(video.duration - cfg.duration) <= 1) return true;
    armBlocked = true;
    console.error('[practice] duration mismatch: config says ' + cfg.duration + 's, video is ' + video.duration + 's, so the stops will not arm. Regenerate the config from the rendered file (make_practice_config.py).');
    panel.hidden = true; tpanel.hidden = true;
    return false;
  }
  video.addEventListener('loadedmetadata', checkDuration);
  video.addEventListener('durationchange', checkDuration);

  function maybeStop() {
    if (state === 'armed' && !typeDone && !armBlocked && Number.isFinite(video.duration) && Math.abs(video.duration - cfg.duration) <= 1 && video.currentTime >= cfg.typeCue) {
      state = 'typing'; video.pause(); video.currentTime = cfg.typeCue; video.controls = false;
      tpanel.hidden = false; startDrawing(); tin.value = '';
      // The panel is taller than a phone viewport, so scrolling the panel into view is not the same as
      // bringing the input into view. Scroll the input itself, and again once the drawing boxes render.
      const toInput = () => { try { tin.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (_) { tin.scrollIntoView(); } };
      requestAnimationFrame(toInput); setTimeout(toInput, 450);
      return;
    }
    if (state !== 'armed' || micDone || armBlocked) return;
    if (!Number.isFinite(video.duration) || Math.abs(video.duration - cfg.duration) > 1) return;
    if (video.currentTime < cfg.cue) return;
    state = 'stop'; video.pause(); video.currentTime = cfg.cue; video.controls = false;
    panel.hidden = false; draw(); btn('record').focus({ preventScroll: true }); panel.scrollIntoView({ block: 'nearest' });
  }
  const keepPaused = () => { if (state === 'stop' || state === 'recording' || state === 'typing') video.pause(); else maybeStop(); };
  video.addEventListener('timeupdate', maybeStop);
  video.addEventListener('seeked', maybeStop);
  video.addEventListener('play', keepPaused);
  return () => { dead = true; tpanel.remove(); clearTimeout(timer); if (proc) { try { proc.disconnect(); } catch (_) {} } if (stream) stream.getTracks().forEach(t => t.stop()); if (ac) { try { ac.close(); } catch (_) {} } panel.remove(); video.removeEventListener('timeupdate', maybeStop); video.removeEventListener('seeked', maybeStop); video.removeEventListener('play', keepPaused); };
}

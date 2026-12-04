// ---- translate the Japanese on screen. Everything runs in this browser: the game picture is read with
// Tesseract.js (Japanese text recognition, downloaded once from jsDelivr and cached) and translated with the
// browser's own built-in translator (Chrome 138 or later on a computer). Without that translator the
// Japanese text is still shown, with a link to look it up in Google Translate.
// Uses `lang` from the page script; index.html calls Translate.ready() once the game has started.
window.Translate = (() => {
  const $ = (id) => document.getElementById(id);
  const T = (zh, en) => (lang === 'zh' ? zh : en);
  const box = $('trBox'), boxJa = box.querySelector('.ja'), boxZh = box.querySelector('.zh'), boxLink = box.querySelector('a');
  const sel = $('trSel'), selRect = sel.querySelector('i');
  let region = null;                // part of the picture to read, as fractions {x, y, w, h}; null = all of it
  let auto = false, busy = false, started = false;
  let pending = null, shown = null, shownJa = '';   // auto mode: the text picture waiting to settle, and the one on screen

  // ---- the region, kept per game
  const areaKey = () => 'snesplayer-trarea:' + (window.EJS_gameName || '');
  function loadArea() { try { region = JSON.parse(localStorage.getItem(areaKey())) || null; } catch (e) { region = null; } }
  function saveArea() { try { region ? localStorage.setItem(areaKey(), JSON.stringify(region)) : localStorage.removeItem(areaKey()); } catch (e) { /* private mode */ } }

  // ---- the box that shows the result, over the top of the game, or the bottom when the text is up there
  function show(zh, ja, link) {
    boxZh.textContent = zh || '';
    boxJa.textContent = ja || '';
    boxLink.hidden = !link;
    if (link) boxLink.href = 'https://translate.google.com/?sl=ja&tl=' + (lang === 'zh' ? 'zh-TW' : 'en') + '&op=translate&text=' + encodeURIComponent(ja);
    box.classList.toggle('low', !!region && region.y + region.h / 2 < 0.5);
    box.hidden = false;
  }
  function hide() { box.hidden = true; }
  box.addEventListener('click', (e) => { if (e.target !== boxLink) { hide(); shown = null; } });

  // ---- text recognition (loaded the first time it is needed)
  let progress = () => {};
  let workerP = null;
  function loadScript(src) {
    return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
  }
  function getWorker() {
    if (!workerP) workerP = (async () => {
      if (!window.Tesseract) await loadScript('https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js');
      const w = await Tesseract.createWorker('jpn', 1, { logger: (m) => { if (m.progress != null && /load|initializ/.test(m.status)) progress(Math.round(m.progress * 100)); } });
      await w.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' });
      return w;
    })().catch((e) => { workerP = null; throw e; });
    return workerP;
  }

  // ---- the browser's translator; creating it may need a click the first time (it downloads a language model)
  let tr = null;
  async function getTranslator() {
    const targetLanguage = lang === 'zh' ? 'zh-Hant' : 'en';
    if (tr && tr.target === targetLanguage) return tr.t;
    if (!('Translator' in self)) return null;
    try {
      const opts = { sourceLanguage: 'ja', targetLanguage };
      if ((await Translator.availability(opts)) === 'unavailable') return null;
      const t = await Translator.create({ ...opts, monitor(m) { m.addEventListener('downloadprogress', (e) => progress(Math.round(e.loaded * 100))); } });
      tr = { target: targetLanguage, t };
      return t;
    } catch (e) { return null; }
  }

  // ---- the game picture: RetroArch's own screenshot, at the console's resolution (256×224 or 512×448).
  // RetroArch takes it inside its main loop, so a paused game runs for a moment to answer.
  async function grab() {
    const e = window.EJS_emulator, g = e.gameManager, wasPaused = e.paused;
    if (wasPaused) e.play(true);
    try {
      const png = await Promise.race([g.screenshot(), new Promise((_, rej) => setTimeout(() => rej(new Error('screenshot')), 3000))]);
      return await createImageBitmap(new Blob([png], { type: 'image/png' }));
    } finally { if (wasPaused) e.pause(true); }
  }

  // ---- clean the picture up for recognition: crop, split text from background (the text is whichever side
  // of the brightness threshold has fewer pixels), black text on white, enlarged
  function prepare(bmp) {
    const r = region || { x: 0, y: 0, w: 1, h: 1 };
    const sx = Math.round(r.x * bmp.width), sy = Math.round(r.y * bmp.height);
    const sw = Math.max(8, Math.round(r.w * bmp.width)), sh = Math.max(8, Math.round(r.h * bmp.height));
    const c = document.createElement('canvas'); c.width = sw; c.height = sh;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(bmp, sx, sy, sw, sh, 0, 0, sw, sh);
    const img = x.getImageData(0, 0, sw, sh), d = img.data, n = sw * sh, lum = new Uint8Array(n), hist = new Uint32Array(256);
    for (let i = 0; i < n; i++) { const v = (d[i * 4] * 299 + d[i * 4 + 1] * 587 + d[i * 4 + 2] * 114) / 1000 | 0; lum[i] = v; hist[v]++; }
    // Otsu's threshold
    let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
    let sumB = 0, wB = 0, best = 0, th = 128;
    for (let i = 0; i < 256; i++) {
      wB += hist[i]; if (!wB) continue; const wF = n - wB; if (!wF) break;
      sumB += i * hist[i]; const mB = sumB / wB, mF = (sum - sumB) / wF, v = wB * wF * (mB - mF) * (mB - mF);
      if (v > best) { best = v; th = i; }
    }
    let bright = 0; for (let i = 0; i < n; i++) if (lum[i] > th) bright++;
    const textBright = bright <= n - bright;
    const mask = new Uint8Array(n);
    let ink = 0;
    for (let i = 0; i < n; i++) {
      const t = (lum[i] > th) === textBright ? 1 : 0; mask[i] = t; ink += t;
      const o = t ? 0 : 255; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = o; d[i * 4 + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    const k = Math.max(2, Math.round(4 * 224 / bmp.height)), pad = 16;
    const out = document.createElement('canvas'); out.width = sw * k + pad * 2; out.height = sh * k + pad * 2;
    const o = out.getContext('2d'); o.fillStyle = '#fff'; o.fillRect(0, 0, out.width, out.height);
    o.imageSmoothingEnabled = true; o.imageSmoothingQuality = 'high';
    o.drawImage(c, pad, pad, sw * k, sh * k);
    return { canvas: out, mask, ink, n, contrast: best / (n * n) };
  }
  // two text pictures count as the same when only a few pixels differ (a blinking cursor, say)
  const near = (a, b) => {
    if (!a || !b || a.length !== b.length) return false;
    let diff = 0; const lim = Math.max(80, a.length * 0.004);
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i] && ++diff > lim) return false;
    return true;
  };

  const JP = /[぀-ヿ㐀-鿿ｦ-ﾟ]/;
  function tidy(text) {
    const lines = text.split('\n')
      .map((l) => l.replace(/([^\x00-\x7f])\s+(?=[^\x00-\x7f])/g, '$1').trim())
      .filter((l) => (l.match(new RegExp(JP.source, 'g')) || []).length >= 2);
    // a line of dialogue usually goes on in the next line, so join them unless the sentence ended
    return lines.reduce((s, l) => (s && !/[。！？!?」』]$/.test(s) ? s + l : (s ? s + '\n' : '') + l), '');
  }

  async function run(manual) {
    if (busy) return;
    busy = true;
    try {
      if (manual) show(T('讀取畫面…', 'Reading the screen…'), '');
      const trP = manual ? getTranslator() : null;   // start this inside the click, which a first download needs
      const bmp = await grab(), p = prepare(bmp);
      if (!manual) {
        // auto: wait until the text has stopped changing, and leave it alone once it is shown
        if (p.ink < 12 || p.contrast < 0.01) { if (shown) { hide(); shown = null; } pending = null; return; }
        if (near(p.mask, shown)) return;
        if (!near(p.mask, pending)) { pending = p.mask; return; }
      }
      progress = (pct) => show(T('第一次使用，下載文字辨識資料… ', 'First use: downloading text recognition… ') + pct + '%', '');
      const worker = await getWorker();
      progress = () => {};
      const { data } = await worker.recognize(p.canvas);
      const ja = tidy(data.text || '');
      shown = p.mask; pending = null;
      if (!ja) { if (manual) show(T('畫面上沒有讀到日文。可以用「選範圍」框出對話框再試一次。', 'No Japanese found. Try "Area" to mark the text box.'), ''); else hide(); return; }
      if (!manual && ja === shownJa && !box.hidden) return;
      shownJa = ja;
      progress = (pct) => show(T('下載翻譯模型… ', 'Downloading the translation model… ') + pct + '%', ja);
      const t = await (trP || getTranslator());
      progress = () => {};
      if (!t) { show(T('這個瀏覽器沒有內建翻譯（要電腦版 Chrome 138 以上）。', 'This browser has no built-in translator (needs desktop Chrome 138+).'), ja, true); return; }
      show(await t.translate(ja), ja, true);
    } catch (e) {
      if (manual) show(T('翻譯失敗：', 'Translation failed: ') + (e && e.message || e), '');
    } finally { busy = false; progress = () => {}; }
  }

  // ---- auto mode: look at the picture a little more than once a second
  setInterval(() => {
    const e = window.EJS_emulator;
    if (auto && started && !busy && !document.hidden && e && !e.paused) run(false);
  }, 1200);
  function setAuto(on) {
    auto = on; pending = null; shown = null;
    for (const b of document.querySelectorAll('[data-tr="auto"]')) b.classList.toggle('on', on);
    if (!on) hide();
    if (on) getTranslator();   // a click turned it on: let the translator download now
  }

  // ---- choosing the region: drag over the game picture; a tap without dragging means the whole picture
  function gameRect() {
    const e = window.EJS_emulator, cr = e.canvas.getBoundingClientRect();
    const aspect = (e.gameManager.getVideoDimensions('aspect') || 0) || 4 / 3;
    let w = cr.width, h = cr.height;
    if (w / h > aspect) w = h * aspect; else h = w / aspect;
    return { left: cr.left + (cr.width - w) / 2, top: cr.top + (cr.height - h) / 2, width: w, height: h };
  }
  let drag = null;
  function drawSel(a, b) {
    const s = sel.getBoundingClientRect();
    Object.assign(selRect.style, { left: Math.min(a.x, b.x) - s.left + 'px', top: Math.min(a.y, b.y) - s.top + 'px', width: Math.abs(a.x - b.x) + 'px', height: Math.abs(a.y - b.y) + 'px' });
  }
  function showRegion() {
    if (!region) { selRect.style.display = 'none'; return; }
    const g = gameRect();
    selRect.style.display = '';
    drawSel({ x: g.left + region.x * g.width, y: g.top + region.y * g.height }, { x: g.left + (region.x + region.w) * g.width, y: g.top + (region.y + region.h) * g.height });
  }
  function pickArea() {
    if (!started) return;
    hide();
    sel.hidden = false;
    showRegion();
  }
  sel.addEventListener('pointerdown', (e) => {
    e.preventDefault(); sel.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY };
    selRect.style.display = ''; drawSel(drag, drag);
  });
  sel.addEventListener('pointermove', (e) => { if (drag) drawSel(drag, { x: e.clientX, y: e.clientY }); });
  sel.addEventListener('pointerup', (e) => {
    if (!drag) return;
    const a = drag, b = { x: e.clientX, y: e.clientY }; drag = null;
    if (Math.abs(a.x - b.x) < 12 || Math.abs(a.y - b.y) < 12) region = null;
    else {
      const g = gameRect(), cl = (v) => Math.min(1, Math.max(0, v));
      const x1 = cl((Math.min(a.x, b.x) - g.left) / g.width), x2 = cl((Math.max(a.x, b.x) - g.left) / g.width);
      const y1 = cl((Math.min(a.y, b.y) - g.top) / g.height), y2 = cl((Math.max(a.y, b.y) - g.top) / g.height);
      region = x2 - x1 > 0.03 && y2 - y1 > 0.03 ? { x: x1, y: y1, w: x2 - x1, h: y2 - y1 } : null;
    }
    saveArea(); pending = null; shown = null;
    sel.hidden = true;
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !sel.hidden) sel.hidden = true; });

  // ---- buttons (in the bar under the game, and floating over it on phones and tablets)
  for (const b of document.querySelectorAll('[data-tr]')) {
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      const a = b.dataset.tr;
      if (a === 'go') { if (started) run(true); } else if (a === 'auto') { if (started) setAuto(!auto); } else if (a === 'area') pickArea();
    });
  }

  return {
    ready() { started = true; loadArea(); },
    go() { if (started) run(true); },
  };
})();

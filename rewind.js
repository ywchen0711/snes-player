// ---- rewind: a save state is kept for every second of play (counted in game frames, so fast forward and
// pauses do not upset it), for the last two minutes. "Back 5 seconds" loads the one from about five seconds
// ago and forgets the ones after it, so pressing again goes five seconds further. The moment before the
// first press is kept, so "Undo" can bring it back.
// States are about 800 KB, mostly zeros; they are kept gzipped where the browser can (a few dozen KB each).
// Uses `lang` from the page script; index.html calls Rewind.ready() once the game has started.
window.Rewind = (() => {
  const T = (zh, en) => (lang === 'zh' ? zh : en);
  // frames between states and states kept: every second for two minutes; a DS state is 6.5 MB before
  // packing, so there one every two seconds for two minutes
  let EVERY = 60, KEEP = 120;
  const STEP = 5;   // seconds per press
  const snaps = [];                          // { frame, data (Blob or Uint8Array) }
  let started = false, lastFrame = -1e9, taking = false, undo = null, busy = false;
  const emu = () => window.EJS_emulator;
  const zip = typeof CompressionStream === 'function';

  async function pack(u8) { return zip ? new Response(new Blob([u8]).stream().pipeThrough(new CompressionStream('gzip'))).blob() : u8; }
  async function unpack(d) { return d instanceof Blob ? new Uint8Array(await new Response(d.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()) : d; }
  function say(zh, en) { try { emu().displayMessage(T(zh, en)); } catch (e) { /* older EmulatorJS */ } }

  async function take() {
    const e = emu();
    if (!started || taking || busy || !e || e.paused || document.hidden) return;
    const g = e.gameManager, frame = g.getFrameNum();
    if (frame < lastFrame) lastFrame = frame;   // counter restarted (game reset)
    if (frame - lastFrame < EVERY) return;
    taking = true;
    try {
      const st = g.getState();
      lastFrame = frame;
      snaps.push({ frame, data: await pack(st) });
      if (snaps.length > KEEP) snaps.shift();
      update();
    } catch (x) { /* no state right now */ } finally { taking = false; }
  }
  setInterval(take, 200);

  async function back() {
    const e = emu();
    if (!started || busy || !e) return;
    // the newest state is up to a second old, so going STEP states back lands STEP to STEP+1 seconds ago
    const i = snaps.length - 1 - Math.ceil(STEP * 60 / EVERY);
    if (snaps.length < 2) { say('還沒有可以倒帶的紀錄', 'Nothing to rewind to yet'); return; }
    busy = true;
    try {
      if (!undo) undo = e.gameManager.getState();
      const target = Math.max(0, i);
      const st = await unpack(snaps[target].data);
      e.gameManager.loadState(st);
      snaps.length = target + 1;
      lastFrame = e.gameManager.getFrameNum(); playedSince = 0;
      say(i < 0 ? '已經是最早的紀錄了' : '回到 ' + STEP + ' 秒前', i < 0 ? 'This is as far back as it goes' : 'Back ' + STEP + ' seconds');
    } catch (x) { say('倒帶失敗', 'Rewind failed'); } finally { busy = false; update(); }
  }
  function restore() {
    const e = emu();
    if (!undo || busy || !e) return;
    e.gameManager.loadState(undo);
    undo = null; snaps.length = 0; lastFrame = e.gameManager.getFrameNum();
    say('已回到倒帶前', 'Back to before the rewind');
    update();
  }
  // once the player goes on playing for a while after a rewind, they have chosen the new path
  let playedSince = 0;
  setInterval(() => { if (undo && snaps.length && ++playedSince > 15) { undo = null; playedSince = 0; update(); } else if (!undo) playedSince = 0; }, 1000);

  function update() {
    for (const b of document.querySelectorAll('[data-rw="undo"]')) b.hidden = !undo;
    for (const b of document.querySelectorAll('[data-rw="back"]')) b.disabled = snaps.length < 2;
  }
  for (const b of document.querySelectorAll('[data-rw]')) b.addEventListener('click', () => (b.dataset.rw === 'back' ? back() : restore()));
  update();

  return {
    ready() {
      const ds = (window.SYSTEM || {}).id === 'nds';
      EVERY = ds ? 120 : 60; KEEP = ds ? 60 : 120;
      started = true; snaps.length = 0; lastFrame = -1e9; undo = null; update(); },
    back, restore,
    get seconds() { return snaps.length * EVERY / 60; },
  };
})();

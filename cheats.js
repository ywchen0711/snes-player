// ---- cheats: codes for this game from the libretro cheat database, a value search in the game's memory,
// and the player's own codes. Every code goes into EmulatorJS's own cheat list, so its menu shows them too
// and it keeps them for this game in the browser.
//  - The game is recognised by the CRC32 of the ROM, looked up in the No-Intro list from libretro-database,
//    and that title's .cht files are read from the same project on GitHub (only names and codes are fetched).
//  - The value search reads the console's work RAM out of a save state (SNES: 128 KB at $7E0000), and changes
//    or locks a value with a cheat code (Pro Action Replay on the SNES, GameShark on the Game Boy), applied every
//    frame. The Game Boy works the same way; the DS has 4 MB of RAM in a much bigger state and gets no search.
// Uses `lang` from the page script; index.html calls Cheats.ready() once the game has started.
window.Cheats = (() => {
  const T = (zh, en) => (lang === 'zh' ? zh : en);
  const DB = 'https://raw.githubusercontent.com/libretro/libretro-database/master/';
  // what libretro-database calls this console (set by the page for the game that is running)
  const sysName = () => (window.SYSTEM && window.SYSTEM.db) || 'Nintendo - Super Nintendo Entertainment System';
  const panel = document.getElementById('cheatPanel');
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const hex = (n, w) => n.toString(16).toUpperCase().padStart(w, '0');
  let started = false, tab = 'db';

  const emu = () => window.EJS_emulator;
  // ---- EmulatorJS's cheat list: add, switch and remove, then let it apply the whole list again
  function cheatList() { return emu().cheats; }
  function applyCheats() { const e = emu(); e.updateCheatUI(); e.saveSettings(); }
  function findCheat(code) { return cheatList().findIndex((c) => c.code === code); }
  function setCheat(desc, code, on) {
    const i = findCheat(code);
    if (i >= 0) { cheatList()[i].checked = on; if (desc) cheatList()[i].desc = desc; } else if (on) cheatList().push({ desc, code, checked: true });
    applyCheats();
  }
  function removeCheat(code) { const i = findCheat(code); if (i >= 0) { cheatList().splice(i, 1); applyCheats(); } }

  // =============== which game is this ===============
  const CRC_TABLE = (() => { const t = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[i] = c; } return t; })();
  function crc32(d) { let c = 0xFFFFFFFF; for (let i = 0; i < d.length; i++) c = CRC_TABLE[(c ^ d[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  let game = null;   // { crc, title, files: [cht file names], file, cheats: [{desc, code}], zh: {desc: translated} }
  async function getText(url) { const r = await fetch(url); if (!r.ok) throw new Error(r.status + ' ' + url); return r.text(); }
  async function chtFiles() {
    const key = 'snesplayer-chtlist:' + sysName();
    try { const c = JSON.parse(localStorage.getItem(key)); if (c && Date.now() - c.t < 7 * 864e5) return c.v; } catch (e) { /* none */ }
    const r = await fetch('https://api.github.com/repos/libretro/libretro-database/git/trees/master:' + encodeURIComponent('cht/' + sysName()));
    if (!r.ok) return null;
    const v = (await r.json()).tree.map((f) => f.path).filter((n) => n.endsWith('.cht')).map((n) => n.slice(0, -4));
    try { localStorage.setItem(key, JSON.stringify({ t: Date.now(), v })); } catch (e) { /* full */ }
    return v;
  }
  const base = (n) => n.replace(/\s*\(.*$/, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  async function identify() {
    if (game) return game;
    const e = emu(), g = e.gameManager;
    let rom = g.FS.readFile(e.fileName);
    if ((window.SYSTEM || {}).id === 'snes' && rom.length % 1024 === 512) rom = rom.subarray(512);   // SNES copier header
    const crc = hex(crc32(rom), 8);
    const dat = await getText(DB + 'metadat/no-intro/' + encodeURIComponent(sysName()) + '.dat');
    let title = null;
    const at = dat.indexOf('crc ' + crc);
    if (at >= 0) { const m = /name "([^"]+)"/.exec(dat.slice(dat.lastIndexOf('game (', at), at)); if (m) title = m[1]; }
    const all = await chtFiles().catch(() => null);
    let files = [], others = [];
    if (all) {
      if (title) files = all.filter((n) => n === title || n.startsWith(title + ' (')).sort((a, b) => (a === title ? -1 : b === title ? 1 : a.localeCompare(b)));
      // no exact match: offer the same title from other releases (codes may differ between versions)
      const want = base(title || (window.EJS_gameName || ''));
      if (want) others = all.filter((n) => base(n) === want && !files.includes(n));
    } else if (title) files = [title];   // could not list the folder: just try the exact name
    game = { crc, title, files, others, all: all || [], file: null, cheats: [], total: 0, zh: {}, got: {} };
    return game;
  }
  // read one .cht file; some entries in the database have a name but no code, and those are left out
  async function fetchFile(name) {
    if (game.got[name]) return game.got[name];
    const r = await fetch(DB + 'cht/' + encodeURIComponent(sysName()) + '/' + encodeURIComponent(name) + '.cht');
    if (!r.ok) throw new Error(T('讀不到金手指檔', 'Could not read the cheat file'));
    const txt = await r.text(), byNum = {};
    for (const m of txt.matchAll(/^cheat(\d+)_(desc|code)\s*=\s*"(.*)"\s*$/gm)) (byNum[m[1]] = byNum[m[1]] || {})[m[2]] = m[3];
    const every = Object.keys(byNum).sort((a, b) => a - b).map((k) => byNum[k]);
    return (game.got[name] = { cheats: every.filter((c) => c.code && c.code.trim()), total: every.length });
  }
  async function loadFile(name) {
    game.file = name; game.cheats = []; game.total = 0; game.zh = {}; game.loading = true;
    try { const f = await fetchFile(name); game.cheats = f.cheats; game.total = f.total; } finally { game.loading = false; }
  }

  // descriptions are in English: Chrome's built-in translator can put them into Chinese
  async function translateDescs(btn) {
    if (!('Translator' in self)) { btn.textContent = T('這個瀏覽器沒有內建翻譯', 'No built-in translator here'); return; }
    try {
      const t = await Translator.create({ sourceLanguage: 'en', targetLanguage: 'zh-Hant' });
      btn.disabled = true;
      let n = 0;
      for (const c of game.cheats) {
        if (!game.zh[c.desc]) game.zh[c.desc] = await t.translate(c.desc);
        if (++n % 10 === 0) btn.textContent = T('翻譯中… ', 'Translating… ') + n + '/' + game.cheats.length;
      }
      render();
    } catch (e) { btn.textContent = T('翻譯失敗', 'Translation failed'); }
  }

  // =============== value search ===============
  // where each console's work RAM sits in its save state, what address the game sees it at, and the cheat
  // code that keeps one byte at a value every frame:
  //   SNES (Snes9x): block "RAM:131072:", $7E0000–$7FFFFF, Pro Action Replay AAAAAAVV
  //   Game Boy (Gambatte): entry "wram", 3-byte size; the first 8 KB is $C000–$DFFF, GameShark 01VVLLHH
  const MEM = {
    snes: { find(s) { const i = indexOf(s, 'RAM:131072:'); return i < 0 ? null : { at: i + 11, size: 131072 }; }, base: 0x7E0000, w: 6, code: (a, v) => hex(a, 6) + hex(v, 2) },
    gb: { find(s) { const i = indexOf(s, 'wram\0'); return i < 0 ? null : { at: i + 8, size: 0x2000 }; }, base: 0xC000, w: 4, code: (a, v) => '01' + hex(v, 2) + hex(a & 0xFF, 2) + hex(a >> 8, 2) },
  };
  MEM.gbc = MEM.gb;
  const mem = () => MEM[(window.SYSTEM || {}).id || 'snes'] || null;
  function indexOf(s, text) {
    const t = Array.from(text, (c) => c.charCodeAt(0));
    outer: for (let i = 0; i < s.length - t.length; i++) { for (let k = 0; k < t.length; k++) if (s[i + k] !== t[k]) continue outer; return i; }
    return -1;
  }
  let ramAt = null;
  function locate(s) {
    // the layout of a console's state does not change while a game runs, so look it up once
    if (!ramAt) ramAt = mem().find(s);
    if (!ramAt) throw new Error(T('讀不到遊戲記憶體', "Couldn't read the game's memory"));
    return ramAt;
  }
  function readRam() {
    const s = emu().gameManager.getState(), r = locate(s);
    return s.slice(r.at, r.at + r.size);
  }
  const search = { size: 1, cand: null, prev: null, history: [] };
  const val = (ram, i) => (search.size === 2 ? ram[i] | (ram[i + 1] << 8) : ram[i]);
  function filter(test) {
    const ram = readRam(), last = ram.length - search.size;
    if (!search.cand) {
      const out = [];
      for (let i = 0; i <= last; i++) if (test(val(ram, i), null)) out.push(i);
      search.cand = Uint32Array.from(out);
    } else {
      const prev = search.prev, out = [];
      for (const i of search.cand) if (test(val(ram, i), prev ? val(prev, i) : null)) out.push(i);
      search.cand = Uint32Array.from(out);
    }
    search.prev = ram;
  }
  function act(what, v) {
    if (what === 'reset') { search.cand = null; search.prev = null; search.history = []; return; }
    if (what === 'start') { search.cand = null; filter(() => true); search.history = [T('記下目前的記憶體', 'Took a snapshot')]; return; }
    if (what === 'eq') filter((x) => x === v);
    else if (!search.prev) return;
    else if (what === 'up') filter((x, p) => x > p);
    else if (what === 'down') filter((x, p) => x < p);
    else if (what === 'same') filter((x, p) => x === p);
    else if (what === 'diff') filter((x, p) => x !== p);
    const label = { eq: T('等於 ', '= ') + v, up: T('變大', 'bigger'), down: T('變小', 'smaller'), same: T('沒變', 'unchanged'), diff: T('有變', 'changed') }[what];
    search.history.push(label + ' → ' + search.cand.length);
  }
  const addrText = (i) => '$' + hex(mem().base + i, mem().w);
  // a 2-byte value is two codes, low byte first, joined with +
  function lockCode(i, v) {
    const m = mem(), a = m.base + i;
    return search.size === 2 ? m.code(a, v & 0xFF) + '+' + m.code(a + 1, (v >> 8) & 0xFF) : m.code(a, v & 0xFF);
  }
  function writeValue(i, v, lock) {
    if (lock) { setCheat(T('鎖定 ', 'Lock ') + addrText(i) + ' = ' + v, lockCode(i, v), true); return; }
    // a single change: write it into a save state of this moment and load that back (a cheat would not do:
    // the emulator puts the old value back when a cheat is switched off)
    const g = emu().gameManager, st = g.getState(), o = locate(st).at + i;
    st[o] = v & 0xFF;
    if (search.size === 2) st[o + 1] = (v >> 8) & 0xFF;
    g.loadState(st);
  }

  // =============== the panel ===============
  function render() {
    if (panel.hidden) return;
    const tabs = [['db', T('這個遊戲的金手指', 'Cheats for this game')], ['find', T('搜尋數值', 'Value search')], ['mine', T('使用中', 'Active') + ' (' + (started ? cheatList().filter((c) => c.checked).length : 0) + ')']];
    let h = '<div class="ch-head">' + tabs.map(([k, l]) => `<button type="button" data-tab="${k}" class="${k === tab ? 'on' : ''}">${esc(l)}</button>`).join('') + '<button type="button" data-x="close" class="ch-close" aria-label="close">✕</button></div><div class="ch-body">';
    if (!started) h += '<p>' + T('先開始一個遊戲。', 'Start a game first.') + '</p>';
    else if (tab === 'db') h += renderDb();
    else if (tab === 'find') h += renderFind();
    else h += renderMine();
    panel.innerHTML = h + '</div>';
  }
  let dbState = 'idle', dbErr = '', filterText = '';
  function renderDb() {
    if (dbState === 'idle') { dbState = 'loading'; loadDb(); }
    if (dbState === 'loading') return '<p>' + T('辨識遊戲、查詢金手指資料庫…', 'Recognising the game and looking it up…') + '</p>';
    if (dbState === 'error') return '<p>' + esc(dbErr) + '</p><button type="button" data-x="retry">' + T('再試一次', 'Try again') + '</button>';
    let h = '<p class="ch-dim">' + (game.title ? T('遊戲：', 'Game: ') + esc(game.title) : T('資料庫裡沒有這個卡帶檔（CRC ', 'This ROM is not in the database (CRC ') + game.crc + '）') + '</p>';
    const list = game.files.concat(game.others);
    if (!list.length) return h + '<p>' + T('找不到這個遊戲的金手指。可以在下面用名稱搜尋資料庫、用「搜尋數值」自己找，或在「使用中」貼上網路上找到的代碼。', 'No cheats found for this game. Search the database by name below, use Value search to find your own, or paste codes you found online under Active.') + '</p>' + renderPick();
    const count = (n) => (game.got[n] ? ' (' + game.got[n].cheats.length + ')' : '');
    h += '<label class="ch-row">' + T('金手指檔：', 'Cheat file: ') + '<select data-x="file">' + list.map((n) => `<option value="${esc(n)}" ${n === game.file ? 'selected' : ''}>${esc(n + count(n))}</option>`).join('') + '</select></label>';
    if (!game.files.includes(game.file)) h += '<p class="ch-warn">' + T('這是別的版本或你自己選的金手指檔，可能不適用這個卡帶。', 'This file is for another release or one you picked, and may not work with this ROM.') + '</p>';
    if (game.loading) return h + '<p>' + T('讀取中…', 'Loading…') + '</p>';
    if (!game.cheats.length) return h + '<p class="ch-warn">' + T('這個檔案裡' + (game.total ? '的 ' + game.total + ' 個金手指都只有名稱、沒有代碼' : '沒有金手指') + '，沒辦法用。試試別的檔案，或用「搜尋數值」自己找。', (game.total ? 'All ' + game.total + ' entries in this file have a name but no code' : 'This file has no cheats') + '. Try another file, or find your own with Value search.') + '</p>' + renderPick();
    if (game.total > game.cheats.length) h += '<p class="ch-dim">' + T('檔案裡有 ' + game.total + ' 個，其中 ' + (game.total - game.cheats.length) + ' 個沒有代碼，已略過。', game.total - game.cheats.length + ' of ' + game.total + ' entries have no code and are left out.') + '</p>';
    h += '<div class="ch-row"><input type="search" data-x="filter" placeholder="' + T('篩選', 'Filter') + '" value="' + esc(filterText) + '">' + (lang === 'zh' && !Object.keys(game.zh).length ? '<button type="button" data-x="zh">翻成中文</button>' : '') + '</div>';
    const f = filterText.toLowerCase();
    h += '<div class="ch-list">' + game.cheats.map((c, i) => {
      const d = game.zh[c.desc] ? game.zh[c.desc] + ' · ' + c.desc : c.desc;
      if (f && !d.toLowerCase().includes(f)) return '';
      const on = findCheat(c.code) >= 0 && cheatList()[findCheat(c.code)].checked;
      return `<label class="ch-item"><input type="checkbox" data-cheat="${i}" ${on ? 'checked' : ''}><span>${esc(d)}<small>${esc(c.code)}</small></span></label>`;
    }).join('') + '</div><p class="ch-dim">' + T('有些金手指要重新開始遊戲才會生效或關掉。這些代碼是網友整理的（libretro-database），不一定正確；沒效的話用「搜尋數值」自己找。', 'Some cheats need a game restart to take effect or switch off. These codes are collected by volunteers (libretro-database) and are not always right; if one does nothing, find your own with Value search.') + '</p>';
    return h + renderPick();
  }
  // pick any game's cheat file by name: for a translated or patched ROM, which the list does not know
  let pickText = '';
  function renderPick() {
    let h = '<p class="ch-dim">' + T('不是這個遊戲，或認不出來（例如中文化、英文化的卡帶檔）？用英文或日文羅馬拼音搜尋資料庫：', 'Wrong game, or not recognised (a translated or patched ROM)? Search the database by name:') + '</p>';
    h += '<div class="ch-row"><input type="search" data-x="pick" placeholder="Fire Emblem" value="' + esc(pickText) + '"></div>';
    const words = pickText.toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length) {
      const hits = game.all.filter((n) => words.every((w) => n.toLowerCase().includes(w))).slice(0, 30);
      h += '<div class="ch-list">' + (hits.length ? hits.map((n) => `<button type="button" class="ch-pick" data-pick="${esc(n)}">${esc(n)}</button>`).join('') : '<p class="ch-dim">' + T('找不到', 'Nothing found') + '</p>') + '</div>';
    }
    return h;
  }
  async function loadDb() {
    try {
      await identify();
      const list = game.files.concat(game.others);
      if (list.length && !game.file) {
        // read every candidate file and start with the one that has the most usable codes (the game's own first)
        dbState = 'ready'; game.loading = true; render();
        await Promise.allSettled(list.map(fetchFile));
        const score = (n) => (game.got[n] ? game.got[n].cheats.length : -1) + (game.files.includes(n) ? 0.5 : 0);
        await loadFile(list.reduce((a, b) => (score(b) > score(a) ? b : a)));
      }
      dbState = 'ready';
    } catch (e) { dbState = 'error'; dbErr = T('查詢失敗：', 'Lookup failed: ') + (e.message || e); }
    render();
  }
  function renderFind() {
    if (!mem()) return '<p>' + T('這個主機的記憶體太大，暫時不支援搜尋數值（目前支援超任和 Game Boy）。可以用「這個遊戲的金手指」或在「使用中」貼上代碼。', "Value search isn't available for this console yet (it works for SNES and Game Boy). Use the cheats for this game, or paste codes under Active.") + '</p>';
    const n = search.cand ? search.cand.length : null;
    let h = '<p class="ch-dim">' + T('例如找金錢：輸入現在的錢「搜尋」，去花一點錢，再輸入新的數字「搜尋」，重複到只剩幾個位置。不知道確切數字（例如血條）就按「先記下」，之後用變大／變小／沒變來縮小範圍。', 'To find your money, say: enter the amount and press Search, spend some, enter the new amount and Search again, until only a few addresses are left. For values you cannot see as a number (a health bar), press Snapshot, then narrow it down with bigger / smaller / unchanged.') + '</p>';
    h += '<div class="ch-row">' + T('大小：', 'Size: ') + `<label><input type="radio" name="chsz" value="1" ${search.size === 1 ? 'checked' : ''} ${n !== null ? 'disabled' : ''}> 1 byte (0–255)</label> <label><input type="radio" name="chsz" value="2" ${search.size === 2 ? 'checked' : ''} ${n !== null ? 'disabled' : ''}> 2 bytes (0–65535)</label></div>`;
    h += '<div class="ch-row"><input type="number" min="0" max="65535" data-x="num" placeholder="' + T('數字', 'Number') + '"><button type="button" data-find="eq">' + T('搜尋', 'Search') + '</button>' + (n === null ? '<button type="button" data-find="start">' + T('不知道數字，先記下', 'Snapshot (unknown value)') + '</button>' : '') + '</div>';
    if (n !== null) {
      h += '<div class="ch-row">' + [['up', T('變大了', 'Bigger')], ['down', T('變小了', 'Smaller')], ['same', T('沒變', 'Unchanged')], ['diff', T('有變', 'Changed')]].map(([k, l]) => `<button type="button" data-find="${k}">${l}</button>`).join('') + '<button type="button" data-find="reset">' + T('重新開始', 'Start over') + '</button></div>';
      h += '<p class="ch-dim">' + esc(search.history.join(' · ')) + '</p>';
      h += '<p><b>' + T('剩下 ', '') + n + T(' 個位置', ' addresses left') + '</b></p>';
      if (n > 0 && n <= 40) {
        const ram = readRam();
        h += '<div class="ch-list">' + Array.from(search.cand).map((i) => `<div class="ch-item ch-addr"><code>${addrText(i)}</code><span>${T('現在', 'now')} ${val(ram, i)}</span><input type="number" min="0" max="${search.size === 2 ? 65535 : 255}" data-val="${i}" value="${val(ram, i)}"><button type="button" data-set="${i}">${T('改', 'Set')}</button><button type="button" data-lock="${i}">${T('鎖定', 'Lock')}</button></div>`).join('') + '</div>';
        h += '<p class="ch-dim">' + T('「改」只改一次；「鎖定」會一直保持這個數字（在「使用中」可以關掉）。', 'Set changes it once; Lock keeps it at that number (switch it off under Active).') + '</p>';
      } else if (n > 40) h += '<p class="ch-dim">' + T('再縮小一點，剩 40 個以下就會列出來。', 'Narrow it down to 40 or fewer to see them.') + '</p>';
    }
    return h;
  }
  function renderMine() {
    const list = cheatList();
    let h = '<div class="ch-list">' + (list.length ? list.map((c, i) => `<label class="ch-item"><input type="checkbox" data-mine="${i}" ${c.checked ? 'checked' : ''}><span>${esc(c.desc)}<small>${esc(c.code)}</small></span><button type="button" data-del="${i}" aria-label="remove">✕</button></label>`).join('') : '<p class="ch-dim">' + T('還沒有金手指。', 'No cheats yet.') + '</p>') + '</div>';
    const kinds = { snes: ['Game Genie、Pro Action Replay', 'Game Genie or Pro Action Replay', '7E0DBF63 / DD32-6DAD'], gb: ['Game Genie、GameShark', 'Game Genie or GameShark', '0105C0C0 / 00A-17B-C49'], nds: ['Action Replay', 'Action Replay', '02000000 00000063'] };
    const k = kinds[(window.SYSTEM || {}).id === 'gbc' ? 'gb' : (window.SYSTEM || {}).id] || kinds.snes;
    h += '<p>' + T('加入代碼（' + k[0] + '，多個用 + 連起來）：', 'Add a code (' + k[1] + '; join several with +):') + '</p>';
    h += '<div class="ch-row"><input data-x="desc" placeholder="' + T('說明', 'Name') + '"><input data-x="code" placeholder="' + k[2] + '"><button type="button" data-x="add">' + T('加入', 'Add') + '</button></div>';
    return h;
  }

  panel.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    try {
      if (d.tab) { tab = d.tab; render(); }
      else if (d.x === 'close') close();
      else if (d.x === 'retry') { dbState = 'idle'; game = null; render(); }
      else if (d.x === 'zh') translateDescs(b);
      else if (d.pick) {
        if (!game.files.includes(d.pick) && !game.others.includes(d.pick)) game.others.unshift(d.pick);
        pickText = '';
        const p = loadFile(d.pick); render();
        p.then(render, (x) => { dbState = 'error'; dbErr = x.message; render(); });
      }
      else if (d.x === 'add') {
        const code = panel.querySelector('[data-x=code]').value.trim(), desc = panel.querySelector('[data-x=desc]').value.trim() || code;
        if (code) { setCheat(desc, code.toUpperCase(), true); render(); }
      } else if (d.find) {
        if (d.find === 'eq') {
          const v = parseInt(panel.querySelector('[data-x=num]').value, 10);
          if (!(v >= 0 && v <= (search.size === 2 ? 65535 : 255))) return;
          act('eq', v);
        } else act(d.find);
        render();
      } else if (d.set || d.lock) {
        const i = +(d.set || d.lock), v = parseInt(panel.querySelector(`[data-val="${i}"]`).value, 10);
        if (v >= 0 && v <= (search.size === 2 ? 65535 : 255)) { writeValue(i, v, !!d.lock); setTimeout(render, 400); }
      } else if (d.del) { const c = cheatList()[+d.del]; if (c) removeCheat(c.code); render(); }
    } catch (x) { alert(x.message || x); }
  });
  panel.addEventListener('change', (e) => {
    const t = e.target, d = t.dataset;
    if (t.name === 'chsz') { search.size = +t.value; return; }
    if (d.x === 'file') { const p = loadFile(t.value); render(); p.then(render, (x) => { dbState = 'error'; dbErr = x.message; render(); }); }
    else if (d.cheat) { const c = game.cheats[+d.cheat]; setCheat(game.zh[c.desc] || c.desc, c.code, t.checked); }
    else if (d.mine) { const c = cheatList()[+d.mine]; if (c) { c.checked = t.checked; applyCheats(); } }
  });
  panel.addEventListener('input', (e) => {
    const x = e.target.dataset.x;
    if (x !== 'filter' && x !== 'pick') return;
    if (x === 'filter') filterText = e.target.value; else pickText = e.target.value;
    const pos = e.target.selectionStart; render();
    const f = panel.querySelector(`[data-x=${x}]`); if (f) { f.focus(); f.setSelectionRange(pos, pos); }
  });
  panel.addEventListener('keydown', (e) => {
    e.stopPropagation();   // typing here is not playing the game
    if (e.key === 'Enter' && e.target.dataset.x === 'num') panel.querySelector('[data-find=eq]').click();
  });

  function open() { panel.hidden = false; document.body.classList.add('cheats-open'); render(); }
  function close() { panel.hidden = true; document.body.classList.remove('cheats-open'); }
  for (const b of document.querySelectorAll('[data-cheats]')) b.addEventListener('click', () => (panel.hidden ? open() : close()));
  document.getElementById('lang').addEventListener('click', render);

  return {
    ready() { started = true; render(); },
    // for testing
    _readRam: readRam, _act: act, _search: search, _identify: identify, _crc32: crc32,
  };
})();

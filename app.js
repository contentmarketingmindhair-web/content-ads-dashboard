// MINDHAIR – แดชบอร์ดคอนเทนต์ & ยิงแอด (หน้าเว็บ)
{
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const thisMonth = () => today().slice(0, 7);
const num = v => { const n = parseFloat(String(v ?? '').replace(/[,฿\s]/g, '')); return isFinite(n) ? n : 0; };
const fmt = n => Math.round(n).toLocaleString('th-TH');
const baht = n => n == null ? '–' : '฿' + (Math.abs(n) < 100 && n % 1 ? n.toLocaleString('th-TH', {maximumFractionDigits: 2}) : fmt(n));
const ymd = s => s.split('-').map(Number);
const mLabel = m => { const [y, mo] = ymd(m); return new Date(y, mo - 1, 1).toLocaleDateString('th-TH', {month: 'short', year: '2-digit'}); };
/* ช่วงวันที่เลือกเอง แทนเดือน: 'R:yyyy-mm-dd:yyyy-mm-dd' */
const isR = m => typeof m === 'string' && m.startsWith('R:');
const rDay = d => new Date(d + 'T00:00').toLocaleDateString('th-TH', {day: 'numeric', month: 'short', year: '2-digit'});
const mLong = m => { if (isR(m)) { const [, f, t] = m.split(':'); return f === t ? rDay(f) : `${rDay(f)} – ${rDay(t)}`; } const [y, mo] = ymd(m); return new Date(y, mo - 1, 1).toLocaleDateString('th-TH', {month: 'long', year: 'numeric'}); };
const dLabel = d => { if (!d) return ''; const [y, m, dd] = ymd(d); return new Date(y, m - 1, dd).toLocaleDateString('th-TH', {day: 'numeric', month: 'short'}); };
const prevMonth = (m, k = 1) => { const [y, mo] = ymd(m); const d = new Date(y, mo - 1 - k, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); };
const safeUrl = u => /^https:\/\//i.test(u || '') ? u : '';
const PIN_KEY = 'cad_pin', CACHE_KEY = 'cad_cache_v1';
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} }, del(k) { try { localStorage.removeItem(k); } catch {} } };

// มือถือ: ใส่ชื่อคอลัมน์ให้แต่ละช่องของตาราง .stack
new MutationObserver(() => { for (const c of document.querySelectorAll('.stack td:not([data-l])')) { let i = 0, p = c; while ((p = p.previousElementSibling)) i += p.colSpan; c.dataset.l = c.closest('table').rows[0].cells[i]?.textContent || ''; } }).observe(document.body, {childList: true, subtree: true});

let D = null;
const SEL = new Set();   // คอนเทนต์ที่ติ๊กเลือกไว้ (ลบพร้อมกัน)               // ข้อมูลทั้งหมดจากหลังบ้าน
let editCode = null, dlgCode = null, csv = null, plan = [];

/* ---------------- API ---------------- */
async function api(action, ...args) {
  if (!window.CAD_API_URL) throw new Error('ยังไม่ได้ใส่ URL ของ Apps Script ใน config.js');
  const res = await fetch(window.CAD_API_URL, {
    method: 'POST', headers: {'Content-Type': 'text/plain;charset=utf-8'},
    body: JSON.stringify({action, args, pin: store.get(PIN_KEY) || ''})
  });
  const out = await res.json();
  if (!out.ok) { if (/PIN/.test(out.error || '')) showGate(out.error); throw new Error(out.error || 'เกิดข้อผิดพลาด'); }
  return out.data;
}
// คำสั่งอ่านข้อมูลที่หลายเมนูเรียกซ้ำกัน (เช่น ยอดจองเดือนเดียวกัน) ใช้ผลชุดเดียวกัน ไม่ยิงซ้ำ
const memo = new Map();
function capi(action, ...args) {
  const k = action + JSON.stringify(args);
  if (!memo.has(k)) memo.set(k, api(action, ...args).catch(e => { memo.delete(k); throw e; }));
  return memo.get(k);
}
function showGate(msg) {
  store.del(PIN_KEY); store.del(CACHE_KEY); oldClear();
  document.querySelectorAll('main > section').forEach(s => s.hidden = true);
  $('#gate').hidden = false; $('#who').textContent = ''; document.body.classList.add('locked'); document.body.classList.remove('lnbg');
  $('#pinErr').textContent = msg && !/ไม่ถูกต้อง/.test(msg) ? msg : (msg ? 'PIN ไม่ถูกต้อง' : '');
  $('#pin').focus();
}
$('#gate').addEventListener('submit', async e => {
  e.preventDefault(); const p = $('#pin').value.trim(); if (!p) return;
  store.set(PIN_KEY, p); $('#pin').value = ''; $('#pinErr').textContent = 'กำลังตรวจสอบ…';
  try { await load(); $('#gate').hidden = true; $('#pinErr').textContent = ''; document.body.classList.remove('locked'); } catch (err) { if (!/PIN/.test(err.message)) $('#pinErr').textContent = err.message; }
});

async function load() {
  const from = prevMonth(thisMonth(), 13);
  D = await api('bootstrap', from);
  memo.clear(); if (Date.now() - yAt > 60000) Y = null;
  store.set(CACHE_KEY, JSON.stringify(D));
  renderAll(); route();
  // โหลดล่วงหน้าเมนูที่ยังไม่ได้เปิด จะได้สลับเมนูแล้วเห็นข้อมูลทันที
  if (can('report') && !R) setTimeout(() => loadReport(), 0);
  if (can('content')) { setTimeout(prefetchSched, 0); oldInit(); setTimeout(hashAll, 20000); }
}
function warn(t) { $('#warn').hidden = !t; $('#warn').textContent = t || ''; }

/* ---------------- รหัสรูป: ใช้รวมคอนเทนต์ที่รูปเหมือนกัน (ลงหลายเพจ) ----------------
   ย่อรูปเหลือ 17x16 แล้วเทียบความสว่างช่องติดกัน (dHash 256 บิต) รูปเดียวกันที่ Facebook บีบอัดต่างกันยังได้ค่าใกล้กัน
   ทดสอบกับโพสต์จริง 564 โพสต์: รูปเดียวกัน (รวมแบบที่ต่างกันแค่ที่อยู่สาขาบนรูป) ห่างกัน 0-17 บิต รูปคนละรูปห่าง 38 บิตขึ้นไป
   คำนวณในเบราว์เซอร์ครั้งเดียว แล้วเก็บในเครื่องและส่งเก็บหลังบ้าน */
const IH_KEY = 'cad_ihash_v3', IH_DIST = 20, IH_W = 16;
let IH = {}; try { IH = JSON.parse(store.get(IH_KEY) || '{}') || {}; } catch { IH = {}; }
const ihFail = new Set(), ihBusy = new Set();
let ihTimer = null, ihSend = [];
async function imgHash(url) {
  const blob = await (await fetch(url)).blob(), bm = await createImageBitmap(blob);
  // วาดใหญ่ก่อน (ช่องละ 8x8 พิกเซล) แล้วเฉลี่ยความสว่างทั้งช่อง ค่าจึงไม่แกว่งตามขนาดหรือคุณภาพไฟล์
  const S = 8, W = IH_W + 1, cw = W * S, ch = IH_W * S;
  const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(cw, ch) : Object.assign(document.createElement('canvas'), {width: cw, height: ch});
  const x = cv.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(bm, 0, 0, cw, ch);
  const d = x.getImageData(0, 0, cw, ch).data, g = new Float32Array(W * IH_W);
  for (let py = 0; py < ch; py++) for (let px = 0; px < cw; px++) {
    const o = (py * cw + px) * 4;
    g[((py / S) | 0) * W + ((px / S) | 0)] += d[o] * .3 + d[o + 1] * .59 + d[o + 2] * .11;
  }
  let hex = '';
  for (let y = 0; y < IH_W; y++) {
    for (let i = 0; i < IH_W; i += 4) {
      let nib = 0;
      for (let j = i; j < i + 4; j++) nib = nib << 1 | (g[y * W + j] > g[y * W + j + 1] ? 1 : 0);
      hex += nib.toString(16);
    }
  }
  return hex;
}
function seedHashes(list) { for (const [id, h] of list) if (id && h && h.length === IH_W * IH_W / 4 && !IH[id]) IH[id] = h; }
/** คำนวณรหัสรูปที่ยังไม่มี (ทีละ 6 รูป) เสร็จแล้วเรียก done เพื่อวาดใหม่ */
const ihWait = new Set();
function ensureHashes(items, done, cap = Infinity) {
  const todo = items.filter(x => x.id && x.url && !IH[x.id] && !ihFail.has(x.id) && !ihBusy.has(x.id));
  // รูปที่อีกหน้ากำลังคำนวณอยู่: รอแล้ววาดหน้านี้ใหม่ด้วยเมื่อเสร็จ
  if (items.some(x => x.id && ihBusy.has(x.id))) ihWait.add(done);
  if (todo.length > cap) todo.length = cap;   // เกินนี้ทำต่อรอบหน้า (done วาดหน้าใหม่แล้วเรียกซ้ำเอง)
  if (!todo.length) return;
  todo.forEach(x => ihBusy.add(x.id));
  let i = 0;
  const work = async () => { while (i < todo.length) { const x = todo[i++]; try { IH[x.id] = await imgHash(x.url); ihSend.push({id: x.id, h: IH[x.id]}); } catch { ihFail.add(x.id); } ihBusy.delete(x.id); } };
  Promise.all(Array.from({length: 6}, work)).then(() => {
    store.set(IH_KEY, JSON.stringify(IH));
    const w = [...ihWait].filter(f => f !== done); ihWait.clear(); w.forEach(f => { try { f(); } catch {} });
    clearTimeout(ihTimer);
    ihTimer = setTimeout(() => { const l = ihSend.splice(0); if (l.length) api('saveHashes', l).catch(() => {}); }, 1500);
    done();
  });
}

/* ---------------- routing / roles ---------------- */
const views = ['dashboard', 'content', 'ads', 'ai', 'import', 'report', 'fresh', 'year', 'leads', 'orders', 'fix', 'line'];
const can = v => { const a = document.querySelector(`nav a[data-v="${v}"]`); const t = a && a.dataset.teams; return !t || (D && D.me && (D.me.team === 'admin' || t.split(' ').includes(D.me.team))); };
function route() {
  if (!D) return;
  document.querySelectorAll('nav a').forEach(a => a.hidden = !can(a.dataset.v));
  let v = location.hash.slice(1);
  if (!views.includes(v) || !can(v)) v = D.me.team === 'content' ? 'content' : D.me.team === 'ads' ? 'ads' : D.me.team === 'booking' ? 'leads' : 'dashboard';
  // "คอนเทนต์ใหม่" ใช้หน้าเดียวกับ "ผลแอดรายคอนเทนต์" แต่เลือกเฉพาะคอนเทนต์ที่โพสต์ในช่วงนั้น
  const sec = v === 'fresh' ? 'report' : v;
  for (const x of views) if (x !== 'fresh') $('#v-' + x).hidden = x !== sec;
  if (sec === 'report') setReportMode(v === 'fresh');
  if (sec === 'year') loadYear();
  if (sec === 'ai') openAi();
  document.body.classList.toggle('lnbg', sec === 'line');
  if (sec === 'line') openLine();
  document.querySelectorAll('nav a').forEach(a => a.dataset.v === v ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
}
addEventListener('hashchange', route);
const TEAM_TH = {admin: 'หัวหน้าฝ่าย', content: 'ทีมคอนเทนต์', ads: 'ทีมยิงแอด', exec: 'ผู้บริหาร', booking: 'แอดมินรับจอง'};
const isBk = () => !!(D && D.me && D.me.team === 'booking');

/* ---------------- helpers ---------------- */
const pageMap = () => Object.fromEntries(D.pages.map(p => [p.page_id, p]));
const pname = id => (pageMap()[id] || {}).short || 'ไม่ระบุสาขา';
const byCode = () => Object.fromEntries(D.contents.map(c => [c.code, c]));
function agg(rows) {
  const a = {spend: 0, msgs: 0, bookings: 0};
  for (const r of rows) { a.spend += num(r.spend); a.msgs += num(r.msgs); a.bookings += num(r.bookings); }
  a.cpm = a.msgs ? a.spend / a.msgs : null; a.cpb = a.bookings ? a.spend / a.bookings : null;
  return a;
}
const statsIn = (m, pg) => D.stats.filter(s => s.month === m && (!pg || s.page_id === pg));
const contentsIn = (m, pg) => D.contents.filter(c => (c.date || '').startsWith(m) && (!pg || c.page_id === pg));
function monthsAll() {
  const s = new Set([thisMonth()]);
  D.contents.forEach(c => c.date && s.add(c.date.slice(0, 7)));
  D.stats.forEach(x => s.add(x.month));
  return [...s].sort().reverse();
}
function fillSelect(sel, opts, keep) {
  const cur = keep ?? sel.value;
  const head = sel.dataset.head ?? (sel.dataset.head = [...sel.options].filter(o => o.value === '').map(o => o.outerHTML).join(''));
  sel.innerHTML = head + opts.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('');
  if ([...sel.options].some(o => o.value === cur)) sel.value = cur;
}
/* ตัวเลือกเดือน + "กำหนดช่วงเอง" (มีช่องวันเริ่ม/วันจบ #<p>From #<p>To ต่อท้าย) */
const R_OPT = ['__r', 'กำหนดช่วงเอง…'];
function mOf(p) {
  const v = $('#' + p + 'Month').value; $('#' + p + 'Range').hidden = v !== '__r';
  if (v !== '__r') return v;
  const f = $('#' + p + 'From').value, t = $('#' + p + 'To').value;
  return f && t ? 'R:' + (f <= t ? f + ':' + t : t + ':' + f) : '';
}
function rangeInit(p, reload) {
  const sel = $('#' + p + 'Month'), prev = {v: sel.value};
  sel.addEventListener('change', () => {
    if (sel.value === '__r' && !$('#' + p + 'From').value) {
      const m = /^\d{4}-\d{2}$/.test(prev.v) ? prev.v : thisMonth();
      $('#' + p + 'From').value = m + '-01'; $('#' + p + 'To').value = m === thisMonth() ? today() : lastDay(m);
    }
    prev.v = sel.value;
  }, true);
  $('#' + p + 'From').onchange = $('#' + p + 'To').onchange = reload;
}
const caseArg = (m, pg) => isR(m) ? {month: '', from: m.slice(2, 12), to: m.slice(13, 23), page_id: pg} : {month: m, page_id: pg};
const stTag = s => `<span class="tag ${s === 'กำลังยิง' ? 'go' : s === 'เลือกยิงแล้ว' ? 'pick' : s === 'รอยิงแอด' ? 'wait' : s === 'หยุดยิง' ? 'stop' : ''}">${esc(s || 'รอยิงแอด')}</span>`;
function chg(cur, prev, better = 'up') {
  if (cur == null || !prev) return '';
  const p = (cur - prev) / prev * 100; if (!isFinite(p)) return '';
  const cls = better === 'none' ? '' : ((better === 'up') === (p >= 0) ? 'up' : 'dn');
  return `<small class="${cls}">${p >= 0 ? '+' : ''}${p.toFixed(0)}% จากเดือนก่อน</small>`;
}
const thumb = (c, cls = '') => { const u = safeUrl(c.thumb); const t = isVideo(c) ? '<span class="play" aria-hidden="true">▶</span>' : ''; return u ? `<a class="th ${cls}" href="${esc(fbUrl(c.url) || u)}" target="_blank" rel="noopener" tabindex="-1" aria-hidden="true"><img src="${esc(u)}" alt="" loading="lazy" referrerpolicy="no-referrer">${t}</a>` : `<span class="th none ${cls}" aria-hidden="true">ไม่มีรูป</span>`; };
addEventListener('error', e => { const i = e.target; if (i.tagName === 'IMG' && i.closest('.th')) { i.closest('.th').classList.add('none'); i.remove(); } }, true);
/* ลิงก์โพสต์: แบบเก่า facebook.com/<page>_<post> เปิดในแอป Facebook บนมือถือไม่ได้ เปลี่ยนเป็น facebook.com/<page>/posts/<post> */
const fbUrl = u => { const m = String(u || '').match(/^https:\/\/www\.facebook\.com\/(\d+)_(\d+)\/?$/); return m ? `https://www.facebook.com/${m[1]}/posts/${m[2]}` : safeUrl(u); };
const rowLink = c => {
  if (notYetLive(c)) return `${esc(c.title)} <span class="tag wait" title="โพสต์ที่ตั้งเวลาไว้ จะเปิดดูได้เมื่อถึงเวลาโพสต์">ยังไม่ถึงเวลาโพสต์</span>`;
  const u = fbUrl(c.url); return u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(c.title)}</a>` : esc(c.title);
};

/* ---------------- dashboard ---------------- */
function renderDash() {
  const ms = monthsAll();
  fillSelect($('#dMonth'), ms.map(m => [m, mLong(m)]), $('#dMonth').value || ms[0]);
  fillSelect($('#dPage'), D.pages.map(p => [p.page_id, p.short]));
  const m = $('#dMonth').value, pg = $('#dPage').value, pm = prevMonth(m);
  const sr = statsIn(m, pg), a = agg(sr), pa = agg(statsIn(pm, pg));
  const tracked = agg(sr.filter(s => s.code));
  const cp = contentsIn(m, pg), cpPrev = contentsIn(pm, pg).length;
  const sold = new Set(sr.filter(s => s.code && num(s.bookings) > 0).map(s => s.code));
  const soldPrev = new Set(statsIn(pm, pg).filter(s => s.code && num(s.bookings) > 0).map(s => s.code));
  $('#dHead').textContent = `${mLong(m)}${pg ? ' · ' + pname(pg) : ''}: จอง ${fmt(a.bookings)} คน จาก ${fmt(cp.length)} คอนเทนต์ที่ลง`;
  $('#dSub').textContent = a.spend ? `ค่าแอด ${baht(a.spend)} ได้ทัก ${fmt(a.msgs)} ครั้ง ต้นทุนต่อจอง ${baht(a.cpb)} · มีคอนเทนต์ที่ขายได้ ${fmt(sold.size)} ตัว` : 'ยังไม่มีผลแอดของเดือนนี้';
  const k = [
    ['ยอดจองรวม (คน)', fmt(a.bookings), chg(a.bookings, pa.bookings), 1],
    ['จองออร์แกนิก (ทักมาเอง)', fmt(organicConv(m, pg)), (D.leads || []).length ? '<small>จากไฟล์ศูนย์ข้อมูลลูกค้า</small>' : '<small>ยังไม่มีข้อมูล ดูเมนู "แอดมินรับจอง"</small>'],
    ['จองจากคอนเทนต์ที่บันทึก', fmt(tracked.bookings), a.bookings ? `<small>${Math.round(tracked.bookings / a.bookings * 100)}% ของทั้งหมด</small>` : ''],
    ['คอนเทนต์ที่ลง', fmt(cp.length), chg(cp.length, cpPrev)],
    ['คอนเทนต์ที่ขายได้', fmt(sold.size), chg(sold.size, soldPrev.size)],
    ['ค่าแอด', baht(a.spend), chg(a.spend, pa.spend, 'none')],
    ['ต้นทุนต่อทัก', baht(a.cpm), chg(a.cpm, pa.cpm, 'down')],
    ['ต้นทุนต่อจอง', baht(a.cpb), chg(a.cpb, pa.cpb, 'down')]
  ];
  $('#kpis').innerHTML = k.map(([l, v, c, hot]) => `<div class="kpi${hot ? ' hot' : ''}"><span>${l}</span><div class="num">${v}</div>${c}</div>`).join('');

  // แยกสาขา
  const pages = pg ? D.pages.filter(p => p.page_id === pg) : D.pages;
  const br = pages.map(p => ({p, n: contentsIn(m, p.page_id).length, x: agg(statsIn(m, p.page_id)), t: agg(statsIn(m, p.page_id).filter(s => s.code))})).sort((a, b) => b.x.bookings - a.x.bookings);
  const mxb = Math.max(1, ...br.map(r => r.x.bookings));
  $('#branchTbl').innerHTML = `<thead><tr><th>สาขา</th><th class="n">คอนเทนต์ที่ลง</th><th class="n">ค่าแอด</th><th class="n">ทัก</th><th>ยอดจอง (คน)</th><th class="n">จองออร์แกนิก</th><th class="n">จองจากคอนเทนต์</th><th class="n">ต้นทุน/ทัก</th><th class="n">ต้นทุน/จอง</th></tr></thead><tbody>${
    br.map(r => `<tr><td>${esc(r.p.short)}</td><td class="n">${fmt(r.n)}</td><td class="n">${baht(r.x.spend)}</td><td class="n">${fmt(r.x.msgs)}</td><td><div class="bl"><div class="b s" style="width:${r.x.bookings / mxb * 60}%"></div><span class="num">${fmt(r.x.bookings)}</span></div></td><td class="n">${fmt(organicConv(m, r.p.page_id))}</td><td class="n">${fmt(r.t.bookings)}</td><td class="n">${baht(r.x.cpm)}</td><td class="n">${baht(r.x.cpb)}</td></tr>`).join('')
  }</tbody>${pg ? '' : `<tfoot><tr><td>รวม</td><td class="n">${fmt(cp.length)}</td><td class="n">${baht(a.spend)}</td><td class="n">${fmt(a.msgs)}</td><td>${fmt(a.bookings)}</td><td class="n">${fmt(organicConv(m, ''))}</td><td class="n">${fmt(tracked.bookings)}</td><td class="n">${baht(a.cpm)}</td><td class="n">${baht(a.cpb)}</td></tr></tfoot>`}`;

  // แนวโน้ม
  const t = []; for (let i = 5; i >= 0; i--) { const mm = prevMonth(m, i); t.push([mm, agg(statsIn(mm, pg)), contentsIn(mm, pg).length]); }
  const mb = Math.max(1, ...t.map(([, x]) => x.bookings)), msp = Math.max(1, ...t.map(([, x]) => x.spend));
  $('#trend').innerHTML = t.map(([mm, x, n]) => `<div class="row"><span class="lab">${mLabel(mm)}<br><small class="mute">${n} คอนเทนต์</small></span><div class="trk">
    <div class="bl"><div class="b s" style="width:${x.bookings / mb * 70}%"></div><span class="num">${fmt(x.bookings)}</span> จอง</div>
    <div class="bl"><div class="b c" style="width:${x.spend / msp * 70}%"></div><span class="num">${baht(x.spend)}</span> ค่าแอด</div></div></div>`).join('');

  // คอนเทนต์
  const bc = byCode();
  const per = {}; sr.filter(s => s.code).forEach(s => (per[s.code] = per[s.code] || []).push(s));
  const top = Object.entries(per).map(([code, rows]) => ({c: bc[code] || findC(code) || {code, title: '(ไม่พบคอนเทนต์)'}, ...agg(rows)})).sort((x, y) => y.bookings - x.bookings || x.spend - y.spend);
  const mx = Math.max(1, ...top.map(r => r.bookings));
  $('#topBars').innerHTML = top.length ? top.slice(0, 8).map(r => `<div class="row"><span class="lab withth">${thumb(r.c, 'sm')}<span><span class="code">${esc(r.c.code)}</span><br><small class="mute">${esc(pname(r.c.page_id))}</small></span></span><div class="trk"><div class="bl"><div class="b s" style="width:${r.bookings / mx * 60}%"></div><span class="num">${fmt(r.bookings)}</span> จอง · ${baht(r.cpb)}/จอง</div><div class="mute">${esc(r.c.title)}</div></div></div>`).join('') : '<div class="empty">ยังไม่มีแอดที่จับคู่กับคอนเทนต์ในเดือนนี้</div>';
  $('#topTbl').innerHTML = top.length ? `<thead><tr><th>คอนเทนต์</th><th>สาขา</th><th>วันที่ลง</th><th class="n">ค่าแอด</th><th class="n">ทัก</th><th class="n">จอง</th><th class="n">ต้นทุน/ทัก</th><th class="n">ต้นทุน/จอง</th></tr></thead><tbody>${
    top.map(r => `<tr><td style="min-width:260px"><div class="withth">${thumb(r.c, 'sm')}<div><span class="code">${esc(r.c.code)}</span> <span class="clamp2">${rowLink(r.c)}</span></div></div></td><td>${esc(pname(r.c.page_id))}</td><td>${dLabel(r.c.date)}</td><td class="n">${baht(r.spend)}</td><td class="n">${fmt(r.msgs)}</td><td class="n"${r.bookings ? ' style="color:var(--acc);font-weight:700"' : ''}>${fmt(r.bookings)}</td><td class="n">${baht(r.cpm)}</td><td class="n">${baht(r.cpb)}</td></tr>`).join('')}</tbody>`
    : '<tbody><tr><td class="empty" style="border:0">ยังไม่มีผลแอดที่จับคู่กับคอนเทนต์ในเดือนนี้</td></tr></tbody>';
  $('#syncNote').textContent = D.lastSync ? `ดึงผลแอดจาก Meta ล่าสุด ${D.lastSync.replace('T', ' ')}${D.lastSyncNote ? ' · ปัญหา: ' + D.lastSyncNote : ''}` : 'ยังไม่เคยดึงผลแอดจาก Meta';
}
$('#dMonth').onchange = renderDash; $('#dPage').onchange = renderDash;

/* ---------------- content team ---------------- */
function extractPostId(u, pageId) {
  if (!u) return '';
  let m = u.match(/story_fbid=(\d+)/); const id = u.match(/[?&]id=(\d+)/);
  if (m) return (id ? id[1] : pageId) + '_' + m[1];
  m = u.match(/\/(?:posts|videos|reel|permalink)\/(\d{6,})/) || u.match(/[?&](?:fbid|v)=(\d{6,})/);
  return m ? (pageId ? pageId + '_' : '') + m[1] : '';
}
$('#fUrl').addEventListener('input', () => {
  const id = extractPostId($('#fUrl').value, $('#fPage').value);
  if (id && !$('#fPostId').value) { $('#fPostId').value = id; $('#fPostHint').textContent = 'ดึง Post ID จากลิงก์ให้แล้ว ตรวจสอบก่อนบันทึก (ลิงก์ที่เป็น pfbid ดึงไม่ได้ ให้คัดลอก ID เอง)'; }
});
let fMode = store.get('cad_fmode') || 'new';
function setMode(m) {
  fMode = m; store.set('cad_fmode', m);
  $('#cForm').classList.toggle('newmode', m === 'new' && !editCode);
  const wide = m === 'new' && !editCode;
  $('#cDlg').classList.toggle('wide', wide); $('#cSide').hidden = !wide;
  if (wide && $('#cDlg').open) { loadHist(); loadQueue(); }
  document.querySelectorAll('[data-fm]').forEach(b => { const on = b.dataset.fm === m; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  $('#cSave').textContent = editCode ? 'บันทึกการแก้ไข' : (m === 'new' ? 'อัปโหลดและโพสต์' : 'บันทึกคอนเทนต์');
}
document.querySelectorAll('[data-fm]').forEach(b => b.onclick = () => { setMode(b.dataset.fm); $('#cMsg').textContent = ''; });
let fList = [];
function resetForm() {
  const page = $('#fPage').value;
  $('#cForm').reset(); $('#fDate').value = today(); editCode = null; if (page) $('#fPage').value = page;
  $('#cForm').classList.remove('editing'); $('#cFormTitle').textContent = 'เพิ่มคอนเทนต์ใหม่';
  $('#fPostHint').textContent = 'วางลิงก์โพสต์แล้วระบบจะลองดึง Post ID ให้';
  setFiles([]); $('#fAtPick').hidden = true; $('#cRes').hidden = true; $('#cRes').innerHTML = '';
  syncAll(); setMode(fMode);
}
$('#cAdd').onclick = () => { resetForm(); if (selDay) $('#fDate').value = selDay; $('#cMsg').textContent = ''; $('#cDlg').showModal(); if (fMode === 'new') { loadHist(); loadQueue(); } (fMode === 'new' ? $('#fFiles') : $('#fTitle')).focus(); };
$('#cCancel').onclick = () => { if (!busy) $('#cDlg').close(); };
$('#cDlg').addEventListener('cancel', e => { if (busy) e.preventDefault(); });

/* เลือกเพจ */
function renderPagePick() {
  const box = $('#fPages'), on = new Set([...box.querySelectorAll('input:checked')].map(i => i.value));
  box.innerHTML = D.pages.map(p => `<label class="chk"><input type="checkbox" value="${esc(p.page_id)}"${on.has(p.page_id) ? ' checked' : ''}> ${esc(p.short)}${p.ig ? ' <small title="มีอินสตาแกรม">📷</small>' : ''}</label>`).join('');
  syncSplit();
}
/* อินสตาแกรม: บอกว่าเพจที่ติ๊กจะลงไอจีบัญชีไหน */
const igOf = id => (D.pages.find(p => p.page_id === id) || {}).ig || '';
function syncIg() {
  const on = [...$('#fPages').querySelectorAll('input:checked')].map(i => i.value), with_ = on.filter(igOf);
  const vid = fList.some(f => f.type.startsWith('video/'));
  let h = '';
  if (!$('#fIg').checked) h = 'สาขาที่มี 📷 ลงอินสตาแกรมพร้อมกันได้';
  else if (!on.length) h = 'ติ๊กเพจก่อน ระบบจะลงไอจีของสาขาที่มี 📷';
  else if (!with_.length) h = 'เพจที่เลือกยังไม่มีอินสตาแกรม';
  else h = `จะลงไอจี ${with_.length} บัญชี: ${with_.map(id => pname(id)).join(', ')}` + (on.length > with_.length ? ` (สาขาอื่นไม่มีไอจี)` : '') +
    (vid ? ' · วิดีโอจะลงเป็นรีล' : ' · รูปต้องเป็นแนวตั้ง 4:5 ถึงแนวนอน 1.91:1');
  $('#fIgHint').textContent = h;
}
$('#fIg').onchange = syncIg;
function syncAll() {
  const all = [...$('#fPages').querySelectorAll('input')], n = all.filter(i => i.checked).length;
  $('#fAll').checked = all.length > 0 && n === all.length; $('#fAll').indeterminate = n > 0 && n < all.length;
  syncIg();
}
$('#fAll').onchange = () => { $('#fPages').querySelectorAll('input').forEach(i => i.checked = $('#fAll').checked); syncAll(); };
$('#fPages').addEventListener('change', syncAll);
/* ตัวเลือกวันเวลาตั้งโพสต์: แถบวัน 29 วันข้างหน้า + เวลาที่ใช้บ่อย + เลือกเอง (ทุก 5 นาที) เก็บค่าใน #fAt แบบ yyyy-mm-ddThh:mm */
const AT_TIMES = ['08:00', '09:00', '10:00', '11:30', '12:00', '15:00', '17:00', '18:00', '19:00', '19:30', '20:00', '21:00'];
const AT_DOW = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
const atKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const atMin = () => Date.now() + 15 * 60e3, atMax = () => Date.now() + 29 * 86400e3;
/* จำนวนคอนเทนต์ที่ตั้งเวลารอโพสต์ต่อวัน แยกประเภท (โพสต์เดียวกันหลายเพจนับเป็น 1) */
/* คิวตั้งเวลาใช้ชุดเดียวกันทั้งปฏิทินและการ์ดทางขวา: แสดงชุดล่าสุดที่หลังบ้านเก็บไว้ทันที แล้วเช็กสดกับ Facebook ตามมา */
let atQ = null, SQ = null, sqLive = 0, sqBusy = null;
function useSched(r, live) {
  if (!r || !r.items) return;
  SQ = r; if (live) sqLive = Date.now();
  const bc = D ? byCode() : {}, g = new Map();
  r.items.forEach(x => { const k = x.at + '|' + x.message, t = (bc[x.code] || {}).type;
    if (!g.has(k)) g.set(k, {day: atKey(new Date(x.at * 1000)), type: t || ''}); else if (t && !g.get(k).type) g.get(k).type = t; });
  atQ = {}; g.forEach(v => { const d = atQ[v.day] ??= {}, t = v.type || 'ไม่ระบุประเภท'; d[t] = (d[t] || 0) + 1; });
  if (!$('#fAtPick').hidden) renderAtPick();
  if ($('#cDlg').open) renderQueue(r, !live);
}
async function prefetchSched() { if (SQ) return; try { const r = await api('scheduledPostsLast'); if (!SQ) useSched(r, false); } catch (e) {} }
function refreshSched(force) {
  if (sqBusy) return sqBusy;
  if (!force && sqLive && Date.now() - sqLive < 120e3) return Promise.resolve(SQ);
  return sqBusy = api('scheduledPosts').then(r => { useSched(r, true); return r; }).finally(() => { sqBusy = null; });
}
async function loadAtQ(force) {
  if (SQ) useSched(SQ, false); else prefetchSched();
  try { await refreshSched(force); } catch (e) { atQ = atQ || {}; if (!$('#fAtPick').hidden) renderAtPick(); }
}
const atQSum = day => Object.values((atQ || {})[day] || {}).reduce((a, b) => a + b, 0);
const atQText = day => Object.entries((atQ || {})[day] || {}).sort((a, b) => b[1] - a[1]).map(([t, n]) => `${t} ${n}`).join(' · ');
function renderAtPick() {
  const v = $('#fAt').value || '', day = v.slice(0, 10), tm = v.slice(11, 16), now = new Date();
  let h = '';
  for (let i = 0; i < 30; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i), k = atKey(d);
    const off = new Date(`${k}T23:59`).getTime() < atMin() || d.getTime() > atMax();
    const top = i === 0 ? 'วันนี้' : i === 1 ? 'พรุ่งนี้' : AT_DOW[d.getDay()];
    const mon = i === 0 || d.getDate() === 1 ? d.toLocaleDateString('th-TH', {month: 'short'}) : '';
    const qn = atQSum(k);
    h += `<button type="button" role="option" aria-selected="${k === day}" class="atday${k === day ? ' on' : ''}${d.getDay() % 6 === 0 ? ' we' : ''}" data-day="${k}"${off ? ' disabled' : ''}${qn ? ` title="รอโพสต์ ${esc(atQText(k))}"` : ''}><small>${top}</small><b>${d.getDate()}</b><small>${mon}</small>${qn ? `<i class="atn">${qn}</i>` : ''}</button>`;
  }
  $('#atDays').innerHTML = h;
  const ok = t => { const x = new Date(`${day}T${t}`).getTime(); return x >= atMin() && x <= atMax(); };
  $('#atTimes').innerHTML = AT_TIMES.map(t => `<button type="button" role="option" aria-selected="${t === tm}" class="attime${t === tm ? ' on' : ''}" data-tm="${t}"${ok(t) ? '' : ' disabled'}>${t}</button>`).join('');
  if (!$('#atH').options.length) {
    $('#atH').innerHTML = Array.from({length: 24}, (_, i) => `<option>${pad(i)}</option>`).join('');
    $('#atM').innerHTML = Array.from({length: 12}, (_, i) => `<option>${pad(i * 5)}</option>`).join('');
  }
  $('#atH').value = tm.slice(0, 2); $('#atM').value = pad(Math.round(+tm.slice(3, 5) / 5) * 5 % 60);
  const at = new Date(v), diff = at - Date.now(), bad = !v || diff < 15 * 60e3 || diff > 29 * 86400e3;
  const rel = diff < 86400e3 ? `อีก ${Math.floor(diff / 3600e3)} ชม. ${Math.round(diff % 3600e3 / 60e3)} นาที` : `อีก ${Math.round(diff / 86400e3)} วัน`;
  $('#atSum').className = 'atsum' + (bad ? ' bad' : '');
  $('#atSum').innerHTML = !v ? 'เลือกวันและเวลา' : bad ? `⚠ ${esc(at.toLocaleString('th-TH', {weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'}))} น. · ตั้งได้ตั้งแต่ 15 นาทีข้างหน้า ถึง 29 วัน`
    : `📅 จะโพสต์ <b>${esc(at.toLocaleDateString('th-TH', {weekday: 'long', day: 'numeric', month: 'long'}))}</b> เวลา <b>${tm} น.</b> <span>(${rel})</span>`;
  $('#atQ').innerHTML = !day ? '' : atQ === null ? '<span class="mute">กำลังเช็กคอนเทนต์ที่ตั้งเวลาไว้…</span>'
    : (dl => atQSum(day) ? `🗂 ${dl} มีคอนเทนต์รอโพสต์ <b>${atQSum(day)}</b> ชิ้น: ${esc(atQText(day))}` : `🗂 ${dl} ยังไม่มีคอนเทนต์ตั้งเวลาไว้`)(esc(new Date(`${day}T12:00`).toLocaleDateString('th-TH', {weekday: 'short', day: 'numeric', month: 'short'})));
  const sel = $('#atDays .on'); if (sel && !renderAtPick.scrolled) { sel.scrollIntoView({block: 'nearest', inline: 'center'}); renderAtPick.scrolled = true; }
}
function setAt(day, tm) { $('#fAt').value = `${day}T${tm}`; renderAtPick(); }
$('#atDays').onclick = e => { const b = e.target.closest('[data-day]'); if (!b || b.disabled) return;
  let tm = $('#fAt').value.slice(11, 16) || '09:00';
  if (new Date(`${b.dataset.day}T${tm}`).getTime() < atMin()) { const n = new Date(atMin() + 5 * 60e3); tm = `${pad(n.getHours())}:${pad(Math.ceil(n.getMinutes() / 5) * 5 % 60)}`; if (n.getMinutes() > 55) tm = `${pad((n.getHours() + 1) % 24)}:00`; }
  setAt(b.dataset.day, tm); };
$('#atTimes').onclick = e => { const b = e.target.closest('[data-tm]'); if (b && !b.disabled) setAt($('#fAt').value.slice(0, 10), b.dataset.tm); };
$('#atH').onchange = $('#atM').onchange = () => setAt($('#fAt').value.slice(0, 10), `${$('#atH').value}:${$('#atM').value}`);
document.querySelectorAll('[name=fWhen]').forEach(r => r.onchange = () => {
  const later = $('[name=fWhen]:checked').value === 'later'; $('#fAtPick').hidden = !later;
  if (later && !$('#fAt').value) { const d = new Date(Date.now() + 3600e3); d.setMinutes(0, 0, 0); $('#fAt').value = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:00`; }
  if (later) { renderAtPick(); loadAtQ(); }
});

/* ไฟล์ */
/* ไฟล์ที่เลือกเก็บไว้ใน fList ลากวางหรือกดเลือกเพิ่มได้หลายรอบ และกด × เพื่อเอาออกทีละไฟล์ */
const OK_FILE = f => /^image\/(jpeg|png|webp|gif)$/.test(f.type) || f.type.startsWith('video/');
/* แยกรูปตามสาขา: เดาสาขาจากชื่อไฟล์ (ชื่อย่อสาขาภาษาไทย หรือชื่ออังกฤษ) เลือกคำที่ยาวที่สุดที่เจอ แก้เองได้ทีละไฟล์ */
const KW_EN = {'ท่าพระ': ['thapra', 'thaphra'], 'บางกะปิ': ['bangkapi'], 'ปิ่นเกล้า': ['pinklao'], 'อ่อนนุช': ['onnut'], 'รามอินทรา': ['ramintra', 'raminthra'],
  'สมุทรปราการ': ['samutprakan', 'samutprakarn'], 'วงศ์สว่าง': ['wongsawang'], 'รังสิต': ['rangsit'], 'งามวงศ์วาน': ['ngamwongwan'], 'ชลบุรี': ['chonburi'],
  'นครปฐม': ['nakhonpathom', 'nakornpathom'], 'สุวรรณภูมิ': ['suvarnabhumi', 'suvarnabhum']};
const kwNorm = s => String(s || '').normalize('NFC').toLowerCase().replace(/[\s_\-.()[\]]+/g, '');
/* คำย่อท้ายชื่อไฟล์ (หลัง _ ตัวสุดท้าย) เช่น "..._ปิ.jpg" ต้องตรงทั้งคำ เพราะ "ปิ" ซ้อนอยู่ใน "ปิ่น" และ "วงศ์" อยู่ใน "งามวงศ์วาน" */
const KW_TAIL = {'ท่าพระ': ['พระ'], 'บางกะปิ': ['ปิ', 'กะปิ'], 'ปิ่นเกล้า': ['ปิ่น'], 'อ่อนนุช': ['อ่อน'], 'รามอินทรา': ['ราม'],
  'สมุทรปราการ': ['ปราการ'], 'วงศ์สว่าง': ['วงศ์', 'สว่าง'], 'รังสิต': [], 'งามวงศ์วาน': ['งาม'], 'ชลบุรี': ['ชล'], 'นครปฐม': ['ปฐม'], 'สุวรรณภูมิ': ['สุวรรณ']};
function guessPage(name) {
  const base = name.replace(/\.[a-z0-9]+$/i, ''), cut = base.lastIndexOf('_');
  if (cut >= 0) {
    const tail = kwNorm(base.slice(cut + 1));
    const hit = tail && D.pages.find(p => [p.short, ...(KW_TAIL[p.short] || []), ...(KW_EN[p.short] || [])].some(k => kwNorm(k) === tail));
    if (hit) return hit.page_id;
  }
  const n = kwNorm(base); let best = '', len = 0;
  for (const p of D.pages) for (const k of [p.short, ...(KW_EN[p.short] || [])].map(kwNorm)) if (k && k.length > len && n.includes(k)) { best = p.page_id; len = k.length; }
  return best;
}
const fKey = f => f.name + '|' + f.size;
let fPick = {};   // สาขาที่เลือกเองต่อไฟล์ (ทับค่าที่เดาจากชื่อไฟล์)
const pidOf = f => fKey(f) in fPick ? fPick[fKey(f)] : guessPage(f.name);
const isSplit = () => $('#fSplit').checked;
function setFiles(fs) {
  const before = fList.length;
  fList = fs.filter(OK_FILE).slice(0, 40);
  if (!fList.length) fPick = {};
  // ลากมาหลายไฟล์ทีเดียว และทุกไฟล์มีชื่อสาขาคนละสาขา: เปิดแยกรูปตามสาขาให้เอง
  if (!before && fList.length > 1 && !isSplit()) { const ids = fList.map(pidOf); if (ids.every(Boolean) && new Set(ids).size > 1) $('#fSplit').checked = true; }
  const dt = new DataTransfer(); fList.forEach(f => dt.items.add(f)); $('#fFiles').files = dt.files;
  showFiles(); syncSplit();
}
/* โหมดแยกรูป: เพจที่จะโพสต์ = สาขาของไฟล์ (ติ๊กให้อัตโนมัติ แก้ที่ตัวเลือกใต้รูปแทน) */
function syncSplit() {
  const on = isSplit(), h = $('#fSplitHint');
  $('#fPrev').classList.toggle('split', on);
  $('#fPages').querySelectorAll('input').forEach(i => { i.disabled = on; }); $('#fAll').disabled = on;
  h.hidden = !on;
  if (!on) { syncAll(); return; }
  const by = {}; let miss = 0;
  fList.forEach(f => { const id = pidOf(f); if (id) (by[id] = by[id] || []).push(f); else miss++; });
  $('#fPages').querySelectorAll('input').forEach(i => { i.checked = !!by[i.value]; });
  const list = D.pages.filter(p => by[p.page_id]).map(p => `${p.short} ${by[p.page_id].length} ไฟล์`);
  h.textContent = !fList.length ? 'ตั้งชื่อไฟล์ให้มีชื่อสาขา เช่น โปรปีใหม่-บางกะปิ.jpg แล้วระบบจะจับคู่ให้' :
    (list.length ? `จะโพสต์ลง ${list.length} เพจ: ${list.join(', ')}` : 'ยังไม่มีไฟล์ที่จับคู่สาขาได้') + (miss ? ` · มี ${miss} ไฟล์ที่หาชื่อสาขาไม่เจอ เลือกสาขาใต้รูปก่อนโพสต์` : '');
  syncAll();
}
$('#fSplit').onchange = () => { showFiles(); syncSplit(); };
$('#fFiles').onchange = () => {
  // ไฟล์ที่เลือกจากหน้าต่างเลือกไฟล์ ต่อท้ายไฟล์เดิม (ไม่ทับ)
  const add = [...$('#fFiles').files].filter(f => !fList.some(g => g.name === f.name && g.size === f.size));
  setFiles(fList.concat(add));
};
const drop = $('#fDrop');
['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); if (ev === 'drop' || !drop.contains(e.relatedTarget)) drop.classList.remove('over'); }));
drop.addEventListener('drop', e => {
  const fs = [...(e.dataTransfer?.files || [])], bad = fs.filter(f => !OK_FILE(f)).length;
  setFiles(fList.concat(fs.filter(f => !fList.some(g => g.name === f.name && g.size === f.size))));
  $('#cMsg').textContent = bad ? 'ข้ามไฟล์ที่ไม่ใช่รูปหรือวิดีโอ ' + bad + ' ไฟล์' : '';
});
// วางไฟล์พลาดนอกช่อง ไม่ให้เบราว์เซอร์เปิดไฟล์แทนหน้าเว็บ
$('#cDlg').addEventListener('dragover', e => e.preventDefault());
$('#cDlg').addEventListener('drop', e => e.preventDefault());
function showFiles() {
  const fs = fList, split = isSplit();
  const opts = '<option value="">เลือกสาขา…</option>' + D.pages.map(p => `<option value="${esc(p.page_id)}">${esc(p.short)}</option>`).join('');
  $('#fDrop').classList.toggle('has', fs.length > 0);
  $('#fDropT').textContent = fs.length ? 'เลือกแล้ว ' + fs.length + ' ไฟล์ ลากมาเพิ่มได้อีก' : 'ลากไฟล์มาวางตรงนี้';
  $('#fPrev').innerHTML = '';
  fs.forEach((f, i) => {
    const fig = document.createElement('figure'), u = URL.createObjectURL(f);
    const m = f.type.startsWith('video/') ? Object.assign(document.createElement('video'), {src: u, muted: true}) : Object.assign(document.createElement('img'), {src: u, alt: ''});
    const cap = document.createElement('figcaption'); cap.textContent = f.name;
    const x = Object.assign(document.createElement('button'), {type: 'button', className: 'rm', title: 'เอาไฟล์นี้ออก', textContent: '×'});
    x.setAttribute('aria-label', 'เอา ' + f.name + ' ออก');
    x.onclick = () => setFiles(fList.filter((_, j) => j !== i));
    fig.append(m, x, cap);
    if (split) {
      const sel = Object.assign(document.createElement('select'), {className: 'fbr', title: 'สาขาที่จะโพสต์รูปนี้'});
      sel.setAttribute('aria-label', 'สาขาของ ' + f.name); sel.innerHTML = opts; sel.value = pidOf(f);
      fig.classList.toggle('nobr', !sel.value);
      sel.onchange = () => { fPick[fKey(f)] = sel.value; fig.classList.toggle('nobr', !sel.value); syncSplit(); };
      fig.append(sel);
    }
    $('#fPrev').append(fig);
  });
  syncIg();
  $('#fReelL').hidden = !fs.some(f => f.type.startsWith('video/'));
};
const mb = n => (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + ' MB';
function putFile(url, file, onPct) {
  return new Promise((ok, bad) => {
    const x = new XMLHttpRequest();
    x.open('PUT', url);
    x.upload.onprogress = e => e.lengthComputable && onPct(e.loaded / e.total);
    x.onload = () => { if (x.status >= 200 && x.status < 300) { try { ok(JSON.parse(x.responseText).id || ''); } catch { ok(''); } } else bad(new Error('อัปโหลดไม่สำเร็จ (' + x.status + ')')); };
    x.onerror = () => ok('');   // อ่านคำตอบไม่ได้ (CORS) ให้หลังบ้านเช็กแทน
    x.send(file);
  });
}
/* สรุปผลโพสต์หลายเพจ: เพจที่ไม่สำเร็จขึ้นก่อน (จัดกลุ่มตามสาเหตุ) แล้วเพจที่สำเร็จเป็นป้ายสั้นๆ บรรทัดเดียว */
const errText = e => /#200\)|permission to post/i.test(e) ? 'เพจนี้ยังไม่ได้ให้สิทธิ์ระบบโพสต์ (เจ้าของเพจต้องเพิ่มสิทธิ์ "เนื้อหา" ให้ระบบ)' : e;
function showPublishResult(res) {
  const ok = res.filter(r => r.ok), bad = res.filter(r => !r.ok), why = {};
  bad.forEach(r => (why[errText(r.error || 'ไม่ทราบสาเหตุ')] ||= []).push(r.page_id));
  let h = '';
  if (bad.length) {
    h += `<div class="rbad"><b>✗ ไม่สำเร็จ ${bad.length} เพจ</b>` + Object.entries(why).map(([e, ids]) =>
      `<p><span class="rnames">${ids.map(id => esc(pname(id))).join(', ')}</span><span class="rwhy">${esc(e)}</span></p>`).join('') +
      `<small>ติ๊กเพจที่ไม่สำเร็จไว้ให้แล้ว แก้สิทธิ์เสร็จกด "อัปโหลดและโพสต์" ซ้ำได้เลย</small></div>`;
  }
  if (ok.length) h += `<div class="rok"><b>✓ สำเร็จ ${ok.length} เพจ</b><div class="rchips">${ok.map(r => `<span>${esc(pname(r.page_id))} <code>${esc(r.code)}</code></span>`).join('')}</div></div>`;
  const igs = res.filter(r => r.ig);
  if (igs.length) {
    const errs = [...new Set(igs.filter(r => r.ig.status === 'ไม่สำเร็จ').map(r => r.ig.error || 'ไม่ทราบสาเหตุ'))];
    h += `<div class="rig"><b>📷 อินสตาแกรม ${igs.length} บัญชี</b><div class="rchips">${igs.map(r => igChip(r.page_id, r.ig.status, r.ig.permalink, r.ig.error)).join('')}</div>` +
      (errs.length ? `<p class="hwhy">${errs.map(esc).join('<br>')}</p>` : '') +
      (igs.some(r => /รอ|ประมวลผล/.test(r.ig.status)) ? '<p class="mute">ที่ยังรอ ระบบจะโพสต์ให้เองภายใน 15 นาทีหลังถึงเวลา</p>' : '') + '</div>';
  }
  $('#cRes').innerHTML = h; $('#cRes').hidden = false;
  $('#cRes').scrollIntoView({behavior: 'smooth', block: 'start'});
}
/* ป้ายสถานะไอจี 1 บัญชี */
function igChip(pid, st, link, err, tag = 'span') {
  const cls = st === 'โพสต์แล้ว' ? 'ok' : st === 'ไม่สำเร็จ' ? 'bad' : 'wait';
  const icon = cls === 'ok' ? '✓' : cls === 'bad' ? '✗' : '⏳';
  const name = esc(pname(pid)) + (cls === 'wait' ? ' · ' + esc(st) : '');
  const u = safeUrl(link);
  return `<span class="${cls} ig${cls === 'bad' ? ' igbad' : cls === 'wait' ? ' igwait' : ''}" title="${esc(err || st)}">📷 ${icon} ${u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${name}</a>` : name}</span>`;
}
/* ล้างค่าฟอร์มโพสต์ทั้งหมด (ไฟล์ แคปชัน เพจ เวลา หัวข้อ) หลังโพสต์เสร็จ */
function clearPublishForm() {
  $('#fSplit').checked = false; setFiles([]);
  ['#fCaption', '#fTitle', '#fProduct', '#fNote', '#fAt'].forEach(k => { $(k).value = ''; });
  $('#fPages').querySelectorAll('input').forEach(i => { i.checked = false; }); syncAll();
  $('[name=fWhen][value=now]').checked = true; $('#fAtPick').hidden = true; $('#fIg').checked = false; syncIg();
}
/* ประวัติการโพสต์จากเว็บ */
let histSeq = 0;
const dtLabel = t => { const m = String(t || '').match(/(\d{4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}):(\d{2})/); if (!m) return t || ''; const d = new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]); return d.toLocaleString('th-TH', {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'}) + ' น.'; };
async function loadHist() {
  const my = ++histSeq, box = $('#cHist');
  if (!box.children.length || box.querySelector('.err')) box.innerHTML = '<p class="mute">กำลังโหลด…</p>';
  try { const rows = await api('publishLog', 30); if (my === histSeq) renderHist(rows); }
  catch (e) { if (my === histSeq) box.innerHTML = `<p class="err">โหลดประวัติไม่ได้: ${esc(e.message)}</p>`; }
}
function renderHist(rows) {
  const box = $('#cHist');
  if (!rows.length) { box.innerHTML = '<p class="mute">ยังไม่มีประวัติ (เริ่มเก็บตั้งแต่ 17 ธ.ค. 2569)</p>'; return; }
  box.innerHTML = rows.map(r => {
    const st = !r.fail ? 'ok' : !r.ok ? 'bad' : 'part';
    const det = (r.detail || []).slice().sort((a, b) => a.ok - b.ok);
    return `<article class="hitem ${st}">
      <div class="hhead"><b class="clamp2">${esc(r.title || '(ไม่มีหัวข้อ)')}</b><span class="hbadge ${st}">${r.fail ? (r.ok ? `สำเร็จ ${r.ok}/${r.pages}` : `ไม่สำเร็จ ${r.fail}/${r.pages}`) : `สำเร็จ ${r.ok}/${r.pages}`}</span></div>
      <div class="hmeta">${esc(dtLabel(r.at))} · ${esc(r.who)} · ${esc(r.type)}${r.sched_at ? ' · ตั้งเวลา ' + esc(dtLabel(r.sched_at)) : ''}</div>
      <div class="hchips">${det.map(d => d.ok
        ? `<span class="ok">✓ ${esc(pname(d.p))}${d.c ? ` <code>${esc(d.c)}</code>` : ''}</span>`
        : `<span class="bad" title="${esc(errText(d.e || ''))}">✗ ${esc(pname(d.p))}</span>`).join('')}${(r.ig || []).map(g => igChip(g.p, g.st, g.link, g.e)).join('')}</div>
      ${(r.ig || []).some(g => g.st === 'ไม่สำเร็จ') ? `<p class="hwhy">📷 ${[...new Set(r.ig.filter(g => g.st === 'ไม่สำเร็จ').map(g => g.e || 'ไม่ทราบสาเหตุ'))].map(esc).join('<br>')}</p><button type="button" class="ghost sm igre" data-ids="${esc(r.ig.filter(g => g.st === 'ไม่สำเร็จ').map(g => g.id).join(','))}">ลองโพสต์ไอจีอีกครั้ง</button>` : ''}
      ${r.fail ? `<p class="hwhy">${[...new Set(det.filter(d => !d.ok).map(d => errText(d.e || 'ไม่ทราบสาเหตุ')))].map(esc).join('<br>')}</p>` : ''}
    </article>`;
  }).join('');
}
$('#cHistRe').onclick = loadHist;
$('#cHist').addEventListener('click', async e => {
  const b = e.target.closest('.igre'); if (!b) return;
  b.disabled = true; b.textContent = 'กำลังโพสต์ไอจี…';
  try { for (const id of b.dataset.ids.split(',').filter(Boolean)) await api('retryIg', id); toast('ส่งโพสต์ไอจีใหม่แล้ว'); }
  catch (err) { toast('ไม่สำเร็จ: ' + err.message); }
  loadHist();
});
/* คิวโพสต์ตั้งเวลา: ดึงสดจาก Facebook ทุกเพจ รวมโพสต์ข้อความเดียวกันเวลาเดียวกันเป็นการ์ดเดียว */
let qSeq = 0;
const unixLabel = s => new Date(s * 1000).toLocaleString('th-TH', {weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok'}) + ' น.';
async function loadQueue(force) {
  const my = ++qSeq, box = $('#cQueue');
  if (SQ) renderQueue(SQ, !sqLive || Date.now() - sqLive >= 120e3);
  else { box.innerHTML = '<p class="mute">กำลังเช็กกับ Facebook…</p>'; prefetchSched(); }
  try { await refreshSched(force); }
  catch (e) { if (my === qSeq) { if (SQ) $('#cQueue').insertAdjacentHTML('beforeend', `<p class="err">เช็กสดไม่ได้: ${esc(e.message)}</p>`); else box.innerHTML = `<p class="err">โหลดคิวไม่ได้: ${esc(e.message)}</p>`; } }
}
function renderQueue(r, stale) {
  const g = new Map();
  r.items.forEach(x => { const k = x.at + '|' + x.message; if (!g.has(k)) g.set(k, {at: x.at, message: x.message, by: x.by, list: []}); g.get(k).list.push(x); });
  let h = '';
  if (!g.size) h = '<p class="mute">ไม่มีโพสต์ที่รอตามเวลา</p>';
  h += [...g.values()].map(q => `<article class="hitem q">
    <div class="hhead"><b class="clamp2">${esc((q.message.split('\n').find(l => l.trim()) || '(ไม่มีข้อความ)'))}</b><span class="hbadge q">${q.list.filter(x => !x.ig).length} เพจ${q.list.some(x => x.ig) ? ` + ไอจี ${q.list.filter(x => x.ig).length}` : ''}</span></div>
    <div class="hmeta">⏰ ${esc(unixLabel(q.at))}${q.by ? ' · ' + esc(q.by) : ''}</div>
    <div class="hchips">${q.list.map(x => `<span class="ok${x.ig ? ' ig' : ''}">${x.ig ? '📷 ' : ''}${esc(pname(x.page_id))}${x.code ? ` <code>${esc(x.code)}</code>` : ''}</span>`).join('')}</div>
  </article>`).join('');
  if (r.errors.length) h += `<p class="hwhy">เช็กไม่ได้ ${r.errors.length} เพจ: ${r.errors.map(e => esc(pname(e.page_id))).join(', ')}</p>`;
  h += `<p class="mute qnote">เช็กแล้ว ${r.checked} เพจ · ${esc(dtLabel(r.at))}${stale ? ' · กำลังอัปเดต…' : ''}</p>`;
  $('#cQueue').innerHTML = h;
}
$('#cQRe').onclick = () => loadQueue(true);
let busy = false;
async function publishNew() {
  const files = [...fList], split = isSplit();
  if (!files.length) throw new Error('กรุณาแนบไฟล์รูปหรือวิดีโอ');
  if (files.some(f => f.size > 1024 ** 3)) throw new Error('ไฟล์ต้องไม่เกิน 1 GB');
  let pages;
  if (split) {
    const miss = files.filter(f => !pidOf(f));
    if (miss.length) throw new Error(`มี ${miss.length} ไฟล์ที่ยังไม่ได้เลือกสาขา: ${miss.map(f => f.name).join(', ')}`);
    pages = [...new Set(files.map(pidOf))];
    for (const id of pages) {
      const g = files.filter(f => pidOf(f) === id), v = g.filter(f => f.type.startsWith('video/')).length;
      if (v && g.length > 1) throw new Error(`${pname(id)}: วิดีโอโพสต์ได้ทีละ 1 ไฟล์ และห้ามปนกับรูป`);
      if (g.length > 10) throw new Error(`${pname(id)}: รูปได้สูงสุด 10 รูปต่อเพจ`);
    }
  } else {
    pages = [...$('#fPages').querySelectorAll('input:checked')].map(i => i.value);
    const vids = files.filter(f => f.type.startsWith('video/'));
    if (vids.length && files.length > 1) throw new Error('วิดีโอโพสต์ได้ทีละ 1 ไฟล์ และห้ามปนกับรูป');
    if (files.length > 10) throw new Error('รูปได้สูงสุด 10 รูป (ถ้าเป็นรูปแยกสาขา ให้ติ๊ก "แยกรูปตามสาขา")');
    if (!pages.length) throw new Error('กรุณาติ๊กเลือกเพจอย่างน้อย 1 เพจ');
  }
  const caption = $('#fCaption').value.trim();
  let at = 0;
  if ($('[name=fWhen]:checked').value === 'later') {
    at = Math.floor(new Date($('#fAt').value).getTime() / 1000);
    if (!at || at < Date.now() / 1000 + 15 * 60) throw new Error('ตั้งเวลาได้ตั้งแต่ 15 นาทีข้างหน้า');
    if (at > Date.now() / 1000 + 29 * 86400) throw new Error('ตั้งเวลาได้ไม่เกิน 29 วัน');
  }
  const up = [];
  for (const [i, f] of files.entries()) {
    const tag = files.length > 1 ? `ไฟล์ ${i + 1}/${files.length} ` : '';
    $('#cMsg').textContent = `กำลังอัปโหลด ${tag}(${mb(f.size)})…`;
    const {upload_url} = await api('startUpload', {name: f.name, mime: f.type, size: f.size});
    let id = await putFile(upload_url, f, p => { $('#cMsg').textContent = `กำลังอัปโหลด ${tag}${Math.round(p * 100)}%`; });
    if (!id) id = (await api('finishUpload', upload_url, f.size)).id;
    up.push(split ? {id, mime: f.type, page_id: pidOf(f)} : {id, mime: f.type});
  }
  const igN = $('#fIg').checked ? pages.filter(igOf).length : 0;
  $('#cMsg').textContent = `กำลังโพสต์ลง ${pages.length} เพจ${igN ? ` และไอจี ${igN} บัญชี` : ''}… (อาจใช้เวลา 1–4 นาที อย่าปิดหน้านี้)`;
  const res = await api('publishContent', {pages, files: up, type: $('#fType').value, reel: $('#fReel').checked, caption, title: $('#fTitle').value.trim(),
    product: $('#fProduct').value.trim(), note: $('#fNote').value.trim(), at, ig: $('#fIg').checked, split});
  for (const r of res) if (r.ok && r.content) D.contents.push(r.content);
  const okN = res.filter(r => r.ok).length, bad = res.filter(r => !r.ok);
  showPublishResult(res);
  const verb = at ? 'ตั้งเวลาโพสต์' : 'โพสต์';
  const msg = bad.length ? `${verb}สำเร็จ ${okN} เพจ ไม่สำเร็จ ${bad.length} เพจ` : `${verb}ลง ${okN} เพจแล้ว`;
  $('#cMsg').textContent = msg; toast(msg); renderAll();
  // สำเร็จทุกเพจ: ล้างฟอร์มทั้งหมด / มีเพจไม่สำเร็จ: เก็บไฟล์กับแคปชันไว้ และติ๊กเฉพาะเพจที่ไม่สำเร็จ ให้กดโพสต์ซ้ำได้ทันที
  if (!bad.length) clearPublishForm();
  else if (split) { const ids = new Set(bad.map(r => r.page_id)); setFiles(fList.filter(f => ids.has(pidOf(f)))); }
  else { const ids = new Set(bad.map(r => r.page_id)); $('#fPages').querySelectorAll('input').forEach(i => { i.checked = ids.has(i.value); }); syncAll(); }
  loadHist(); if (at) loadQueue(true);
}
$('#cForm').addEventListener('submit', async e => {
  e.preventDefault(); if (busy) return;
  busy = true; $('#cSave').disabled = true; $('#cRes').hidden = true;
  try {
    if (fMode === 'new' && !editCode) { await publishNew(); sqLive = 0; }
    else {
      const o = {date: $('#fDate').value, type: $('#fType').value, page_id: $('#fPage').value, title: $('#fTitle').value.trim(), product: $('#fProduct').value.trim(),
        url: $('#fUrl').value.trim(), post_id: $('#fPostId').value.trim(), note: $('#fNote').value.trim()};
      if (!o.title) throw new Error('กรุณาใส่หัวข้อคอนเทนต์');
      if (editCode) o.code = editCode;
      $('#cMsg').textContent = 'กำลังบันทึก…';
      const c = await api('saveContent', o);
      putC(c);
      const msg = c.duplicate ? `Post ID นี้บันทึกไว้แล้วเป็น ${c.code}` : (editCode ? 'แก้ไขแล้ว ' : 'บันทึกแล้ว รหัส ') + c.code;
      resetForm(); $('#cMsg').textContent = msg; if (!c.duplicate) $('#cDlg').close(); toast(msg); renderAll();
    }
  } catch (err) { $('#cMsg').textContent = 'ไม่สำเร็จ: ' + err.message; }
  busy = false; $('#cSave').disabled = false;
});
function toast(t) {
  let el = $('#toast'); if (!el) { el = document.createElement('div'); el.id = 'toast'; el.setAttribute('role', 'status'); document.body.append(el); }
  el.textContent = t; el.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 3200);
}

/* โพสต์บนเพจที่ดึงย้อนหลังไว้ (ไม่มีในบันทึกคอนเทนต์) โหลดทีละเดือนตอนเปิดดู 
   มีรหัสคอนเทนต์และแก้ไขได้เหมือนคอนเทนต์ใหม่ เมื่อบันทึกครั้งแรกหลังบ้านจะย้ายเข้าบันทึกคอนเทนต์ให้ */
const OLD_FROM = '2026-01', C_PAGE = 60;
let cShow = C_PAGE, cKey = '';
/* เก็บรายการทั้งปีไว้ในเครื่อง (IndexedDB) เปิดเดือนไหนก็ขึ้นทันที แล้วค่อยเช็กของใหม่เบื้องหลัง
   OLDP = โพสต์ทั้งหมดที่มี, OST[เดือน] = {at: เวลาที่โหลดล่าสุด, busy, err} ('' = ทั้งปี) */
let OLDP = [];
const OST = {}, GONE = new Set();
const oldDb = f => new Promise((res, rej) => {
  const q = indexedDB.open('cad_old', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onerror = () => rej(q.error);
  q.onsuccess = () => { const t = q.result.transaction('kv', 'readwrite'), r = f(t.objectStore('kv')); t.oncomplete = () => { q.result.close(); res(r.result); }; t.onerror = t.onabort = () => { q.result.close(); rej(t.error); }; };
});
let oldSaveT = 0;
function oldSave() { clearTimeout(oldSaveT); oldSaveT = setTimeout(() => { const at = {}; for (const k in OST) if (OST[k].at) at[k] = OST[k].at; oldDb(s => s.put({posts: OLDP, at}, 'old')).catch(() => {}); }, 1500); }
function oldClear() { clearTimeout(oldSaveT); try { oldDb(s => s.delete('old')).catch(() => {}); } catch {} }
let oldInitP = null;
/** อ่านรายการที่เก็บไว้ในเครื่อง (ครั้งเดียว) แล้วเช็กทั้งปีเบื้องหลังถ้าเก่ากว่า 10 นาที (มือถือโหลดเฉพาะเดือนที่เปิดดู) */
function oldInit() {
  return oldInitP = oldInitP || (async () => {
    try {
      const c = await oldDb(s => s.get('old'));
      if (c && c.posts) { const have = new Set(OLDP.map(p => p.code)); OLDP = OLDP.concat(c.posts.filter(p => !have.has(p.code) && !GONE.has(p.code))); for (const k in c.at) OST[k] = {at: c.at[k], ...OST[k]}; renderContent(); }
    } catch {}
    if (innerWidth >= 700 && oldAge('') > 6e5) setTimeout(() => loadOld(''), 1500);
  })();
}
const oldAge = m => Date.now() - Math.max((OST[m] || {}).at || 0, (OST[''] || {}).at || 0);
const oldHas = m => !!((OST[m] || {}).at || (OST[''] || {}).at);
function oldMonths() { const out = []; for (let m = prevMonth(thisMonth()); m >= OLD_FROM; m = prevMonth(m)) out.push(m); return out; }
const oldSig = l => l.map(p => [p.code, p.type, p.status, p.title, p.product, p.pick].join('|')).sort().join('\n');
async function loadOld(m) {
  const st = OST[m] = OST[m] || {}; if (st.busy) return st.busy;
  delete st.err;
  return st.busy = (async () => {
    const t0 = Date.now(); let changed = true;
    try {
      const r = await api('oldPosts', m), was = OLDP.filter(p => !m || p.date.startsWith(m)), loc = new Map(was.map(p => [p.code, p]));
      const got = r.posts.map(p => ({product: '', ad_ids: '', note: '', brief: {}, pick: false, ...p, code: p.code || 'OLD:' + p.post_id, title: p.title || '(ไม่มีข้อความ)', old: true}))
        .filter(p => !GONE.has(p.code)).map(p => { const l = loc.get(p.code); return l && (l.updated_at || '') > (p.updated_at || '') ? l : p; });   // เพิ่งแก้ในเครื่องนี้ ใหม่กว่าชุดที่หลังบ้านส่งมา
      changed = !oldHas(m) || oldSig(was) !== oldSig(got);
      OLDP = m ? OLDP.filter(p => !p.date.startsWith(m)).concat(got) : got;
      st.at = t0; oldSave();
    } catch (e) { if (oldHas(m)) st.at = t0; else st.err = e.message; }
    st.busy = null;
    if (changed && D) renderContent();
  })();
}
function oldPosts(m) {
  if (m && (m < OLD_FROM || m >= thisMonth())) return [];
  // เดือนที่เปิดดู: ข้อมูลเก่ากว่า 3 นาทีเช็กใหม่เบื้องหลัง (ทีมอาจแก้พร้อมกันหลายคน)
  if (!(OST[m] || {}).err && oldAge(m) > (m ? 18e4 : 6e5)) oldInit().then(() => { if (oldAge(m) > (m ? 18e4 : 6e5)) loadOld(m); });
  // โพสต์ที่อยู่ในข้อมูลหลักแล้ว ไม่ต้องแสดงซ้ำ
  const t = id => String(id || '').split('_').pop(), have = new Set(D.contents.filter(c => c.post_id).map(c => t(c.post_id)));
  return OLDP.filter(p => (!m || p.date.startsWith(m)) && !have.has(t(p.post_id)));
}
const noCode = c => c.code.startsWith('OLD:');   // เพิ่งดึงมา รอบกลางคืนยังไม่ให้รหัส ดูได้อย่างเดียว
const findC = code => D.contents.find(c => c.code === code) || OLDP.find(c => c.code === code);
/** ใส่คอนเทนต์ที่หลังบ้านส่งกลับมาลงในรายการ */
function putC(c) {
  const i = D.contents.findIndex(x => x.code === c.code), j = OLDP.findIndex(x => x.code === c.code);
  if (j >= 0) { OLDP[j] = {...OLDP[j], ...c, thumb: OLDP[j].thumb || c.thumb}; oldSave(); }
  if (i >= 0) D.contents[i] = {...D.contents[i], ...c}; else if (j < 0 || c.pick || (c.brief || {}).objective) D.contents.push(c);
}
function dropC(codes) { codes.forEach(c => GONE.add(c)); D.contents = D.contents.filter(c => !codes.has(c.code)); OLDP = OLDP.filter(c => !codes.has(c.code)); oldSave(); }
const oldState = m => m && (m < OLD_FROM || m >= thisMonth()) || oldHas(m) ? {} : (OST[m] || {}).err ? OST[m] : {busy: true};
/* รูปโพสต์ย้อนหลังเป็นไฟล์เต็มจาก Facebook คำนวณรหัสรูปทีละชุด บนมือถือทำน้อยลงเพื่อประหยัดเน็ต */
const HASH_CAP = innerWidth < 700 ? 60 : 200;
/* คำนวณรหัสรูปของโพสต์ย้อนหลังทุกเดือนให้ครบเบื้องหลัง (คอมพิวเตอร์เท่านั้น) ไม่งั้นเดือนที่ยังไม่เคยเปิดจะรวมคอนเทนต์ซ้ำได้ไม่ครบ
   ผลเก็บไว้หลังบ้าน ทำครั้งเดียวใช้ได้ทุกคน */
let hashAllOn = false;
async function hashAll() {
  const day = 'cad_hashall';
  if (hashAllOn || innerWidth < 700 || !can('content') || store.get(day) === today()) return;
  hashAllOn = true;
  try {
    await oldInit(); if (!(OST[''] || {}).at) await loadOld('');
    const l = OLDP; if (!(OST[''] || {}).at) return;
    seedHashes(l.map(c => [c.post_id, c.ihash]));
    const items = l.map(c => ({id: c.post_id, url: c.thumb}));
    let n = 0;
    while (items.some(x => x.url && !IH[x.id] && !ihFail.has(x.id))) {
      if (document.hidden) { await new Promise(r => setTimeout(r, 5000)); continue; }   // ไม่ได้ดูหน้านี้อยู่ พักก่อน
      const todo = items.filter(x => x.url && !IH[x.id] && !ihFail.has(x.id) && !ihBusy.has(x.id));
      if (todo.length) await new Promise(r => ensureHashes(todo, r, 400)); else await new Promise(r => setTimeout(r, 1000));
      if (++n % 5 === 0) renderContent();
    }
    store.set(day, today());
    if (n) renderContent();
  } catch {} finally { hashAllOn = false; }
}

/* ปฏิทิน */
let cView = store.get('cad_cview') || 'cal', selDay = today();
/* ประเภทคอนเทนต์: รายการจากหลังบ้าน (แท็บ Types) สีตามลำดับในรายการ ประเภทเก่าที่ไม่อยู่ในรายการเป็นสีเทา */
const DEF_TYPES = ['รูปทรงผม', 'วิดีโอทรงผม', 'รีวิว', 'รูปคอนทราส', 'วิดีโอคอนทราส', 'รูปGEN'];
const typeList = () => (D && D.types && D.types.length ? D.types : DEF_TYPES);
const typeDot = t => { const i = typeList().indexOf(t); return `<i class="dot ${i >= 0 ? 't' + (i % 10 + 1) : 'tx'}" aria-hidden="true"></i>`; };
function fillTypes(extra) {
  const sel = $('#fType'), cur = sel.value, ls = typeList().slice();
  if (extra && !ls.includes(extra)) ls.push(extra);
  sel.innerHTML = ls.map(t => `<option>${esc(t)}</option>`).join('');
  if (ls.includes(cur)) sel.value = cur;
}
$('#fTypeAdd').onclick = () => { const b = $('#fTypeNew'); b.hidden = !b.hidden; $('#fTypeAdd').setAttribute('aria-expanded', !b.hidden); if (!b.hidden) $('#fTypeName').focus(); };
async function saveType() {
  const n = $('#fTypeName').value.replace(/\s+/g, ' ').trim(); if (!n) return;
  $('#fTypeSave').disabled = true;
  try {
    D.types = await api('addType', n); fillTypes(); $('#fType').value = n;
    $('#fTypeName').value = ''; $('#fTypeNew').hidden = true; $('#fTypeAdd').setAttribute('aria-expanded', 'false'); toast('เพิ่มประเภท "' + n + '" แล้ว');
  } catch (e) { $('#cMsg').textContent = 'เพิ่มประเภทไม่สำเร็จ: ' + e.message; }
  $('#fTypeSave').disabled = false;
}
$('#fTypeSave').onclick = saveType;
$('#fTypeName').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); saveType(); } });
document.querySelectorAll('[data-cv]').forEach(b => b.onclick = () => { cView = b.dataset.cv; store.set('cad_cview', cView); selDay = cView === 'cal' && calMonth() === thisMonth() ? today() : ''; renderContent(); });
function calMonth() { return $('#cMonth').value || thisMonth(); }
function shiftMonth(k) {
  const [y, mo] = ymd(calMonth()); const d = new Date(y, mo - 1 + k, 1); const m = d.getFullYear() + '-' + pad(d.getMonth() + 1);
  const sel = $('#cMonth'); if (![...sel.options].some(o => o.value === m)) sel.add(new Option(mLong(m), m));
  sel.value = m; selDay = m === thisMonth() ? today() : ''; renderContent();
}
$('#calPrev').onclick = () => shiftMonth(-1); $('#calNext').onclick = () => shiftMonth(1);
$('#cDayClear').onclick = () => { selDay = ''; renderContent(); };
function renderCal(rows) {
  const m = calMonth(), [y, mo] = ymd(m), days = new Date(y, mo, 0).getDate(), first = new Date(y, mo - 1, 1).getDay();
  const by = {}; rows.forEach(c => { if ((c.date || '').startsWith(m)) (by[c.date] = by[c.date] || []).push(c); });
  // นับเป็นคอนเทนต์ที่ไม่ซ้ำกัน: คอนเทนต์เดียวกันที่ลงหลายสาขา นับเป็น 1 คอนเทนต์
  const mrows = Object.values(by).flat();
  seedHashes(rows.map(c => [c.post_id, c.ihash]));
  ensureHashes(mrows.map(c => ({id: c.post_id, url: c.thumb})), renderContent, HASH_CAP);
  const grp = sameGroups(mrows.map(c => ({...c, page: c.page_id, k: c.code, h: IH[c.post_id]})));
  const uniq = l => new Set(l.map(c => grp[c.code])).size;
  const max = Math.max(1, ...Object.values(by).map(uniq));
  const total = uniq(mrows), posts = mrows.length;
  const types = {}, seen = new Set(); mrows.forEach(c => { if (seen.has(grp[c.code])) return; seen.add(grp[c.code]); types[c.type || 'อื่นๆ'] = (types[c.type || 'อื่นๆ'] || 0) + 1; });
  const active = Object.keys(by).length;
  $('#calTitle').textContent = mLong(m);
  $('#calSum').innerHTML = (oldState(m).busy ? '<span class="chip strong" role="status">กำลังโหลดโพสต์ของเดือนนี้…</span>' : '') + `<span class="chip strong">${fmt(total)} คอนเทนต์</span>${posts !== total ? `<span class="chip">${fmt(posts)} โพสต์ (รวมทุกสาขา)</span>` : ''}<span class="chip">ลง ${fmt(active)} วัน · เฉลี่ย ${active ? (total / active).toFixed(1) : 0} คอนเทนต์/วัน</span>` +
    Object.entries(types).sort((a, b) => b[1] - a[1]).map(([t, n]) => `<span class="chip">${typeDot(t)}${esc(t)} ${fmt(n)}</span>`).join('');
  const wd = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];
  let h = wd.map(d => `<div class="wd">${d}</div>`).join('') + '<div class="day blank"></div>'.repeat(first);
  const td = today();
  for (let d = 1; d <= days; d++) {
    const key = m + '-' + pad(d), l = by[key] || [], n = uniq(l);
    const lvl = n ? Math.min(4, Math.ceil(n / max * 4)) : 0;
    const br = {}; l.forEach(c => { const p = pname(c.page_id); br[p] = (br[p] || 0) + 1; });
    const brs = Object.entries(br).sort((a, b) => b[1] - a[1]);
    const tps = {}, sn = new Set(); l.forEach(c => { if (sn.has(grp[c.code])) return; sn.add(grp[c.code]); tps[c.type || 'อื่นๆ'] = (tps[c.type || 'อื่นๆ'] || 0) + 1; });
    h += `<button type="button" class="day lv${lvl}${key === td ? ' today' : ''}${key === selDay ? ' sel' : ''}" data-day="${key}" aria-label="${d} ${esc(mLong(m))}: ${n} คอนเทนต์">
      <span class="dnum">${d}</span>${n ? `<span class="cnt"><b>${n}</b> คอนเทนต์</span>
      <span class="types">${Object.entries(tps).map(([t, k]) => `<span>${typeDot(t)}${k}</span>`).join('')}</span>
      <span class="brs">${brs.slice(0, 3).map(([p, k]) => `${esc(p)} ${k}`).join(' · ')}${brs.length > 3 ? ` +${brs.length - 3} สาขา` : ''}</span>` : ''}</button>`;
  }
  $('#cCal').innerHTML = h;
}
$('#cCal').addEventListener('click', e => {
  const b = e.target.closest('[data-day]'); if (!b) return;
  selDay = selDay === b.dataset.day ? '' : b.dataset.day; renderContent();
  if (selDay) $('#cListTitle').scrollIntoView({behavior: 'smooth', block: 'start'});
});

/* ยิงแอดแล้ว = กำลังยิง หยุดยิง หรือมี Ad ID (ระบบตั้งให้เองเมื่อโพสต์มีค่าแอด) */
const isLive = c => c.status === 'กำลังยิง', isRan = c => isLive(c) || c.status === 'หยุดยิง' || !!c.ad_ids;
const adsOk = (g, f) => !f || (f === 'live' ? g.some(isLive) : f === 'ran' ? g.some(isRan) : !g.some(isRan));
function adTag(g) {
  const n = g.filter(isRan).length, l = g.filter(isLive).length;
  if (!n) return new Set(g.map(x => x.status)).size === 1 ? stTag(g[0].status) : stTag(g.some(x => x.status === 'เลือกยิงแล้ว') ? 'เลือกยิงแล้ว' : 'รอยิงแอด');
  return `<span class="tag ${l ? 'go' : 'stop'}">${l ? 'กำลังยิง' : 'หยุดยิง'} · ยิงแล้ว${n === g.length ? 'ทุก' : ' ' + fmt(n) + ' จาก ' + fmt(g.length) + ' '}โพสต์</span>`;
}
function renderContent() {
  fillTypes();
  fillSelect($('#fPage'), D.pages.map(p => [p.page_id, p.short]));
  renderPagePick();
  fillSelect($('#cPage'), D.pages.map(p => [p.page_id, p.short]));
  fillSelect($('#prodList'), [...new Set(D.contents.map(c => c.product).filter(Boolean))].map(p => [p, '']));
  const mSel = $('#cMonth');
  const mopts = [['', 'ทุกเดือน'], ...[...new Set([...monthsAll(), ...oldMonths()])].sort().reverse().map(m => [m, mLong(m)])];
  if (!mSel.dataset.init) { mSel.dataset.init = 1; fillSelect(mSel, mopts, thisMonth()); } else fillSelect(mSel, mopts);
  if (cView === 'cal' && !mSel.value) mSel.value = thisMonth();
  document.querySelectorAll('[data-cv]').forEach(b => { const on = b.dataset.cv === cView; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  $('#cCalWrap').hidden = cView !== 'cal';
  const q = $('#cQ').value.trim().toLowerCase(), m = mSel.value, pg = $('#cPage').value;
  const oldP = oldPosts(m), oldS = oldState(m);
  const base = D.contents.concat(oldP).filter(c => (!pg || c.page_id === pg) && (!q || [noCode(c) ? '' : c.code, c.title, c.post_id, c.product, c.ad_ids].join(' ').toLowerCase().includes(q)));
  const af = $('#cAds').value;
  if (cView === 'cal') renderCal(af ? base.filter(c => adsOk([c], af)) : base);
  const day = cView === 'cal' ? selDay : '', calNoDay = cView === 'cal' && !selDay;
  let list = calNoDay ? [] : base.filter(c => day ? c.date === day : (!m || (c.date || '').startsWith(m)))
    .sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.code.localeCompare(a.code));
  $('#cDayClear').hidden = true;
  // รวมคอนเทนต์เดียวกันเป็นการ์ดเดียว ทั้งที่ลงหลายสาขาและที่ลงซ้ำในสาขาเดียว
  const same = $('#cSame').checked, gi = {}; let groups = [];
  let grp = {};
  if (same) {
    seedHashes(list.map(c => [c.post_id, c.ihash]));
    if (m || q) ensureHashes(list.map(c => ({id: c.post_id, url: c.thumb})), renderContent, HASH_CAP);   // "ทุกเดือน" มีเป็นหมื่นรูป ใช้เฉพาะรหัสที่เก็บไว้แล้ว
    grp = sameGroups(list.map(c => ({...c, page: c.page_id, k: c.code, h: IH[c.post_id]})));
  }
  for (const c of list) {
    const k = same ? grp[c.code] : c.code;
    if (gi[k] !== undefined) groups[gi[k]].push(c);
    else { gi[k] = groups.length; groups.push([c]); }
  }
  if (af) { groups = groups.filter(g => adsOk(g, af)); list = groups.flat(); }
  $('#cListTitle').textContent = calNoDay ? 'คอนเทนต์รายวัน' : (day ? `คอนเทนต์วันที่ ${dLabel(day)}` : 'รายการคอนเทนต์') + ` (${fmt(groups.length)}${groups.length !== list.length ? ` คอนเทนต์ จาก ${fmt(list.length)} โพสต์` : ''})`;
  const acts = c => noCode(c) ? '' : `<button class="sm${c.pick ? ' pri' : ''}" data-brief="${esc(c.code)}">${c.pick ? '✓ เลือกยิงแล้ว' : 'เลือกยิงแอด'}</button><button class="sm ghost" data-edit="${esc(c.code)}">แก้ไข</button><button class="sm ghost del" data-del="${esc(c.code)}">ลบ</button>`;
  const box = c => noCode(c) ? '' : `<input type="checkbox" class="csel" data-sel="${esc(c.code)}" aria-label="เลือก ${esc(c.code)}"${SEL.has(c.code) ? ' checked' : ''}>`;
  const one = c => `<article class="citem">${thumb(c)}
      <div class="cmeta">${box(c)}${noCode(c) ? '' : `<span class="code">${esc(c.code)}</span>`}<span>${dLabel(c.date)}</span><span class="chip sm">${typeDot(c.type)}${esc(c.type)}</span><span class="chip sm">${esc(pname(c.page_id))}</span>${c.source === 'ai' ? '<span class="chip sm">AI</span>' : ''}${noCode(c) ? '<span class="tag" title="ระบบจะให้รหัสคอนเทนต์ในรอบกลางคืน">รอรหัส</span>' : stTag(c.status)}${c.post_id ? '' : '<span class="tag wait">ยังไม่ใส่ Post ID</span>'}</div>
      <div class="ctitle">${rowLink(c)}</div>
      ${noCode(c) ? '' : `<div class="cfoot"><span class="cact">${acts(c)}</span></div>`}
    </article>`;
  const many = g => {
    const c = g.find(x => x.thumb) || g[0], days = [...new Set(g.map(x => x.date))].sort();
    return `<article class="citem">${thumb(c)}
      <div class="cmeta">${g.every(noCode) ? '' : `<input type="checkbox" class="csel" data-selg="${esc(g.filter(x => !noCode(x)).map(x => x.code).join(','))}" aria-label="เลือกทั้งกลุ่ม">`}<span class="chip sm strong">${(n => n === g.length ? `ลง ${fmt(n)} สาขา` : `${fmt(g.length)} โพสต์ · ${fmt(n)} สาขา`)(new Set(g.map(x => x.page_id)).size)}</span><span>${dLabel(days[0])}${days.length > 1 ? ' – ' + dLabel(days[days.length - 1]) : ''}</span><span class="chip sm">${typeDot(c.type)}${esc(c.type)}</span>${g.every(noCode) ? '' : adTag(g)}</div>
      <div class="ctitle">${rowLink(c)}</div>
      <details class="cmore"><summary>${esc([...new Set(g.map(x => pname(x.page_id)))].join(', '))}</summary>
        ${g.map(x => `<div class="crow">${box(x)}${noCode(x) ? '' : `<span class="code">${esc(x.code)}</span>`}<span>${esc(pname(x.page_id))}</span><span class="mute">${dLabel(x.date)}</span>${noCode(x) ? '' : stTag(x.status)}${x.post_id ? (notYetLive(x) ? '<span class="tag wait">ยังไม่ถึงเวลาโพสต์</span>' : fbUrl(x.url) ? `<a href="${esc(fbUrl(x.url))}" target="_blank" rel="noopener">ดูโพสต์</a>` : '') : '<span class="tag wait">ยังไม่ใส่ Post ID</span>'}<span class="cact">${acts(x)}</span></div>`).join('')}
      </details>
    </article>`;
  };
  if (SEL.size) { const have = new Set(D.contents.concat(OLDP).map(c => c.code)); for (const k of [...SEL]) if (!have.has(k)) SEL.delete(k); }
  const key = [m, pg, q, day, cView, same, af].join('|'); if (key !== cKey) { cKey = key; cShow = C_PAGE; }
  $('#cMoreP').hidden = groups.length <= cShow;
  $('#cMore').textContent = `ดูเพิ่มอีก ${fmt(Math.min(C_PAGE, groups.length - cShow))} จาก ${fmt(groups.length - cShow)} คอนเทนต์`;
  $('#cOld').hidden = !(oldS.busy || oldS.err);
  $('#cOld').innerHTML = oldS.busy ? 'กำลังโหลดโพสต์ย้อนหลัง…' : oldS.err ? `โหลดโพสต์ย้อนหลังไม่สำเร็จ: ${esc(oldS.err)} <button type="button" class="link" id="cOldRe">ลองใหม่</button>` : '';
  $('#cList').innerHTML = list.length ? `<div class="clist">${groups.slice(0, cShow).map(g => g.length > 1 ? many(g) : one(g[0])).join('')}</div>`
    : oldS.busy ? '' : `<div class="empty">${calNoDay ? 'กดวันที่ในปฏิทินเพื่อดูคอนเทนต์ที่โพสต์ในวันนั้น (ดูทั้งเดือนได้ที่มุมมอง "รายการ")' : af ? 'ไม่มีคอนเทนต์ที่ตรงกับตัวกรองการยิงแอด' : day ? 'วันนี้ยังไม่มีคอนเทนต์' : 'ยังไม่มีคอนเทนต์ในช่วงนี้'}</div>`;
  syncSel();
}
$('#cMore').onclick = () => { cShow += C_PAGE; renderContent(); };
$('#cOld').onclick = e => { if (e.target.id === 'cOldRe') { delete OST[$('#cMonth').value]; renderContent(); } };
$('#cQ').oninput = renderContent; $('#cMonth').onchange = () => { selDay = cView === 'cal' && $('#cMonth').value === thisMonth() ? today() : ''; renderContent(); }; $('#cPage').onchange = $('#cAds').onchange = $('#cSame').onchange = renderContent;
/* เลือกหลายรายการแล้วลบพร้อมกัน */
function syncSel() {
  document.querySelectorAll('#cList [data-sel]').forEach(b => b.checked = SEL.has(b.dataset.sel));
  document.querySelectorAll('#cList [data-selg]').forEach(b => { const ks = b.dataset.selg.split(','), n = ks.filter(k => SEL.has(k)).length;
    b.checked = n === ks.length; b.indeterminate = n > 0 && n < ks.length; });
  $('#cBulk').hidden = !SEL.size; $('#cBulkN').textContent = fmt(SEL.size);
  $('#cBulkNote').textContent = $('#cBulkFb').checked ? 'ลบบนเพจแล้วกู้คืนไม่ได้ · โพสต์ไอจีต้องลบเองในแอป' : 'ลบเฉพาะในเว็บ โพสต์บนเพจยังอยู่';
  $('#cBulk').classList.toggle('danger', $('#cBulkFb').checked);
  const d = $('#cBulkDel'); d.dataset.sure = ''; d.disabled = false; d.textContent = 'ลบที่เลือก';
}
$('#cList').addEventListener('change', e => {
  const b = e.target.closest('.csel'); if (!b) return;
  (b.dataset.selg ? b.dataset.selg.split(',') : [b.dataset.sel]).forEach(k => b.checked ? SEL.add(k) : SEL.delete(k));
  syncSel();
});
$('#cBulkClr').onclick = () => { SEL.clear(); syncSel(); };
$('#cBulkFb').onchange = syncSel;
/* แก้ไขหลายรายการพร้อมกัน */
$('#cBulkEdit').onclick = () => {
  if (!SEL.size) return;
  const keep = '<option value="">ไม่เปลี่ยน</option>', opt = l => keep + l.map(t => `<option>${esc(t)}</option>`).join('');
  $('#mForm').reset(); mTypes(''); mTypeBox(false); $('#mTypeAdd').hidden = D.me.team === 'ads'; $('#mStatus').innerHTML = opt(D.statuses); $('#mStatusL').hidden = D.me.team === 'content';
  $('#mTitle').textContent = `แก้ไขพร้อมกัน ${fmt(SEL.size)} รายการ`; $('#mMsg').textContent = ''; $('#mDlg').showModal();
};
const mTypes = v => { $('#mType').innerHTML = '<option value="">ไม่เปลี่ยน</option>' + typeList().map(t => `<option>${esc(t)}</option>`).join(''); $('#mType').value = v; };
const mTypeBox = on => { $('#mTypeNew').hidden = !on; $('#mTypeAdd').setAttribute('aria-expanded', on); if (on) $('#mTypeName').focus(); };
$('#mTypeAdd').onclick = () => mTypeBox($('#mTypeNew').hidden);
async function saveMType() {
  const n = $('#mTypeName').value.replace(/\s+/g, ' ').trim(); if (!n || $('#mTypeSave').disabled) return;
  $('#mTypeSave').disabled = true;
  try { D.types = await api('addType', n); mTypes(n); $('#mTypeName').value = ''; mTypeBox(false); $('#mMsg').textContent = ''; }
  catch (e) { $('#mMsg').textContent = 'เพิ่มประเภทไม่สำเร็จ: ' + e.message; }
  $('#mTypeSave').disabled = false;
}
$('#mTypeSave').onclick = saveMType;
$('#mTypeName').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); saveMType(); } });
$('#mClose').onclick = () => $('#mDlg').close();
$('#mForm').addEventListener('submit', async e => {
  e.preventDefault(); if ($('#mSave').disabled) return;
  const patch = {}; for (const [k, id] of [['type', '#mType'], ['status', '#mStatus'], ['product', '#mProduct'], ['title', '#mName'], ['note', '#mNoteAll']]) { const v = $(id).value.trim(); if (v) patch[k] = v; }
  if (!Object.keys(patch).length) { $('#mMsg').textContent = 'ใส่ข้อมูลที่จะแก้อย่างน้อย 1 ช่อง'; return; }
  $('#mSave').disabled = true; $('#mMsg').textContent = 'กำลังบันทึก…';
  try {
    const all = [...SEL]; let n = 0;
    for (let i = 0; i < all.length; i += 500) {
      const r = await api('editContents', all.slice(i, i + 500), patch);
      r.contents.forEach(c => { putC(c); SEL.delete(c.code); }); n += r.contents.length;
    }
    $('#mDlg').close(); renderAll();
    toast(`แก้ไขแล้ว ${fmt(n)} รายการ${SEL.size ? ` · ไม่พบ ${fmt(SEL.size)} รายการ ยังเลือกค้างไว้` : ''}`);
  } catch (err) { $('#mMsg').textContent = 'บันทึกไม่สำเร็จ: ' + err.message; renderContent(); }
  $('#mSave').disabled = false;
});
$('#cBulkDel').onclick = async () => {
  const d = $('#cBulkDel'); if (!SEL.size) return;
  const fb = $('#cBulkFb').checked;
  if (d.dataset.sure !== '1') { d.dataset.sure = '1'; d.textContent = `กดอีกครั้งเพื่อลบ ${fmt(SEL.size)} รายการ${fb ? ' และโพสต์บนเพจ' : ''}`; setTimeout(() => { if (d.dataset.sure === '1') { d.dataset.sure = ''; d.textContent = 'ลบที่เลือก'; } }, 4000); return; }
  const codes = [...SEL]; d.disabled = true; d.textContent = 'กำลังลบ…';
  let r;
  try { r = await api('deleteContents', codes, {fb}); }
  catch (err) { d.disabled = false; d.dataset.sure = ''; d.textContent = 'ลบไม่สำเร็จ ลองใหม่'; toast('ลบไม่สำเร็จ: ' + err.message); return; }
  dropC(new Set(r.codes || codes)); SEL.clear();
  (r.fb_failed || []).forEach(f => SEL.add(f.code));
  toast(`ลบแล้ว ${fmt(r.deleted)} รายการ${fb ? ` · ลบบนเพจ ${fmt(r.fb_deleted)} โพสต์` : ''}${r.fb_failed && r.fb_failed.length ? ` · ลบบนเพจไม่ได้ ${r.fb_failed.length} รายการ (${r.fb_failed[0].error}) ยังเลือกค้างไว้` : ''}`);
  renderAll();
};
$('#cList').addEventListener('click', async e => {
  const ed = e.target.closest('[data-edit]'), dl = e.target.closest('[data-del]'), br = e.target.closest('[data-brief]');
  if (br) openBrief(br.dataset.brief);
  if (ed) {
    const c = findC(ed.dataset.edit); if (!c) return; editCode = c.code;
    $('#fDate').value = c.date; fillTypes(c.type); $('#fType').value = c.type || ''; $('#fPage').value = c.page_id; $('#fTitle').value = c.title;
    $('#fProduct').value = c.product; $('#fUrl').value = c.url; $('#fPostId').value = c.post_id; $('#fNote').value = c.note;
    $('#cForm').classList.add('editing'); setMode(fMode); $('#cRes').hidden = true;
    $('#cFormTitle').textContent = 'แก้ไข ' + c.code; $('#cMsg').textContent = '';
    $('#cDlg').showModal(); $('#fTitle').focus();
  }
  if (dl) {
    if (dl.dataset.sure !== '1') { dl.dataset.sure = '1'; dl.textContent = 'กดอีกครั้งเพื่อลบ'; setTimeout(() => { if (dl.isConnected) { dl.dataset.sure = ''; dl.textContent = 'ลบ'; } }, 4000); return; }
    dl.disabled = true;
    try { await api('deleteContent', dl.dataset.del); dropC(new Set([dl.dataset.del])); renderAll(); toast('ลบ ' + dl.dataset.del + ' แล้ว'); } catch (err) { dl.disabled = false; dl.textContent = 'ลบไม่สำเร็จ'; }
  }
});

/* ---------------- ads team ---------------- */
/* โพสต์ที่ตั้งเวลาไว้และยังไม่ถึงเวลา (ยังยิงแอดไม่ได้) ดูจากหมายเหตุ "ตั้งเวลาโพสต์ d/M HH:mm" หรือวันที่ลงโพสต์ที่ยังไม่ถึง */
function notYetLive(c) {
  const m = String(c.note || '').match(/ตั้งเวลาโพสต์ (\d{1,2})\/(\d{1,2}) (\d{1,2}):(\d{2})/), [y] = ymd(c.date || today());
  if (m) return new Date(y, m[2] - 1, +m[1], +m[3], +m[4]) > new Date();
  return (c.date || '') > today();
}
const aOpen = new Set();   // หมวดที่กางไว้ในเมนูทีมยิงแอด
function renderAds() {
  fillSelect($('#aPage'), D.pages.map(p => [p.page_id, p.short]));
  const live = D.contents.filter(c => !notYetLive(c)), waiting = D.contents.length - live.length;
  fillSelect($('#aSt'), D.statuses.map(s => [s, s]));
  const q = $('#aQ').value.trim().toLowerCase(), st = $('#aSt').value, pg = $('#aPage').value;
  const tot = {}; D.stats.forEach(s => { if (s.code) (tot[s.code] = tot[s.code] || []).push(s); });
  const order = {'เลือกยิงแล้ว': 0, 'รอยิงแอด': 1, 'กำลังยิง': 2, 'หยุดยิง': 3, 'ไม่ยิง': 4};
  const list = live.filter(c => (!st || c.status === st) && (!pg || c.page_id === pg) && (!q || [c.code, c.title, c.post_id, c.ad_ids, c.product].join(' ').toLowerCase().includes(q)))
    .sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9) || (b.date || '').localeCompare(a.date || ''));
  const cnt = {}; live.forEach(c => { if (!pg || c.page_id === pg) cnt[c.status || 'รอยิงแอด'] = (cnt[c.status || 'รอยิงแอด'] || 0) + 1; });
  $('#aSum').innerHTML = ['เลือกยิงแล้ว', 'กำลังยิง', 'รอยิงแอด'].map(s => `<button type="button" class="chip btn${st === s ? ' strong' : ''}" data-st="${esc(s)}">${esc(s)} <b>${fmt(cnt[s] || 0)}</b></button>`).join('')
    + (waiting ? `<span class="chip mute" title="โพสต์ที่ตั้งเวลาไว้ จะขึ้นในรายการนี้เมื่อถึงเวลาโพสต์">รอถึงเวลาโพสต์ ${fmt(waiting)} (ซ่อนไว้)</span>` : '');
  // รวมคอนเทนต์ที่รูปเหมือนกัน (ลงหลายสาขา) เป็นหมวด หัวหมวดบอกจำนวนแต่ละสถานะ กดเพื่อกางดูทีละโพสต์
  const same = $('#aSame').checked, groups = [], gi = {};
  let grp = {};
  if (same) {
    seedHashes(D.contents.map(c => [c.post_id, c.ihash]));
    ensureHashes(list.map(c => ({id: c.post_id, url: c.thumb})), renderAds);
    grp = sameGroups(list.map(c => ({...c, page: c.page_id, k: c.code, h: IH[c.post_id]})));
  }
  for (const c of list) { const k = same ? grp[c.code] : c.code; if (gi[k] !== undefined) groups[gi[k]].push(c); else { gi[k] = groups.length; groups.push([c]); } }
  const ST_ORDER = ['กำลังยิง', 'เลือกยิงแล้ว', 'รอยิงแอด', 'หยุดยิง', 'ไม่ยิง'];
  const stCls = s => s === 'กำลังยิง' ? 'go' : s === 'เลือกยิงแล้ว' ? 'pick' : s === 'รอยิงแอด' ? 'wait' : s === 'หยุดยิง' ? 'stop' : '';
  const head = g => {
    const c = g.find(x => x.thumb) || g[0], k = 'g' + c.code, open = aOpen.has(k);
    const n = {}; g.forEach(x => { const s = x.status || 'รอยิงแอด'; n[s] = (n[s] || 0) + 1; });
    const sts = Object.keys(n).sort((a, b) => (ST_ORDER.indexOf(a) + 99) % 99 - (ST_ORDER.indexOf(b) + 99) % 99);
    const sum = agg(g.flatMap(x => tot[x.code] || [])), brs = new Set(g.map(x => x.page_id)).size, days = [...new Set(g.map(x => x.date))].sort();
    return `<tr class="agrp${open ? ' open' : ''}" data-g="${esc(k)}" tabindex="0" aria-expanded="${open}"><td><span class="caret" aria-hidden="true">▸</span> <b>${fmt(brs)} สาขา</b><br><small class="mute">${dLabel(days[0])}${days.length > 1 ? ' – ' + dLabel(days[days.length - 1]) : ''}</small></td>
      <td colspan="5"><div class="withth">${thumb(c, 'sm')}<div><div class="clamp2"><b>${esc(c.title || '(ไม่มีข้อความ)')}</b></div><div class="sttags">${sts.map(s => `<span class="tag ${stCls(s)}">${esc(s)} ${fmt(n[s])}</span>`).join('')}</div></div></div></td>
      <td class="n">${sum.spend || sum.bookings ? `${fmt(sum.bookings)} จอง<br><small class="mute">${baht(sum.spend)} · ${fmt(sum.msgs)} ทัก</small>` : '–'}</td><td><small class="mute">${open ? 'ซ่อน' : 'ดูทีละสาขา'}</small></td></tr>`;
  };
  const rowsOf = g => {
    if (g.length < 2) return row(g[0], '');
    const k = 'g' + (g.find(x => x.thumb) || g[0]).code;
    return head(g) + g.map(c => row(c, `agch${aOpen.has(k) ? '' : ' hide'}" data-p="${esc(k)}`)).join('');
  };
  const row = (c, cls) => { const a = agg(tot[c.code] || []); const b = c.brief || {};
      const brief = c.pick ? `${esc(b.objective || '')}${b.budget ? ' · ฿' + fmt(b.budget) + '/วัน' : ''}${b.days ? ' · ' + fmt(b.days) + ' วัน' : ''}${(b.cta || 'ส่งข้อความ').startsWith('ส่งข้อความ') ? ' · ปุ่มส่งข้อความ' : ''}${b.group ? `<br><small>ชุด: ${esc(b.group)}</small>` : ''}<br><small class="mute">${b.new_audience ? 'ให้ AI คิดกลุ่มใหม่' : esc(b.audience_name || 'ยังไม่เลือกกลุ่ม')}</small>` : '<span class="mute">–</span>';
      return `<tr class="${cls}"><td><span class="code">${esc(c.code)}</span><br><small class="mute">${dLabel(c.date)}</small></td>
      <td style="min-width:300px"><div class="withth">${thumb(c, 'sm')}<div><div class="clamp2">${rowLink(c)}</div><small class="mute">${esc(pname(c.page_id))}${c.product ? ' · ' + esc(c.product) : ''}</small>${c.note ? `<small class="clamp2">หมายเหตุ: ${esc(c.note)}</small>` : ''}</div></div></td>
      <td>${brief}</td>
      <td>${c.post_id ? `<div class="idbox"><code>${esc(c.post_id)}</code><button class="sm" data-copy="${esc(c.post_id)}">คัดลอก</button></div>` : '<span class="tag wait">ยังไม่มี Post ID</span>'}</td>
      <td class="mono" style="font-size:13px">${esc(c.ad_ids.split(',').join(', ')) || '–'}</td><td>${stTag(c.status)}</td>
      <td class="n">${a.spend || a.bookings ? `${fmt(a.bookings)} จอง<br><small class="mute">${baht(a.spend)} · ${fmt(a.msgs)} ทัก</small>` : '–'}</td>
      <td><button class="sm pri" data-brief="${esc(c.code)}">${D.me.team === 'content' ? 'บรีฟ' : 'บรีฟ / แอด'}</button></td></tr>`; };
  $('#aTbl').innerHTML = list.length ? `<thead><tr><th>รหัส</th><th>คอนเทนต์</th><th>บรีฟ</th><th>Post ID สำหรับยิงแอด</th><th>Ad ID</th><th>สถานะ</th><th class="n">ผลรวม</th><th></th></tr></thead><tbody>${
    groups.map(rowsOf).join('')
  }</tbody>` : '<tbody><tr><td class="empty" style="border:0">ไม่พบคอนเทนต์ที่ตรงกับตัวกรอง</td></tr></tbody>';
}
$('#aSum').addEventListener('click', e => { const b = e.target.closest('[data-st]'); if (!b) return; $('#aSt').value = $('#aSt').value === b.dataset.st ? '' : b.dataset.st; renderAds(); });
$('#aQ').oninput = renderAds; $('#aSt').onchange = renderAds; $('#aPage').onchange = renderAds; $('#aSame').onchange = renderAds;
function toggleGrp(tr) {
  const k = tr.dataset.g, open = !aOpen.has(k);
  if (open) aOpen.add(k); else aOpen.delete(k);
  tr.classList.toggle('open', open); tr.setAttribute('aria-expanded', open); tr.lastElementChild.innerHTML = `<small class="mute">${open ? 'ซ่อน' : 'ดูทีละสาขา'}</small>`;
  $('#aTbl').querySelectorAll('tr[data-p]').forEach(r => { if (r.dataset.p === k) r.classList.toggle('hide', !open); });
}
$('#aTbl').addEventListener('keydown', e => { const g = e.target.closest('tr.agrp'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggleGrp(g); } });
$('#aTbl').addEventListener('click', async e => {
  const g = e.target.closest('tr.agrp'); if (g && !e.target.closest('a,button')) { toggleGrp(g); return; }
  const c = e.target.closest('[data-copy]');
  if (c) { try { await navigator.clipboard.writeText(c.dataset.copy); c.textContent = 'คัดลอกแล้ว'; } catch { c.textContent = 'คัดลอกไม่ได้'; } setTimeout(() => { if (c.isConnected) c.textContent = 'คัดลอก'; }, 1800); }
  const b = e.target.closest('[data-brief]'); if (b) openBrief(b.dataset.brief);
});

/* ---------------- brief dialog ---------------- */
$('#bNewAud').onchange = () => { $('#bAudNoteL').hidden = !$('#bNewAud').checked; $('#bAud').disabled = $('#bNewAud').checked; };
function openBrief(code) {
  const c = findC(code); if (!c) return; dlgCode = code;
  const p = pageMap()[c.page_id] || {}, b = c.brief || {}, isAds = D.me.team !== 'content';
  $('#bTitle').textContent = 'บรีฟยิงแอด ' + c.code; $('#bSub').textContent = c.title + ' · ' + pname(c.page_id);
  $('#bPick').checked = c.pick; $('#bObj').value = b.objective || 'ทักแชต'; $('#bBudget').value = b.budget || ''; $('#bDays').value = b.days || '';
  $('#bPlace').value = b.placement || 'อัตโนมัติ (Advantage+)'; $('#bCta').value = b.cta || 'ส่งข้อความ (Messenger)'; $('#bNote').value = b.note || ''; $('#bGroup').value = b.group || '';
  $('#bGroupL').innerHTML = [...new Set(D.contents.filter(x => x.pick && x.brief && x.brief.group).map(x => x.brief.group))].map(g => `<option value="${esc(g)}">`).join('');
  $('#bBoard').value = b.board === 'A' ? 'A' : 'B';
  fillAuds(b.audience_id || '');
  $('#bNewAud').checked = !!b.new_audience; $('#bAudNote').value = b.audience_note || ''; $('#bNewAud').onchange();
  $('#bAdsPart').hidden = !isAds; $('#bManual').hidden = !isAds;
  fillSelect($('#bStatus'), D.statuses.map(s => [s, s]), c.status);
  $('#bAdIds').value = c.ad_ids; $('#mMonth').value = thisMonth(); ['#mSpend', '#mMsgs', '#mBook'].forEach(s => $(s).value = ''); $('#bManual').open = false;
  $('#bMsg').textContent = ''; $('#bAiBox').hidden = true; $('#bLaunchBox').hidden = true;
  $('#bLaunch').hidden = !isAds || !c.pick || !!c.ad_ids || !c.post_id;
  $('#dlg').showModal();
}
$('#bClose').onclick = () => $('#dlg').close();
// กลุ่มเป้าหมายตามกระดาน: B = บัญชีของสาขา, A = บัญชีรวม (กลุ่มที่ชื่อมีสาขานี้ขึ้นก่อน)
function fillAuds(sel) {
  const c = findC(dlgCode); if (!c) return;
  const p = pageMap()[c.page_id] || {}, A = D.boardA || {}, isA = $('#bBoard').value === 'A';
  const acc = isA ? A.acc : p.ad_account_id;
  const auds = D.audiences.filter(a => String(a.ad_account_id).replace(/^act_/, '') === String(acc || ''));
  const keys = ((A.aliases || {})[p.short] || [p.short || '']).map(k => String(k).toLowerCase()).filter(Boolean);
  const mine = isA ? auds.filter(a => keys.some(k => String(a.name).toLowerCase().includes(k))) : auds;
  const rest = isA ? auds.filter(a => !mine.includes(a)) : [];
  const opt = l => l.map(a => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('');
  $('#bAud').innerHTML = `<option value="">${auds.length ? '— เลือกกลุ่มเป้าหมาย —' : '— ยังไม่มีรายชื่อกลุ่ม (ระบบจะดึงจาก Meta) —'}</option>` +
    (isA ? `<optgroup label="กลุ่มของสาขา${esc(p.short || '')}">${opt(mine)}</optgroup><optgroup label="กลุ่มอื่นในกระดาน A">${opt(rest)}</optgroup>` : opt(auds));
  $('#bAud').value = auds.some(a => a.id === sel) ? sel : '';
}
$('#bBoard').onchange = () => fillAuds($('#bAud').value);
function briefPatch() {
  const audSel = $('#bAud').selectedOptions[0];
  return {pick: $('#bPick').checked, brief: {objective: $('#bObj').value, budget: num($('#bBudget').value), days: num($('#bDays').value), placement: $('#bPlace').value, cta: $('#bCta').value,
    audience_id: $('#bNewAud').checked ? '' : $('#bAud').value, audience_name: $('#bNewAud').checked || !$('#bAud').value ? '' : audSel.textContent,
    new_audience: $('#bNewAud').checked, audience_note: $('#bAudNote').value.trim(), note: $('#bNote').value.trim(), group: $('#bGroup').value.trim(), board: $('#bBoard').value}};
}
function fillAiBrief(r) {
  if (r.board && r.board !== $('#bBoard').value) { $('#bBoard').value = r.board; fillAuds(''); }
  $('#bObj').value = r.objective; $('#bBudget').value = r.budget; $('#bDays').value = r.days; $('#bPlace').value = r.placement; $('#bCta').value = r.cta;
  $('#bNewAud').checked = false; $('#bNewAud').onchange(); $('#bAud').value = r.audience_id; $('#bPick').checked = true;
  $('#bAiBox').innerHTML = `<b>AI เสนอ:</b> ${esc(r.objective)} · ${fmt(r.budget)} บาท/วัน · ${fmt(r.days)} วัน · ${esc(r.audience_name)}<br>${esc(r.reason)}<br><span class="mute">${r.past_count ? `ดูจากแอดเก่า ${fmt(r.past_count)} ตัวในสาขานี้` : 'สาขานี้ยังไม่มีผลแอดเก่า AI เลยเสนองบเริ่มต้น'} · ยังไม่บันทึก ตรวจแล้วกด "บันทึก"</span>`;
}
let aiPoll = 0;
$('#bAiGo').onclick = async () => {
  const c = findC(dlgCode); if (!c) return;
  const btn = $('#bAiGo'), box = $('#bAiBox'), code = c.code, run = ++aiPoll;
  btn.disabled = true; box.hidden = false; box.textContent = 'กำลังส่งงานให้ AI…';
  try {
    let j = await api('aiRequestBrief', code, $('#bBoard').value);
    const t0 = Date.now();
    while (j.status === 'รอ' || j.status === 'กำลังคิด') {
      if (run !== aiPoll || dlgCode !== code || !$('#dlg').open) return;
      const wait = Math.round((Date.now() - t0) / 1000);
      box.textContent = j.status === 'กำลังคิด' ? `AI (Codex บน Mac) กำลังคิดบรีฟ… ${wait} วินาที` :
        j.worker_online ? `ส่งงานแล้ว รอ Mac รับงาน (ไม่เกิน 1 นาที)… ${wait} วินาที` :
        `ส่งงานแล้ว แต่ Mac ที่ใช้คิดยังไม่ออนไลน์${j.worker_seen ? ' (ติดต่อล่าสุด ' + j.worker_seen + ')' : ''} เปิด Mac แล้วงานจะทำต่อเอง ปิดหน้านี้ได้ กลับมากดปุ่มอีกครั้งเพื่อดูผล`;
      if (Date.now() - t0 > 8 * 60000) { box.textContent += ' · รอนานแล้ว กดปุ่มใหม่ภายหลังเพื่อดูผล'; return; }
      await new Promise(r => setTimeout(r, 10000));
      j = await api('aiBriefStatus', j.id);
    }
    if (run !== aiPoll || dlgCode !== code) return;
    if (j.status === 'เสร็จ' && j.result) fillAiBrief(j.result);
    else box.textContent = 'AI คิดไม่สำเร็จ: ' + (j.error || 'ไม่ทราบสาเหตุ') + ' กดใหม่ได้';
  } catch (err) { box.textContent = 'AI คิดไม่สำเร็จ: ' + err.message; }
  finally { btn.disabled = false; }
};
$('#bLaunch').onclick = async () => {
  const c = findC(dlgCode); if (!c) return;
  const box = $('#bLaunchBox'), btn = $('#bLaunch');
  btn.disabled = true; box.hidden = false; box.textContent = 'กำลังบันทึกบรีฟและตรวจกับ Meta…';
  try {
    const patch = briefPatch();
    if (!patch.pick) throw new Error('ติ๊ก "เลือกคอนเทนต์นี้ไปยิงแอด" ก่อน');
    putC(await api('updateAd', c.code, patch));
    const r = await api('launchAds', c.code, {check: true});
    box.innerHTML = `<h4>ตรวจแล้ว พร้อมสร้าง (ทุกอย่างหยุดไว้ ยังไม่เสียเงิน)</h4>
      <div>${r.board === 'A' ? 'กระดาน A (บัญชีรวม)' : 'กระดาน B (บัญชีสาขา)'} · สาขา ${esc(r.branch)} · ${fmt(r.budget)} บาท/วัน · ${fmt(r.days)} วัน · กลุ่ม ${esc(r.audience)}</div>
      <div>ตำแหน่ง ${esc(r.placement)} · ปุ่ม ${esc(r.button)}</div>
      <div>แคมเปญ/ชุดโฆษณา: ${esc(r.campaign)}</div>
      <ul>${r.ads.map(a => `<li>${esc(a.name)}</li>`).join('')}</ul>
      <div class="acts"><button type="button" id="bLaunchNo">ยกเลิก</button><button type="button" class="pri" id="bLaunchYes">ยืนยันสร้างแอด (หยุดไว้)</button></div>`;
    $('#bLaunchNo').onclick = () => { box.hidden = true; };
    $('#bLaunchYes').onclick = async () => {
      $('#bLaunchYes').disabled = true; $('#bLaunchNo').disabled = true;
      box.insertAdjacentHTML('beforeend', '<div class="mute" id="bLaunchWait">กำลังสร้างใน Meta…</div>');
      try {
        const d = await api('launchAds', c.code, {});
        box.innerHTML = `<div class="ok">สร้างแล้ว ${fmt(d.created.length)} แอด สถานะหยุดไว้</div>
          <ul>${d.created.map(a => `<li>${esc(a.code)} · Ad ID <span class="mono">${esc(a.ad_id)}</span></li>`).join('')}</ul>
          <div>ตรวจใน Ads Manager แล้วกดเปิดเอง: <a href="${esc(d.manager_url)}" target="_blank" rel="noopener">เปิด Ads Manager</a></div>`;
        btn.hidden = true; await load(); renderAll();
      } catch (err) { const w = $('#bLaunchWait'); if (w) w.remove(); box.insertAdjacentHTML('beforeend', `<div class="err">${esc('สร้างไม่สำเร็จ: ' + err.message)}</div>`); $('#bLaunchYes').disabled = false; $('#bLaunchNo').disabled = false; }
    };
  } catch (err) { box.textContent = 'ยังยิงไม่ได้: ' + err.message; }
  btn.disabled = false;
};
$('#bForm').addEventListener('submit', async e => {
  e.preventDefault(); const c = findC(dlgCode); if (!c) return;
  const isAds = D.me.team !== 'content';
  const patch = briefPatch();
  if (patch.pick && !patch.brief.new_audience && !patch.brief.audience_id && !patch.brief.note) { $('#bMsg').textContent = 'เลือกกลุ่มเป้าหมายที่มีอยู่ หรือติ๊กให้ AI คิดกลุ่มใหม่ หรือเขียนกลุ่มที่ต้องการในคำสั่งเพิ่มเติม'; return; }
  if (isAds) { patch.ad_ids = $('#bAdIds').value; if ($('#bStatus').value !== c.status) patch.status = $('#bStatus').value; }
  $('#bSave').disabled = true; $('#bMsg').textContent = 'กำลังบันทึก…';
  try {
    const u = await api('updateAd', c.code, patch);
    putC(u);
    const mv = ['#mSpend', '#mMsgs', '#mBook'].map(s => $(s).value);
    if (isAds && mv.some(v => v !== '')) {
      await api('saveManualStat', c.code, $('#mMonth').value, {spend: num(mv[0]), msgs: num(mv[1]), bookings: num(mv[2])});
      await load();
    }
    $('#dlg').close(); renderAll();
  } catch (err) { $('#bMsg').textContent = 'บันทึกไม่สำเร็จ: ' + err.message; }
  $('#bSave').disabled = false;
});

/* ---------------- ad results: sync + CSV ---------------- */
function renderImport() {
  $('#syncInfo').textContent = D.lastSync ? `ดึงล่าสุด ${D.lastSync.replace('T', ' ')}${D.lastSyncNote ? ' · ปัญหา: ' + D.lastSyncNote : ''}` : 'ยังไม่เคยดึง (ต้องตั้งค่า META_TOKEN ในหลังบ้านก่อน)';
}
$('#syncGo').onclick = async () => {
  $('#syncGo').disabled = true; $('#syncMsg').textContent = 'กำลังดึงข้อมูลจาก Meta อาจใช้เวลา 1-3 นาที…';
  try { const r = await api('syncMeta', num($('#syncDays').value)); $('#syncMsg').textContent = `ได้ ${fmt(r.rows)} แถว (ใหม่ ${fmt(r.added)})${r.notes.length ? ' · ปัญหา: ' + r.notes.join(' | ') : ''}`; await load(); }
  catch (err) { $('#syncMsg').textContent = 'ดึงไม่สำเร็จ: ' + err.message; }
  $('#syncGo').disabled = false;
};
function parseCSV(t) {
  t = t.replace(/^﻿/, ''); const first = t.split('\n')[0]; const sep = (first.match(/\t/g) || []).length > (first.match(/,/g) || []).length ? '\t' : ',';
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < t.length; i++) { const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true; else if (c === sep) { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(f); f = ''; if (row.some(x => x !== '')) rows.push(row); row = []; }
    else f += c; }
  row.push(f); if (row.some(x => x !== '')) rows.push(row); return rows;
}
const COLS = [
  ['ad_id', 'Ad ID', ['ad id', 'รหัสโฆษณา', 'ไอดีโฆษณา']],
  ['ad_name', 'ชื่อโฆษณา', ['ad name', 'ชื่อโฆษณา']],
  ['account', 'Account ID', ['account id', 'รหัสบัญชี']],
  ['date', 'วันที่เริ่มรายงาน', ['reporting starts', 'day', 'การรายงานเริ่มต้น', 'เริ่มการรายงาน', 'วัน', 'date']],
  ['spend', 'ค่าแอด', ['amount spent', 'จำนวนเงินที่ใช้จ่ายไป', 'ใช้จ่าย']],
  ['msgs', 'จำนวนทัก', ['messaging conversations started', 'การเริ่มการสนทนา']],
  ['bookings', 'ยอดจอง (มูลค่าการซื้อ)', ['purchases conversion value', 'มูลค่า conversion ของการซื้อ', 'มูลค่าการซื้อ', 'purchase conversion value']]
];
function guess(hdr, keys) {
  const h = hdr.map(x => x.toLowerCase().trim());
  for (const k of keys) { const i = h.findIndex(x => x === k); if (i >= 0) return i; }
  for (const k of keys) { const i = h.findIndex(x => x.includes(k) && !/cost|ต้นทุน|ราคาต่อ/.test(x)); if (i >= 0) return i; }
  return -1;
}
function toDate(v) {
  v = (v || '').trim(); let m = v.match(/^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?/); if (m) return m[1] + '-' + pad(m[2]) + '-' + pad(m[3] || 1);
  m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (m) { let y = +m[3]; if (y > 2400) y -= 543; return y + '-' + pad(m[2]) + '-' + pad(m[1]); }
  return '';
}
$('#iFile').addEventListener('change', async () => {
  const f = $('#iFile').files[0]; if (!f) return;
  const rows = parseCSV(await f.text()); if (rows.length < 2) { $('#iMsg').textContent = 'ไฟล์ไม่มีข้อมูล'; return; }
  csv = {hdr: rows[0], rows: rows.slice(1)};
  $('#iCols').innerHTML = COLS.map(([k, l, keys]) => { const g = guess(csv.hdr, keys);
    return `<label>${l}<select data-col="${k}"><option value="-1">— ไม่ใช้ —</option>${csv.hdr.map((h, i) => `<option value="${i}"${i === g ? ' selected' : ''}>${esc(h)}</option>`).join('')}</select></label>`; }).join('');
  $('#iMap').hidden = false; preview();
});
$('#iMap').addEventListener('change', preview);
function preview() {
  if (!csv) return;
  const c = {}; document.querySelectorAll('[data-col]').forEach(s => c[s.dataset.col] = +s.value);
  const g = (r, k) => c[k] >= 0 ? (r[c[k]] || '').trim() : '';
  plan = csv.rows.map(r => ({ad_id: g(r, 'ad_id'), ad_name: g(r, 'ad_name'), account: g(r, 'account'), date: toDate(g(r, 'date')), spend: num(g(r, 'spend')), msgs: num(g(r, 'msgs')), bookings: num(g(r, 'bookings'))}))
    .filter(r => (r.ad_id || r.ad_name) && r.date && !/^(total|รวม)/i.test(r.ad_name));
  const s = agg(plan);
  $('#iPrev').innerHTML = plan.length ? `<p><b>พร้อมนำเข้า ${fmt(plan.length)} แถว</b> · ค่าแอด ${baht(s.spend)} · ทัก ${fmt(s.msgs)} · จอง ${fmt(s.bookings)}</p>` : '<div class="empty">ยังอ่านแถวที่มีวันที่และ Ad ID/ชื่อโฆษณาไม่ได้ ตรวจการเลือกคอลัมน์</div>';
  $('#iGo').hidden = !plan.length;
}
$('#iGo').onclick = async () => {
  $('#iGo').disabled = true; $('#iMsg').textContent = 'กำลังนำเข้า…';
  try { const r = await api('importStats', plan); $('#iMsg').textContent = `นำเข้าแล้ว (ใหม่ ${fmt(r.added)} · อัปเดต ${fmt(r.changed)} · จับคู่คอนเทนต์ได้ ${fmt(r.matched)})${r.skippedCount ? ` · ข้าม ${fmt(r.skippedCount)} แถว` : ''}`; $('#iGo').hidden = true; plan = []; await load(); }
  catch (err) { $('#iMsg').textContent = 'นำเข้าไม่สำเร็จ: ' + err.message; }
  $('#iGo').disabled = false;
};

/* ---------------- ผลแอดรายคอนเทนต์ (ผลแอดที่ระบบดึงจาก Meta) ---------------- */
let R = null, rKey = '', rBusy = false, rFresh = false, rSort = {k: 'spend', dir: -1}, rShow = 100, rAd = '';   // rAd = ดูเฉพาะผลที่ยิงในเดือนนี้ (เมนูคอนเทนต์ใหม่)
const rOpen = new Set();
const R_PAGE = 100;
// ค่าเริ่มต้นตอนกดหัวคอลัมน์: ยอดมากไปน้อย ต้นทุนต่อหัวน้อยไปมาก
const R_DIR = {msgs: -1, cpm: 1, buys: -1, cpb: 1, first: -1, posted: -1, spend: -1, ads: -1};
function setReportMode(fresh) {
  if (fresh !== rFresh) {
    rFresh = fresh; R = null; rKey = ''; rAd = ''; rOpen.clear(); $('#rMoBox').hidden = true;
    if (rSort.k === 'first' || rSort.k === 'posted') rSort = {k: 'spend', dir: -1};
    $('#rFromL').firstChild.textContent = fresh ? 'โพสต์ตั้งแต่' : 'ตั้งแต่';
    $('#rToL').firstChild.textContent = fresh ? 'โพสต์ถึง' : 'ถึง';
    $('#rKpis').innerHTML = ''; $('#rTbl').innerHTML = ''; $('#rNote').textContent = '';
    document.querySelectorAll('#rSort option[value^="posted"], #rSort option[value^="first"]').forEach(o => {
      o.value = (fresh ? 'posted' : 'first') + o.value.slice(-1);
      o.textContent = (fresh ? 'วันที่โพสต์' : 'ยิงครั้งแรก') + (o.value.endsWith('-') ? ' ล่าสุดก่อน' : ' เก่าสุดก่อน');
    });
  }
  loadReport();
}
const rMonths = () => { if (!R || !R.min) return []; const out = []; let m = R.max.slice(0, 7); while (m >= R.min.slice(0, 7)) { out.push(m); m = prevMonth(m); } return out; };
const dYear = d => { if (!d) return ''; const [y, m, dd] = ymd(d); return new Date(y, m - 1, dd).toLocaleDateString('th-TH', {day: 'numeric', month: 'short', year: 'numeric'}); };
const rWhen = d => d && d.length === 7 ? new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, 1).toLocaleDateString('th-TH', {month: 'short', year: '2-digit'}) : dLabel(d);
const lastDay = m => { const [y, mo] = ymd(m); return m + '-' + pad(new Date(y, mo, 0).getDate()); };
async function loadReport(force) {
  let from = $('#rFrom').value, to = $('#rTo').value;
  const key = rFresh + '|' + from + '|' + to;
  if (rBusy || (!force && R && key === rKey)) return;
  rBusy = true; $('#rSub').textContent = 'กำลังโหลดข้อมูล…';
  try {
    const fresh = rFresh, res = await api('adReport', from, to, fresh && 'mo');  // ครั้งแรกไม่ส่งช่วง หลังบ้านเลือกเดือนล่าสุดที่มีข้อมูลให้ ('mo' = คอนเทนต์ใหม่แบบมียอดแยกเดือน แยกแคชจากชุดเก่า)
    if (fresh !== rFresh) { rBusy = false; return loadReport(); }
    if (rKey !== fresh + '|' + res.from + '|' + res.to) { rAd = ''; rOpen.clear(); }
    R = res; $('#rFrom').value = R.from; $('#rTo').value = R.to; rKey = fresh + '|' + R.from + '|' + R.to;
    rShow = R_PAGE; renderReport();
  } catch (err) { $('#rSub').textContent = 'โหลดไม่สำเร็จ: ' + err.message; }
  rBusy = false;
}
// ข้อความบรรทัดแรกของโพสต์ (ไม่นับชื่อแอดที่ Meta ตั้งให้อัตโนมัติ หรือโพสต์ที่ไม่มีข้อความ)
// รหัสรูปของแถวในรายงาน (ใช้ Post ID เป็นกุญแจ)
const rPostId = cid => cid.startsWith('POST:') ? cid.slice(5) : ((R && R.codes && R.codes[cid]) || {}).post_id || ((D && findC(cid)) || {}).post_id || cid;
/** ยอดของคอนเทนต์ใหม่แยกตามเดือนที่ยิง และกระทบยอดกับค่าแอดทั้งเดือนของสาขาที่เลือก
 *  all = แถวคอนเทนต์ทั้งหมดก่อนกรองเดือนที่ยิง, xr = โพสต์ที่ไม่ได้ลงบนเพจ */
function renderReportMonths(all, xr, br) {
  const A = R.monthAll; $('#rMoBox').hidden = !(rFresh && A && all.length); if (!A) return;
  const tot = {}, mine = {}, ads = {};
  for (const [b, ms] of Object.entries(A)) if (!br || b === br) for (const [m, x] of Object.entries(ms)) { const t = tot[m] || (tot[m] = [0, 0, 0, 0]); x.forEach((v, i) => { t[i] += v; }); }
  for (const r of all) for (const [m, x] of Object.entries(r.mo)) { const t = mine[m] || (mine[m] = [0, 0, 0, 0]); t[0] += x[0]; t[1] += x[1]; t[2] += x[2]; t[3]++; }
  for (const r of xr) for (const [m, x] of Object.entries(r.mo || {})) if (!br || r.branch === br) ads[m] = (ads[m] || 0) + x[0];
  const cells = x => `<td class="n">${baht(x[0])}</td><td class="n">${fmt(x[1])}</td><td class="n">${baht(x[1] ? x[0] / x[1] : null)}</td><td class="n">${fmt(x[2])}</td><td class="n">${baht(x[2] ? x[0] / x[2] : null)}</td>`;
  const ms = Object.keys(mine).sort(), sum = ms.reduce((s, m) => [0, 1, 2].map(i => s[i] + mine[m][i]), [0, 0, 0]);
  $('#rMoSub').textContent = 'กดชื่อเดือนเพื่อดูผลของแต่ละคอนเทนต์เฉพาะที่ยิงในเดือนนั้น';
  $('#rMo').innerHTML = `<thead><tr><th>เดือนที่ยิง</th><th class="n">ค่าใช้จ่าย</th><th class="n">จำนวนทัก</th><th class="n">งบ/ทัก</th><th class="n">จำนวนจอง</th><th class="n">งบ/จอง</th><th class="n">คอนเทนต์ที่ยิง</th></tr></thead><tbody>${
    ms.map(m => `<tr${m === rAd ? ' class="on"' : ''}><td><button type="button" class="mbtn" data-m="${m}" aria-pressed="${m === rAd}">${mLong(m)}</button></td>${cells(mine[m])}<td class="n">${fmt(mine[m][3])}</td></tr>`).join('')
  }</tbody><tfoot><tr><td>${rAd ? '<button type="button" class="mbtn" data-m="">รวมทุกเดือน</button>' : 'รวมทุกเดือน'}</td>${cells(sum)}<td class="n">${fmt(all.length)}</td></tr></tfoot>`;
  // ค่าแอดทั้งเดือน = คอนเทนต์ใหม่ชุดนี้ + โพสต์ที่ลงช่วงอื่น + ไม่ได้ลงบนเพจ + ไม่รู้วันโพสต์
  const rec = Object.keys(tot).sort().map(m => { const t = tot[m], a = (mine[m] || [0])[0], x = ads[m] || 0; return [m, a, Math.max(0, t[0] - a - x - t[3]), x, t[3], t[0]]; });
  const line = (l, v) => `<tr><td>${l}</td>${v.map((n, i) => `<td class="n">${baht(n)}${i ? '' : `</td><td class="n">${v[4] ? (v[0] / v[4] * 100).toFixed(1) + '%' : '–'}`}</td>`).join('')}</tr>`;
  $('#rRec').innerHTML = `<thead><tr><th>เดือนที่ยิง</th><th class="n">คอนเทนต์ใหม่ชุดนี้</th><th class="n">สัดส่วน</th><th class="n">โพสต์ที่ลงช่วงอื่น</th><th class="n">ไม่ได้ลงบนเพจ</th><th class="n">ไม่รู้วันโพสต์</th><th class="n">ค่าแอดทั้งเดือน</th></tr></thead><tbody>${
    rec.map(([m, ...v]) => line(mLong(m), v)).join('')}</tbody><tfoot>${line('รวม', [1, 2, 3, 4, 5].map(i => rec.reduce((s, r) => s + r[i], 0)))}</tfoot>`;
}
function renderReport() {
  if (!R) return;
  const ms = rMonths(), f = $('#rFrom').value, t = $('#rTo').value;
  const cur = ms.find(m => f === m + '-01' && t === lastDay(m)) || '';
  fillSelect($('#rMonth'), ms.map(m => [m, mLong(m)]), cur);
  // คอนเทนต์ใหม่: นับเฉพาะโพสต์บนเพจ ไม่นับโพสต์ที่ไม่ได้ลงเพจ (เช่น ภาพสไลด์ที่สร้างจากตัวจัดการโฆษณา)
  const notOurs = r => rFresh && !(r.own ?? !/^(POST|AD):/.test(r.cid));
  const xr = R.rows.filter(notOurs), xn = new Set(xr.map(r => r.cid)).size, xs = xr.reduce((s, r) => s + r.spend, 0);
  const brs = [...new Set(R.rows.filter(r => !notOurs(r)).map(r => r.branch))].sort((a, b) => a.localeCompare(b, 'th'));
  fillSelect($('#rBranch'), brs.map(b => [b, b]));
  const br = $('#rBranch').value;
  // รวมต่อคอนเทนต์ (ทุกสาขา: คอนเทนต์เดียวกันที่ยิงหลายสาขารวมเป็นแถวเดียว)
  // ดูรวมสาขาและติ๊ก "รวมโพสต์ที่เหมือนกัน": โพสต์คนละเพจ/คนละครั้งที่ข้อความบรรทัดแรกตรงกันนับเป็นคอนเทนต์เดียว
  const same = $('#rSame').checked;
  let grp = {};
  if (same) {
    seedHashes(Object.entries(R.hashes || {}).map(([cid, h]) => [rPostId(cid), h]));
    const cids = [...new Set(R.rows.filter(r => !notOurs(r)).sort((a, b) => b.spend - a.spend).map(r => r.cid))];
    ensureHashes(cids.map(cid => ({id: rPostId(cid), url: R.imgs[cid]})), renderReport, HASH_CAP);
    const posted = {}; R.rows.forEach(r => { posted[r.cid] = r.posted; });
    grp = sameGroups(cids.map(cid => ({...R.codes[cid], k: cid, h: IH[rPostId(cid)], date: posted[cid], page: rPostId(cid).split('_')[0]})));
  }
  const per = {};
  for (const r of R.rows) {
    if ((br && r.branch !== br) || notOurs(r)) continue;
    const k = (same && grp[r.cid]) || r.cid;
    const a = per[k] || (per[k] = {cid: r.cid, cids: new Set(), br: new Set(), spend: 0, msgs: 0, buys: 0, ads: 0, first: r.first, last: r.last, posted: r.posted || '', key: k, mo: {}});
    for (const [m, x] of Object.entries(r.mo || {})) { const t = a.mo[m] || (a.mo[m] = [0, 0, 0, 0]); x.forEach((v, i) => { t[i] += v; }); }
    a.cids.add(r.cid); a.br.add(r.branch); a.spend += r.spend; a.msgs += r.msgs; a.buys += r.buys; a.ads += r.ads;
    if (r.first < a.first) a.first = r.first; if (r.last > a.last) a.last = r.last;
    if (r.posted && (!a.posted || r.posted < a.posted)) a.posted = r.posted;
    if (!R.imgs[a.cid] && R.imgs[r.cid]) a.cid = r.cid;  // ใช้โพสต์ที่มีรูปเป็นตัวแทน
  }
  let rows = Object.values(per).filter(r => r.spend > 0 || r.msgs > 0 || r.buys > 0);
  if (rAd && !rows.some(r => r.mo[rAd])) rAd = '';   // เปลี่ยนสาขาแล้วเดือนนี้ไม่มีผล
  if (rFresh) renderReportMonths(rows, xr, br);
  if (rAd) rows = rows.filter(r => r.mo[rAd]).map(r => { const [spend, msgs, buys, ads] = r.mo[rAd]; return {...r, spend, msgs, buys, ads}; });
  rows.forEach(r => { r.cpm = r.msgs ? r.spend / r.msgs : null; r.cpb = r.buys ? r.spend / r.buys : null; });
  const {k, dir} = rSort;
  // ช่องที่ไม่มีค่า (เช่น งบ/ทัก ตอนไม่มีทัก) อยู่ท้ายเสมอ
  rows.sort((a, b) => a[k] == null ? (b[k] == null ? b.spend - a.spend : 1) : b[k] == null ? -1
    : (k === 'first' || k === 'posted' ? a[k].localeCompare(b[k]) : a[k] - b[k]) * dir || b.spend - a.spend);
  if ($('#rSort').value !== k + (dir > 0 ? '+' : '-')) $('#rSort').value = k + (dir > 0 ? '+' : '-');
  const th = (key, label) => `<th class="n sortable${k === key ? ' on' : ''}" data-k="${key}" aria-sort="${k === key ? (dir > 0 ? 'ascending' : 'descending') : 'none'}"><button type="button">${label}<i>${k === key ? (dir > 0 ? '▲' : '▼') : '↕'}</i></button></th>`;
  const tot = rows.reduce((s, r) => ({spend: s.spend + r.spend, msgs: s.msgs + r.msgs, buys: s.buys + r.buys}), {spend: 0, msgs: 0, buys: 0});
  const range = f && t ? `${dLabel(f)} – ${dYear(t)}` : 'ทุกช่วง';
  $('#rHead').textContent = `${rFresh ? 'คอนเทนต์ใหม่ที่โพสต์ใน' : 'ผลแอดรายคอนเทนต์ ·'} ${cur ? mLong(cur) : range}${br ? ' · ' + br : ''}`;
  $('#rSub').textContent = rows.length ? `${fmt(rows.length)} ${rFresh ? (rAd ? `คอนเทนต์ใหม่ที่ยิงแอดใน${mLong(rAd)} เฉพาะผลของเดือนนั้น` : 'คอนเทนต์ใหม่ที่ยิงแอด ผลรวมตั้งแต่โพสต์ถึงวันนี้') : 'คอนเทนต์ที่ยิงแอด'} ค่าใช้จ่ายรวม ${baht(tot.spend)}` : (R.min ? 'ไม่มีข้อมูลแอดในช่วงนี้' : 'ยังไม่มีผลแอดในระบบ');
  const kp = [['ค่าใช้จ่ายรวม', baht(tot.spend), 1], ['จำนวนทัก', fmt(tot.msgs)], ['งบ/ทัก', baht(tot.msgs ? tot.spend / tot.msgs : null)], ['จำนวนจอง', fmt(tot.buys)], ['งบ/จอง', baht(tot.buys ? tot.spend / tot.buys : null)], [rFresh ? 'คอนเทนต์ใหม่ที่ยิง' : 'คอนเทนต์ที่ยิง', fmt(rows.length)]];
  $('#rKpis').innerHTML = kp.map(([l, v, hot]) => `<div class="kpi${hot ? ' hot' : ''}"><span>${l}</span><div class="num">${v}</div></div>`).join('');
  $('#rTblHead').textContent = (rFresh ? 'คอนเทนต์ใหม่' : 'ทุกคอนเทนต์') + (br ? ` ที่ยิงในสาขา${br}` : ' (รวมทุกสาขา)') + (rAd ? ` · เฉพาะที่ยิงใน${mLong(rAd)}` : '');
  const card = r => {
    const c = R.codes[r.cid] || {}, post = r.cid.startsWith('POST:') ? r.cid.slice(5) : '';
    const url = fbUrl(c.url || (post ? 'https://www.facebook.com/' + post : ''));
    const name = c.code ? `<span class="code">${esc(c.code)}</span> <span class="clamp2">${esc(c.title)}</span>` : (c.title ? `<span class="clamp2">${esc(c.title)}</span>` : `<span class="mute">${esc(post ? 'โพสต์ ' + post.split('_')[1] : 'แอด ' + r.cid.replace(/^AD:/, ''))}</span>`);
    const n = r.cids ? r.cids.size : 1;
    return `<div class="withth">${thumb({thumb: R.imgs[r.cid], url}, 'sm')}<div>${url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${name}</a>` : name}${n > 1 ? `<div class="mute" style="font-size:12px">รวม ${n} โพสต์ของคอนเทนต์เดียวกัน</div>` : ''}${Object.keys(r.mo).length > 1 ? `<button type="button" class="mbtn" data-det="${esc(r.key)}" aria-expanded="${rOpen.has(r.key)}">${rOpen.has(r.key) ? 'ซ่อน' : 'ดู'}แยกเดือน (${Object.keys(r.mo).length} เดือน)</button>` : ''}</div></div>`;
  };
  // แถวย่อย: ผลของคอนเทนต์นี้แยกตามเดือนที่ยิง
  const det = r => !rOpen.has(r.key) || Object.keys(r.mo).length < 2 ? '' : `<tr class="rdet"><td colspan="${br ? 8 : 9}"><div class="rmo"><b>เดือนที่ยิง</b><b>ค่าใช้จ่าย</b><b>ทัก</b><b>งบ/ทัก</b><b>จอง</b><b>งบ/จอง</b>${
    Object.keys(r.mo).sort().map(m => { const [s, g, b] = r.mo[m]; return `<span>${rWhen(m)}</span><span>${baht(s)}</span><span>${fmt(g)}</span><span>${baht(g ? s / g : null)}</span><span>${fmt(b)}</span><span>${baht(b ? s / b : null)}</span>`; }).join('')}</div></td></tr>`;
  $('#rTbl').innerHTML = rows.length ? `<thead><tr><th>คอนเทนต์</th>${br ? '' : '<th>สาขา</th>'}${th('msgs', 'จำนวนทัก')}${th('cpm', 'งบ/ทัก')}${th('buys', 'จำนวนจอง')}${th('cpb', 'งบ/จอง')}${rFresh ? th('posted', 'วันที่โพสต์') : th('first', 'ยิงครั้งแรก')}${th('spend', 'ค่าใช้จ่าย')}${th('ads', 'จำนวนแอด')}</tr></thead><tbody>${
    rows.slice(0, rShow).map(r => `<tr><td style="min-width:240px">${card(r)}</td>${br ? '' : `<td>${esc([...r.br].join(', '))}</td>`}<td class="n">${fmt(r.msgs)}</td><td class="n">${baht(r.cpm)}</td><td class="n"${r.buys ? ' style="color:var(--acc);font-weight:700"' : ''}>${fmt(r.buys)}</td><td class="n">${baht(r.cpb)}</td><td class="n">${rWhen(rFresh ? r.posted : r.first)}</td><td class="n">${baht(r.spend)}</td><td class="n">${fmt(r.ads)}</td></tr>${det(r)}`).join('')
  }</tbody><tfoot><tr><td>รวม</td>${br ? '' : '<td></td>'}<td class="n">${fmt(tot.msgs)}</td><td class="n">${baht(tot.msgs ? tot.spend / tot.msgs : null)}</td><td class="n">${fmt(tot.buys)}</td><td class="n">${baht(tot.buys ? tot.spend / tot.buys : null)}</td><td></td><td class="n">${baht(tot.spend)}</td><td></td></tr></tfoot>`
    : '<tbody><tr><td class="empty" style="border:0">ไม่มีคอนเทนต์ที่ยิงแอดในช่วงนี้</td></tr></tbody>';
  $('#rMoreP').hidden = rows.length <= rShow;
  $('#rMore').textContent = `ดูเพิ่มอีก ${fmt(Math.min(R_PAGE, rows.length - rShow))} จาก ${fmt(rows.length - rShow)} คอนเทนต์`;
  const U = R.unknown;
  $('#rNote').textContent = (rFresh ? `แสดงเฉพาะคอนเทนต์ที่โพสต์ในช่วงที่เลือก และนับผลแอดตั้งแต่วันโพสต์จนถึงล่าสุด${xn ? ` · ไม่นับโพสต์ที่สร้างจากตัวจัดการโฆษณา (ไม่ได้ลงบนเพจ) ${fmt(xn)} โพสต์ ${baht(xs)}` : ''}${U && U.newPosts ? ` · ช่วงนี้ลงโพสต์บนเพจ ${fmt(U.newPosts)} โพสต์` : ''}${U && U.rows ? ` · มีแอดอีก ${fmt(U.rows)} รายการ (${baht(U.spend)}) ที่ไม่รู้วันโพสต์ (เช่น โพสต์ถูกลบ หรือระบบยังไม่ได้ดึงข้อมูลโพสต์) จึงไม่ได้นับรวม` : ''} · ` : '')
    + `ข้อมูลจากผลแอดที่ระบบดึงจาก Meta มีตั้งแต่ ${dYear(R.min)} ถึง ${dYear(R.max)}${R.updated ? ' · ดึงล่าสุด ' + R.updated.replace('T', ' ').slice(0, 16) : ''} · จำนวนจองนับจากจำนวนครั้งที่ซื้อ${R.monthly && !rFresh ? ` · ก่อน ${dYear(R.dayFrom)} มีผลเป็นรายเดือน จึงแสดงเต็มเดือนเสมอ` : ''} · กดหัวคอลัมน์ตัวเลขเพื่อเรียงมากไปน้อย กดอีกครั้งเพื่อเรียงน้อยไปมาก`;
}
$('#rMonth').onchange = () => { const m = $('#rMonth').value; if (!m) return; $('#rFrom').value = m + '-01'; $('#rTo').value = lastDay(m); loadReport(); };
$('#rFrom').onchange = $('#rTo').onchange = () => { if ($('#rFrom').value && $('#rTo').value && $('#rFrom').value > $('#rTo').value) $('#rTo').value = $('#rFrom').value; loadReport(); };
$('#rBranch').onchange = $('#rSame').onchange = () => { rShow = R_PAGE; renderReport(); };
$('#rMore').onclick = () => { rShow += R_PAGE; renderReport(); };
$('#rSort').onchange = () => { const v = $('#rSort').value; rSort = {k: v.slice(0, -1), dir: v.endsWith('+') ? 1 : -1}; renderReport(); };
$('#rMo').onclick = e => { const b = e.target.closest('[data-m]'); if (!b) return; rAd = rAd === b.dataset.m ? '' : b.dataset.m; rShow = R_PAGE; renderReport(); };
$('#rTbl').onclick = e => {
  const d = e.target.closest('[data-det]');
  if (d) { const k = d.dataset.det; if (!rOpen.delete(k)) rOpen.add(k); renderReport(); $(`#rTbl [data-det="${CSS.escape(k)}"]`)?.focus(); return; }
  const h = e.target.closest('th[data-k]'); if (!h) return;
  const k = h.dataset.k;
  rSort = rSort.k === k ? {k, dir: -rSort.dir} : {k, dir: R_DIR[k]};
  renderReport();
};

/* ---------------- ผลงานทั้งปี (เทียบรายเดือนและรายคอนเทนต์) ---------------- */
let Y = null, ySeq = 0, yAt = 0, yBusy = false, yMode = store.get('cad_ymode') || 'posted', ySort = {k: 'buys', dir: -1}, yShow = 50;
const Y_PAGE = 50, Y_HASH = 300;
const yM = m => Y.year + '-' + pad(m);
const Y_TH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
async function loadYear(force) {
  if ((Y || yBusy) && !force) return;
  const seq = ++ySeq; yBusy = true;
  $('#ySub').textContent = 'กำลังโหลดข้อมูลทั้งปี…';
  try {
    const r = await api('yearReport', $('#yYear').value || thisMonth().slice(0, 4));
    if (seq !== ySeq) return;
    Y = r; yAt = Date.now(); yShow = Y_PAGE; renderYear();
  } catch (err) { if (seq === ySeq) $('#ySub').textContent = 'โหลดไม่สำเร็จ: ' + err.message; }
  if (seq === ySeq) yBusy = false;
}
const hBits = h => Array.from({length: h.length / 8}, (_, i) => parseInt(h.substr(i * 8, 8), 16));
const hPop = v => { v -= v >>> 1 & 0x55555555; v = (v & 0x33333333) + (v >>> 2 & 0x33333333); return Math.imul(v + (v >>> 4) & 0x0f0f0f0f, 0x01010101) >>> 24; };
/** จำนวนจุดที่รหัสรูปต่างกัน (0–256) */
const hDiff = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) n += hPop(a[i] ^ b[i]); return n; };
/** จัดกลุ่มตามรหัสรูป: items = [{k, h}] คืน k -> คีย์กลุ่ม (ไม่มีรหัสรูป = อยู่กลุ่มตัวเอง) เทียบทีละ 32 บิต เพราะทั้งปีมีหลายพันโพสต์ */
// เทมเพลตโปรราคา "MINDHAIR ก่อนยืด/หลังยืด" กรอบและข้อความเหมือนกันหมด ลูกค้าคนละคนต่างกันแค่ 17–20 จุด ต้องใช้เกณฑ์แคบกว่า (ลูกค้าคนเดียวกันต่างไม่เกิน 6)
const PRICE_TMPL = hBits('672c6a906d049aa0eaa8e8a8e8ece8e8c8e8ee68aca881b03b13025b01de0b65');
function yGroups(items) {
  const reps = [], out = {};
  for (const {k, h} of items) {
    out[k] = k; if (!h) continue;
    const b = hBits(h), max = b.length === PRICE_TMPL.length && hDiff(b, PRICE_TMPL) <= 45 ? 10 : IH_DIST;
    const g = reps.find(r => { let n = 0; for (let i = 0; i < b.length; i++) if ((n += hPop(r.b[i] ^ b[i])) > max) return false; return true; });
    if (g) out[k] = g.k; else reps.push({k, b});
  }
  return out;
}
/** จับกลุ่มคอนเทนต์เดียวกัน: รูปเหมือนกัน หรือเป็นวิดีโอที่ข้อความบรรทัดแรกตรงกันและโพสต์ห่างกันไม่เกิน 14 วัน
 *  (ภาพปกวิดีโอของแต่ละสาขาเป็นคนละเฟรม เทียบรูปอย่างเดียวไม่เจอ)
 *  เว้นแคปชันที่ขึ้นต้นด้วยแฮชแท็ก เช่น "#ยืดโคนดัดปลาย… #ผมกลางหลัง" เพราะใช้ซ้ำกับลูกค้าหลายคน
 *  แคปชันแบบนั้นรวมเมื่อภาพปกใกล้เคียงกัน (คลิปเดียวกันแต่ปกคนละจังหวะ) เทียบทั้งภาพ ไม่ได้ใช้การจดจำใบหน้า ดู nearVideos
 *  items = [{k, h, title, date, type, url, page}] คืน k -> คีย์กลุ่ม */
const VID_DAYS = 14, NO_CAP = /^\(ไม่มีข้อความ\)$/;   // โพสต์ที่ไม่มีแคปชัน ไม่นับว่าข้อความตรงกัน
const isVideo = ({type, url, vinfo}) => /รีล|วิดีโอ/.test(type || '') || /\/(reel|videos)\//.test(url || '') || /\|\d*[1-9]/.test(vinfo || '');   // เปลี่ยนประเภทเองแล้วก็ยังรู้ว่าเป็นวิดีโอ
/** เวลาโพสต์ (นาที) และความยาวคลิป (วินาที) จากช่อง vinfo */
const clipInfo = ({vinfo}) => { const [at, len] = String(vinfo || '').split('|').map(Number); return at && len ? {at, len} : null; };
/** คลิปรูปรวมจากเทมเพลต ยาวราว 20 วินาทีเท่ากันทุกตัว ความยาวจึงบอกไม่ได้ว่าเป็นคลิปเดียวกัน */
const isTmpl = c => Math.abs(c.len - 20.05) <= .2;
/** เพจและวันเดียวกัน: ยาวเท่ากันและโพสต์ห่างกันไม่เกิน 14 นาที = คลิปเดียวกันแม้ภาพปกคนละมุม, ยาวต่างกันชัด = คนละคลิป (false), บอกไม่ได้ = null */
function sameClip(a, b) {
  if (!a || !b) return null;
  const d = Math.abs(a.len - b.len), t = Math.abs(a.at - b.at);
  return d > .05 ? false : d <= .025 && t <= 14 ? true : null;
}
/** คู่ที่น่าจะเป็นคลิปเดียวกันจากภาพปก ในกลุ่มที่แคปชันเดียวกัน ตัวเลขมาจากการเทียบคลิปจริงราว 1,300 คลิป:
 *  ต่างไม่เกิน 48 จุด = คลิปเดียวกัน (โพสต์ห่างกันได้ 14 วัน), คนละลูกค้าเริ่มพบที่ราว 65 จุดขึ้นไป
 *  ระหว่างนั้นรับเฉพาะคู่ในเพจและวันเดียวกันที่ใกล้กันที่สุดของทั้งสองฝั่ง */
function nearVideos(items) {
  const out = [], by = {}, day = {};
  // เพจและวันเดียวกัน ไม่ดูแคปชัน (บางโพสต์ไม่มีแคปชันหรือพิมพ์ต่างกันนิดหน่อย) ยกเว้นคลิปเทมเพลตที่ยาวเท่ากันทุกตัว
  for (const x of items) { const c = x.date && isVideo(x) && clipInfo(x); if (c && !isTmpl(c)) { const d = x.page + '|' + x.date; (day[d] = day[d] || []).push({k: x.k, c}); } }
  for (const l of Object.values(day)) for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) if (sameClip(l[i].c, l[j].c)) out.push([l[i].k, l[j].k]);
  // คลิปเดิมที่ลงคนละสาขาหรือลงซ้ำคนละวัน แคปชันไม่ตรงกันก็ได้: ยาวเท่ากัน (±0.15 วินาที) และภาพปกใกล้กัน
  const len = items.map(x => ({k: x.k, h: x.h, c: x.h && isVideo(x) ? clipInfo(x) : null})).filter(x => x.c && !isTmpl(x.c)).map(x => ({k: x.k, b: hBits(x.h), len: x.c.len})).sort((a, b) => a.len - b.len);
  for (let i = 0; i < len.length; i++) for (let j = i + 1; j < len.length && len[j].len - len[i].len <= .15; j++) if (hDiff(len[i].b, len[j].b) <= 48) out.push([len[i].k, len[j].k]);
  for (const x of items) if (x.date && isVideo(x) && (x.h || clipInfo(x))) { const t = String(x.title || '').replace(NO_CAP, '').replace(/[\s"“”]+/g, ''); if (t) (by[t] = by[t] || []).push({k: x.k, b: x.h ? hBits(x.h) : null, c: clipInfo(x), d: Date.parse(x.date), p: x.page + '|' + x.date}); }
  for (const l of Object.values(by)) {
    const near = l.map(() => ({i: -1, n: 999, n2: 999}));   // ตัวใกล้สุดในเพจ/วันเดียวกัน และระยะของอันดับ 2
    const see = (i, j, n) => { const a = near[i]; if (n < a.n) { a.n2 = a.n; a.n = n; a.i = j; } else if (n < a.n2) a.n2 = n; };
    const eq = l.map(() => []);   // คลิปเทมเพลตที่ยาวเท่ากันและโพสต์ติดกัน
    for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
      if (Math.abs(l[i].d - l[j].d) > VID_DAYS * 864e5) continue;
      const same = l[i].p === l[j].p ? sameClip(l[i].c, l[j].c) : null;
      if (same && isTmpl(l[i].c)) {
        const n = (l[i].b && l[j].b ? hDiff(l[i].b, l[j].b) : 128) * 100 + Math.abs(l[i].c.at - l[j].c.at);
        eq[i].push({i: j, n}); eq[j].push({i, n});
      }
      if (!l[i].b || !l[j].b) continue;
      const n = hDiff(l[i].b, l[j].b);
      if (n <= 48) out.push([l[i].k, l[j].k]);
      if (l[i].p === l[j].p && same !== false) { see(i, j, n); see(j, i, n); }
    }
    // คลิปรูปรวมจากเทมเพลตยาวราว 20 วินาทีเท่ากันทุกตัว ถ้ามีหลายตัวให้เลือกเฉพาะคู่ที่ภาพใกล้กันที่สุดของทั้งสองฝั่ง
    const best = eq.map(e => e.reduce((m, x) => !m || x.n < m.n ? x : m, null));
    best.forEach((x, i) => { if (x && x.i > i && best[x.i].i === i) out.push([l[i].k, l[x.i].k]); });
    near.forEach((a, i) => {
      if (a.i < i || near[a.i].i !== i || a.n <= 48) return;
      const n2 = Math.min(a.n2, near[a.i].n2), max = n2 === 999 ? 64 : n2 - a.n >= 12 ? 88 : 74;
      if (a.n <= max) out.push([l[i].k, l[a.i].k]);
    });
  }
  return out;
}
function videoKey({title, type, url, vinfo}) {
  if (!isVideo({type, url, vinfo})) return '';
  const t = String(title || ''); if (/^[^\p{L}\p{N}#]*#/u.test(t)) return '';
  const k = t.replace(NO_CAP, '').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '').slice(0, 120);
  return k.length >= 12 ? k : '';
}
function sameGroups(items) {
  const out = yGroups(items), up = {}, by = {};
  const root = k => { while (up[k] !== undefined) k = up[k]; return k; };
  const join = (x, y) => { const a = root(out[x]), b = root(out[y]); if (a !== b) up[b] = a; };
  for (const x of items) { const v = videoKey(x); if (v && x.date) (by[v] = by[v] || []).push(x); }
  for (const l of Object.values(by)) {
    l.sort((a, b) => a.date.localeCompare(b.date));
    for (let i = 1; i < l.length; i++) {
      if (Date.parse(l[i].date) - Date.parse(l[i - 1].date) > VID_DAYS * 864e5) continue;
      join(l[i - 1].k, l[i].k);
    }
  }
  nearVideos(items).forEach(([a, b]) => join(a, b));
  for (const k in out) out[k] = root(out[k]);
  return out;
}
const yAdd = (a, r) => { a.spend += r[3]; a.msgs += r[4]; a.buys += r[5]; };
const yCost = a => { a.cpm = a.msgs ? a.spend / a.msgs : null; a.cpb = a.buys ? a.spend / a.buys : null; return a; };
const y0 = o => Object.assign({spend: 0, msgs: 0, buys: 0}, o);
function renderYear() {
  if (!Y) return;
  const nowM = Y.year === Y.today.slice(0, 4) ? +Y.today.slice(5, 7) : 12, posted = yMode === 'posted';
  fillSelect($('#yYear'), Y.years.map(y => [y, y]), Y.year);
  fillSelect($('#yMonth'), Array.from({length: nowM}, (_, i) => [String(i + 1), mLong(yM(i + 1))]));
  fillSelect($('#yBranch'), D.pages.map(p => [p.short, p.short]));
  document.querySelectorAll('#yMode button').forEach(b => { const on = b.dataset.ym === yMode; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  const br = $('#yBranch').value, sel = +$('#yMonth').value || 0;

  // แบบ "ตามเดือนที่โพสต์" นับเฉพาะโพสต์บนเพจที่ลงในปีนี้ ผลแอดทุกเดือนนับเข้าเดือนที่โพสต์ (เหมือนเมนูคอนเทนต์ใหม่)
  const out = {old: y0(), dark: y0(), unk: y0()}, rows = [];
  for (const r of Y.rows) {
    if (br && r[1] !== br) continue;
    const p = Y.posts[r[0]];
    if (!posted) { rows.push([r, r[2]]); continue; }
    if (!p.date) yAdd(out.unk, r);
    else if (!p.own) yAdd(out.dark, r);
    else if (p.date.slice(0, 4) !== Y.year) yAdd(out.old, r);
    else rows.push([r, +p.date.slice(5, 7)]);
  }
  const mon = Array.from({length: nowM}, (_, i) => y0({m: i + 1, posts: 0, ran: new Set(), sold: new Set()}));
  for (const [k, n] of Object.entries(Y.count)) { const [m, b] = k.split('|'); const x = mon[+m.slice(5) - 1]; if (x && (!br || b === br)) x.posts += n; }
  for (const [r, m] of rows) { const x = mon[m - 1]; if (!x) continue; yAdd(x, r); if (r[3] > 0) x.ran.add(r[0]); if (r[5] > 0) x.sold.add(r[0]); }
  mon.forEach(yCost);
  const scope = sel ? mon.filter(x => x.m === sel) : mon, tot = y0({posts: 0, ran: new Set(), sold: new Set()});
  scope.forEach(x => { tot.spend += x.spend; tot.msgs += x.msgs; tot.buys += x.buys; tot.posts += x.posts; x.ran.forEach(c => tot.ran.add(c)); x.sold.forEach(c => tot.sold.add(c)); });
  yCost(tot);

  const S = Y.sync || {}, adm = D.me.team === 'admin', has = Y.rows.length > 0;
  $('#yHead').textContent = `ผลงาน${sel ? mLong(yM(sel)) : 'ทั้งปี ' + (+Y.year + 543)}${br ? ' · ' + br : ''}`;
  $('#ySub').textContent = has ? `ลงโพสต์ ${fmt(tot.posts)} โพสต์ ยิงแอด ${fmt(tot.ran.size)} โพสต์ มีจอง ${fmt(tot.sold.size)} โพสต์` : 'ยังไม่มีข้อมูลของปีนี้';
  const miss = (S.notes || []).length;
  $('#ySync').hidden = !(S.running || !S.done || miss);
  $('#ySyncT').textContent = S.running ? `กำลังดึงข้อมูลย้อนหลัง (${S.pct || 0}%) ตัวเลขยังไม่ครบ ปิดหน้านี้ได้ ระบบทำต่อเอง`
    : !S.done ? 'ยังไม่ได้ดึงข้อมูลย้อนหลัง ใช้เวลาเบื้องหลังราว 1–2 วัน' + (adm ? '' : ' ให้หัวหน้าฝ่ายกดเริ่ม')
    : `ดึงไม่ได้บางส่วน: ${S.notes.map(n => `${n.l}${n.m.length ? ` ${n.m.length > 3 ? n.m.length + ' เดือน' : n.m.map(m => Y_TH[m - 1]).join(' ')}` : ''} (${n.e})`).join(' · ')}`;
  $('#yStart').hidden = !adm || S.running || (S.done && !miss);
  $('#yStart').textContent = S.done ? 'ลองดึงใหม่' : 'ดึงข้อมูลย้อนหลังตั้งแต่ 1 ม.ค. 2026';

  $('#yKpis').innerHTML = [['จำนวนจอง', fmt(tot.buys), 1], ['งบ/จอง', baht(tot.cpb)], ['จำนวนทัก', fmt(tot.msgs)], ['งบ/ทัก', baht(tot.cpm)], ['ค่าใช้จ่ายรวม', baht(tot.spend)], ['โพสต์ที่ลง', fmt(tot.posts)]]
    .map(([l, v, hot]) => `<div class="kpi${hot ? ' hot' : ''}"><span>${l}</span><div class="num">${v}</div></div>`).join('');
  const mx = Math.max(1, ...mon.map(x => x.buys));
  $('#yMon').innerHTML = `<thead><tr><th>เดือน</th><th class="n">โพสต์ที่ลง</th><th class="n">โพสต์ที่ยิงแอด</th><th class="n">โพสต์ที่มีจอง</th><th class="n">ค่าใช้จ่าย</th><th class="n">จำนวนทัก</th><th class="n">งบ/ทัก</th><th class="n">จำนวนจอง</th><th class="n">งบ/จอง</th></tr></thead><tbody>${
    mon.map(x => `<tr data-m="${x.m}" class="${x.m === sel ? 'sel' : ''}${x.posts || x.spend ? '' : ' nodata'}"><td><button type="button" class="mbtn" aria-pressed="${x.m === sel}">${esc(mLong(yM(x.m)))}</button></td><td class="n" data-l="โพสต์ที่ลง">${fmt(x.posts)}</td><td class="n" data-l="โพสต์ที่ยิงแอด">${fmt(x.ran.size)}</td><td class="n" data-l="โพสต์ที่มีจอง">${fmt(x.sold.size)}</td><td class="n" data-l="ค่าใช้จ่าย">${baht(x.spend)}</td><td class="n" data-l="จำนวนทัก">${fmt(x.msgs)}</td><td class="n" data-l="งบ/ทัก">${baht(x.cpm)}</td><td class="n" data-l="จำนวนจอง"><span class="ybar" style="--w:${(x.buys / mx * 100).toFixed(1)}%" aria-hidden="true"></span><b>${fmt(x.buys)}</b></td><td class="n" data-l="งบ/จอง">${baht(x.cpb)}</td></tr>`).join('')}</tbody>`;

  renderYearList(rows.filter(x => !sel || x[1] === sel), {sel, br, nowM});
  const ex = [[out.old, 'โพสต์ของปีก่อน'], [out.dark, 'โพสต์ที่สร้างจากตัวจัดการโฆษณา'], [out.unk, 'แอดที่ไม่รู้วันโพสต์ เช่น โพสต์ถูกลบ']]
    .filter(([a]) => a.spend >= 1).map(([a, t]) => `${t} (${baht(a.spend)} ได้ ${fmt(a.buys)} จอง)`);
  $('#yNote').textContent = (posted ? `ผลแอดนับเข้าเดือนที่โพสต์ ตั้งแต่วันโพสต์จนถึงล่าสุด เหมือนเมนูคอนเทนต์ใหม่${ex.length ? ' · ไม่รวม' + ex.join(', ') : ''}` : 'ผลแอดนับตามเดือนที่ใช้เงินจริง รวมโพสต์เก่าและโพสต์ที่สร้างจากตัวจัดการโฆษณาด้วย')
    + ` · จำนวนจองในหน้านี้นับจากจำนวนครั้งที่ซื้อ ไม่ใช่มูลค่าการซื้อ เพราะบางเดือนมีคำสั่งซื้อที่ใส่ราคาจริงแทน 1 บาท${S.done ? ' · ดึงล่าสุด ' + S.done.replace('T', ' ').slice(0, 16) : ''}`;
}
function renderYearList(rows, {sel, br, nowM}) {
  const spend = {}; rows.forEach(([r]) => { spend[r[0]] = (spend[r[0]] || 0) + r[3]; });
  const cids = Object.keys(spend).sort((a, b) => spend[b] - spend[a]), P = Y.posts;
  let grp = {};
  if ($('#ySame').checked) {
    seedHashes(cids.map(c => [P[c].id, P[c].h]));
    // คำนวณรหัสรูปเฉพาะตัวที่ใช้งบมากสุดก่อน ทั้งปีมีหลายพันรูป เลือกทีละเดือนจะครบกว่า
    ensureHashes(cids.slice(0, Y_HASH).map(c => ({id: P[c].id, url: P[c].img})), renderYear);
    grp = sameGroups(cids.map(c => ({...P[c], k: c, h: IH[P[c].id], page: P[c].id.split('_')[0]})));
  }
  const per = {};
  for (const [r] of rows) {
    const k = grp[r[0]] || r[0], p = P[r[0]];
    const a = per[k] || (per[k] = y0({cid: r[0], cids: new Set(), br: new Set(), posted: p.date, by: Array(12).fill(0), sp: Array(12).fill(0)}));
    yAdd(a, r); a.cids.add(r[0]); a.br.add(r[1]); a.by[r[2] - 1] += r[5]; a.sp[r[2] - 1] += r[3];
    if (p.date && (!a.posted || p.date < a.posted)) a.posted = p.date;
    if (!P[a.cid].img && p.img) a.cid = r[0];
  }
  const list = Object.values(per).map(yCost), {k, dir} = ySort;
  list.sort((a, b) => a[k] == null ? (b[k] == null ? b.spend - a.spend : 1) : b[k] == null ? -1 : (k === 'posted' ? a[k].localeCompare(b[k]) : a[k] - b[k]) * dir || b.spend - a.spend);
  $('#ySort').value = k + (dir > 0 ? '+' : '-');
  $('#yTblHead').textContent = `เทียบแต่ละคอนเทนต์ · ${sel ? mLong(yM(sel)) : 'ทั้งปี'} (${fmt(list.length)} คอนเทนต์ที่ยิงแอด)`;
  const th = (key, label) => `<th class="n sortable${k === key ? ' on' : ''}" data-k="${key}" aria-sort="${k === key ? (dir > 0 ? 'ascending' : 'descending') : 'none'}"><button type="button">${label}<i>${k === key ? (dir > 0 ? '▲' : '▼') : '↕'}</i></button></th>`;
  const spark = a => { const mx = Math.max(1, ...a.by), t = a.by.map((n, i) => a.sp[i] || n ? `${Y_TH[i]} จอง ${fmt(n)} (${baht(a.sp[i])})` : '').filter(Boolean).join(', ');
    return `<span class="ysp" role="img" title="${esc(t)}" aria-label="${esc(t)}">${a.by.slice(0, nowM).map(n => `<i class="${n ? '' : 'z'}" style="--h:${n ? Math.max(12, n / mx * 100).toFixed(0) : 6}%"></i>`).join('')}</span>`; };
  const card = a => {
    const p = P[a.cid], url = fbUrl(p.url || (/^\d+_\d+$/.test(p.id) ? 'https://www.facebook.com/' + p.id : '')), t = p.title || (p.id.startsWith('AD:') ? 'แอด ' + p.id.slice(3) : 'โพสต์ ' + p.id.split('_').pop());
    const name = `${p.code ? `<span class="code">${esc(p.code)}</span> ` : ''}<span class="clamp2">${esc(t)}</span>`;
    return `<div class="withth">${thumb({thumb: p.img, url, type: p.type}, 'sm')}<div>${url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${name}</a>` : name}${a.cids.size > 1 ? `<div class="mute" style="font-size:12px">รวม ${a.cids.size} โพสต์ของคอนเทนต์เดียวกัน</div>` : ''}</div></div>`;
  };
  $('#yTbl').innerHTML = list.length ? `<thead><tr><th>คอนเทนต์</th>${br ? '' : '<th>สาขา</th>'}${th('msgs', 'จำนวนทัก')}${th('cpm', 'งบ/ทัก')}${th('buys', 'จำนวนจอง')}${th('cpb', 'งบ/จอง')}<th>จองแต่ละเดือน (ม.ค.–${Y_TH[nowM - 1]})</th>${th('posted', 'วันที่โพสต์')}${th('spend', 'ค่าใช้จ่าย')}</tr></thead><tbody>${
    list.slice(0, yShow).map(a => `<tr><td style="min-width:240px">${card(a)}</td>${br ? '' : `<td data-l="สาขา">${esc([...a.br].join(', '))}</td>`}<td class="n" data-l="จำนวนทัก">${fmt(a.msgs)}</td><td class="n" data-l="งบ/ทัก">${baht(a.cpm)}</td><td class="n" data-l="จำนวนจอง"${a.buys ? ' style="color:var(--acc);font-weight:700"' : ''}>${fmt(a.buys)}</td><td class="n" data-l="งบ/จอง">${baht(a.cpb)}</td><td data-l="จองแต่ละเดือน">${spark(a)}</td><td class="n" data-l="วันที่โพสต์">${a.posted ? dYear(a.posted) : '–'}</td><td class="n" data-l="ค่าใช้จ่าย">${baht(a.spend)}</td></tr>`).join('')}</tbody>`
    : '<tbody><tr><td class="empty" style="border:0">ไม่มีคอนเทนต์ที่ยิงแอดในช่วงนี้</td></tr></tbody>';
  $('#yMoreP').hidden = list.length <= yShow;
  $('#yMore').textContent = `ดูเพิ่มอีก ${fmt(Math.min(Y_PAGE, list.length - yShow))} จาก ${fmt(list.length - yShow)} คอนเทนต์`;
}
$('#yYear').onchange = () => loadYear(true);
$('#yMonth').onchange = $('#yBranch').onchange = $('#ySame').onchange = () => { yShow = Y_PAGE; renderYear(); };
$('#yMode').onclick = e => { const b = e.target.closest('[data-ym]'); if (!b) return; yMode = b.dataset.ym; store.set('cad_ymode', yMode); yShow = Y_PAGE; renderYear(); };
$('#yMon').onclick = e => {
  const tr = e.target.closest('tr[data-m]'); if (!tr) return;
  const m = tr.dataset.m; $('#yMonth').value = $('#yMonth').value === m ? '' : m; yShow = Y_PAGE; renderYear();   // กดเดือนเดิมซ้ำ = กลับไปดูทั้งปี
  if (e.target.closest('.mbtn')) $(`#yMon tr[data-m="${m}"] .mbtn`).focus({preventScroll: true});
};
$('#yTbl').onclick = e => { const h = e.target.closest('th[data-k]'); if (!h) return; const k = h.dataset.k; ySort = ySort.k === k ? {k, dir: -ySort.dir} : {k, dir: R_DIR[k]}; renderYear(); };
$('#ySort').onchange = () => { const v = $('#ySort').value; ySort = {k: v.slice(0, -1), dir: v.endsWith('+') ? 1 : -1}; renderYear(); };
$('#yMore').onclick = () => { yShow += Y_PAGE; renderYear(); };
$('#yStart').onclick = async () => {
  const b = $('#yStart'); b.disabled = true;
  try { Y.sync = await api('yearStart'); renderYear(); toast('เริ่มดึงข้อมูลย้อนหลังแล้ว'); } catch (err) { toast('เริ่มไม่สำเร็จ: ' + err.message); }
  b.disabled = false;
};

/* ---------------- start ---------------- */
/* ---------------- แอดมินรับจอง (ไฟล์ศูนย์ข้อมูลลูกค้า) ----------------
   แปลงไฟล์ในเบราว์เซอร์ ส่งไปหลังบ้านเฉพาะชื่อ วันที่ แหล่งที่มา ระยะ แอดมิน และ Ad ID (ไม่ส่งเบอร์/อีเมล) */
// ชื่อในเฟซบุ๊ก (คำแรก) → ชื่อเล่นแอดมิน เพิ่มแอดมินใหม่ที่นี่
const ADMIN_NICK = {faii: 'ฝ้าย', boling: 'โบ', looknam: 'น้ำ', aoy: 'ออย', 'วรรษมน': 'แพรว', pichada: 'ฟิลม์'};
const nick = o => o === 'Unassigned' ? '' : ADMIN_NICK[String(o).trim().split(/\s+/)[0].toLowerCase()] || o;
const leadsIn = (m, pg) => (isR(m) ? ((BOOK[m] || {}).agg || []) : (D.leads || [])).filter(x => x.month === m && (!pg || x.page_id === pg));
const organicConv = (m, pg) => leadsB(m, pg).filter(x => x.src === 'organic').reduce((t, x) => t + num(x.conv), 0);
function renderLeads() {
  const ms = [...new Set([...monthsAll(), ...(D.leads || []).map(x => x.month)])].sort().reverse();
  fillSelect($('#lMonth'), [...ms.map(m => [m, mLong(m)]), R_OPT], $('#lMonth').value || ms[0]);
  fillSelect($('#lPage'), D.pages.map(p => [p.page_id, p.short]));
  fillSelect($('#lUpPage'), D.pages.map(p => [p.page_id, p.short]));
  const m = mOf('l'), pg = $('#lPage').value, allRows = leadsB(m, pg), rows = isBk() ? allRows.filter(r => r.owner !== 'อื่นๆ') : allRows;
  $('#lUpCard').hidden = isBk();
  loadBook(m);
  const sum = rs => { const a = {leads: 0, conv: 0, ads: 0, org: 0}; for (const r of rs) { a.leads += num(r.leads); a.conv += num(r.conv); a[r.src === 'ads' ? 'ads' : 'org'] += num(r.conv); } return a; };
  const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '-';
  const t = sum(rows), un = sum(rows.filter(r => r.owner === 'Unassigned'));
  const bk = isBk();
  $('#lKpis').innerHTML = [[bk ? 'ลูกค้าที่ฉันดูแล' : 'ลูกค้าที่ทักมา', fmt(t.leads), 1], [bk ? 'ยอดจองของฉัน' : 'จองแล้ว', fmt(t.conv), 1], ['อัตราปิดการจอง', pct(t.conv, t.leads)], ['จองจากแอด', fmt(t.ads)], ['จองออร์แกนิก (ทักมาเอง)', fmt(t.org)], ...(bk ? [] : [['ยังไม่มีแอดมินรับ', fmt(Math.max(0, un.leads - un.conv))]])]
    .map(([l, v, hot]) => `<div class="kpi${hot ? ' hot' : ''}"><span>${l}</span><div class="num">${v}</div></div>`).join('');
  // อันดับแอดมิน (รวมทุกสาขาที่เลือก ตามชื่อเล่น)
  const byN = {}; rows.filter(r => r.owner !== 'Unassigned').forEach(r => { const n = nick(r.owner); (byN[n] = byN[n] || {n, rs: [], br: new Set()}).rs.push(r); byN[n].br.add(r.page_id); });
  const top = Object.values(byN).map(x => ({...x, ...sum(x.rs)})).sort((a, b) => b.conv - a.conv || b.leads - a.leads);
  const mxc = Math.max(1, ...top.map(x => x.conv));
  $('#lTopTitle').textContent = `${bk ? 'ยอดจองของฉัน' : 'ใครได้ยอดจองเท่าไร'} · ${mLong(m)}${pg ? ' · ' + pname(pg) : ''}`;
  $('#lTop').innerHTML = top.length ? top.map((x, i) => `<div class="row"><span class="lab">${i + 1}. ${esc(x.n)}${pg ? '' : `<br><small class="mute">${esc([...x.br].map(pname).join(', '))}</small>`}</span><div class="trk"><div class="bl"><div class="b s" style="width:${x.conv / mxc * 60}%"></div><span class="num">${fmt(x.conv)}</span> จอง</div><div class="mute">จากแอด ${fmt(x.ads)} · ออร์แกนิก ${fmt(x.org)} · ดูแลลูกค้า ${fmt(x.leads)} คน (ปิดได้ ${pct(x.conv, x.leads)})</div></div></div>`).join('')
    + (un.conv ? `<p class="mute" style="font-size:13px;margin:8px 0 0">จองแล้วแต่ยังไม่ได้ระบุแอดมิน ${fmt(un.conv)} คน (ให้แอดมินกดรับลูกค้าในศูนย์ข้อมูลลูกค้า)</p>` : '')
    : '<div class="empty">ยังไม่มีข้อมูลของเดือนนี้</div>';
  // รายแอดมิน
  const byA = {}; rows.forEach(r => { const k = nick(r.owner) || r.owner; (byA[k] = byA[k] || {owner: r.owner, br: new Set(), rs: []}).rs.push(r); byA[k].br.add(r.page_id); });
  const adm = Object.values(byA).map(x => ({...x, ...sum(x.rs)})).sort((a, b) => b.conv - a.conv || b.leads - a.leads);
  const who = o => o === 'Unassigned' ? '<span class="mute">ยังไม่มีคนรับ</span>' : nick(o) !== o ? `${esc(nick(o))} <small class="mute">${esc(o)}</small>` : esc(o);
  $('#lAdmTitle').textContent = (bk ? 'ยอดจองของฉันรายสาขา' : 'ยอดจองรายแอดมิน') + (pg ? ' · ' + pname(pg) : ' (ทุกสาขา)');
  $('#lAdmTbl').innerHTML = adm.length ? `<thead><tr><th>แอดมิน</th>${pg ? '' : '<th>สาขาที่ดูแล</th>'}<th class="n">ลูกค้าที่ดูแล</th><th class="n">จองแล้ว</th><th class="n">อัตราปิด</th><th class="n">จากแอด</th><th class="n">ออร์แกนิก</th></tr></thead><tbody>${
    adm.map(r => `<tr><td>${who(r.owner)}</td>${pg ? '' : `<td>${esc([...r.br].map(pname).join(', '))}</td>`}<td class="n">${fmt(r.leads)}</td><td class="n"${r.conv ? ' style="color:var(--acc);font-weight:700"' : ''}>${fmt(r.conv)}</td><td class="n">${pct(r.conv, r.leads)}</td><td class="n">${fmt(r.ads)}</td><td class="n">${fmt(r.org)}</td></tr>`).join('')}</tbody>`
    : `<tbody><tr><td class="empty">${bk ? 'ยังไม่มีลูกค้าที่คุณดูแลในเดือนนี้' : 'ยังไม่มีข้อมูลของเดือนนี้ อัปโหลดไฟล์ศูนย์ข้อมูลลูกค้าด้านล่าง'}</td></tr></tbody>`;
  // รายสาขา เทียบกับยอดจองจากคำสั่งซื้อ
  const pages = pg ? D.pages.filter(p => p.page_id === pg) : D.pages;
  const br = pages.map(p => { const rs = leadsB(m, p.page_id); return {p, ...sum(rs), un: sum(rs.filter(r => r.owner === 'Unassigned')), ord: isR(m) ? num(((BOOK[m] || {}).meta || {})[p.page_id]) : agg(statsIn(m, p.page_id)).bookings, inf: (D.leadsInfo || {})[p.page_id]}; })
    .sort((a, b) => b.conv - a.conv || b.ord - a.ord);
  $('#lBrTbl').innerHTML = `<thead><tr><th>สาขา</th><th class="n">ลูกค้าที่ทักมา</th><th class="n">จองแล้ว</th><th class="n">จากแอด</th><th class="n">ออร์แกนิก</th>${bk ? '' : '<th class="n">ยังไม่มีคนรับ</th><th class="n">ยอดจองจากคำสั่งซื้อ</th>'}<th>ข้อมูลถึงวันที่</th></tr></thead><tbody>${
    br.map(r => `<tr><td>${esc(r.p.short)}</td><td class="n">${r.inf ? fmt(r.leads) : '-'}</td><td class="n">${r.inf ? fmt(r.conv) : '-'}</td><td class="n">${r.inf ? fmt(r.ads) : '-'}</td><td class="n">${r.inf ? fmt(r.org) : '-'}</td>${bk ? '' : `<td class="n">${r.inf ? fmt(Math.max(0, r.un.leads - r.un.conv)) : '-'}</td><td class="n">${fmt(r.ord)}</td>`}<td>${r.inf ? esc(r.inf.last.slice(0, 10)) : '<span class="mute">ยังไม่เคยอัปโหลด</span>'}</td></tr>`).join('')}</tbody>`;
}
/* ---------- ยอดจองรายคน: คำสั่งซื้อ × ศูนย์ข้อมูลลูกค้า ---------- */
let caseSeq = 0, caseQ = '', caseDay = '';
function renderOrders() {
  const ms = [...new Set([thisMonth(), ...(D.leads || []).map(r => r.month)])].filter(Boolean).sort().reverse();
  fillSelect($('#oMonth'), [...ms.map(m => [m, mLong(m)]), R_OPT], $('#oMonth').value || ms[0]);
  fillSelect($('#oBranch'), [...D.pages.map(p => [p.page_id, p.short])], $('#oBranch').value);
  fillSelect($('#oPage'), [...D.pages.map(p => [p.page_id, p.short])], $('#oPage').value);
  loadCases();
}
$('#oMonth').onchange = $('#oBranch').onchange = () => { caseDay = ''; loadCases(); };
// นับเป็นยอดจอง: คำสั่งซื้อ "ชำระเงินแล้ว" หรือ "จัดส่งแล้ว" และแชตลูกค้าอยู่ระยะ "สร้างคอนเวอร์ชั่นแล้ว" นับคนตามยอดคำสั่งซื้อ (฿2 = 2 คน)
const PAID = st => /ชำระเงินแล้ว|จัดส่งแล้ว|ส่งแล้ว|paid|shipped|delivered|completed/i.test(st);
const ordUrl = o => `https://business.facebook.com/latest/orders/orders_list?asset_id=${encodeURIComponent(o.page_id)}&order_id=${encodeURIComponent(o.id)}`;
const inboxUrl = pid => `https://business.facebook.com/latest/inbox/all?asset_id=${encodeURIComponent(pid)}`;
const BOOKED = o => PAID(o.status) && o.owner && o.conv;
const BOOK = {};   // เดือน → ผลจับคู่ทุกสาขา (ใช้ปรับยอด "จองแล้ว" ในเมนูแอดมินรับจอง)
let bookSeq = {};
function loadBook(m) {
  if (!m || BOOK[m] || bookSeq[m]) return;
  bookSeq[m] = 1;
  capi('leadCases', caseArg(m, '')).then(r => { BOOK[m] = r; notifyClaims(r); renderLeads(); renderDash(); }).catch(() => {}).finally(() => { bookSeq[m] = 0; });
}
/* แถวสรุปลูกค้า (เดือน, สาขา, แอดมิน, แหล่ง) โดย "จองแล้ว" ของสาขาที่มีคำสั่งซื้อ = จำนวนคนจากคำสั่งซื้อที่นับเป็นยอดจอง */
function leadsB(m, pg) {
  const rows = leadsIn(m, pg), b = BOOK[m];
  if (!b) return rows;
  const has = new Set(b.orders.map(o => o.page_id)), k = (p, o, sr) => p + '|' + o + '|' + sr, bk = {};
  b.orders.filter(BOOKED).forEach(o => { const x = k(o.page_id, o.owner, o.src); bk[x] = (bk[x] || 0) + num(o.amount); });
  (b.others || []).forEach(o => { has.add(o.page_id); const x = k(o.page_id, 'อื่นๆ', o.src); bk[x] = (bk[x] || 0) + num(o.ppl); });
  const out = rows.map(r => has.has(r.page_id) ? {...r, conv: bk[k(r.page_id, r.owner, r.src)] || 0} : r), seen = new Set(rows.map(r => k(r.page_id, r.owner, r.src)));
  for (const [x, v] of Object.entries(bk)) { const [p, o, sr] = x.split('|'); if (!seen.has(x) && (!pg || p === pg)) out.push({month: m, page_id: p, owner: o, src: sr, leads: 0, conv: v}); }
  return out;
}
async function loadCases() {
  const m = mOf('o'), pg = $('#oBranch').value, my = ++caseSeq;
  if (!m) return;
  try { const r = await capi('leadCases', caseArg(m, pg)); if (my === caseSeq) renderCases(r, m, pg); }
  catch (e) { if (my === caseSeq) $('#oBox').innerHTML = `<p class="err">โหลดไม่ได้: ${esc(e.message)}</p>`; }
}
function renderCases(r, m, pg) {
  $('#oTitle').textContent = `ยอดจองรายคน (จากคำสั่งซื้อ) · ${mLong(m)}${pg ? ' · ' + pname(pg) : ''}`;
  const pages = pg ? [pg] : D.pages.map(p => p.page_id);
  const noOrd = pages.filter(p => !(r.info || {})[p]), noName = pages.filter(p => !(r.named || []).includes(p));
  let h = '';
  if (!r.orders.length && !r.noOrder.length) {
    h = '<div class="empty">ยังไม่มีคำสั่งซื้อของเดือนนี้ วางรายการคำสั่งซื้อด้านล่าง</div>';
  } else {
    const paid = r.orders.filter(o => PAID(o.status)), unpaid = r.orders.filter(o => !PAID(o.status));
    const ppl = xs => xs.reduce((t, o) => t + num(o.amount), 0);
    const matched = paid.filter(BOOKED), lost = paid.filter(o => !o.owner), wait = paid.filter(o => o.owner && !o.conv);
    h += `<div class="kpis" style="margin-bottom:12px">${[['จองแล้ว (คน)', fmt(ppl(matched)), 1], ['คำสั่งซื้อที่นับเป็นยอดจอง', fmt(matched.length)], ['จากแอด (คน)', fmt(ppl(matched.filter(o => o.src === 'ads')))], ['ทักมาเอง (คน)', fmt(ppl(matched.filter(o => o.src === 'organic')))], ['Meta นับจองจากแอด (เทียบ)', fmt(Object.values(r.meta || {}).reduce((t, v) => t + num(v), 0))], ['แชตยังไม่เปลี่ยนระยะ', fmt(wait.length)], ['ยังไม่ชำระ/จัดส่ง', fmt(unpaid.length)], ['หาแชตไม่เจอ', fmt(lost.length)]]
      .map(([l, v, hot]) => `<div class="kpi${hot ? ' hot' : ''}"><span>${l}</span><div class="num">${v}</div></div>`).join('')}</div>`;
    // รายแอดมิน (นับคนจากคำสั่งซื้อที่ชำระแล้ว)
    const by = {};
    matched.forEach(o => { const n = nick(o.owner) || 'ยังไม่มีคนรับ'; const a = by[n] || (by[n] = {n, ppl: 0, ord: 0, ads: 0, org: 0}); a.ppl += num(o.amount); a.ord++; a[o.src === 'ads' ? 'ads' : 'org'] += num(o.amount); });
    const adm = Object.values(by).sort((a, b) => b.ppl - a.ppl);
    if (adm.length) h += `<h3 style="margin:4px 0 8px;font-size:15px">จำนวนคนที่จองต่อแอดมิน</h3><div class="scroll"><table class="stack"><thead><tr><th>แอดมิน</th><th class="n">จองกี่คน</th><th class="n">คำสั่งซื้อ</th><th class="n">จากแอด</th><th class="n">ทักมาเอง</th></tr></thead><tbody>${
      adm.map(a => `<tr><td>${esc(a.n)}</td><td class="n" style="color:var(--acc);font-weight:700">${fmt(a.ppl)}</td><td class="n">${fmt(a.ord)}</td><td class="n">${fmt(a.ads)}</td><td class="n">${fmt(a.org)}</td></tr>`).join('')}</tbody></table></div>`;
    // รายวัน: สรุปทีละวัน กดวันเพื่อดูรายชื่อ
    const days = {};
    r.orders.forEach(o => { const d = o.at.slice(0, 10), x = days[d] || (days[d] = {d, ord: 0, ppl: 0, ads: 0, org: 0, lost: 0, wait: 0, unpaid: 0});
      x.ord++; if (!PAID(o.status)) x.unpaid++; else if (!o.owner) x.lost++; else if (!o.conv) x.wait++;
      else { x.ppl += num(o.amount); x[o.src === 'ads' ? 'ads' : 'org'] += num(o.amount); } });
    const dl = Object.values(days).sort((a, b) => b.d.localeCompare(a.d));
    if (!days[caseDay]) caseDay = dl.length ? dl[0].d : '';
    const q = caseQ.trim().toLowerCase(), isAdm = D.me.team === 'admin';
    const owners = isAdm ? [...new Set([...r.orders.map(o => o.owner), ...(D.leads || []).map(x => x.owner)].filter(w => w && w !== 'อื่นๆ' && w !== 'Unassigned'))].sort() : [];
    const list = r.orders.filter(o => q ? (o.name.toLowerCase().includes(q) || (nick(o.owner) || '').toLowerCase().includes(q)) : o.at.slice(0, 10) === caseDay).sort((a, b) => b.at.localeCompare(a.at));
    h += `<h3 style="margin:16px 0 8px;font-size:15px">รายวัน <small class="mute" style="font-weight:400">กดที่วันเพื่อดูรายชื่อลูกค้า</small></h3>
      <div class="scroll" style="max-height:280px;overflow:auto"><table class="stack days"><thead><tr><th>วันที่</th><th class="n">คำสั่งซื้อ</th><th class="n">จองแล้ว (คน)</th><th class="n">จากแอด</th><th class="n">ทักมาเอง</th><th class="n">แชตยังไม่เปลี่ยนระยะ</th><th class="n">ยังไม่ชำระ/จัดส่ง</th><th class="n">หาแชตไม่เจอ</th></tr></thead><tbody>${
      dl.map(x => `<tr data-day="${x.d}" tabindex="0"${!q && x.d === caseDay ? ' class="sel" aria-selected="true"' : ''}><td>${esc(dLabel(x.d))}</td><td class="n">${fmt(x.ord)}</td><td class="n" style="color:var(--acc);font-weight:700">${fmt(x.ppl)}</td><td class="n">${fmt(x.ads)}</td><td class="n">${fmt(x.org)}</td><td class="n">${x.wait ? `<span class="bad">${fmt(x.wait)}</span>` : '-'}</td><td class="n">${x.unpaid ? fmt(x.unpaid) : '-'}</td><td class="n">${x.lost ? `<span class="bad">${fmt(x.lost)}</span>` : '-'}</td></tr>`).join('')}</tbody></table></div>
      <div class="bar" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:16px 0 8px"><h3 style="margin:0;font-size:15px;flex:1 1 auto">${q ? `ผลค้นหา "${esc(caseQ.trim())}" ทั้งเดือน` : `ลูกค้าวันที่ ${esc(dLabel(caseDay))}`} <small class="mute" style="font-weight:400">${fmt(list.length)} รายการ</small></h3>
      <input id="oQ" type="search" placeholder="ค้นหาชื่อลูกค้าหรือแอดมิน (ทั้งเดือน)" value="${esc(caseQ)}" style="max-width:300px"></div>
      <div class="scroll"><table class="stack"><thead><tr><th>ลูกค้า</th>${pg ? '' : '<th>สาขา</th>'}<th>เวลา</th><th class="n">คน</th><th>สถานะ</th><th>แอดมิน</th><th>มาจาก</th></tr></thead><tbody>${
      list.map(o => `<tr${BOOKED(o) ? '' : ' class="mute"'}><td><a href="${ordUrl(o)}" target="_blank" rel="noopener" title="เปิดคำสั่งซื้อใน Business Suite">${esc(o.name)}</a><br><small class="mute">#${esc(o.id)}</small></td>${pg ? '' : `<td>${esc(pname(o.page_id))}</td>`}<td>${esc(q ? dLabel(o.at.slice(0, 10)) + ' ' + o.at.slice(11) : o.at.slice(11))}</td><td class="n">${fmt(o.amount)}</td><td>${esc(o.status)}${PAID(o.status) && o.owner && !o.conv ? '<br><small class="bad">แชตยังไม่เปลี่ยนระยะ ยังไม่นับ</small>' : ''}</td><td>${o.owner ? esc(nick(o.owner) || 'ยังไม่มีคนรับ') : '<span class="bad">หาแชตไม่เจอ</span>'}${o.locked ? ` <span title="ล็อกแอดมินไว้แล้ว${o.lk_by && o.lk_by !== 'ระบบ' ? ' (แก้โดย ' + esc(o.lk_by) + ')' : ''} เปลี่ยนในแชตทีหลังยอดไม่ย้าย" aria-label="ล็อกแล้ว">🔒</span>` : ''}${isAdm ? `<br><select class="sm oown" data-oid="${esc(o.id)}" aria-label="แก้แอดมินของ ${esc(o.name)}"><option value="">แก้แอดมิน…</option>${owners.map(w => `<option value="${esc(w)}">${esc(nick(w) || w)}</option>`).join('')}${o.locked ? '<option value="__auto">ปลดล็อก (ใช้ข้อมูลจากแชต)</option>' : ''}</select>` : ''}</td><td title="${esc(o.src_how || '')}">${o.src === 'ads' ? 'แอด' : o.src === 'organic' ? 'ทักมาเอง' : '-'}${o.src_how && /ประมาณ/.test(o.src_how) ? '<br><small class="mute">ประมาณ</small>' : ''}</td></tr>`).join('') || '<tr><td class="empty">ไม่พบ</td></tr>'}</tbody></table></div>`;
    const nFix = wait.length + lost.length + r.noOrder.length;
    if (nFix) h += `<p class="fixlink"><a href="#fix">มี ${fmt(nFix)} รายการที่ต้องแก้ไข (ยังไม่นับเป็นยอดจอง ${fmt(ppl(wait) + ppl(lost))} คน) ดูในเมนู "ต้องแก้ไข" ›</a></p>`;
  }
  const warn = [];
  if (noOrd.length && noOrd.length < pages.length) warn.push(`ยังไม่เคยวางคำสั่งซื้อ: ${noOrd.map(pname).join(', ')}`);
  if (noName.length) warn.push(`ต้องอัปโหลดไฟล์ศูนย์ข้อมูลลูกค้าใหม่อีกครั้ง (ระบบเพิ่งเริ่มเก็บชื่อ) เพื่อจับคู่ได้: ${noName.map(pname).join(', ')}`);
  if (warn.length) h += `<p class="mute" style="font-size:13px;margin:10px 0 0">${warn.map(esc).join('<br>')}</p>`;
  $('#oBox').innerHTML = h;
  $('#oBox').querySelectorAll('tr[data-day]').forEach(tr => { tr.onclick = tr.onkeydown = e => { if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault?.(); caseDay = tr.dataset.day; caseQ = ''; renderCases(r, m, pg); }; });
  $('#oBox').querySelectorAll('select.oown').forEach(sel => { sel.onchange = async () => {
    if (!sel.value) return; const owner = sel.value === '__auto' ? '' : sel.value; sel.disabled = true;
    try { await api('setOrderOwner', {order_id: sel.dataset.oid, owner}); for (const k in BOOK) delete BOOK[k]; memo.clear(); toast(owner ? 'ล็อกแอดมินเป็น ' + (nick(owner) || owner) + ' แล้ว' : 'ปลดล็อกแล้ว'); loadCases(); }
    catch (e) { toast('แก้ไม่สำเร็จ: ' + e.message); sel.disabled = false; sel.value = ''; }
  }; });
  const qi = $('#oQ'); if (qi) qi.oninput = () => { caseQ = qi.value; const pos = qi.selectionStart; renderCases(r, m, pg); const n = $('#oQ'); n.focus(); n.setSelectionRange(pos, pos); };
}
/* ---------- เมนู "ต้องแก้ไข": รายการที่ยังไม่นับเป็นยอดจอง พร้อมปุ่มเปิดใน Business Suite ---------- */
let fixSeq = 0, fixData = null;
function renderFixMenu() {
  const ms = [...new Set([thisMonth(), ...(D.leads || []).map(r => r.month)])].filter(Boolean).sort().reverse();
  fillSelect($('#fxMonth'), [...ms.map(m => [m, mLong(m)]), R_OPT], $('#fxMonth').value || ms[0]);
  fillSelect($('#fxBranch'), D.pages.map(p => [p.page_id, p.short]), $('#fxBranch').value);
  loadFix();
}
async function loadFix() {
  const m = mOf('fx'), pg = $('#fxBranch').value, my = ++fixSeq;
  if (!m) return;
  try { const r = await capi('leadCases', caseArg(m, pg)); if (my === fixSeq) { fixData = {r, m, pg}; notifyClaims(r); renderFix(); } }
  catch (e) { if (my === fixSeq) $('#fxBox').innerHTML = `<p class="err">โหลดไม่ได้: ${esc(e.message)}</p>`; }
}
// แจ้งแอดมินที่ส่งหลักฐาน เมื่อผู้อนุมัติตัดสินแล้ว (แจ้งครั้งเดียวต่อการตัดสิน จำไว้ในเครื่อง)
function notifyClaims(r) {
  if (!isBk() || !r || !r.claims) return;
  const me = D.me && D.me.name, seen = new Set(JSON.parse(localStorage.getItem('cad_claim_seen') || '[]'));
  const fresh = r.claims.filter(c => c.by === me && c.status !== 'pending' && c.decided_at && !seen.has(c.claim_id + '|' + c.decided_at));
  if (!fresh.length) return;
  const ok = fresh.filter(c => c.status === 'approved').map(c => c.name || '#' + c.order_id), no = fresh.filter(c => c.status === 'rejected').map(c => c.name || '#' + c.order_id);
  const box = $('#claimNote') || Object.assign(document.createElement('div'), {id: 'claimNote', className: 'claimnote'});
  const li = xs => '<ul>' + xs.map(n => `<li>${esc(n)}</li>`).join('') + '</ul>';
  box.innerHTML = (ok.length ? `<h4 class="ok">✅ หลักฐานอนุมัติแล้ว ${fmt(ok.length)} รายการ</h4><small>นับเป็นยอดจองของคุณแล้ว</small>${li(ok)}` : '')
    + (no.length ? `<h4 class="no">❌ หลักฐานไม่อนุมัติ ${fmt(no.length)} รายการ</h4><small>ส่งหลักฐานใหม่ได้ในเมนู "ต้องแก้ไข"</small>${li(no)}` : '') + '<button class="sm">รับทราบ</button>';
  box.querySelector('button').onclick = () => { fresh.forEach(c => seen.add(c.claim_id + '|' + c.decided_at)); localStorage.setItem('cad_claim_seen', JSON.stringify([...seen].slice(-300))); box.remove(); };
  if (!box.isConnected) document.querySelector('main').prepend(box);
}
function renderFix() {
  if (!fixData) return;
  const {r, m, pg} = fixData, bk = isBk(), adm = bk ? '' : $('#fxAdmin').value;
  $('#fxAdminL').hidden = bk;
  const paid = r.orders.filter(o => PAID(o.status)), ppl = xs => xs.reduce((t, o) => t + num(o.amount), 0);
  const okA = o => !adm || (nick(o) || 'ยังไม่มีคนรับ') === adm;
  const okC = x => !(x.claim && x.claim.status === 'approved');  // อนุมัติแล้ว = นับยอดแล้ว เอาออกจากแถบ ยกเลิกอนุมัติแล้วกลับมาเอง
  const waitAll = paid.filter(o => o.owner && !o.conv && okC(o)), lost = paid.filter(o => !o.owner && okC(o)), noOrdAll = r.noOrder.filter(okC);
  fillSelect($('#fxAdmin'), [...new Set([...waitAll, ...noOrdAll].map(o => nick(o.owner) || 'ยังไม่มีคนรับ'))].sort().map(n => [n, n]), adm);
  // หาแชตไม่เจอ: แอดมินรับจองเห็นรายชื่อทุกคน (ดูอย่างเดียว) และส่งหลักฐานได้
  const lostL = bk ? (r.lostList || []).filter(okC) : [], freeV = adm ? [] : lostL.filter(o => o.free).map(o => ({...o, owner: 'Unassigned'}));
  const wait = [...waitAll.filter(o => okA(o.owner)), ...freeV], noOrd = noOrdAll.filter(l => okA(l.owner)), lostV = adm ? [] : bk ? lostL.filter(o => !o.free) : lost;
  const appr = !!(D.me && D.me.approver), claims = r.claims || [];
  $('#fxTitle').textContent = `${bk ? 'ต้องแก้ไข (ของฉัน)' : 'ต้องแก้ไข'} · ${mLong(m)}${pg ? ' · ' + pname(pg) : ''}${adm ? ' · ' + adm : ''}`;
  const dd = x => dLabel(x.slice(0, 10)), who = o => esc(nick(o) || 'ยังไม่มีคนรับ'), br = id => pg ? '' : ' · ' + esc(pname(id));
  const grp = (tone, title, how, items) => `<details class="fix ${tone}" open><summary><b>${title}</b><span class="cnt">${fmt(items.length)}</span></summary><p class="how">${how}</p><ul>${items.join('')}</ul></details>`;
  const item = (name, meta, btns) => `<li><div><b>${esc(name)}</b><small>${meta}</small></div><div class="btns">${btns}</div></li>`;
  const ordBtn = (o, label) => /^L/.test(o.id) ? '' : `<a class="btn sm pri" href="${ordUrl(o)}" target="_blank" rel="noopener">${label}</a>`;
  // หลักฐาน: ป้ายสถานะ + ปุ่ม "ส่งหลักฐาน" (แอดมินรับจอง ทุกแถบสี) lead = แชตที่ยังไม่มีคำสั่งซื้อ
  const kTag = c => !c ? '' : c.status === 'pending' ? ` <span class="tag">รออนุมัติ · ${esc(nick(c.owner) || c.owner)}</span>` : c.status === 'rejected' ? ` <span class="tag bad">ไม่อนุมัติ · ${esc(nick(c.owner) || c.owner)}</span>` : '';
  const kBtn = (c, id, name, lead) => bk && (!c || c.status === 'rejected') ? `<button class="sm pri" data-claim="${esc(id)}" data-cname="${esc(name)}"${lead ? ' data-lead="1"' : ''}>ส่งหลักฐาน</button>` : '';
  let h = '';
  if (wait.length) h += grp('warn', `ชำระแล้ว แต่แชตยังไม่เปลี่ยนระยะ (ยังไม่นับ ${fmt(ppl(wait))} คน)`,
    'กด "เปิดแชต" แล้วกด "ส่งข้อความ" ในหน้าคำสั่งซื้อ จากนั้นเปลี่ยนระยะของแชตเป็น "สร้างคอนเวอร์ชั่นแล้ว"' + (bk ? ' ถ้าเปลี่ยนระยะไม่ได้ (เช่นแชตจาก IG) กด "ส่งหลักฐาน" แนบรูปแชตที่ลูกค้าจองแทน' : ''),
    wait.map(o => item(o.name, `${who(o.owner)} · ${esc(dd(o.at))} · ${fmt(o.amount)} คน${br(o.page_id)}${kTag(o.claim)}`, ordBtn(o, 'เปิดแชต') + kBtn(o.claim, o.id, o.name))));
  if (lostV.length) h += grp('bad', `ชำระแล้ว แต่หาแชตในศูนย์ข้อมูลไม่เจอ (ยังไม่นับ ${fmt(ppl(lostV))} คน)`,
    (bk ? 'รายชื่อของทุกคน ดูได้อย่างเดียว ถ้าเป็นลูกค้าของคุณ (เช่นทักมาทาง IG หรือ LINE) กด "ส่งหลักฐาน" แนบรูปแชตที่ลูกค้าจอง ผู้อนุมัติตรวจแล้วจะนับเป็นยอดของคุณ'
      : 'ชื่อในคำสั่งซื้อไม่ตรงกับชื่อแชต หรือยังไม่ได้อัปโหลดไฟล์ศูนย์ข้อมูลลูกค้าล่าสุด กด "เปิดคำสั่งซื้อ" แล้วกด "ส่งข้อความ" เพื่อดูแชตของลูกค้าคนนี้ ถ้าแอดมินส่งหลักฐานมา จะขึ้นในหัวข้อ "หลักฐานการจอง"'),
    lostV.map(o => item(o.name, `${esc(dd(o.at))} · ${fmt(o.amount)} คน · #${esc(o.id)}${br(o.page_id)}${kTag(o.claim)}`, (bk ? '' : ordBtn(o, 'เปิดคำสั่งซื้อ')) + kBtn(o.claim, o.id, o.name))));
  // หลักฐานการจอง: ผู้อนุมัติเห็นทุกคน กดอนุมัติ/ไม่อนุมัติ/ยกเลิกได้ แอดมินคนอื่นเห็นเฉพาะที่ตัวเองส่ง
  const ST = {pending: 'รออนุมัติ', approved: 'อนุมัติแล้ว', rejected: 'ไม่อนุมัติ'}, srcTh = {ads: 'มาจากแอด', organic: 'ทักมาเอง'};
  const cl = claims.filter(c => !pg || c.page_id === pg).sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1) || b.created_at.localeCompare(a.created_at));
  let kItem;
  const clDone = appr ? cl.filter(c => c.status !== 'pending') : [];
  if (appr) cl.splice(0, cl.length, ...cl.filter(c => c.status === 'pending'));
  if (cl.length || clDone.length) h += (g => cl.length ? g : '')(grp('info', appr ? `หลักฐานการจอง (รออนุมัติ ${fmt(cl.filter(c => c.status === 'pending').length)})` : 'หลักฐานที่ฉันส่ง',
    appr ? 'กด "ดูรูป" ตรวจว่าลูกค้าจองจริง แล้วกด "อนุมัติ" ระบบจะนับเป็นยอดของแอดมินที่ส่ง ถ้ากดผิด กด "ยกเลิก" ได้ รายการจะกลับไปรออนุมัติ' : 'ผู้อนุมัติจะตรวจรูปแล้วกดอนุมัติ อนุมัติแล้วยอดจะเข้าเป็นของคุณ',
    cl.map(kItem = c => item(c.name || ('#' + c.order_id), (c.kind === 'lead' ? 'แชตไม่มีคำสั่งซื้อ · ' : '') + `ส่งโดย ${esc(c.by)} · ${esc(ST[c.status] || c.status)}${c.decided_by ? ' โดย ' + esc(c.decided_by) : ''}${c.amount ? ' · ' + fmt(c.amount) + ' คน' : ''}${srcTh[c.src] ? ' · ' + srcTh[c.src] : ''}${c.note ? ' · ' + esc(c.note) : ''} · #${esc(c.order_id)}${br(c.page_id)}`,
      `<button class="sm" data-kimg="${esc(c.claim_id)}">ดูรูป</button>` + (!appr ? '' : c.status === 'pending'
        ? `<button class="sm pri" data-kact="approve" data-kid="${esc(c.claim_id)}">อนุมัติ</button><button class="sm" data-kact="reject" data-kid="${esc(c.claim_id)}">ไม่อนุมัติ</button>`
        : `<button class="sm" data-kact="undo" data-kid="${esc(c.claim_id)}">ยกเลิก${c.status === 'approved' ? 'การอนุมัติ' : ''}</button>`)) + `<div class="kimgs" id="ki-${esc(c.claim_id)}" hidden></div>`)));
  if (clDone.length && kItem) h += grp('info', 'หลักฐานที่ตัดสินแล้ว', 'อนุมัติแล้วนับเป็นยอดของแอดมินที่ส่ง และเอาออกจากแถบด้านบนแล้ว ถ้ากด "ยกเลิกการอนุมัติ" รายการจะกลับไปอยู่แถบเดิมและรออนุมัติใหม่', clDone.map(kItem)).replace(' open>', '>');
  if (noOrd.length) h += grp('info', 'แชตเปลี่ยนระยะแล้ว แต่ยังไม่มีคำสั่งซื้อ',
    (bk ? 'อาจลืมสร้างคำสั่งซื้อ หรือระบบยังไม่ได้รับรายการคำสั่งซื้อล่าสุด' : 'แอดมินอาจลืมสร้างคำสั่งซื้อ หรือยังไม่ได้วางคำสั่งซื้อของช่วงนี้ในเมนู "คำสั่งซื้อ"') + ' กด "เปิดกล่องข้อความ" แล้วค้นหาชื่อลูกค้า (กด "คัดลอกชื่อ" ไว้วางในช่องค้นหา)' + (bk ? ' ถ้าสร้างคำสั่งซื้อไม่ได้ (เช่นแชตจาก IG) กด "ส่งหลักฐาน" แนบรูปแชตที่ลูกค้าจองและใส่จำนวนคน' : ''),
    noOrd.map(l => item(l.name, `${who(l.owner)} · ทักมา ${esc(dd(l.at))}${br(l.page_id)}${kTag(l.claim)}`,
      `<button class="sm cp" data-cp="${esc(l.name)}">คัดลอกชื่อ</button><a class="btn sm" href="${inboxUrl(l.page_id)}" target="_blank" rel="noopener">เปิดกล่องข้อความ</a>` + (l.key ? kBtn(l.claim, l.key, l.name, true) : ''))));
  $('#fxBox').innerHTML = h || `<div class="empty">${r.orders.length || r.noOrder.length || bk ? 'ไม่มีรายการที่ต้องแก้ไข 🎉' : 'ยังไม่มีคำสั่งซื้อของเดือนนี้ วางรายการในเมนู "คำสั่งซื้อ" ก่อน'}</div>`;
  $('#fxBox').querySelectorAll('[data-claim]').forEach(b => b.onclick = () => openClaim(b.dataset.claim, b.dataset.cname, !!b.dataset.lead));
  $('#fxBox').querySelectorAll('[data-kimg]').forEach(b => b.onclick = async () => {
    const box = $('#ki-' + b.dataset.kimg); if (!box) return;
    if (!box.hidden) { box.hidden = true; return; }
    box.hidden = false; box.textContent = 'กำลังโหลดรูป…';
    try { const imgs = await api('claimImage', {claim_id: b.dataset.kimg}); box.innerHTML = imgs.map(u => `<img src="${u}" alt="หลักฐาน">`).join('') || 'ไม่มีรูป'; }
    catch (e) { box.textContent = 'โหลดรูปไม่ได้: ' + e.message; }
  });
  $('#fxBox').querySelectorAll('[data-kact]').forEach(b => b.onclick = async () => {
    const act = b.dataset.kact; b.disabled = true;
    try { await api('decideClaim', {claim_id: b.dataset.kid, action: act}); toast(act === 'approve' ? 'อนุมัติแล้ว นับเป็นยอดของแอดมินที่ส่ง' : act === 'reject' ? 'ไม่อนุมัติแล้ว' : 'ยกเลิกแล้ว กลับไปรออนุมัติ'); for (const k in BOOK) delete BOOK[k]; memo.clear(); loadFix(); }
    catch (e) { toast('ทำไม่สำเร็จ: ' + e.message); b.disabled = false; }
  });
  $('#fxBox').querySelectorAll('button.cp').forEach(b => b.onclick = async () => { try { await navigator.clipboard.writeText(b.dataset.cp); b.textContent = 'คัดลอกแล้ว'; } catch { b.textContent = b.dataset.cp; } setTimeout(() => b.textContent = 'คัดลอกชื่อ', 1800); });
}
$('#fxMonth').onchange = $('#fxBranch').onchange = () => { $('#fxAdmin').value = ''; loadFix(); };
/* ส่งหลักฐานการจอง: ย่อรูปเป็น JPEG ไม่เกิน 1280px ในเครื่อง แล้วส่งเข้า Drive ของระบบ (ไม่เปิดให้คนนอกดู) */
let kOrder = '', kLead = false;
function openClaim(id, name, lead) {
  kOrder = id; kLead = lead; $('#kSub').textContent = lead ? `${name} · แชตที่ยังไม่มีคำสั่งซื้อ` : `${name} · คำสั่งซื้อ #${id}`;
  $('#kAmtL').hidden = !lead; $('#kAmt').value = '1';
  $('#kFiles').value = ''; $('#kNote').value = ''; $('#kSrc').value = ''; $('#kMsg').textContent = ''; $('#kGo').disabled = false; $('#kDlg').showModal();
}
function shrinkImg(f) {
  return new Promise((ok, bad) => { const u = URL.createObjectURL(f), im = new Image();
    im.onload = () => { const k = Math.min(1, 1280 / Math.max(im.width, im.height)), c = document.createElement('canvas');
      c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', 0.82)); };
    im.onerror = () => { URL.revokeObjectURL(u); bad(new Error('เปิดรูป ' + f.name + ' ไม่ได้')); }; im.src = u; });
}
$('#kClose').onclick = () => $('#kDlg').close();
$('#kGo').onclick = async e => {
  e.preventDefault();
  const fs = [...$('#kFiles').files].filter(f => /^image\//.test(f.type)).slice(0, 5);
  if (!fs.length) { $('#kMsg').textContent = 'แนบรูปแชตที่ลูกค้าจองอย่างน้อย 1 รูป'; return; }
  $('#kGo').disabled = true; $('#kMsg').textContent = 'กำลังส่ง…';
  try {
    const images = []; for (const f of fs) images.push(await shrinkImg(f));
    await api('claimOrder', Object.assign(kLead ? {lead_key: kOrder, amount: +$('#kAmt').value} : {order_id: kOrder}, {src: $('#kSrc').value, note: $('#kNote').value.trim(), images}));
    $('#kDlg').close(); toast('ส่งหลักฐานแล้ว รอผู้อนุมัติตรวจ'); for (const k in BOOK) delete BOOK[k]; memo.clear(); loadFix();
  } catch (err) { $('#kMsg').textContent = 'ส่งไม่สำเร็จ: ' + err.message; $('#kGo').disabled = false; }
};
$('#fxAdmin').onchange = renderFix;
/* แปลงข้อความที่คัดลอกจากหน้าคำสั่งซื้อ: ชื่อ / #เลข / วันที่ / สถานะ / ฿จำนวน */
const TH_MON = {'ม.ค.': 1, 'ก.พ.': 2, 'มี.ค.': 3, 'เม.ย.': 4, 'พ.ค.': 5, 'มิ.ย.': 6, 'ก.ค.': 7, 'ส.ค.': 8, 'ก.ย.': 9, 'ต.ค.': 10, 'พ.ย.': 11, 'ธ.ค.': 12};
const EN_MON = {jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12};
function orderDate(t) {
  let m = t.match(/^(\d{1,2})\s+([ก-๙.]+)\s+(\d{4})\s+(\d{1,2}):(\d{2})/), mo, y, d;
  if (m && TH_MON[m[2]]) { d = +m[1]; mo = TH_MON[m[2]]; y = +m[3]; }
  else if ((m = t.match(/^([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4}),?\s+(\d{1,2}):(\d{2})\s*([AP]M)?/i)) && EN_MON[m[1].toLowerCase()]) {
    mo = EN_MON[m[1].toLowerCase()]; d = +m[2]; y = +m[3]; let hh = +m[4]; if (m[6]) { hh %= 12; if (/p/i.test(m[6])) hh += 12; } m = [0, 0, 0, 0, hh, m[5]];
  } else if ((m = t.match(/^(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?\s+(\d{4}),?\s+(\d{1,2}):(\d{2})\s*([AP]M)?/i)) && EN_MON[m[2].toLowerCase()]) {
    // รูปแบบใหม่ของ Facebook: "24 Dec 2026 10:00"
    d = +m[1]; mo = EN_MON[m[2].toLowerCase()]; y = +m[3]; let hh = +m[4]; if (m[6]) { hh %= 12; if (/p/i.test(m[6])) hh += 12; } m = [0, 0, 0, 0, hh, m[5]];
  } else return '';
  if (y > 2400) y -= 543;
  return `${y}-${pad(mo)}-${pad(d)} ${pad(+m[4])}:${m[5]}`;
}
function parseOrders(text) {
  const tk = String(text || '').split(/[\t\r\n]+/).map(x => x.trim()).filter(Boolean), out = [], seen = new Set();
  for (let i = 0; i < tk.length; i++) {
    const id = (tk[i].match(/^#(\d{6,})$/) || [])[1]; if (!id) continue;
    const name = i > 0 ? tk[i - 1] : '';
    let created = '', status = '', amount = null;
    for (let j = i + 1; j < Math.min(tk.length, i + 8); j++) {
      if (/^#\d{6,}$/.test(tk[j])) break;
      if (!created) { const d = orderDate(tk[j]); if (d) { created = d; continue; } }
      const a = tk[j].match(/^(?:฿|THB\s*)\s*([\d,]+(?:\.\d+)?)$/i) || tk[j].match(/^([\d,]+(?:\.\d+)?)\s*(?:฿|บาท|THB)$/i);
      if (a) { amount = parseFloat(a[1].replace(/,/g, '')); break; }
      if (created && !status) status = tk[j];
    }
    if (!created || amount === null || seen.has(id)) continue;
    seen.add(id); out.push({id, name, created, status, amount});
  }
  return out;
}
let oRows = [];
$('#oText').oninput = () => {
  oRows = parseOrders($('#oText').value);
  const paid = oRows.filter(o => PAID(o.status)), ds = oRows.map(o => o.created).sort();
  $('#oMsg').textContent = $('#oText').value.trim() ? (oRows.length ? `พบคำสั่งซื้อ ${fmt(oRows.length)} รายการ (${dLabel(ds[0].slice(0, 10))} ถึง ${dLabel(ds.at(-1).slice(0, 10))}) ชำระแล้ว ${fmt(paid.length)} รายการ = ${fmt(paid.reduce((t, o) => t + o.amount, 0))} คน${$('#oPage').value ? '' : ' · เลือกสาขาก่อนบันทึก'}` : 'ไม่พบคำสั่งซื้อในข้อความ (ต้องคัดลอกจากหน้า "คำสั่งซื้อ" ทั้งหน้า)') : '';
  $('#oGo').disabled = !oRows.length || !$('#oPage').value;
};
$('#oPage').onchange = () => $('#oText').oninput();
$('#oGo').onclick = async () => {
  if (!oRows.length || !$('#oPage').value) return; $('#oGo').disabled = true; $('#oMsg').textContent = 'กำลังบันทึก…';
  try {
    const r = await api('importOrders', {page_id: $('#oPage').value, rows: oRows});
    $('#oMsg').textContent = `บันทึกแล้ว: สาขา${pname(r.page_id)} ใหม่ ${fmt(r.added)} รายการ อัปเดต ${fmt(r.changed)} รายการ${r.other ? ` · ข้าม ${fmt(r.other)} รายการที่เคยบันทึกเป็นสาขาอื่น` : ''}`;
    for (const k in BOOK) delete BOOK[k]; memo.clear(); loadFix();
    $('#oText').value = ''; oRows = []; $('#oBranch').value = r.page_id; caseDay = ''; loadCases();
  } catch (err) { $('#oMsg').textContent = 'บันทึกไม่สำเร็จ: ' + err.message; $('#oGo').disabled = false; }
};
$('#lMonth').onchange = $('#lPage').onchange = () => renderLeads();
rangeInit('l', () => renderLeads()); rangeInit('o', () => { caseDay = ''; loadCases(); }); rangeInit('fx', () => { $('#fxAdmin').value = ''; loadFix(); });
let lRows = null;
function leadDate(v) {
  v = String(v || '').trim();
  let m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})\s*([ap]m)?/i);
  if (m) { let h = +m[4]; if (m[6]) { h %= 12; if (/p/i.test(m[6])) h += 12; } return `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')} ${String(h).padStart(2, '0')}:${m[5]}`; }
  m = v.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}`;
  return '';
}
async function sha(t) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); return [...new Uint8Array(b)].slice(0, 12).map(x => x.toString(16).padStart(2, '0')).join(''); }
async function readLeads(file) {
  const all = parseCSV(await file.text()); const hdr = all[0].map(x => x.trim().toLowerCase());
  const col = (...ks) => hdr.findIndex(h => ks.some(k => h === k || h.startsWith(k)));
  const c = {created: col('สร้างเมื่อ', 'created'), name: col('ชื่อ', 'name', 'full name'), phone: col('โทรศัพท์', 'phone'), source: col('แหล่งที่มา', 'source'), channel: col('ช่องทาง', 'channel'),
    stage: col('ระยะ', 'stage'), owner: col('เจ้าของ', 'owner'), labels: col('ป้ายกำกับ', 'labels', 'tags')};
  if (c.created < 0 || c.stage < 0) throw new Error('ไม่ใช่ไฟล์ศูนย์ข้อมูลลูกค้า (ไม่พบคอลัมน์ "สร้างเมื่อ" และ "ระยะ")');
  const g = (r, k) => c[k] >= 0 ? String(r[c[k]] || '').trim() : '';
  const out = [];
  for (const r of all.slice(1)) {
    const created = leadDate(g(r, 'created')); if (!created) continue;
    const labels = g(r, 'labels'), stage = g(r, 'stage');
    out.push({k: await sha([g(r, 'name'), g(r, 'phone'), g(r, 'created')].join('|')), name: g(r, 'name'), created, source: g(r, 'source'), channel: g(r, 'channel'), stage,
      conv: /คอนเวอร์ชั่น|คอนเวอร์ชัน|convert/i.test(stage), owner: g(r, 'owner') || 'Unassigned', ad_ids: [...new Set([...labels.matchAll(/ad_id\.(\d+)/g)].map(x => x[1]))].join(',')});
  }
  return out;
}
async function pickLeads(f) {
  if (!f) return; $('#lMsg').textContent = 'กำลังอ่านไฟล์…'; $('#lGo').disabled = true; lRows = null;
  try {
    lRows = await readLeads(f);
    const ds = lRows.map(r => r.created).sort(), conv = lRows.filter(r => r.conv).length;
    $('#lDropT').textContent = f.name; $('#lDrop').classList.add('has');
    $('#lMsg').textContent = `พบลูกค้า ${fmt(lRows.length)} คน (${dLabel(ds[0].slice(0, 10))} ถึง ${dLabel(ds.at(-1).slice(0, 10))}) จองแล้ว ${fmt(conv)} คน กด "นำเข้า" เพื่อบันทึก`;
    $('#lGo').disabled = !lRows.length;
  } catch (err) { $('#lMsg').textContent = 'อ่านไฟล์ไม่ได้: ' + err.message; }
}
$('#lFile').onchange = e => pickLeads(e.target.files[0]);
$('#lDrop').addEventListener('dragover', e => { e.preventDefault(); $('#lDrop').classList.add('over'); });
$('#lDrop').addEventListener('dragleave', () => $('#lDrop').classList.remove('over'));
$('#lDrop').addEventListener('drop', e => { e.preventDefault(); $('#lDrop').classList.remove('over'); pickLeads(e.dataTransfer.files[0]); });
$('#lGo').onclick = async () => {
  if (!lRows) return; $('#lGo').disabled = true; $('#lMsg').textContent = 'กำลังนำเข้า…';
  try {
    const r = await api('importLeads', {page_id: $('#lUpPage').value, rows: lRows});
    $('#lMsg').textContent = `นำเข้าแล้ว: สาขา${pname(r.page_id)} (${r.how}) ใหม่ ${fmt(r.added)} คน อัปเดต ${fmt(r.changed)} คน${r.touched ? ` · กลับมาทักผ่านแอด ${fmt(r.touched)} คน` : ''}`;
    lRows = null; $('#lFile').value = ''; $('#lDrop').classList.remove('has'); $('#lDropT').textContent = 'ลากไฟล์ .csv มาวางตรงนี้';
    $('#lPage').value = r.page_id; for (const k in BOOK) delete BOOK[k]; memo.clear(); await load();
  } catch (err) { $('#lMsg').textContent = 'นำเข้าไม่สำเร็จ: ' + err.message; $('#lGo').disabled = false; }
};

function renderAll() {
  if (!D) return;
  $('#who').innerHTML = `${esc(D.me.name)} · ${esc(TEAM_TH[D.me.team] || D.me.team)} <button class="sm" id="logout">ออก</button>`;
  $('#logout').onclick = () => { store.del(PIN_KEY); store.del(CACHE_KEY); oldClear(); setTimeout(() => location.reload(), 150); };
  const HELLO = {content: 'บันทึกคอนเทนต์ที่ลงเพจทุกครั้ง แล้วติ๊ก "เลือกยิงแอด" ถ้าอยากให้ทีมแอดยิง', ads: 'เริ่มจากคอนเทนต์ที่ "เลือกยิงแล้ว" ใส่ Ad ID หลังยิงเพื่อให้ระบบนับผล', admin: 'ดูภาพรวมทั้งฝ่ายได้ที่ "ภาพรวมรายเดือน"', exec: 'ดูยอดจอง ค่าแอด และต้นทุนต่อจองของแต่ละสาขา', booking: 'ดูยอดจองของตัวเอง และแก้รายการในเมนู "ต้องแก้ไข" ให้ครบเพื่อให้ยอดนับ'};
  $('#hello').hidden = false; $('#hello').innerHTML = `<b>สวัสดี ${esc(D.me.name)}</b> <span>${esc(HELLO[D.me.team] || '')}</span>`;
  renderDash(); renderContent(); renderAds(); renderImport(); renderLeads(); renderOrders(); renderFixMenu(); route();
}

/* ---------------- ตรวจแท็กแชต LINE รายวัน (ผลจากระบบตรวจแท็ก อ่านอย่างเดียว) ---------------- */
let LN = null, lnDay = '', lnF = '', lnSeq = 0;   // lnDay '' = ทั้งเดือน, lnF '' = ทุกสถานะ
const LN_ST = [['open', 'ยังไม่ได้แก้'], ['unsure', 'ไม่แน่ใจ รอตรวจ'], ['done', 'แก้แล้ว']];
const lnSt = r => r.status === 'แก้แล้ว' ? 'done' : /ไม่แน่ใจ/.test(r.status) ? 'unsure' : 'open';
const lnTodo = rows => rows.filter(r => lnSt(r) !== 'done').length;
async function openLine(month = $('#lnMonth').value) {
  const my = ++lnSeq, first = !LN || LN.month !== month;
  if (!LN) $('#lnList').innerHTML = '<p class="mute">กำลังโหลด…</p>';
  try {
    const r = await api('tagAudit', month || ''); if (my !== lnSeq) return;
    LN = r; fillSelect($('#lnMonth'), r.months.map(m => [m, mLong(m)]), r.month);
    if (first || (lnDay && !r.days.some(d => d.date === lnDay))) { lnDay = r.days.map(d => d.date).sort().at(-1) || ''; lnF = ''; }
    renderLine();
    if (first) lnShowDay();
  } catch (e) {
    if (my !== lnSeq) return;
    if (LN) { $('#lnMonth').value = LN.month; toast('โหลดไม่สำเร็จ: ' + e.message); return; }
    $('#lnSub').textContent = 'ยังโหลดผลตรวจไม่ได้';
    $('#lnList').innerHTML = `<p class="err" role="alert">โหลดไม่สำเร็จ: ${esc(e.message)}</p><button type="button" id="lnRetry">ลองใหม่</button>`;
    $('#lnRetry').onclick = () => openLine();
  }
}
/** เลื่อนแถบวันให้เห็นวันที่เลือก โดยไม่ขยับหน้าจอแนวตั้ง */
function lnShowDay() { const b = $('#lnDays [aria-pressed=true]'), w = $('#lnDays'); if (b) w.scrollLeft = b.offsetLeft - w.offsetLeft - (w.clientWidth - b.offsetWidth) / 2; }
function lnPick(d) { lnDay = d; lnF = ''; renderLine(); lnShowDay(); }
function renderLine() {
  const {days, rows, month, updated} = LN, by = Object.fromEntries(days.map(d => [d.date, d]));
  $('#lnSub').textContent = updated ? `ข้อมูลอัปเดตล่าสุด ${rDay(updated.slice(0, 10))} ${updated.slice(11, 16)} น.` : 'ผลจากระบบตรวจแท็ก LINE OA';
  $('#lnPrev').hidden = $('#lnNext').hidden = !lnDay;
  if (!month) {
    for (const s of ['#lnDays', '#lnKpis', '#lnFil', '#lnTitle']) $(s).innerHTML = '';
    $('#lnList').innerHTML = '<p class="mute">ยังไม่มีผลตรวจ</p>'; return;
  }
  // แถบวัน: ตั้งแต่วันที่ 1 ถึงวันล่าสุดที่มีผล วันที่ไม่มีผลตรวจกดไม่ได้
  const have = days.map(d => d.date).sort(), last = have.at(-1) || '', n = last ? +last.slice(8) : 0;
  $('#lnDays').innerHTML = `<button type="button" data-d="" aria-pressed="${!lnDay}"><small>ทั้งเดือน</small><b>${mLabel(month).split(' ')[0]}</b><i>${lnTodo(rows) ? 'ค้าง ' + fmt(lnTodo(rows)) : 'ครบ'}</i></button>` +
    Array.from({length: n}, (_, i) => {
      const d = month + '-' + pad(i + 1), t = lnTodo(rows.filter(r => r.date === d)), ok = by[d];
      return `<button type="button" data-d="${d}" aria-pressed="${d === lnDay}"${ok ? '' : ' disabled'}><small>${new Date(d + 'T00:00').toLocaleDateString('th-TH', {weekday: 'short'})}</small><b>${i + 1}</b><i>${!ok ? 'ไม่มีผล' : t ? 'ค้าง ' + fmt(t) : 'ครบ'}</i></button>`;
    }).join('');
  const at = have.indexOf(lnDay);
  $('#lnPrev').disabled = at <= 0; $('#lnNext').disabled = at < 0 || at >= have.length - 1;
  $('#lnTitle').textContent = lnDay ? new Date(lnDay + 'T00:00').toLocaleDateString('th-TH', {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'}) : mLong(month);
  const sel = days.filter(d => !lnDay || d.date === lnDay), sum = k => sel.reduce((a, d) => a + d[k], 0);
  $('#lnKpis').innerHTML = [['checked', 'แชตที่ตรวจ'], ['booked', 'แชตที่มีการจอง'], ['chats', 'แชตที่พบแท็กไม่ตรง'], ['issues', 'จำนวนรายการที่พบ']]
    .map(([k, l]) => `<div><b class="num">${fmt(sum(k))}</b><span>${l}</span></div>`).join('');
  const inDay = rows.filter(r => !lnDay || r.date === lnDay);
  $('#lnFil').innerHTML = [['', 'ทั้งหมด'], ...LN_ST].map(([k, l]) => `<button type="button" data-f="${k}" aria-pressed="${k === lnF}">${l} <b>${fmt(k ? inDay.filter(r => lnSt(r) === k).length : inDay.length)}</b></button>`).join('');
  // รวมรายการของแชตเดียวกันในวันเดียวกัน แชตที่ยังค้างขึ้นก่อน
  const g = new Map();
  for (const r of inDay) if (!lnF || lnSt(r) === lnF) { const k = r.date + '|' + (r.chat || r.name); g.has(k) ? g.get(k).push(r) : g.set(k, [r]); }
  const rank = xs => Math.min(...xs.map(r => LN_ST.findIndex(s => s[0] === lnSt(r))));
  const list = [...g.values()].sort((a, b) => b[0].date.localeCompare(a[0].date) || rank(a) - rank(b) || a[0].name.localeCompare(b[0].name, 'th'));
  $('#lnList').innerHTML = list.length ? `<div class="lncols" aria-hidden="true"><span>ลูกค้า</span><div><span>ปัญหา</span><span>ที่ควรเป็น</span><span>ตรวจโดย</span><span>การแก้ไข</span></div></div>` + list.map(xs => {
    const c = xs[0], u = safeUrl(c.url);
    return `<article class="lnc"><div class="lnwho"><div><h3>${esc(c.name || 'ไม่มีชื่อ')}</h3><small>${lnDay ? '' : dLabel(c.date) + ' · '}แชต ${esc(c.short)}</small></div>${u ? `<a class="lnopen" href="${esc(u)}" target="_blank" rel="noopener" aria-label="เปิดแชตของ ${esc(c.name)} ใน LINE OA">เปิดแชต</a>` : ''}</div>
    <ul>${xs.map(r => `<li><p>${esc(r.issue)}</p><p class="lnfix"><span>ที่ควรเป็น</span>${esc(r.expected || '–')}</p><small>${esc(r.source)}</small><em class="lnst ${lnSt(r)}">${esc(r.status || 'ยังไม่ได้แก้')}</em></li>`).join('')}</ul></article>`;
  }).join('') : `<p class="lnnone">${inDay.length ? 'ไม่มีรายการในสถานะนี้' : 'ไม่พบแท็กที่ไม่ตรงกติกา'}</p>`;
}
$('#lnMonth').onchange = () => openLine();
$('#lnDays').onclick = e => { const b = e.target.closest('button'); if (b) lnPick(b.dataset.d); };
$('#lnFil').onclick = e => { const b = e.target.closest('button'); if (b) { lnF = b.dataset.f; renderLine(); $(`#lnFil [data-f="${lnF}"]`).focus(); } };
for (const [id, k] of [['#lnPrev', -1], ['#lnNext', 1]]) $(id).onclick = () => { const h = LN.days.map(d => d.date).sort(), d = h[h.indexOf(lnDay) + k]; if (d) lnPick(d); };

/* ---------------- วิเคราะห์แอดทุกเช้า + แชตกับ AI ---------------- */
let IA = null, iaChat = null, iaTimer = 0, iaOpen = null, iaSending = false;
/* ผล 7 วันแยกขั้น Funnel (รายงานเก่าไม่มีข้อมูลนี้) */
const IA_STG = {'ตัวเปิด': 'หาลูกค้าใหม่', 'ตัวรี': 'ยิงซ้ำคนที่เคยทักหรือเคยเห็นร้าน', 'รับรู้': 'ให้คนเห็นร้าน ไม่วัดด้วยยอดซื้อ', 'ไม่ระบุขั้น': 'ระบบแยกไม่ได้ ให้ทีมดูเอง'};
const iaStages = t => {
  const s = t.stages_d7 || {}, k = Object.keys(IA_STG).filter(x => s[x]);
  return k.length ? `<h3>ผล 7 วันตามขั้น</h3><ul class="iastg">${k.map(x => `<li><b>${x}</b> <span class="mute">${IA_STG[x]}</span><br>${baht(s[x].spend)} (${fmt(Math.round(s[x].spend / t.d7.spend * 100))}%)${x === 'รับรู้' ? '' : ` · ${fmt(s[x].msgs)} ทัก (${baht(s[x].cpm)}/ทัก) · ${fmt(s[x].buys)} ซื้อ (${baht(s[x].cpb)}/ซื้อ)`}</li>`).join('')}</ul>` : '';
};
const iaBrStages = x => {
  const s = x.stages_d7 || {}, k = Object.keys(IA_STG).filter(n => s[n]);
  return (k.length ? `<p class="mute">ตามขั้น: ${k.map(n => `${n} ${baht(s[n].spend)}${n === 'รับรู้' ? '' : ` ได้ ${fmt(s[n].buys)} ซื้อ`}`).join(' · ')}</p>` : '') +
    (x.aware_d7 || []).map(c => `<p class="mute">รับรู้ กระดาน ${esc(c.board)} "${esc(c.name)}" ${baht(c.spend)} · เข้าถึง ${fmt(c.reach)} คน · เห็นเฉลี่ย ${esc(c.freq)} ครั้ง${c.per1000 ? ` · ${baht(c.per1000)}/1,000 คน` : ''}</p>`).join('');
};
const iaTag = t => `<span class="sig ${({'ต้องแก้': 'bad', 'เพิ่มงบได้': 'good'})[t] || ''}">${esc(t)}</span>`;
const iaChg = (c, p, b) => chg(c, p, b).replace(' จากเดือนก่อน', '');
const iaPct = n => n == null ? '–' : n.toLocaleString('th-TH', {maximumFractionDigits: 1}) + '%';
const iaWait = s => s === 'รอ' || s === 'กำลังคิด';
/** ข้อความจาก AI: รองรับแค่ **ตัวหนา** ลิงก์ Facebook รายการขีด และขึ้นบรรทัด (escape ก่อนเสมอ) */
const iaCp = id => `<button type="button" class="idcp" data-id="${esc(id)}" title="กดเพื่อคัดลอก" aria-label="คัดลอก ID ชุดโฆษณา ${esc(id)}">${esc(id)}</button>`;
const iaIn = t => esc(t).replace(/`/g, '').replace(/\[([^\[\]]+)\]\((https:\/\/(?:[a-z]+\.)?facebook\.com\/[^\s()]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/⟦(\d+)⟧/g, (_, id) => iaCp(id));
function iaText(t) {
  let h = '', ul = false;
  for (const l of String(t || '').split('\n')) {
    const m = l.match(/^\s*[-•*]\s+(.*)$/), x = iaIn(m ? m[1] : l);
    if (m) { h += (ul ? '' : '<ul>') + `<li>${x}</li>`; ul = true; continue; }
    if (ul) { h += '</ul>'; ul = false; }
    if (l.trim()) h += `<p>${x}</p>`;
  }
  return h + (ul ? '</ul>' : '');
}
const iaShown = () => !$('#v-ai').hidden && !document.hidden;
function openAi() { loadDaily(); loadChat(); }
async function loadDaily(date = $('#iaDate').value) {
  try { IA = await api('aiDaily', date && IA && date !== IA.dates[0] ? date : ''); iaErrDaily(''); renderDaily(); } catch (e) { iaErrDaily('โหลดบทวิเคราะห์ไม่สำเร็จ: ' + e.message); }
  iaPoll();
}
function iaErrDaily(t) { $('#iaWarn').hidden = !t; $('#iaWarn').textContent = t; }
async function loadChat() {
  try { iaChat = await api('aiChatList'); renderChat(); } catch (e) { $('#iaErr').textContent = 'โหลดแชตไม่สำเร็จ: ' + e.message; }
  iaPoll();
}
/** ระหว่างรอ AI ถามผลทุก 6 วินาที เฉพาะตอนเปิดหน้านี้อยู่ */
function iaPoll() {
  clearTimeout(iaTimer);
  const chat = iaChat && iaChat.rows.some(r => iaWait(r.status)), day = IA && iaWait(IA.status);
  if (!chat && !day) return;
  iaTimer = setTimeout(() => { if (!iaShown()) return; if (chat) loadChat(); if (day) loadDaily(); }, 6000);
}
document.addEventListener('visibilitychange', () => { if (D && iaShown()) openAi(); });
function iaNoMac(w) { return `Mac ที่ใช้คิดยังไม่ออนไลน์${w.seen ? ' (ติดต่อล่าสุด ' + w.seen + ')' : ''} เปิดเครื่องแล้ว AI จะทำต่อเอง`; }
function renderDaily() {
  const canRe = D.me.team === 'admin' || D.me.team === 'ads', m = IA.metrics;
  $('#iaRe').hidden = !canRe;
  fillSelect($('#iaDate'), IA.dates.length ? IA.dates.map(d => [d, rDay(d)]) : [['', 'ยังไม่มี']], m ? m.date : '');
  if (!m) {
    $('#iaSub').textContent = 'ยังไม่มีรายงาน ระบบสร้างให้ทุกเช้าก่อน 8 โมง' + (canRe ? ' หรือกด "วิเคราะห์ใหม่" เพื่อสร้างตอนนี้' : '');
    for (const s of ['#iaKpis', '#iaOver', '#iaTbl']) $(s).innerHTML = ''; $('#iaOver').hidden = true; return;
  }
  const t = m.total, b = m.budget;
  $('#iaHead').textContent = m.date === today() ? 'วิเคราะห์แอดเช้านี้' : 'วิเคราะห์แอดวันที่ ' + rDay(m.date);
  $('#iaSub').textContent = `ตัวเลขถึงวันที่ ${rDay(m.end)}`;
  const w = [];
  if (m.stale) w.push(`ระบบดึงข้อมูลจาก Meta ล่าสุด ${m.last_sync ? m.last_sync.replace('T', ' ').slice(0, 16) : 'เมื่อไรไม่ทราบ'} ตัวเลขของเมื่อวานอาจยังไม่ครบ`);
  if (m.data_from > m.windows.d30[0]) w.push(`มีข้อมูลตั้งแต่ ${rDay(m.data_from)} เท่านั้น ช่วงเทียบที่เก่ากว่านั้นยังไม่ครบ`);
  iaErrDaily(w.join(' · '));
  const over = b.amount ? b.projected - b.amount : 0;
  $('#iaKpis').innerHTML = [
    ['ซื้อเมื่อวาน', fmt(t.y.buys), `เฉลี่ย 7 วัน ${(t.d7.buys / 7).toLocaleString('th-TH', {maximumFractionDigits: 1})}/วัน`, 'hot'],
    ['ค่าแอดเมื่อวาน', baht(t.y.spend), `เฉลี่ย 7 วัน ${baht(Math.round(t.d7.spend / 7))}/วัน`],
    ['ต้นทุนต่อซื้อ 7 วัน', baht(t.d7.cpb), iaChg(t.d7.cpb, t.p7.cpb, 'down').replace('</small>', ' จาก 7 วันก่อน</small>') || 'ไม่มีช่วงก่อนให้เทียบ'],
    ['ต้นทุนต่อทัก 7 วัน', baht(t.d7.cpm), iaChg(t.d7.cpm, t.p7.cpm, 'down').replace('</small>', ' จาก 7 วันก่อน</small>') || 'ไม่มีช่วงก่อนให้เทียบ'],
    ['งบ' + mLabel(b.month), baht(b.spent), b.amount ? `จาก ${baht(b.amount)} · คาดสิ้นเดือน ${baht(b.projected)} (${over > 0 ? 'เกิน' : 'เหลือ'} ${baht(Math.abs(over))})` : 'ยังไม่ได้ตั้งงบ']
  ].map(([l, n, s, c]) => `<div class="kpi ${c || ''}"><span>${l}</span><div class="num">${n}</div><small>${s}</small></div>`).join('');
  const ai = IA.ai, st = iaWait(IA.status) ? (IA.worker.online ? 'AI กำลังเขียนบทวิเคราะห์ ใช้เวลาราว 1–3 นาที' : iaNoMac(IA.worker)) : IA.status === 'ไม่สำเร็จ' ? 'AI เขียนบทวิเคราะห์ไม่สำเร็จ: ' + IA.error + (canRe ? ' กด "วิเคราะห์ใหม่" ได้' : '') : '';
  $('#iaOver').hidden = false;
  $('#iaOver').innerHTML = '<h2>ภาพรวมทุกสาขา</h2>' + (ai ? `<div class="iatext">${iaText(ai.overview)}</div>${ai.priorities.length ? `<h3>ควรทำวันนี้</h3><ol class="iado">${ai.priorities.map(p => `<li><b>${esc(p.branch)}</b> ${iaIn(p.action)}</li>`).join('')}</ol>` : ''}` :
    `<p>ต้องแก้ ${m.branches.filter(x => x.signal.tag === 'ต้องแก้').length} สาขา · เพิ่มงบได้ ${m.branches.filter(x => x.signal.tag === 'เพิ่มงบได้').length} สาขา จากกฎที่ระบบคำนวณ</p>`) +
    iaStages(m.total) +
    (st ? `<p class="mute" role="status">${esc(st)}</p>` : ai ? `<p class="mute iahint">AI เขียนเมื่อ ${esc(IA.done_at)} ตรวจกับตัวเลขก่อนปรับงบจริง</p>` : '');
  const byB = Object.fromEntries((ai ? ai.branches : []).map(x => [x.branch, x]));
  if (!iaOpen) iaOpen = new Set(m.branches.filter(x => x.signal.tag === 'ต้องแก้').slice(0, innerWidth > 600 ? 3 : 0).map(x => x.branch));
  const cont = (h, l) => l.length ? `<div><h4>${h}</h4><ul>${l.map(c => `<li>${c.code ? `<span class="code">${esc(c.code)}</span> ` : ''}${/^https:\/\//.test(c.url) ? `<a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.title)}</a>` : esc(c.title)} <span class="mute">${c.stage ? esc(c.stage) + ' · ' : ''}${c.sets && c.sets.length ? `ชุดโฆษณา ${['A', 'B'].map(b => { const l = c.sets.filter(x => x.board === b); return l.length ? `กระดาน ${b} ${l.map(x => iaCp(x.id)).join(' ')}` : ''; }).filter(Boolean).join(' ')}${c.more_sets ? ` และอีก ${c.more_sets} ชุด` : ''} · ` : c.ad && c.ad !== c.title ? `แอด "${esc(c.ad)}" · ` : ''}${c.off ? 'ปิดอยู่ · ' : c.last && c.last < m.end ? `หยุดใช้เงินตั้งแต่ ${rDay(c.last)} · ` : ''}${baht(c.spend)} · ${fmt(c.msgs)} ทัก · ${fmt(c.buys)} ซื้อ</span></li>`).join('')}</ul></div>` : '';
  const bd = (n, x) => x.spend ? `กระดาน ${n} ${baht(x.spend)} ได้ ${fmt(x.buys)} ซื้อ${x.cpb ? ` (${baht(x.cpb)}/ซื้อ)` : ''}` : '';
  $('#iaTbl').innerHTML = `<thead><tr><th>สาขา</th><th>สัญญาณสาขา 7 วัน</th><th class="n">เมื่อวาน</th><th class="n">ค่าแอด 7 วัน</th><th class="n">ซื้อ 7 วัน</th><th class="n">ต้นทุน/ซื้อ</th><th class="n">ต้นทุน/ทัก</th><th class="n">ทักแล้วซื้อ</th></tr></thead><tbody>` +
    m.branches.map((x, i) => {
      const a = byB[x.branch], on = iaOpen.has(x.branch);
      return `<tr><td><button type="button" class="iabr" data-b="${esc(x.branch)}" aria-expanded="${on}" aria-controls="iad${i}"><span class="caret" aria-hidden="true">›</span>${esc(x.branch)}</button></td><td>${iaTag(x.signal.tag)}</td>
        <td class="n">${fmt(x.y.buys)} ซื้อ<br><small class="mute">${baht(x.y.spend)}</small></td><td class="n">${baht(x.d7.spend)}</td><td class="n">${fmt(x.d7.buys)}<br><small>${iaChg(x.d7.buys, x.p7.buys)}</small></td>
        <td class="n"><b>${baht(x.d7.cpb)}</b><br><small>${iaChg(x.d7.cpb, x.p7.cpb, 'down')}</small></td><td class="n">${baht(x.d7.cpm)}<br><small>${iaChg(x.d7.cpm, x.p7.cpm, 'down')}</small></td><td class="n">${iaPct(x.d7.close)}</td></tr>
      <tr class="iadet" id="iad${i}"${on ? '' : ' hidden'}><td colspan="8" data-l=""><div class="iabox">
        ${a ? `<p>${iaIn(a.analysis)}</p><p><b>แนะนำ:</b> ${iaIn(a.action)}</p>` : ''}
        <p class="mute">ระบบคำนวณ: ${esc(x.signal.why)}</p>
        <p class="mute">7 วัน: ${[bd('A', x.boards_d7.A), bd('B', x.boards_d7.B)].filter(Boolean).join(' · ') || 'ไม่มีค่าแอด'}</p>
        ${iaBrStages(x)}
        <div class="iacont">${cont('ขายได้ดีใน 30 วัน', x.best)}${cont('ใช้เงินแล้วยังไม่ได้ซื้อใน 30 วัน', x.waste)}</div></div></td></tr>`;
    }).join('') + '</tbody>';
}
$('#v-ai').addEventListener('click', async e => {
  const b = e.target.closest('.idcp'); if (!b) return;
  try { await navigator.clipboard.writeText(b.dataset.id); toast('คัดลอก ' + b.dataset.id + ' แล้ว'); }
  catch { const g = getSelection(); g.selectAllChildren(b); toast('คัดลอกอัตโนมัติไม่ได้ เลือกเลขไว้ให้แล้ว กดคัดลอกเอง'); }
});
$('#iaTbl').onclick = e => {
  const b = e.target.closest('.iabr'); if (!b) return;
  const on = b.getAttribute('aria-expanded') !== 'true';
  b.setAttribute('aria-expanded', on); document.getElementById(b.getAttribute('aria-controls')).hidden = !on;
  iaOpen[on ? 'add' : 'delete'](b.dataset.b);
};
$('#iaJump').onclick = e => { e.preventDefault(); $('#iaChat').scrollIntoView({behavior: 'smooth'}); };
new ResizeObserver(() => document.documentElement.style.setProperty('--hh', document.querySelector('header').offsetHeight + 'px')).observe(document.querySelector('header'));
$('#iaDate').onchange = () => loadDaily();
$('#iaRe').onclick = async () => {
  const b = $('#iaRe'); b.disabled = true; $('#iaSub').textContent = 'กำลังคำนวณตัวเลขใหม่…';
  try { IA = await api('aiDailyRefresh'); renderDaily(); } catch (e) { iaErrDaily('วิเคราะห์ใหม่ไม่สำเร็จ: ' + e.message); if (IA) $('#iaSub').textContent = ''; }
  b.disabled = false; iaPoll();
};
const IA_SUG = ['วันนี้ควรทำอะไรก่อน', 'สาขาไหนควรเพิ่มงบ', 'ทำไมต้นทุนต่อซื้อขึ้น', 'คอนเทนต์ไหนควรหยุดยิง'];
$('#iaSug').innerHTML = IA_SUG.map(q => `<button type="button" class="chip btn">${q}</button>`).join('');
$('#iaSug').onclick = e => { const b = e.target.closest('button'); if (b) { $('#iaQ').value = b.textContent; $('#iaQ').focus(); } };
function renderChat() {
  const box = $('#iaMsgs'), end = box.scrollHeight - box.scrollTop - box.clientHeight < 60, first = !box.childElementCount, w = iaChat.worker;
  $('#iaWorker').textContent = w.online ? 'ทีมเห็นแชตนี้ร่วมกัน ตอบในราว 1–4 นาที · AI แนะนำอย่างเดียว ไม่แก้แอด' : iaNoMac(w);
  const h = iaChat.rows.map(r => `<div class="msg me"><small>${esc(r.by)} · ${esc(dtLabel(r.at))}</small><div>${iaText(r.q)}</div></div>
    <div class="msg ai"><small>AI</small><div>${r.a ? iaText(r.a) : iaWait(r.status) ? `<p class="mute">${r.status === 'กำลังคิด' ? 'กำลังคิด…' : w.online ? 'รอ AI รับคำถาม…' : 'รอ Mac ออนไลน์…'}</p>` : `<p class="err">ตอบไม่สำเร็จ: ${esc(r.error)} ลองส่งใหม่อีกครั้ง</p>`}</div></div>`).join('') ||
    '<div class="empty">ยังไม่มีบทสนทนา ถามเรื่องผลแอด งบ หรือสาขาไหนก็ได้</div>';
  if (box._h !== h) { box._h = h; box.innerHTML = h; if (end || first || iaSending) box.scrollTop = box.scrollHeight; }
}
$('#iaForm').onsubmit = async e => {
  e.preventDefault(); const q = $('#iaQ').value.trim(); if (!q || iaSending) return;
  iaSending = true; $('#iaSend').disabled = true; $('#iaErr').textContent = '';
  try { iaChat = await api('aiChatAsk', q); $('#iaQ').value = ''; renderChat(); } catch (err) { $('#iaErr').textContent = err.message; }
  iaSending = false; $('#iaSend').disabled = false; iaPoll();
};
$('#iaQ').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#iaForm').requestSubmit(); } };

if (!window.CAD_API_URL) warn('ยังไม่ได้ตั้งค่า URL ของระบบหลังบ้านใน config.js (ดู README)');
if (!store.get(PIN_KEY)) showGate();
else {
  try { const c = JSON.parse(store.get(CACHE_KEY) || 'null'); if (c && c.me) { D = c; renderAll(); } } catch {}
  load().catch(err => { if (!/PIN/.test(err.message)) warn('โหลดข้อมูลไม่สำเร็จ: ' + err.message + (D ? ' (กำลังแสดงข้อมูลที่บันทึกไว้ล่าสุด)' : '')); });
}

/* ---------------- มือถือ: ดึงหน้าลงเพื่อรีเฟรช ----------------
   ดึงโพสต์ใหม่จากเพจ (ตั้งแต่เมื่อวาน) แล้วโหลดข้อมูลทั้งหมดใหม่ ทีมที่ไม่มีสิทธิ์ดึงโพสต์จะโหลดข้อมูลใหม่อย่างเดียว */
(() => {
  const el = document.createElement('div'); el.id = 'ptr'; el.setAttribute('role', 'status'); document.body.append(el);
  const TH = 70; let y0 = null, dy = 0, busyR = false;
  const blocked = () => busyR || !D || !$('#gate').hidden || document.querySelector('dialog[open]') || window.scrollY > 0;
  addEventListener('touchstart', e => { y0 = blocked() || e.touches.length > 1 ? null : e.touches[0].clientY; dy = 0; }, {passive: true});
  addEventListener('touchmove', e => {
    if (y0 === null) return;
    dy = e.touches[0].clientY - y0;
    if (dy <= 0 || window.scrollY > 0) { el.className = ''; return; }
    const d = Math.min(dy, 120);
    el.className = 'show'; el.style.transform = `translate(-50%, ${d * .6}px)`;
    el.textContent = dy > TH ? '↻ ปล่อยเพื่อรีเฟรช' : '↓ ดึงลงเพื่อรีเฟรช';
  }, {passive: true});
  addEventListener('touchend', async () => {
    if (y0 === null) return; y0 = null;
    if (dy <= TH) { el.className = ''; return; }
    busyR = true; el.className = 'show spin'; el.style.transform = 'translate(-50%, 40px)';
    try {
      const canPull = D.me && ['admin', 'content', 'ads'].includes(D.me.team);
      if (canPull) { el.textContent = 'กำลังดึงโพสต์ใหม่จากเพจ…'; const d = new Date(Date.now() - 86400000); await api('importPosts', d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())); }
      el.textContent = 'กำลังโหลดข้อมูลใหม่…'; await load();
      toast('อัปเดตข้อมูลล่าสุดแล้ว');
    } catch (err) { toast('รีเฟรชไม่สำเร็จ: ' + err.message); }
    busyR = false; el.className = '';
  });
})();
}

/* หน้าเว็บตารางเวร สิบเวร — ร้อย.ทม.ที่ 2 ทม.รอ.พัน 2 */
(function () {
  var E = window.Engine;
  var WDF = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
  var WD = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];
  var LABEL = { sv: 'สว.', sp: 'สว./ผช.', bk: 'เวร', lv: 'ลา', bz: 'กิจ' };
  var SEC_LABEL = { rot: 'หมุนเวียน', ch: 'ชรก.', ltc: 'LTC', mis: 'มีภารกิจ', tr: 'ปรับย้าย' };
  var DEMO = !window.API_URL;

  var st = {
    data: null, model: null, tab: 'view', mkey: null, sel: 1, q: '', statM: 'all',
    token: null, adminErr: '', busy: false, saveMsg: '',
    form: { leaveKeys: [], lvq: '', leaveType: 'ลา', from: '', to: '', nName: '', nDest: 'rotw', nErr: '', pick: { tr: '', ch: '', ltc: '', mis: '' }, trNote: '', dKey: '', dFrom: '', dTo: '', swA: '', swDa: '', swB: '', swDb: '', oldPw: '', newPw: '', pwMsg: '' }
  };
  try { st.token = sessionStorage.getItem('dr_token') || null; } catch (e) {}

  /* ---------- ตัวช่วย ---------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function bkkToday() {
    var n = new Date(Date.now() + 7 * 3600 * 1000);
    return { y: n.getUTCFullYear(), m: n.getUTCMonth(), d: n.getUTCDate() };
  }
  function iso(y, m, d) { return y + '-' + (m + 1 < 10 ? '0' : '') + (m + 1) + '-' + (d < 10 ? '0' : '') + d; }
  function thDate(isoStr) {
    var p = String(isoStr).split('-');
    return (+p[2]) + ' ' + E.TH_SHORT[+p[1] - 1] + ' ' + (((+p[0]) + 543) % 100);
  }
  function toast(msg, ms) {
    var t = $('#toast'); t.textContent = msg; t.style.display = 'block';
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.style.display = 'none'; }, ms || 2600);
  }
  function person(key) { return st.byKey[key]; }
  function nm(key) { var p = person(key); return p ? p.name : key; }
  function parts(key) { var p = person(key); return E.parseName(p ? p.name : key); }
  function isGreen(p) { return p.queue === 'g' || (p.queue === '' && /^จ\.ส\./.test(p.name)); }
  function home(p) { return (p.queue || /^x/.test(p.key)) ? 'rot' : 'ch'; }
  function bySec(sec, flt) {
    return st.data.people.filter(function (p) { return p.section === sec && !p.core && (!flt || flt(p)); })
      .sort(function (a, b) { return (+a.ord) - (+b.ord); });
  }
  function secPeople(sec, flt) {
    return st.data.people.filter(function (p) { return p.section === sec && (!flt || flt(p)); })
      .sort(function (a, b) { return (+a.ord) - (+b.ord); });
  }

  /* ---------- API ---------- */
  var demoDb = null;
  function api(action, body, method) {
    if (DEMO) return demoApi(action, body);
    var opts = method === 'GET' ? {} : { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ action: action }, body || {})) };
    return fetch(window.API_URL + (method === 'GET' ? '?t=' + Date.now() : ''), opts).then(function (r) { return r.json(); });
  }
  function demoApi(action, body) {
    return new Promise(function (resolve) {
      if (!demoDb) demoDb = JSON.parse(JSON.stringify({ people: window.SEED.people, leaves: [], config: window.SEED.config, rev: 1 }));
      if (action === 'state') return resolve({ ok: true, state: JSON.parse(JSON.stringify(demoDb)) });
      if (action === 'login') return resolve(body.password === 'demo' ? { ok: true, token: 'demo' } : { ok: false, error: 'wrong_password', left: 4 });
      if (action === 'logout') return resolve({ ok: true });
      if (action === 'save') { demoDb.people = body.people; demoDb.leaves = body.leaves; demoDb.config = body.config; demoDb.rev++; return resolve({ ok: true, rev: demoDb.rev }); }
      if (action === 'changePassword') return resolve({ ok: false, error: 'demo' });
      if (action === 'exportSheet') return resolve({ ok: true, url: '', name: body.name });
      resolve({ ok: false, error: 'unknown_action' });
    });
  }

  var saveChain = Promise.resolve();
  function persist() {
    st.saveMsg = 'กำลังบันทึก…'; paintSaveMsg();
    saveChain = saveChain.then(function () {
      return api('save', { token: st.token, rev: st.data.rev, people: st.data.people, leaves: st.data.leaves, config: st.data.config }).then(function (r) {
        if (r.ok) { if (!DEMO && (!r.dong || !r.swap) && ((st.data.config.dong || []).length || (st.data.config.swap || []).length)) toast('หลังบ้านยังไม่รองรับดองเวร/สลับเวรครบ ข้อมูลจะไม่ถูกบันทึก กรุณาอัปเดตโค้ด Apps Script', 6000); st.data.rev = r.rev; st.saveMsg = 'บันทึกแล้ว'; paintSaveMsg(); scheduleSync(false); return; }
        if (r.error === 'unauthorized') { doLogout(true); toast('หมดเวลาเข้าสู่ระบบ กรุณาใส่รหัสใหม่'); return; }
        if (r.error === 'stale' && r.state) { setData(r.state); st.saveMsg = ''; render(); toast('มีการแก้ไขจากที่อื่น โหลดข้อมูลล่าสุดแล้ว ลองทำรายการอีกครั้ง', 4200); return; }
        st.saveMsg = 'บันทึกไม่สำเร็จ'; paintSaveMsg();
        toast('บันทึกไม่สำเร็จ: ' + (r.error === 'duplicate_name' ? 'มีชื่อซ้ำ ' + (r.name || '') : (r.message || r.error)), 4200);
      }).catch(function () { st.saveMsg = 'บันทึกไม่สำเร็จ'; paintSaveMsg(); toast('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ ลองใหม่อีกครั้ง', 4200); });
    });
  }
  function paintSaveMsg() { var el = $('#savemsg'); if (el) el.textContent = st.saveMsg; }

  function setData(d) {
    st.data = d;
    st.byKey = {};
    d.people.forEach(function (p) { st.byKey[p.key] = p; });
    var r = E.build(d.people, d.leaves, d.config);
    st.months = [E.novModel(st.byKey)].concat(r.months);
    st.model = {};
    st.months.forEach(function (m) { st.model[m.key] = m; });
  }

  /* ---------- วันนี้ / เดือนที่เลือก ---------- */
  function todayAbsInfo() {
    var t = bkkToday();
    return { key: t.y + '-' + (t.m + 1 < 10 ? '0' : '') + (t.m + 1), d: t.d, y: t.y, m: t.m };
  }
  function curMonth() { return st.model[st.mkey] || st.months[0]; }
  function isTodayIn(M, d) { var t = todayAbsInfo(); return M.key === t.key && d === t.d; }
  function monthLabel(M) { return M.short + ' ' + ((M.y + 543) % 100); }

  /* ---------- วาดหน้า ---------- */
  function render() {
    var app = $('#app');
    var M = curMonth();
    var h = '';
    h += '<header style="padding:28px 20px 8px 20px"><div style="font-size:12px;letter-spacing:.08em;color:#8A857C">ร้อย.ทม.ที่ 2 ทม.รอ.พัน 2</div>' +
      '<h1 style="margin:4px 0 0 0;font-family:\'Noto Serif Thai\',serif;font-weight:600;font-size:32px;line-height:1.25">ตารางเวร</h1>' +
      '<div style="margin-top:2px;font-size:15px;color:#8C5A45;font-weight:500">' + esc(M.title) + (M.draft ? ' (ร่าง)' : '') + '</div></header>';
    h += '<div style="padding:8px 16px 0 16px"><div style="display:flex;gap:4px;padding:4px;background:#EFE9DF;border-radius:999px">' +
      tabBtn('view', 'ตาราง') + tabBtn('stats', 'สถิติ') + tabBtn('admin', 'แอดมิน') + '</div></div>';
    h += '<main style="padding:16px 16px 0 16px;display:flex;flex-direction:column;gap:16px">';
    if (DEMO) h += '<div class="chip mut" style="align-self:flex-start">โหมดทดลอง · ยังไม่ได้เชื่อมหลังบ้าน ข้อมูลไม่ถูกบันทึกถาวร</div>';
    if (st.tab === 'view') h += viewHtml(M);
    else if (st.tab === 'stats') h += statsHtml();
    else h += st.token ? adminHtml() : gateHtml();
    h += '</main>';
    var keep = $('#gridscroll'), sl = keep ? keep.scrollLeft : null, stp = keep ? keep.scrollTop : null;
    app.innerHTML = h;
    bind();
    var g = $('#gridscroll');
    if (g) {
      if (st._scrollTo != null) { g.scrollLeft = Math.max(0, (st._scrollTo - 3) * 44); st._scrollTo = null; }
      else if (sl != null) { g.scrollLeft = sl; g.scrollTop = stp; }
    }
  }
  function tabBtn(k, label) { return '<button type="button" class="seg' + (st.tab === k ? ' on' : '') + '" data-act="tab" data-v="' + k + '">' + label + '</button>'; }

  /* ----- หน้าตาราง ----- */
  function viewHtml(M) {
    var h = '<div class="mons">';
    st.months.forEach(function (m) { h += '<button type="button" class="mon' + (m.key === M.key ? ' on' : '') + '" data-act="month" data-v="' + m.key + '">' + monthLabel(m) + '</button>'; });
    h += '</div>';
    h += selectedCard(M);
    h += '<section style="display:flex;flex-direction:column;gap:10px"><label for="q" style="font-size:14px;font-weight:500;color:#5D5A54;padding-left:6px">ค้นหาชื่อของคุณ</label>' +
      '<input id="q" type="text" value="' + esc(st.q) + '" placeholder="พิมพ์ชื่อ เช่น ณัฐภัทร" autocomplete="off" style="height:54px;box-sizing:border-box;width:100%;padding:0 22px;border:0;border-radius:999px;font-size:16px;background:#fff;color:#2B2A28;box-shadow:0 4px 18px rgba(60,40,20,.07)">' +
      '<div id="results">' + resultsHtml(M) + '</div></section>';
    h += '<section style="display:flex;flex-direction:column;gap:10px"><div style="display:flex;align-items:baseline;justify-content:space-between;padding:0 6px">' +
      '<h2 style="margin:0;font-family:\'Noto Serif Thai\',serif;font-size:19px;font-weight:600">ตารางรายคน</h2><span style="font-size:12px;color:#8A857C">เลื่อนดูทั้งเดือน · หัววันที่และชื่อค้างไว้</span></div>' +
      '<div id="gridscroll" style="overflow:auto;overscroll-behavior:contain;max-height:600px;background:#fff;border-radius:24px;box-shadow:0 8px 28px rgba(60,40,20,.07)">' + gridHtml(M) + '</div>' +
      '</section>';
    h += '<section style="display:flex;flex-wrap:wrap;gap:10px 20px;padding:4px 8px">' +
      '<span class="legpill"><span class="pill sv">สว.</span>สิบเวร</span><span class="legpill"><span class="pill sp">สว./ผช.</span>สิบเวร + ผู้ช่วย</span>' +
      '<span class="legpill"><span class="pill bk">เวร</span>เวร บก.ร้อย</span><span class="legpill"><span class="pill lv">ลา</span>ลา</span><span class="legpill"><span class="pill bz">กิจ</span>ลากิจ</span><span class="legpill"><span class="pill sv dg">ดอง</span>ดองเวร</span><span class="legpill"><span class="pill sp">ผช.</span>ผช. อย่างเดียว (วันดอง)</span></section>';
    h += headcountCard();
    h += dongCard() + swapCard() + leaveCard('ลา', 'รายชื่อลา') + leaveCard('ลากิจ', 'รายชื่อลากิจ');
    h += listCards();
    h += '<footer style="font-size:12px;color:#8A857C;line-height:1.6;padding:8px 8px 0 8px">' + (M.draft ? 'ตารางเดือนนี้เป็นร่าง คำนวณจากกฎหมุนเวียนตามลำดับรายชื่อ ชุดสลับ 4 คนสลับบทบาทสิบเวร/เวร บก.ร้อย ทุกเดือน คนลาถูกตัดออกและกลับเข้าคิวอัตโนมัติ · ตารางอาจเปลี่ยนเมื่อแอดมินปรับรายชื่อ' : 'ข้อมูล พ.ย. จากตารางที่จัดไว้แล้ว · แอดมินเป็นผู้อัปเดตตาราง') + '</footer>';
    return h;
  }
  function selectedCard(M) {
    var sel = Math.min(st.sel, M.N), v = M.svD[sel];
    var h = '<section class="card" style="gap:14px"><div style="display:flex;align-items:center;justify-content:space-between;gap:8px"><div style="font-size:14px;color:#8A857C">' +
      WDF[M.wd(sel)] + 'ที่ ' + sel + ' ' + M.title + '</div>' + (isTodayIn(M, sel) ? '<span class="pill sp">วันนี้</span>' : '') + '</div>';
    h += '<div style="display:flex;flex-direction:column;gap:6px"><span class="pill ' + (v ? v.type : 'lv') + '" style="align-self:flex-start">' + (v ? (v.type === 'sp' ? 'สว./ผช.' : 'สว.') + (v.dg ? ' · ดองเวร' : '') : 'ยังไม่มีผู้ขึ้นเวร') + '</span>' +
      '<div style="font-family:\'Noto Serif Thai\',serif;font-size:22px;font-weight:600;line-height:1.35">' + (v ? esc(nm(v.id)) : '—') + '</div></div>';
    if (v && v.ast) h += '<div style="display:flex;flex-direction:column;gap:6px;border-top:1px solid #F1ECE4;padding-top:14px"><span class="pill sp" style="align-self:flex-start">ผช.</span><div style="font-family:\'Noto Serif Thai\',serif;font-size:20px;font-weight:600;line-height:1.35">' + esc(nm(v.ast)) + '</div></div>';
    var bk = M.bkOf(sel).filter(function (id) { return M.bk[sel] && !M.leaveAt(id, sel) && person(id) && (M.draft ? person(id).section === 'ch' : true); });
    if (M.bk[sel] && bk.length) h += '<div style="display:flex;flex-direction:column;gap:6px;border-top:1px solid #F1ECE4;padding-top:14px"><span class="pill bk" style="align-self:flex-start">เวร บก.ร้อย</span><div style="font-size:16px;line-height:1.5">' + bk.map(function (id) { return esc(nm(id)); }).join(' และ ') + '</div></div>';
    return h + '</section>';
  }
  function gridHtml(M) {
    var matched = matchedIds();
    var cols = 'grid-template-columns:150px repeat(' + M.N + ',44px)';
    var t = todayAbsInfo();
    var h = '<div style="width:max-content;min-width:100%"><div class="hd" style="' + cols + '"><div class="hdname">ชื่อ</div>';
    for (var d = 1; d <= M.N; d++) {
      var wdn = M.wd(d);
      var cls = 'dh' + (wdn === 0 ? ' sun' : (wdn === 6 ? ' sat' : '')) + (isTodayIn(M, d) ? ' today' : '') + (d === Math.min(st.sel, M.N) ? ' sel' : '');
      h += '<button type="button" class="' + cls + '" data-act="day" data-v="' + d + '" aria-label="เลือกวันที่ ' + d + '"><span>' + WD[M.wd(d)] + '</span><b>' + d + '</b></button>';
    }
    h += '</div>';
    M.rows.forEach(function (id, i) {
      var isCore = E.CORE.indexOf(id) >= 0;
      if (i === 0 && isCore) h += '<div class="lbl" style="color:#123F6B"><i style="background:#8DB8E3"></i>ชุดสลับ 2 วัน เว้น 2 วัน</div>';
      if (!isCore && (i === 0 || E.CORE.indexOf(M.rows[i - 1]) >= 0)) h += '<div class="lbl" style="color:#7C1A1A"><i style="background:#E8A3A3"></i>หมุนเวียนตามลำดับรายชื่อ <span style="color:#17492B;display:inline-flex;align-items:center;gap:6px;margin-left:8px"><i style="background:#8CC7A0"></i>จ.ส.ต.</span></div>';
      var pp = person(id);
      var kind = isCore ? 'k-core' : (pp && isGreen(pp) ? 'k-g' : 'k-w');
      var rc = 'row ' + kind + (matched.length ? (matched.indexOf(id) >= 0 ? ' hit' : ' dim') : '');
      var pn = parts(id);
      h += '<div class="' + rc + '" style="' + cols + '"><div class="nmcell"><span style="font-size:14px;font-weight:600;line-height:1.25">' + esc(pn.first) + '</span><span style="font-size:11px;color:#8A857C;line-height:1.25">' + esc(nm(id)) + '</span></div>';
      for (var dd = 1; dd <= M.N; dd++) {
        var role = M.roleOf(id, dd);
        var dgc = (role === 'sv' || role === 'sp') && M.svD[dd] && M.svD[dd].dg && M.svD[dd].id === id;
        h += '<div class="cell' + (isTodayIn(M, dd) ? ' tc' : '') + '">' + (role ? '<span class="pill ' + role + (dgc ? ' dg' : '') + '">' + (dgc ? 'ดอง' : (role === 'sp' && M.svD[dd] && M.svD[dd].ast === id ? 'ผช.' : LABEL[role])) + '</span>' : '') + '</div>';
      }
      h += '</div>';
    });
    return h + '</div>';
  }
  function matchedIds() {
    var q = (st.q || '').trim(), M = curMonth();
    if (!q) return [];
    var out = [];
    M.rows.forEach(function (id) { if (out.length < 3 && nm(id).indexOf(q) >= 0) out.push(id); });
    return out;
  }
  function nextDuty(id) {
    var t = todayAbsInfo();
    for (var i = 0; i < st.months.length; i++) {
      var M = st.months[i];
      if (M.key < t.key) continue;
      for (var d = (M.key === t.key ? t.d : 1); d <= M.N; d++) {
        var r = M.roleOf(id, d);
        if (r && r !== 'lv' && r !== 'bz') return { M: M, d: d };
      }
    }
    return null;
  }
  function resultsHtml(M) {
    var q = (st.q || '').trim();
    if (!q) return '';
    var ids = [];
    st.data.people.forEach(function (p) { if (ids.length < 3 && p.section !== 'tr' && p.name.indexOf(q) >= 0 && (p.core || p.section === 'rot' || M.rows.indexOf(p.key) >= 0)) ids.push(p.key); });
    if (!ids.length) return '<div style="padding:4px 10px;font-size:14px;color:#8A857C">ไม่พบ "' + esc(q) + '" ในรายชื่อหมุนเวียน</div>';
    var t = todayAbsInfo();
    return ids.map(function (id) {
      var count = 0;
      for (var d = 1; d <= M.N; d++) { var r = M.roleOf(id, d); if (r && r !== 'lv' && r !== 'bz') count++; }
      var nx = nextDuty(id), line;
      if (!nx) line = 'ไม่พบเวรในตารางที่คำนวณไว้';
      else if (nx.M.key === t.key && nx.d === t.d) line = 'วันนี้ถึงเวรคุณ';
      else line = 'เวรถัดไปวัน' + WDF[nx.M.wd(nx.d)] + 'ที่ ' + nx.d + ' ' + nx.M.short + ' ' + ((nx.M.y + 543) % 100);
      return '<div style="background:#FFF4D6;border-radius:20px;padding:14px 18px;display:flex;flex-direction:column;gap:2px"><div style="font-size:16px;font-weight:600">' + esc(nm(id)) + '</div>' +
        '<div style="font-size:14px;line-height:1.5;color:#5D5A54">' + line + ' · เวร' + esc(M.short) + ' ' + count + ' วัน</div></div>';
    }).join('');
  }

  /* ---------- ส่งออก Excel (.xlsx) ---------- */
  var XC = { sv: ['F9D6D6', '7C1A1A'], bk: ['CFE3F6', '123F6B'], sp: ['CDE8D6', '17492B'], lv: ['E9E5DC', '4F4C46'], bz: ['F3E6C8', '6B4E0B'] };
  // รายชื่อทั้งหมดที่อยู่ในวงหมุนเวียน (ตามหน้าแอดมิน/ชีท) สำหรับตารางในชีท: ทุกคนขึ้นทุกเดือน แม้เดือนนั้นยังไม่ถึงเวร
  function sheetRows(M) {
    if (!M.draft) return M.rows;
    var core = E.CORE.filter(function (id) { return !!st.byKey[id]; });
    var rest = st.data.people.filter(function (p) { return p.section === 'rot' && !p.core && core.indexOf(p.key) < 0; }).sort(function (a, b) { return (a.ord || 0) - (b.ord || 0); }).map(function (p) { return p.key; });
    var all = core.concat(rest);
    // คนนอกคิวหมุนเวียนที่มีเวรในเดือนนั้น (เช่น โดนดองเวร) ต้องขึ้นในชีทด้วย
    M.rows.forEach(function (id) {
      if (all.indexOf(id) >= 0) return;
      for (var d = 1; d <= M.N; d++) { var r = M.roleOf(id, d); if (r === 'sv' || r === 'sp') { all.push(id); return; } }
    });
    return all;
  }
  function monthSheet(M, S, full) {
    var RR = full ? sheetRows(M) : M.rows;
    var N = M.N, SUM = 3, nc = 2 + N + SUM, last = XlsxLite.colName(nc - 1);
    var rows = [], merges = [], heights = {};
    function blank() { var a = []; for (var i = 0; i < nc; i++) a.push(null); return a; }
    var r0 = blank(); r0[0] = { v: 'ตารางเวรสิบเวร ร้อย.ทม.ที่ 2 ทม.รอ.พัน 2', s: S.get({ b: 1, sz: 15, color: '2B2926' }) }; rows.push(r0); merges.push('A1:' + last + '1'); heights[0] = 26;
    var r1 = blank(); r1[0] = { v: M.title + (M.draft ? ' (ร่าง)' : ''), s: S.get({ sz: 11, color: '8A857C' }) }; rows.push(r1); merges.push('A2:' + last + '2'); heights[1] = 20;
    var hw = blank(), hd = blank();
    var hs = S.get({ b: 1, h: 'center', fill: 'F1ECE4', border: true, color: '5D5A54' });
    hw[0] = { v: 'ที่', s: hs }; hd[0] = { s: hs }; hw[1] = { v: 'ยศ ชื่อ นามสกุล', s: hs }; hd[1] = { s: hs };
    merges.push('A3:A4'); merges.push('B3:B4');
    for (var d = 1; d <= N; d++) {
      var wdn = M.wd(d), col = wdn === 0 ? 'B33A3A' : (wdn === 6 ? '8C5A45' : '5D5A54');
      hw[1 + d] = { v: WD[wdn], s: S.get({ h: 'center', fill: 'FAF7F2', border: true, color: col, sz: 9 }) };
      hd[1 + d] = { v: d, s: S.get({ b: 1, h: 'center', fill: 'FAF7F2', border: true, color: col }) };
    }
    ['สิบเวร/ผช.', 'เวร บก.ร้อย', 'ลา/ลากิจ'].forEach(function (t, k) {
      var c = 2 + N + k; hw[c] = { v: t, s: S.get({ b: 1, h: 'center', fill: 'F1ECE4', border: true, color: '5D5A54', sz: 9, wrap: 1 }) }; hd[c] = { s: S.get({ fill: 'F1ECE4', border: true }) };
      merges.push(XlsxLite.colName(c) + '3:' + XlsxLite.colName(c) + '4');
    });
    heights[2] = 18; heights[3] = 18;
    rows.push(hw); rows.push(hd);
    var n = 0;
    RR.forEach(function (id, i) {
      var isCore = E.CORE.indexOf(id) >= 0;
      function sec(txt, fill, color) { var r = blank(); r[0] = { v: txt, s: S.get({ b: 1, fill: fill, color: color, border: true }) }; for (var k = 1; k < nc; k++) r[k] = { s: S.get({ fill: fill, border: true }) }; rows.push(r); merges.push('A' + rows.length + ':' + last + rows.length); heights[rows.length - 1] = 19; }
      if (i === 0 && isCore) sec('ชุดสลับ 2 วัน เว้น 2 วัน', 'DCE9F7', '123F6B');
      if (!isCore && (i === 0 || E.CORE.indexOf(RR[i - 1]) >= 0)) sec('หมุนเวียนตามลำดับรายชื่อ  (แถบเขียว = จ.ส.ต. ผช.)', 'F6DADA', '7C1A1A');
      var pp = person(id), tint = isCore ? 'F4F8FD' : (pp && isGreen(pp) ? 'F3FAF5' : 'FEF6F6');
      var pn = parts(id), r = blank(); n++;
      r[0] = { v: n, s: S.get({ h: 'center', fill: tint, border: true, color: '8A857C' }) };
      r[1] = { v: (pn.rank ? pn.rank + ' ' : '') + pn.first + ' ' + pn.last, s: S.get({ fill: tint, border: true, b: 0 }) };
      var cSv = 0, cBk = 0, cLv = 0;
      for (var dd = 1; dd <= N; dd++) {
        var role = M.roleOf(id, dd);
        if (role) {
          if (role === 'sv' || role === 'sp') cSv++; else if (role === 'bk') cBk++; else cLv++;
          var xdg = (role === 'sv' || role === 'sp') && M.svD[dd] && M.svD[dd].dg && M.svD[dd].id === id;
          r[1 + dd] = { v: xdg ? 'ดอง' : (role === 'sp' && M.svD[dd] && M.svD[dd].ast === id ? 'ผช.' : LABEL[role]), s: S.get({ b: 1, sz: 9, h: 'center', fill: XC[role][0], color: XC[role][1], border: true }) };
        } else r[1 + dd] = { s: S.get({ fill: tint, border: true }) };
      }
      var ss = S.get({ b: 1, h: 'center', fill: tint, border: true });
      r[2 + N] = { v: cSv, s: ss }; r[3 + N] = { v: cBk, s: ss }; r[4 + N] = { v: cLv, s: ss };
      rows.push(r); heights[rows.length - 1] = 20;
    });
    rows.push(blank());
    var LGD = [['sv', 'สว.', 'สิบเวร'], ['sp', 'สว./ผช.', 'สิบเวร + ผู้ช่วย'], ['bk', 'เวร', 'เวร บก.ร้อย'], ['lv', 'ลา', 'ลา'], ['bz', 'กิจ', 'ลากิจ']];
    [LGD.slice(0, 3), LGD.slice(3)].forEach(function (grp) {
      var lg = blank(), pos = 2;
      grp.forEach(function (L) {
        var rn = rows.length + 1;
        lg[pos] = { v: L[1], s: S.get({ b: 1, sz: 9, h: 'center', fill: XC[L[0]][0], color: XC[L[0]][1], border: true }) };
        lg[pos + 1] = { s: S.get({ fill: XC[L[0]][0], border: true }) }; lg[pos + 2] = { s: S.get({ fill: XC[L[0]][0], border: true }) };
        lg[pos + 3] = { v: L[2], s: S.get({ sz: 9, color: '5D5A54' }) };
        merges.push(XlsxLite.colName(pos) + rn + ':' + XlsxLite.colName(pos + 2) + rn);
        merges.push(XlsxLite.colName(pos + 3) + rn + ':' + XlsxLite.colName(pos + 8) + rn);
        pos += 9;
      });
      rows.push(lg);
    });
    var cols = [5, 28]; for (var q = 0; q < N; q++) cols.push(5.4); cols.push(10, 10, 10);
    return { name: M.short + ' ' + ((M.y + 543) % 100), rows: rows, cols: cols, heights: heights, merges: merges, freeze: { r: 4, c: 2 } };
  }
  function exportXlsx(all) {
    try {
      var S = new XlsxLite.Styles(), ms = all ? st.months.filter(function (m) { return !m.draft || true; }) : [curMonth()];
      var sheets = ms.map(function (m) { return monthSheet(m, S); });
      var bytes = XlsxLite.build(sheets, S);
      var blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      var url = URL.createObjectURL(blob), a = document.createElement('a'), M = curMonth();
      a.href = url; a.download = all ? 'ตารางเวร_ทุกเดือน.xlsx' : 'ตารางเวร_' + M.short + (M.y + 543) % 100 + '.xlsx';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      toast('สร้างไฟล์ Excel แล้ว');
    } catch (e) { toast('สร้างไฟล์ไม่สำเร็จ'); }
  }

  /* ---------- ซิงก์ตารางไปไว้ใน Google Sheet อัตโนมัติ (แอดมิน) ---------- */
  // เขียนเฉพาะแท็บชื่อขึ้นต้น "ตาราง " ไม่แตะแท็บข้อมูล People / Leaves / Config และไม่กระทบการบันทึก
  function gsBox() { return '<div id="gsbox">' + gsInner() + '</div>'; }
  function gsInner() {
    var b = !!st.gsBusy, m = st.gsMsg;
    var h = '<section class="card" style="gap:12px"><div><h2 style="margin:0;font-family:\'Noto Serif Thai\',serif;font-size:20px;font-weight:600">ตารางใน Google Sheet</h2>' +
      '<div style="margin-top:4px;font-size:13px;line-height:1.5;color:#8A857C">ระบบส่งตารางเวรทุกเดือนไปไว้เป็นแท็บ "ตาราง …" ในชีทให้เองทุกครั้งที่บันทึกการแก้ไข ไม่แตะข้อมูลรายชื่อ วันลา หรือการตั้งค่า</div></div>';
    if (m) h += '<span class="chip ' + (m.err ? 'warn' : 'ok') + '" style="align-self:flex-start;height:auto;padding:6px 12px;line-height:1.4">' + esc(m.text) + '</span>';
    h += '<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn" style="flex:1;min-width:150px" data-act="gsall"' + (b ? ' disabled' : '') + '>' + (b ? 'กำลังซิงก์…' : 'ซิงก์ตอนนี้') + '</button>' +
      (m && m.url ? '<a class="btn" href="' + esc(m.url) + '" target="_blank" rel="noopener" style="flex:1;min-width:150px;text-align:center;text-decoration:none;box-sizing:border-box;background:#fff;color:#8C5A45;border:1px solid #D9C2B8;display:flex;align-items:center;justify-content:center">เปิดชีท</a>' : '') + '</div></section>';
    return h;
  }
  function sheetPayload(M) {
    var rec = { get: function (o) { return o || {}; } };
    var sh = monthSheet(M, rec), styles = [], idx = {};
    var rows = sh.rows.map(function (r) {
      return r.map(function (c) {
        if (!c) return null;
        var k = JSON.stringify(c.s || {});
        if (idx[k] === undefined) { idx[k] = styles.length; styles.push(c.s || {}); }
        return [c.v === undefined ? '' : c.v, idx[k]];
      });
    });
    // ชีทตรึงคอลัมน์ A–B ไว้ จึงห้ามมีเซลล์ผสานที่คร่อมเส้นตรึง (ตัดการผสานแถวชื่อเรื่อง/หัวหมวดที่เริ่มจากคอลัมน์ A ข้ามไปไกลกว่า B)
    var mg = sh.merges.filter(function (m) { var mm = /^([A-Z]+)\d+:([A-Z]+)\d+$/.exec(m); return !(mm && mm[1] === 'A' && mm[2] !== 'A' && mm[2] !== 'B'); });
    return { name: 'ตาราง ' + sh.name, styles: styles, rows: rows, cols: sh.cols, heights: sh.heights, merges: mg, freeze: sh.freeze };
  }
  var gsHash = {}, gsAgain = false, gsTimer = null;
  function hashStr(t) { var h = 5381; for (var i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return h + ':' + t.length; }
  function scheduleSync(force) {
    if (DEMO || !st.token) return;
    clearTimeout(gsTimer);
    gsTimer = setTimeout(function () { syncSheets(!!force); }, 1200);
  }
  function syncSheets(force) {
    if (!st.token) return;
    if (st.gsBusy) { gsAgain = true; return; }
    var ms = st.months.slice(), i = 0, url = '', sent = 0;
    if (force) gsHash = {};
    st.gsBusy = true; st.gsMsg = { text: 'กำลังซิงก์ตารางไปชีท…' }; paintGs();
    function done(msg, err) { st.gsBusy = false; st.gsMsg = { text: msg, err: !!err, url: url }; paintGs(); if (gsAgain) { gsAgain = false; scheduleSync(false); } }
    (function next() {
      if (i >= ms.length) return done(sent ? 'ซิงก์ตารางแล้ว ' + sent + ' เดือน' : 'ตารางในชีทเป็นปัจจุบันอยู่แล้ว');
      var M = ms[i], pl = sheetPayload(M), hk = hashStr(JSON.stringify(pl));
      if (gsHash[M.key] === hk) { i++; return next(); }
      st.gsMsg = { text: 'กำลังซิงก์ ' + (i + 1) + '/' + ms.length + ' · ' + M.short + ' ' + ((M.y + 543) % 100) }; paintGs();
      api('exportSheet', Object.assign({ token: st.token }, pl)).then(function (r) {
        if (r && r.ok) { gsHash[M.key] = hk; sent++; if (r.url) url = r.url.replace(/#gid=.*/, ''); i++; return next(); }
        if (r && r.error === 'unauthorized') { st.gsBusy = false; st.gsMsg = null; return; }
        done('ซิงก์ไม่สำเร็จ' + (r && r.error === 'unknown_action' ? ' · ยังไม่ได้อัปเดตโค้ด Apps Script' : (r && (r.message || r.error) ? ': ' + (r.message || r.error) : '')) + ' (ข้อมูลหลักไม่ได้รับผลกระทบ)', true);
      }).catch(function () { done('ซิงก์ไม่สำเร็จ เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ (ข้อมูลหลักไม่ได้รับผลกระทบ)', true); });
    })();
  }
  function paintGs() { var el = $('#gsbox'); if (el) el.innerHTML = gsInner(); }
  /* ----- ดองเวร ----- */
  function dongList() { return (st.data.config.dong || []).slice().sort(function (a, b) { return a.from < b.from ? -1 : (a.from > b.from ? 1 : 0); }); }
  // วันที่ได้ขึ้นจริงจากการดอง (ไม่นับวันของชุด 4 คน และวันที่ลา)
  function dongDays(g) {
    var out = [], a1 = E.absOfIso(g.from), a2 = E.absOfIso(g.to);
    st.months.forEach(function (M) {
      for (var d = 1; d <= M.N; d++) { var a = M.base + d, v = M.svD[d]; if (a >= a1 && a <= a2 && v && v.dg && v.id === g.key) out.push(d + ' ' + M.short); }
    });
    return out;
  }
  function dongRange(g) { return thDate(g.from) + (g.to > g.from ? ' – ' + thDate(g.to) : ''); }
  function dongCard() {
    var items = dongList();
    if (!items.length) return '';
    var h = '<section class="card"><div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px"><h2 style="margin:0;font-family:\'Noto Serif Thai\',serif;font-size:19px;font-weight:600">รายชื่อดองเวร</h2><span style="font-size:13px;color:#8A857C">' + items.length + ' รายการ</span></div><div style="max-height:320px;overflow-y:auto">';
    items.forEach(function (g, i) {
      var ds = dongDays(g);
      h += '<div class="lrow" style="padding:9px 2px"><span style="width:28px;font-size:12px;color:#8A857C;text-align:right;flex:none">' + (i + 1) + '</span><div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:3px"><span style="font-size:14px;line-height:1.4">' + esc(nm(g.key)) + '</span><span style="font-size:12px;color:#8A857C">' + dongRange(g) + ' · ขึ้นจริง ' + ds.length + ' วัน' + (ds.length ? ' (' + ds.join(', ') + ')' : '') + '</span></div></div>';
    });
    return h + '</div></section>';
  }
  function dongAdminHtml() {
    var f = st.form;
    var options = st.data.people.filter(function (p) { return p.section !== 'tr'; }).sort(function (a, b) { return ((E.CORE.indexOf(a.key) < 0 ? 1 : 0) - (E.CORE.indexOf(b.key) < 0 ? 1 : 0)) || (a.ord - b.ord); })
      .map(function (p) { return { id: p.key, label: p.name + ' · ' + (E.CORE.indexOf(p.key) >= 0 ? 'ชุดสลับ 4 คน' : SEC_LABEL[p.section]) }; });
    var ok = f.dKey && f.dFrom && f.dTo && f.dTo >= f.dFrom;
    var h = '<section class="card" style="gap:14px"><div><h2 style="margin:0;font-family:\'Noto Serif Thai\',serif;font-size:20px;font-weight:600">ดองเวร</h2><div style="margin-top:4px;font-size:13px;line-height:1.5;color:#8A857C">เลือกชื่อและวันที่ ระบบให้คนนั้นขึ้น สว. แทนคิวในวันนั้น คนที่ถึงคิวเดิมจะขยับไปรอบถัดไป เลือก 4 คนชุดสลับได้ด้วย แต่วันที่เป็นเวรของชุดสลับเองจะถูกข้าม</div></div>' +
      '<select class="fld" id="dgk">' + opt(options, f.dKey, 'เลือกชื่อ') + '</select>' +
      '<div style="display:flex;gap:12px"><div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:6px"><label for="dgf" style="font-size:14px;font-weight:500;color:#5D5A54">ตั้งแต่วันที่</label><input id="dgf" class="fld" type="date" value="' + esc(f.dFrom) + '" min="2026-12-01"></div>' +
      '<div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:6px"><label for="dgt" style="font-size:14px;font-weight:500;color:#5D5A54">ถึงวันที่</label><input id="dgt" class="fld" type="date" value="' + esc(f.dTo) + '" min="2026-12-01"></div></div>' +
      (f.dFrom && f.dTo && f.dTo < f.dFrom ? '<div style="font-size:13px;color:#8C2B2B">วันที่สิ้นสุดต้องไม่ก่อนวันที่เริ่ม</div>' : '') +
      '<button type="button" class="btn" data-act="adddong"' + (ok ? '' : ' disabled') + '>เพิ่มดองเวร</button>';
    var items = dongList();
    if (!items.length) h += '<div style="font-size:14px;color:#8A857C">ยังไม่มีรายการ</div>';
    items.forEach(function (g) {
      var ds = dongDays(g);
      h += '<div class="lrow" style="justify-content:space-between"><div style="display:flex;flex-direction:column;gap:3px;min-width:0"><span style="font-size:15px;font-weight:600">' + esc(nm(g.key)) + '</span><span style="font-size:13px;color:#5D5A54">' + dongRange(g) + ' · ขึ้นจริง ' + ds.length + ' วัน' + (ds.length ? ' (' + ds.join(', ') + ')' : '') + '</span></div><button type="button" class="del" data-act="deldong" data-v="' + esc(g.id) + '">ลบ</button></div>';
    });
    return h + '</section>';
  }

  /* ----- สลับเวร ----- */
  function swapList() { return (st.data.config.swap || []).slice().sort(function (a, b) { var x = a.da || a.db || '', y = b.da || b.db || ''; return x < y ? -1 : (x > y ? 1 : 0); }); }
  // วันที่คนนี้มีเวรขึ้นจริงล่วงหน้า (หลังวันที่ล็อก) ให้เลือกสลับ
  function dutyDates(key) {
    var t = todayAbsInfo(), a0 = E.absOfIso(iso(t.y, t.m, t.d)), lk = st.data.config.lock, lo = lk && lk.upTo ? E.absOfIso(lk.upTo) : 0, out = [];
    st.months.forEach(function (M) {
      if (!M.draft) return;
      for (var d = 1; d <= M.N; d++) {
        var a = M.base + d, v = M.svD[d];
        if (a < a0 || a <= lo || !v || (v.id !== key && v.ast !== key)) continue;
        out.push({ id: iso(M.y, M.m, d), label: thDate(iso(M.y, M.m, d)) + (v.ast === key ? ' · ผช.' : ' · สว.') });
      }
    });
    return out.slice(0, 60);
  }
  function swapText(w) {
    return esc(nm(w.a)) + (w.da ? ' (' + thDate(w.da) + ')' : '') + ' ⇄ ' + esc(nm(w.b)) + (w.db ? ' (' + thDate(w.db) + ')' : ' · รับเวรแทน');
  }
  function swapOk(w) {
    var okA = false, okB = !w.db;
    st.months.forEach(function (M) {
      if (!M.draft) return;
      for (var d = 1; d <= M.N; d++) {
        var v = M.svD[d], di = iso(M.y, M.m, d);
        if (v && w.da === di && (v.id === w.b || v.ast === w.b)) okA = true;
        if (v && w.db && w.db === di && (v.id === w.a || v.ast === w.a)) okB = true;
      }
    });
    return okA && okB;
  }
  function swapCard() {
    var items = swapList();
    if (!items.length) return '';
    var h = '<section class="card"><div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px"><h2 style="margin:0;font-family:\'Noto Serif Thai\',serif;font-size:19px;font-weight:600">รายชื่อสลับเวร</h2><span style="font-size:13px;color:#8A857C">' + items.length + ' รายการ</span></div><div style="max-height:320px;overflow-y:auto">';
    items.forEach(function (w, i) {
      h += '<div class="lrow" style="padding:9px 2px"><span style="width:28px;font-size:12px;color:#8A857C;text-align:right;flex:none">' + (i + 1) + '</span><div style="flex:1;min-width:0;font-size:14px;line-height:1.5">' + swapText(w) + '</div></div>';
    });
    return h + '</div></section>';
  }
  function swapAdminHtml() {
    var f = st.form;
    var people = st.data.people.filter(function (p) { return p.section !== 'tr'; }).sort(function (a, b) { return ((E.CORE.indexOf(a.key) < 0 ? 1 : 0) - (E.CORE.indexOf(b.key) < 0 ? 1 : 0)) || (a.ord - b.ord); })
      .map(function (p) { return { id: p.key, label: p.name + ' · ' + (E.CORE.indexOf(p.key) >= 0 ? 'ชุดสลับ 4 คน' : SEC_LABEL[p.section]) }; });
    var da = f.swA ? dutyDates(f.swA) : [], db = f.swB ? dutyDates(f.swB) : [];
    var ok = f.swA && f.swB && f.swA !== f.swB && f.swDa;
    var h = '<section class="card" style="gap:14px"><div><h2 style="margin:0;font-family:\'Noto Serif Thai\',serif;font-size:20px;font-weight:600">สลับเวร</h2><div style="margin-top:4px;font-size:13px;line-height:1.5;color:#8A857C">เลือกคนที่ 1 กับวันที่เขาเข้าเวร แล้วเลือกคนที่ 2 กับวันที่เขาเข้าเวร ระบบสลับตัวให้ทั้งสองวัน ถ้าคนที่ 2 ไม่ต้องไปเข้าเวรแทน เลือก "รับเวรแทนอย่างเดียว" ไม่กระทบคิวหมุนเวียน</div></div>' +
      '<select class="fld" id="swa">' + opt(people, f.swA, 'คนที่ 1') + '</select>' +
      '<select class="fld" id="swda">' + opt(da, f.swDa, f.swA ? (da.length ? 'วันที่คนที่ 1 เข้าเวร' : 'ไม่มีเวรล่วงหน้า') : 'เลือกคนที่ 1 ก่อน') + '</select>' +
      '<select class="fld" id="swb">' + opt(people, f.swB, 'คนที่ 2') + '</select>' +
      '<select class="fld" id="swdb">' + opt(db, f.swDb, f.swB ? 'รับเวรแทนอย่างเดียว' : 'เลือกคนที่ 2 ก่อน') + '</select>' +
      '<button type="button" class="btn" data-act="addswap"' + (ok ? '' : ' disabled') + '>เพิ่มสลับเวร</button>';
    var items = swapList();
    if (!items.length) h += '<div style="font-size:14px;color:#8A857C">ยังไม่มีรายการ</div>';
    items.forEach(function (w) {
      h += '<div class="lrow" style="justify-content:space-between"><div style="display:flex;flex-direction:column;gap:3px;min-width:0"><span style="font-size:14px;line-height:1.5">' + swapText(w) + '</span>' + (swapOk(w) ? '' : '<span style="font-size:12px;color:#8A857C">ไม่มีผลแล้ว (วันที่ผ่านไปหรือตารางเปลี่ยน)</span>') + '</div><button type="button" class="btn" style="flex:none;background:#fff;color:#8C2B2B;border:1px solid #D9C2B8" data-act="delswap" data-v="' + esc(w.id) + '">ลบ</button></div>';
    });
    return h + '</section>';
  }
  /* ----- รายชื่อลา / ลากิจ (หน้าหลัก) ----- */
  function leaveDays(l) { return Math.round((Date.parse(l.to) - Date.parse(l.from)) / 864e5) + 1; }
  function leaveCard(type, title) {
    var t = todayAbsInfo(), todayIso = iso(t.y, t.m, t.d);
    var items = st.data.leaves.filter(function (l) { return l.type === type; }).sort(function (a, b) { return a.from < b.from ? -1 : (a.from > b.from ? 1 : 0); });
    var ppl = {}, days = 0;
    items.forEach(function (l) { ppl[l.key] = 1; days += leaveDays(l); });
    var cls = type === 'ลา' ? 'lv' : 'bz';
    var h = '<section class="card"><div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px"><h2 style="margin:0;font-family:\'Noto Serif Thai\',serif;font-size:19px;font-weight:600">' + title + '</h2><span style="font-size:13px;color:#8A857C">' + Object.keys(ppl).length + ' คน · ' + days + ' วัน</span></div>';
    if (!items.length) h += '<div style="font-size:14px;color:#8A857C">ยังไม่มีรายการ</div>';
    h += '<div style="max-height:320px;overflow-y:auto">';
    items.forEach(function (l, i) {
      var state = l.to < todayIso ? ['ครบแล้ว', 'chip mut'] : (l.from <= todayIso ? ['กำลัง' + type, 'chip ' + (type === 'ลา' ? 'warn' : 'mut')] : ['ล่วงหน้า', 'chip ok']);
      h += '<div class="lrow" style="padding:9px 2px"><span style="width:28px;font-size:12px;color:#8A857C;text-align:right;flex:none">' + (i + 1) + '</span><div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:3px"><span style="font-size:14px;line-height:1.4">' + esc(nm(l.key)) + '</span><span style="font-size:12px;color:#8A857C">' + thDate(l.from) + (l.to > l.from ? ' – ' + thDate(l.to) : '') + ' · ' + leaveDays(l) + ' วัน</span></div><span class="' + state[1] + '" style="font-size:12px;padding:4px 10px;flex:none">' + state[0] + '</span></div>';
    });
    return h + '</div></section>';
  }
  function leaveStatsHtml(M) {
    var t0 = todayAbsInfo(), todayIso = iso(t0.y, t0.m, t0.d), flt = st.lvF || 'all';
    function statusOf(l) { return l.to < todayIso ? 'past' : (l.from > todayIso ? 'future' : 'now'); }
    var per = {}, nRec = 0;
    st.data.leaves.forEach(function (l) {
      var d;
      if (M) {
        var a1 = E.absOfIso(l.from), a2 = E.absOfIso(l.to), lo = Math.max(a1, M.base + 1), hi = Math.min(a2, M.base + M.N);
        d = hi >= lo ? hi - lo + 1 : 0;
      } else d = leaveDays(l);
      if (d <= 0) return;
      var sx = statusOf(l);
      if (flt !== 'all' && sx !== flt) return;
      var o = per[l.key] || (per[l.key] = { lvD: 0, lvN: 0, bzN: 0, n: 0, recs: [], lens: [] });
      if (l.type === 'ลา') { o.lvD += d; o.lvN++; o.lens.push(d); } else o.bzN++;
      o.n++; nRec++;
      o.recs.push({ from: l.from, to: l.to, type: l.type, d: d, s: sx });
    });
    var list = Object.keys(per).map(function (k) { var o = per[k]; o.k = k; o.recs.sort(function (a, b) { return a.from < b.from ? -1 : 1; }); return o; })
      .sort(function (a, b) { return (b.n - a.n) || (a.k < b.k ? -1 : 1); });
    var mx = 1; list.forEach(function (x) { if (x.n > mx) mx = x.n; });
    function tile(v, l) { return '<div style="background:#FAF7F2;border-radius:16px;padding:12px;display:flex;flex-direction:column;gap:2px"><div style="font-family:\'Noto Serif Thai\',serif;font-size:24px;font-weight:600;line-height:1.1">' + v + '</div><div style="font-size:12px;color:#8A857C;line-height:1.4">' + l + '</div></div>'; }
    function lvTxt(x) {
      var u = x.lens.filter(function (v, i, a) { return a.indexOf(v) === i; });
      return u.length === 1 ? 'ลา ' + u[0] + ' วัน ' + x.lvN + ' ครั้ง' : 'ลา ' + x.lvN + ' ครั้ง (' + x.lens.join(', ') + ' วัน)';
    }
    var SB = { past: ['ลาแล้ว', '#E3F0DF', '#3F6B35'], now: ['กำลังลา', '#E1ECF8', '#2F5D96'], future: ['ยังไม่ถึง', '#F8EAC8', '#8A6A1E'] };
    var h = '<section class="card" style="gap:14px"><div><h2 style="margin:0;font-family:\'Noto Serif Thai\',serif;font-size:19px;font-weight:600">สถิติการลา</h2><div style="margin-top:4px;font-size:12px;color:#8A857C">นับเป็นจำนวนครั้งที่ลา · แตะชื่อเพื่อดูวันที่ · รวมทุกส่วนและชุดสลับ 4 คน</div></div>' +
      '<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">' + tile(nRec, 'ครั้งที่ลาทั้งหมด') + tile(list.length, 'คนที่ลา') + '</div>';
    var FL = [['all', 'ทั้งหมด'], ['now', 'กำลังลาอยู่'], ['past', 'ลาแล้ว'], ['future', 'ยังไม่ถึง']];
    h += '<div style="display:flex;gap:6px;flex-wrap:wrap">' + FL.map(function (f) {
      var on = f[0] === flt;
      return '<button type="button" data-act="lvf" data-v="' + f[0] + '" style="border:0;cursor:pointer;font-family:inherit;font-size:12px;padding:6px 12px;border-radius:999px;background:' + (on ? '#2B2926' : '#F1ECE4') + ';color:' + (on ? '#fff' : '#5D5A54') + '">' + f[1] + '</button>';
    }).join('') + '</div>';
    if (!list.length) h += '<div style="font-size:14px;color:#8A857C">ยังไม่มีรายการลาในช่วงนี้</div>';
    st.openLv = st.openLv || {};
    list.forEach(function (x) {
      var open = !!st.openLv[x.k];
      h += '<div style="border-top:1px solid #F1ECE4;padding-top:12px;display:flex;flex-direction:column;gap:6px">' +
        '<button type="button" data-act="lvopen" data-v="' + esc(x.k) + '" style="all:unset;cursor:pointer;display:flex;flex-direction:column;gap:6px"><div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px"><div style="font-size:14px;line-height:1.5"><span style="color:#8A857C;display:inline-block;width:14px">' + (open ? '▾' : '▸') + '</span>' + esc(nm(x.k)) + '</div><div style="font-size:13px;font-weight:600;white-space:nowrap;text-align:right;line-height:1.5">' + (x.lvN ? lvTxt(x) : '') + (x.lvN && x.bzN ? '<br>' : '') + (x.bzN ? 'ลากิจ ' + x.bzN + ' ครั้ง' : '') + '</div></div>' +
        '<div style="display:flex;height:14px;border-radius:999px;overflow:hidden;background:#F1ECE4"><span style="width:' + (x.lvN / mx * 100).toFixed(1) + '%;background:#CFC8BB"></span><span style="width:' + (x.bzN / mx * 100).toFixed(1) + '%;background:#E3C98A"></span></div></button>' +
        '';
      if (open) {
        h += '<div style="display:flex;flex-direction:column;gap:6px;margin-top:2px">' + x.recs.map(function (r, i) {
          var sb = SB[r.s], rng = r.from === r.to ? thDate(r.from) : thDate(r.from) + ' – ' + thDate(r.to);
          return '<div style="display:flex;align-items:center;gap:8px;background:#FAF7F2;border-radius:12px;padding:8px 10px"><span style="font-size:12px;color:#8A857C;min-width:14px">' + (i + 1) + '</span><div style="flex:1;min-width:0"><div style="font-size:14px">' + rng + '</div><div style="font-size:12px;color:#8A857C">' + (r.type === 'ลา' ? 'ลา · ' + r.d + ' วัน' : 'ลากิจ') + '</div></div><span style="font-size:11px;padding:3px 10px;border-radius:999px;background:' + sb[1] + ';color:' + sb[2] + '">' + sb[0] + '</span></div>';
        }).join('') + '</div>';
      }
      h += '</div>';
    });
    h += '<div style="display:flex;flex-wrap:wrap;gap:6px 16px;font-size:12px;color:#5D5A54;border-top:1px solid #F1ECE4;padding-top:12px"><span><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:#CFC8BB;margin-right:6px"></span>ลา</span><span><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:#E3C98A;margin-right:6px"></span>ลากิจ</span></div></section>';
    return h;
  }
  function counts() {
    var c = { rot: 0, ch: 0, ltc: 0, mis: 0, tr: 0 };
    st.data.people.forEach(function (p) { c[p.section]++; });
    return c;
  }
  function headcountCard() {
    var c = counts(), total = st.data.people.length - c.tr;
    return '<section class="card" style="gap:12px"><div style="font-size:13px;color:#8A857C">กำลังพลทั้งหมด</div><div style="display:flex;align-items:baseline;gap:8px"><span style="font-family:\'Noto Serif Thai\',serif;font-size:40px;font-weight:600;line-height:1.1">' + total + '</span><span style="font-size:15px;color:#5D5A54">นาย</span></div>' + countTiles() +
      '<div style="font-size:12px;color:#8A857C;line-height:1.6">ยอดรวม = สิบเวร + ผช. + ชรก. + LTC + มีภารกิจ (ไม่รวมปรับย้ายแล้ว) · ลาและลากิจนับซ้อนกับส่วนอื่น ไม่ถูกรวมในยอด</div></section>';
  }
  function countTiles() {
    var t = todayAbsInfo(), todayIso = iso(t.y, t.m, t.d);
    var c = counts();
    var green = st.data.people.filter(function (p) { return p.section === 'rot' && !p.core && isGreen(p); }).length;
    var white = c.rot - green;
    function onLeave(type) {
      var now = {}, all = {};
      st.data.leaves.forEach(function (l) {
        if (l.type !== type) return;
        all[l.key] = 1;
        if (l.from <= todayIso && l.to >= todayIso) now[l.key] = 1;
      });
      return { now: Object.keys(now).length, all: Object.keys(all).length };
    }
    var lv = onLeave('ลา'), bz = onLeave('ลากิจ');
    var defs = [
      ['สิบเวร (สว.)', white, '#F9D6D6', '#7C1A1A', 'หมุนเวียน'],
      ['ผช.น.เวร (สว./ผช.)', green, '#CDE8D6', '#17492B', 'หมุนเวียน'],
      ['ชรก.', c.ch, '#F6E7D8', '#6B3F1E', ''],
      ['LTC', c.ltc, '#E6E0F4', '#3E2F7A', ''],
      ['มีภารกิจ', c.mis, '#D8E8F8', '#123F6B', ''],
      ['ปรับย้ายแล้ว', c.tr, '#EFE9DF', '#4F4C46', 'ไม่รวมในยอด'],
      ['ลา', lv.now, '#E9E5DC', '#4F4C46', 'กำลังลาวันนี้ · ทั้งหมด ' + lv.all + ' คน'],
      ['ลากิจ', bz.now, '#F3E6C8', '#6B4E0B', 'กำลังลากิจวันนี้ · ทั้งหมด ' + bz.all + ' คน']
    ];
    return '<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">' + defs.map(function (d) {
      return '<div style="background:' + d[2] + ';color:' + d[3] + ';border-radius:16px;padding:10px 12px;display:flex;flex-direction:column;gap:2px;min-width:0"><div style="font-size:12px;line-height:1.3;opacity:.9">' + d[0] + '</div><div style="font-family:\'Noto Serif Thai\',serif;font-size:24px;font-weight:600;line-height:1.15">' + d[1] + ' <span style="font-size:13px;font-family:inherit;font-weight:500">นาย</span></div>' + (d[4] ? '<div style="font-size:11px;line-height:1.3;opacity:.8">' + d[4] + '</div>' : '') + '</div>';
    }).join('') + '</div>';
  }
  function countLine(c) { return 'หมุนเวียน ' + c.rot + ' · ชรก. ' + c.ch + ' · LTC ' + c.ltc + ' · มีภารกิจ ' + c.mis + ' · ปรับย้ายแล้ว ' + c.tr; }
  function listCard(title, items, withSub) {
    var h = '<section class="card"><div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px"><h2 style="margin:0;font-family:\'Noto Serif Thai\',serif;font-size:19px;font-weight:600">' + title + '</h2><span style="font-size:13px;color:#8A857C">' + items.length + ' นาย</span></div>';
    if (!items.length) h += '<div style="font-size:14px;color:#8A857C">ยังไม่มีรายชื่อ</div>';
    h += '<div style="max-height:320px;overflow-y:auto">';
    items.forEach(function (p, i) {
      var sub = withSub ? (p.note ? 'ย้ายไป ' + p.note : 'ไม่ระบุหน่วยปลายทาง') : '';
      h += '<div class="lrow" style="padding:9px 2px"><span style="width:28px;font-size:12px;color:#8A857C;text-align:right;flex:none">' + (i + 1) + '</span><div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:1px"><span style="font-size:14px;line-height:1.4">' + esc(p.name) + '</span>' + (sub ? '<span style="font-size:12px;color:#8A857C">' + esc(sub) + '</span>' : '') + '</div></div>';
    });
    return h + '</div></section>';
  }
  function listCards() {
    return listCard('รายชื่อ ชรก.', secPeople('ch')) + listCard('รายชื่อ LTC', secPeople('ltc')) + listCard('มีภารกิจ', secPeople('mis')) + listCard('รายชื่อปรับย้าย', secPeople('tr'), true) +
      listCard('หมุนเข้าสิบเวร · สิบเวร (สว.)', bySec('rot', function (p) { return !isGreen(p); })) + listCard('หมุนเข้าสิบเวร · ผช.น.เวร (สว./ผช.)', bySec('rot', isGreen));
  }

  /* ----- สถิติ ----- */
  function statOf(M) {
    var out = {};
    M.rows.forEach(function (id) {
      var o = { sv: 0, sp: 0, bk: 0, lv: 0 };
      var t0 = todayAbsInfo(), lim = M.key < t0.key ? M.N : (M.key === t0.key ? Math.min(t0.d, M.N) : 0);
      for (var d = 1; d <= lim; d++) {
        var r = M.roleOf(id, d);
        if (r === 'sv') o.sv++; else if (r === 'sp') o.sp++; else if (r === 'bk') o.bk++; else if (r === 'lv' || r === 'bz') o.lv++;
      }
      out[id] = o;
    });
    return out;
  }
  function statsHtml() {
    var h = '<div class="mons">';
    st.months.forEach(function (m) { h += '<button type="button" class="mon' + (st.statM === m.key ? ' on' : '') + '" data-act="statm" data-v="' + m.key + '">' + m.short + (m.draft ? ' (ร่าง)' : '') + '</button>'; });
    h += '<button type="button" class="mon' + (st.statM === 'all' ? ' on' : '') + '" data-act="statm" data-v="all">รวมทั้งหมด</button></div>';
    var merged = {};
    st.months.forEach(function (M) {
      if (st.statM !== 'all' && st.statM !== M.key) return;
      var S = statOf(M);
      Object.keys(S).forEach(function (id) {
        var o = merged[id] || (merged[id] = { sv: 0, sp: 0, bk: 0, lv: 0 });
        ['sv', 'sp', 'bk', 'lv'].forEach(function (k) { o[k] += S[id][k]; });
      });
    });
    var plist = Object.keys(merged).filter(function (id) { return E.CORE.indexOf(id) < 0 && person(id); }).map(function (id) {
      var o = merged[id]; return { id: id, sv: o.sv, sp: o.sp, bk: o.bk, lv: o.lv, total: o.sv + o.sp + o.bk };
    }).filter(function (x) { return x.total > 0 || x.lv > 0; }).sort(function (a, b) { return (b.total - a.total) || (a.id < b.id ? -1 : 1); });
    var mx = 1; plist.forEach(function (x) { if (x.total > mx) mx = x.total; });
    var tSv = 0, tSp = 0, tBk = 0, tLv = 0, nP = 0;
    plist.forEach(function (x) { tSv += x.sv; tSp += x.sp; tBk += x.bk; tLv += x.lv; if (x.total > 0) nP++; });
    var tAll = tSv + tSp + tBk;
    function tile(v, l) { return '<div style="background:#fff;border-radius:20px;padding:14px 12px;box-shadow:0 4px 18px rgba(60,40,20,.06);display:flex;flex-direction:column;gap:2px"><div style="font-family:\'Noto Serif Thai\',serif;font-size:28px;font-weight:600;line-height:1.1">' + v + '</div><div style="font-size:12px;color:#8A857C;line-height:1.4">' + l + '</div></div>'; }
    h += '<section style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px">' + tile(tSv + tSp, 'วัน สว. (คนหมุนเวียน)') + tile(nP, 'คนที่เข้าเวร') + tile(tLv, 'วันลา/ลากิจ') + '</section>';
    // โดนัท
    var C = 2 * Math.PI * 44;
    var defs = [{ label: 'สิบเวร (สว.)', n: tSv, color: '#E8A3A3' }, { label: 'สว./ผช.', n: tSp, color: '#8CC7A0' }];
    var live = defs.filter(function (t) { return t.n > 0; }), cum = 0, segs = '';
    live.forEach(function (t) {
      var frac = t.n / (tAll || 1), dash = Math.max(0, frac * C - (live.length > 1 ? 2 : 0));
      segs += '<circle cx="60" cy="60" r="44" fill="none" stroke="' + t.color + '" stroke-width="16" stroke-dasharray="' + dash.toFixed(2) + ' ' + (C - dash).toFixed(2) + '" stroke-dashoffset="' + (-cum * C).toFixed(2) + '" transform="rotate(-90 60 60)"></circle>';
      cum += frac;
    });
    h += '<section class="card" style="gap:16px"><h2 style="margin:0;font-family:\'Noto Serif Thai\',serif;font-size:19px;font-weight:600">สัดส่วนประเภทเวร</h2><div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:20px">' +
      '<svg viewBox="0 0 120 120" width="168" height="168" role="img" aria-label="แผนภูมิโดนัทสัดส่วนประเภทเวร"><circle cx="60" cy="60" r="44" fill="none" stroke="#F1ECE4" stroke-width="16"></circle>' + segs +
      '<text x="60" y="62" text-anchor="middle" font-size="24" font-weight="600" fill="#2B2A28">' + tAll + '</text><text x="60" y="78" text-anchor="middle" font-size="9" fill="#8A857C">ครั้ง</text></svg>' +
      '<div style="display:flex;flex-direction:column;gap:10px;min-width:150px">' + defs.map(function (t) {
        return '<div style="display:flex;align-items:center;gap:10px;font-size:14px"><span style="width:14px;height:14px;border-radius:50%;background:' + t.color + ';flex:none"></span><span style="flex:1">' + t.label + '</span><b>' + t.n + '</b><span style="color:#8A857C;width:40px;text-align:right">' + (tAll ? Math.round(t.n / tAll * 100) : 0) + '%</span></div>';
      }).join('') + '</div></div></section>';
    // แท่งรายคน
    h += '<section class="card" style="gap:14px"><div><h2 style="margin:0;font-family:\'Noto Serif Thai\',serif;font-size:19px;font-weight:600">เข้าเวรกี่ครั้ง รายคน</h2><div style="margin-top:4px;font-size:12px;color:#8A857C">เรียงจากมากไปน้อย</div></div><div style="display:flex;flex-direction:column;gap:12px">';
    if (!plist.length) h += '<div style="font-size:14px;color:#8A857C">ยังไม่มีข้อมูล</div>';
    plist.forEach(function (x) {
      var pn = parts(x.id), pc = function (n) { return (n / mx * 100).toFixed(1); };
      h += '<div style="display:flex;flex-direction:column;gap:5px"><div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px"><div style="font-size:14px;line-height:1.3">' + (pn.rank ? '<span style="font-size:12px;color:#8A857C">' + esc(pn.rank) + '</span> ' : '') + '<b>' + esc(pn.first) + '</b> ' + esc(pn.last) + '</div><div style="font-size:14px;font-weight:600;white-space:nowrap">' + x.total + ' ครั้ง</div></div>' +
        '<div style="display:flex;height:14px;border-radius:999px;overflow:hidden;background:#F1ECE4"><span style="width:' + pc(x.sv) + '%;background:#E8A3A3"></span><span style="width:' + pc(x.sp) + '%;background:#8CC7A0"></span></div>' +
        (x.lv > 0 ? '<div style="font-size:12px;color:#8A857C">ลา ' + x.lv + ' วัน</div>' : '') + '</div>';
    });
    h += '</div><div style="display:flex;flex-wrap:wrap;gap:6px 16px;font-size:12px;color:#5D5A54;border-top:1px solid #F1ECE4;padding-top:12px"><span><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:#E8A3A3;margin-right:6px"></span>สว.</span><span><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:#8CC7A0;margin-right:6px"></span>สว./ผช.</span></div></section>';
    // เฉลี่ย
    var gS = 0, gN = 0, oS = 0, oN = 0;
    plist.forEach(function (x) { if (x.total <= 0) return; if (isGreen(person(x.id))) { gS += x.total; gN++; } else { oS += x.total; oN++; } });
    var gA = gN ? gS / gN : 0, oA = oN ? oS / oN : 0, aMax = Math.max(gA, oA, 1);
    function cmpRow(l, v, c) { return '<div style="display:flex;flex-direction:column;gap:5px"><div style="display:flex;justify-content:space-between;gap:8px;font-size:14px"><span>' + l + '</span><b>' + v.toFixed(1) + '</b></div><div style="height:18px;border-radius:999px;background:#F1ECE4;overflow:hidden"><div style="height:100%;width:' + (v / aMax * 100).toFixed(1) + '%;background:' + c + ';border-radius:999px"></div></div></div>'; }
    h += '<section class="card" style="gap:14px"><div><h2 style="margin:0;font-family:\'Noto Serif Thai\',serif;font-size:19px;font-weight:600">เฉลี่ยกี่ครั้งต่อคน</h2><div style="margin-top:4px;font-size:12px;color:#8A857C">เทียบสองกลุ่มในลิสต์หมุนเวียน</div></div>' +
      cmpRow('ทั่วไป · สว. (' + oN + ' คน)', oA, '#E8A3A3') + cmpRow('จ.ส.ต. · สว./ผช. (' + gN + ' คน)', gA, '#8CC7A0') + '</section>';
    // กำลังจะถึง
    var up = [], t = todayAbsInfo();
    st.months.forEach(function (M) {
      if (M.key < t.key) return;
      for (var d = (M.key === t.key ? t.d : 1); d <= M.N && up.length < 5; d++) {
        var v = M.svD[d];
        if (v) up.push('<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;border-top:1px solid #F1ECE4;padding-top:10px"><div style="min-width:0"><div style="font-size:12px;color:#8A857C">' + WDF[M.wd(d)] + ' ' + d + ' ' + M.short + '</div><div style="font-size:15px;font-weight:600;line-height:1.35">' + esc(nm(v.id)) + (v.ast ? ' + ' + esc(nm(v.ast)) + ' (ผช.)' : '') + '</div></div><span class="pill ' + v.type + '">' + (v.type === 'sp' ? 'สว./ผช.' : 'สว.') + '</span></div>');
      }
    });
    h += leaveStatsHtml(st.statM === 'all' ? null : st.model[st.statM]);
    h += '<section class="card"><h2 style="margin:0;font-family:\'Noto Serif Thai\',serif;font-size:19px;font-weight:600">เวรที่กำลังจะถึง</h2>' + up.join('') + '</section>';
    h += '<footer style="font-size:12px;color:#8A857C;line-height:1.6;padding:0 8px">นับเฉพาะวันที่ผ่านมาแล้วถึงวันนี้ ไม่นับล่วงหน้า · เฉพาะคนในลิสต์หมุนเวียน ไม่รวมชุดสลับ 4 คน</footer>';
    return h;
  }

  /* ----- แอดมิน ----- */
  function gateHtml() {
    return '<section class="card" style="padding:28px 20px;align-items:center;gap:16px;text-align:center"><div style="width:64px;height:64px;border-radius:50%;background:#F4EAE2;display:flex;align-items:center;justify-content:center"><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="#8C5A45" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"></rect><path d="M8 11V8a4 4 0 0 1 8 0v3"></path></svg></div>' +
      '<div><h2 style="margin:0;font-family:\'Noto Serif Thai\',serif;font-size:20px;font-weight:600">ส่วนของแอดมิน</h2><div style="margin-top:4px;font-size:13px;line-height:1.5;color:#8A857C">ใส่รหัสเพื่อแก้ไขตารางเวรและรายชื่อ</div></div>' +
      '<div style="width:100%;display:flex;flex-direction:column;gap:6px;text-align:left"><label for="pw" style="font-size:14px;font-weight:500;color:#5D5A54">รหัสแอดมิน</label><input id="pw" class="fld" type="password" autocomplete="current-password" placeholder="••••••">' +
      (st.adminErr ? '<div style="font-size:13px;color:#8C2B2B">' + esc(st.adminErr) + '</div>' : '') + '</div><button type="button" class="btn" style="width:100%" data-act="login">' + (st.busy ? 'กำลังตรวจสอบ…' : 'เข้าสู่ระบบ') + '</button>' +
      (DEMO ? '<div style="font-size:12px;color:#8A857C;line-height:1.5">โหมดทดลองใช้รหัส demo</div>' : '<div style="font-size:12px;color:#8A857C;line-height:1.5">ตรวจรหัสที่เซิร์ฟเวอร์ ใส่ผิดหลายครั้งจะถูกล็อกชั่วคราว</div>') + '</section>';
  }
  function doLogin() {
    var pw = ($('#pw') || {}).value || '';
    if (!pw || st.busy) return;
    st.busy = true; st.adminErr = ''; render();
    api('login', { password: pw }).then(function (r) {
      st.busy = false;
      if (r.ok) { st.token = r.token; try { sessionStorage.setItem('dr_token', r.token); } catch (e) {} st.adminErr = ''; }
      else if (r.error === 'locked') st.adminErr = 'ใส่รหัสผิดหลายครั้ง ถูกล็อกชั่วคราว รอประมาณ ' + (r.minutes || 15) + ' นาที';
      else st.adminErr = 'รหัสไม่ถูกต้อง' + (r.left != null ? ' (เหลือ ' + r.left + ' ครั้งก่อนถูกล็อก)' : '');
      render();
    }).catch(function () { st.busy = false; st.adminErr = 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้'; render(); });
  }
  function doLogout(silent) {
    var t = st.token; st.token = null;
    try { sessionStorage.removeItem('dr_token'); } catch (e) {}
    if (t && !silent) api('logout', { token: t });
    render();
  }
  function opt(items, sel, ph) {
    return '<option value="">' + ph + '</option>' + items.map(function (o) { return '<option value="' + esc(o.id) + '"' + (o.id === sel ? ' selected' : '') + '>' + esc(o.label) + '</option>'; }).join('');
  }
  /* ----- เลือกคนลา (หลายคน ทุกส่วน) ----- */
  function groupOf(p) {
    if (p.core) return 'ชุดสลับ 4 คน';
    if (p.section === 'rot') return isGreen(p) ? 'ผช. (จ.ส.ต. ขึ้นไป)' : 'หมุนเวียนสิบเวร (ทั่วไป)';
    return SEC_LABEL[p.section];
  }
  var GROUP_ORDER = ['ชุดสลับ 4 คน', 'หมุนเวียนสิบเวร (ทั่วไป)', 'ผช. (จ.ส.ต. ขึ้นไป)', 'ชรก.', 'LTC', 'มีภารกิจ', 'ปรับย้าย'];
  function lvListHtml() {
    var q = (st.form.lvq || '').trim(), groups = {};
    st.data.people.slice().sort(function (a, b) { return (+a.ord) - (+b.ord); }).forEach(function (p) {
      if (q && p.name.indexOf(q) < 0) return;
      (groups[groupOf(p)] = groups[groupOf(p)] || []).push(p);
    });
    var h = '';
    GROUP_ORDER.forEach(function (g) {
      if (!groups[g]) return;
      h += '<div style="font-size:12px;color:#8A857C;padding:10px 0 4px;letter-spacing:.02em">' + g + ' · ' + groups[g].length + '</div>';
      groups[g].forEach(function (p) {
        var on = st.form.leaveKeys.indexOf(p.key) >= 0;
        h += '<label style="display:flex;align-items:center;gap:12px;min-height:44px;font-size:15px;cursor:pointer"><input type="checkbox" data-lk="' + esc(p.key) + '"' + (on ? ' checked' : '') + ' style="width:20px;height:20px;accent-color:#8C5A45;flex:none"><span>' + esc(p.name) + '</span></label>';
      });
    });
    return h || '<div style="padding:14px 0;font-size:14px;color:#8A857C">ไม่พบชื่อที่ค้นหา</div>';
  }
  function selCountText() {
    var n = st.form.leaveKeys.length;
    return n ? 'เลือกแล้ว ' + n + ' คน' : 'ยังไม่ได้เลือกชื่อ';
  }
  function leaveValid() { var f = st.form; return f.leaveKeys.length > 0 && f.from && f.to && f.to >= f.from; }
  function leaveSummary() {
    var f = st.form, n = f.leaveKeys.length;
    if (f.from && f.to && f.to < f.from) return 'วันที่สิ้นสุดต้องไม่ก่อนวันที่เริ่ม';
    if (!leaveValid()) return 'เลือกชื่อ ประเภท และช่วงวันที่';
    var who = n === 1 ? nm(f.leaveKeys[0]) : n + ' คน';
    return who + ' · ' + f.leaveType + ' ' + (Math.round((Date.parse(f.to) - Date.parse(f.from)) / 864e5) + 1) + ' วัน (' + thDate(f.from) + (f.to > f.from ? ' – ' + thDate(f.to) : '') + ')';
  }
  function paintLeaveForm() {
    var c = $('#lvsel'), sm = $('#lvsum'), bt = $('#lvadd');
    if (c) c.textContent = selCountText();
    if (sm) sm.textContent = leaveSummary();
    if (bt) bt.disabled = !leaveValid();
  }
  function adminHtml() {
    var c = counts(), total = st.data.people.length - c.tr, tgt = parseInt(st.data.config.target, 10);
    var diff = 'ใส่ยอดกำลังพลที่ถูกต้อง', ok = false;
    if (tgt >= 0) { if (total === tgt) { diff = 'ตรงยอด ' + tgt + ' นาย'; ok = true; } else if (total > tgt) diff = 'เกินยอดอยู่ ' + (total - tgt) + ' นาย · ยังไม่ได้กรอกปรับย้าย หรือมีชื่อซ้ำ'; else diff = 'ขาดจากยอดอยู่ ' + (tgt - total) + ' นาย · อาจมีชื่อที่ลบไปเกิน'; }
    var f = st.form;
    var h = '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:0 6px"><span style="font-size:13px;color:#8A857C">เข้าสู่ระบบแอดมินอยู่ · <span id="savemsg">' + esc(st.saveMsg) + '</span></span><button type="button" class="del" style="color:#5D5A54" data-act="logout">ออกจากระบบ</button></div>';
    h += '<section class="card"><h2 style="margin:0;font-family:\'Noto Serif Thai\',serif;font-size:20px;font-weight:600">ตรวจยอดกำลังพล</h2><div style="display:flex;align-items:baseline;gap:8px"><span style="font-family:\'Noto Serif Thai\',serif;font-size:40px;font-weight:600;line-height:1.1">' + total + '</span><span style="font-size:15px;color:#5D5A54">นาย ในระบบ</span></div>' +
      countTiles() + '<div style="display:flex;flex-direction:column;gap:6px"><label for="tg" style="font-size:14px;font-weight:500;color:#5D5A54">ยอดกำลังพลที่ถูกต้อง</label><input id="tg" class="fld" type="number" inputmode="numeric" value="' + esc(st.data.config.target) + '"></div>' +
      '<span class="chip ' + (ok ? 'ok' : 'warn') + '" style="align-self:flex-start">' + diff + '</span></section>';
    var lk = st.data.config.lock, lkTxt = lk && lk.upTo ? 'ล็อกแล้วถึงวันที่ ' + thDate(lk.upTo) : 'ยังไม่ได้ล็อก (ล็อกได้ตั้งแต่ 2 ธ.ค. 69 เป็นต้นไป)';
    h += '<section class="card" style="gap:12px"><div><h2 style="margin:0;font-family:\'Noto Serif Thai\',serif;font-size:20px;font-weight:600">ล็อกตารางที่ผ่านมาแล้ว</h2><div style="margin-top:4px;font-size:13px;color:#8A857C;line-height:1.5">เวรของวันที่ผ่านมาแล้วจะไม่ขยับ แม้มีการลา ปรับย้าย หรือเพิ่มคนภายหลัง ระบบล็อกถึงเมื่อวานให้อัตโนมัติทุกครั้งที่แอดมินแก้ข้อมูล</div></div>' +
      '<span class="chip ' + (lk && lk.upTo ? 'ok' : 'mut') + '" style="align-self:flex-start">' + lkTxt + '</span>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn" style="flex:1;min-width:150px" data-act="locknow">ล็อกถึงเมื่อวานตอนนี้</button>' +
      (lk && lk.upTo ? '<button type="button" class="btn" style="flex:1;min-width:150px;background:#fff;color:#8C2B2B;border:1px solid #D9C2B8" data-act="unlock">ปลดล็อกทั้งหมด</button>' : '') + '</div></section>';
    h += gsBox();
    // ลา
    var summ = leaveSummary();
    var valid = leaveValid();
    h += '<section class="card" style="gap:16px"><div><h2 style="margin:0;font-family:\'Noto Serif Thai\',serif;font-size:20px;font-weight:600">เพิ่มวันลา</h2><div style="margin-top:4px;font-size:13px;line-height:1.5;color:#8A857C">ระบบจะตัดชื่อออกจากคิวตลอดช่วงลา แล้วนำกลับเข้าคิวเป็นคนแรกเมื่อครบกำหนด</div></div>' +
      '<div style="display:flex;flex-direction:column;gap:8px"><label for="lvq" style="font-size:14px;font-weight:500;color:#5D5A54">เลือกชื่อ (เลือกได้หลายคน ทุกส่วน)</label><input id="lvq" class="fld" type="text" placeholder="พิมพ์ค้นหาชื่อ" value="' + esc(f.lvq) + '" autocomplete="off"><div id="lvsel" style="font-size:13px;color:#8C5A45">' + selCountText() + '</div><div id="lvlist" style="max-height:280px;overflow-y:auto;border:1px solid #E3DCCF;border-radius:16px;padding:4px 12px">' + lvListHtml() + '</div></div>' +
      '<div style="display:flex;flex-direction:column;gap:6px"><span style="font-size:14px;font-weight:500;color:#5D5A54">ประเภท</span><div style="display:flex;gap:8px"><button type="button" class="ty' + (f.leaveType === 'ลา' ? ' on' : '') + '" data-act="ltype" data-v="ลา">ลา</button><button type="button" class="ty' + (f.leaveType === 'ลากิจ' ? ' on' : '') + '" data-act="ltype" data-v="ลากิจ">ลากิจ</button></div></div>' +
      '<div style="display:flex;gap:12px"><div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:6px"><label for="ff" style="font-size:14px;font-weight:500;color:#5D5A54">ตั้งแต่วันที่</label><input id="ff" class="fld" type="date" value="' + esc(f.from) + '" min="2026-12-01"></div>' +
      '<div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:6px"><label for="ft" style="font-size:14px;font-weight:500;color:#5D5A54">ถึงวันที่</label><input id="ft" class="fld" type="date" value="' + esc(f.to) + '" min="2026-12-01"></div></div>' +
      '<div id="lvsum" style="font-size:14px;color:#5D5A54;background:#F4EAE2;border-radius:14px;padding:10px 14px;line-height:1.5">' + esc(summ) + '</div><button type="button" id="lvadd" class="btn" data-act="addleave"' + (valid ? '' : ' disabled') + '>เพิ่มรายการ</button></section>';
    // รายการลา
    h += '<section style="display:flex;flex-direction:column;gap:10px"><h2 style="margin:0 0 0 6px;font-family:\'Noto Serif Thai\',serif;font-size:19px;font-weight:600">รายการลา</h2>';
    if (!st.data.leaves.length) h += '<div style="background:#fff;border-radius:20px;padding:18px;font-size:14px;color:#8A857C;line-height:1.5;box-shadow:0 4px 18px rgba(60,40,20,.05)">ยังไม่มีรายการลา</div>';
    st.data.leaves.slice().sort(function (a, b) { return a.from < b.from ? -1 : 1; }).forEach(function (l) {
      var days = Math.round((Date.parse(l.to) - Date.parse(l.from)) / 864e5) + 1;
      h += '<div style="background:#fff;border-radius:20px;padding:14px 16px;display:flex;align-items:center;justify-content:space-between;gap:12px;box-shadow:0 4px 18px rgba(60,40,20,.05)"><div style="display:flex;flex-direction:column;gap:4px;min-width:0"><div style="font-size:15px;font-weight:600">' + esc(nm(l.key)) + '</div><div style="display:flex;align-items:center;gap:8px;font-size:13px;color:#5D5A54"><span class="pill ' + (l.type === 'ลา' ? 'lv' : 'bz') + '">' + (l.type === 'ลา' ? 'ลา' : 'ลากิจ') + '</span><span>' + thDate(l.from) + (l.to > l.from ? ' – ' + thDate(l.to) : '') + ' · ' + days + ' วัน</span></div></div><button type="button" class="del" data-act="delleave" data-v="' + esc(l.id) + '">ลบ</button></div>';
    });
    h += '</section>';
    h += dongAdminHtml();
    h += swapAdminHtml();
    // เพิ่มคน
    h += '<section class="card" style="gap:12px"><div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px"><h2 style="margin:0;font-family:\'Noto Serif Thai\',serif;font-size:20px;font-weight:600">เพิ่มคน</h2><span style="font-size:13px;color:#8A857C">กำลังพลใหม่</span></div>' +
      '<div style="font-size:12px;line-height:1.5;color:#8A857C">ใส่ยศ ชื่อ นามสกุล แล้วเลือกว่าจะอยู่ส่วนไหน ถ้าเข้ารายชื่อหมุนเวียน ชื่อจะต่อท้ายคิว</div>' +
      '<input id="nn" class="fld" type="text" placeholder="เช่น ส.ท.ชื่อ นามสกุล" value="' + esc(f.nName) + '"><select id="nd" class="fld">' +
      [['rotw', 'หมุนเวียนสิบเวร (ทั่วไป)'], ['rotg', 'หมุนเวียนสิบเวร (จ.ส.ต.ขึ้นไป สว./ผช.)'], ['ch', 'ชรก.'], ['ltc', 'LTC'], ['mis', 'มีภารกิจ']].map(function (o) { return '<option value="' + o[0] + '"' + (f.nDest === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>' +
      (f.nErr ? '<div style="font-size:13px;color:#8C2B2B">' + esc(f.nErr) + '</div>' : '') + '<button type="button" class="btn" data-act="addperson">เพิ่มคน</button></section>';
    h += '<div style="padding:4px 8px 0 8px;font-size:13px;line-height:1.6;color:#8A857C">ส่วนด้านล่าง: ชื่อหนึ่งอยู่ได้ส่วนเดียว เลือกชื่อเข้าส่วนไหน ชื่อจะย้ายออกจากส่วนเดิมและถูกตัดออกจากคิวสิบเวรอัตโนมัติ</div>';
    var defs = [['tr', 'ปรับย้าย', 'เลือกชื่อแล้วระบบตัดออกจากรายชื่อหมุนเข้าเวรทันที และหักออกจากยอดกำลังพล'], ['ch', 'รายชื่อ ชรก.', 'ผู้ที่อยู่ใน ชรก. ไม่เข้าคิวสิบเวร'], ['ltc', 'รายชื่อ LTC', 'เลือกชื่อเข้ารายชื่อ LTC ชื่อจะถูกตัดออกจากคิวสิบเวร'], ['mis', 'มีภารกิจ', 'เลือกชื่อแล้วตัดออกจากคิวสิบเวรทันที กด "จบภารกิจ" เมื่อเสร็จ ชื่อจะกลับเข้าคิว']];
    var RET = { mis: 'จบภารกิจ', tr: 'ยกเลิก' };
    defs.forEach(function (d) {
      var k = d[0], items = secPeople(k);
      var options = st.data.people.filter(function (p) { return p.section !== k; }).sort(function (a, b) { return a.ord - b.ord; }).map(function (p) { return { id: p.key, label: p.name + ' · ' + SEC_LABEL[p.section] }; });
      h += '<section class="card" style="gap:14px"><div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px"><h2 style="margin:0;font-family:\'Noto Serif Thai\',serif;font-size:20px;font-weight:600">' + d[1] + '</h2><span style="font-size:13px;color:#8A857C">' + items.length + ' นาย</span></div><div style="font-size:12px;line-height:1.5;color:#8A857C">' + d[2] + '</div>';
      if (k === 'tr') h += '<input class="fld" type="text" id="trn" aria-label="ย้ายไป" placeholder="ย้ายไป (ไม่บังคับ) เช่น ชื่อหน่วยปลายทาง" value="' + esc(f.trNote) + '">';
      h += '<div style="display:flex;gap:8px"><select class="fld" data-pick="' + k + '">' + opt(options, f.pick[k], 'เลือกชื่อ') + '</select><button type="button" class="btn" style="padding:0 18px;flex:none" data-act="moveto" data-v="' + k + '">ย้ายเข้า</button></div>';
      if (!items.length) h += '<div style="font-size:14px;color:#8A857C">ยังไม่มีรายชื่อ</div>';
      h += '<div style="max-height:360px;overflow-y:auto;border-top:1px solid #F1ECE4">';
      items.forEach(function (p, i) {
        var sub = k === 'tr' ? (p.note ? 'ย้ายไป ' + p.note : 'ไม่ระบุหน่วยปลายทาง') : '';
        h += '<div class="lrow"><span style="width:28px;font-size:12px;color:#8A857C;text-align:right;flex:none">' + (i + 1) + '</span><div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:1px"><span style="font-size:14px;line-height:1.4">' + esc(p.name) + '</span>' + (sub ? '<span style="font-size:12px;color:#8A857C">' + esc(sub) + '</span>' : '') + '</div>' +
          (home(p) !== k ? '<button type="button" class="del" style="color:#5D5A54;padding:0 12px;font-size:13px" data-act="ret" data-v="' + esc(p.key) + '">' + (RET[k] || 'นำออก') + '</button>' : '') +
          (E.CORE.indexOf(p.key) < 0 ? '<button type="button" class="del" style="padding:0 12px;font-size:13px" data-act="delperson" data-v="' + esc(p.key) + '">ลบ</button>' : '') + '</div>';
      });
      h += '</div></section>';
    });
    // เปลี่ยนรหัส
    h += '<section class="card" style="gap:12px"><h2 style="margin:0;font-family:\'Noto Serif Thai\',serif;font-size:20px;font-weight:600">เปลี่ยนรหัสแอดมิน</h2>' +
      '<input id="op" class="fld" type="password" placeholder="รหัสปัจจุบัน" autocomplete="current-password"><input id="np" class="fld" type="password" placeholder="รหัสใหม่ (อย่างน้อย 6 ตัว)" autocomplete="new-password">' +
      (f.pwMsg ? '<div style="font-size:13px;color:#5D5A54">' + esc(f.pwMsg) + '</div>' : '') + '<button type="button" class="btn" data-act="chpw">เปลี่ยนรหัส</button></section>';
    return h;
  }

  /* ---------- เหตุการณ์ ---------- */
  function yesterdayIso() {
    var t = bkkToday(), dt = new Date(Date.UTC(t.y, t.m, t.d - 1));
    return iso(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate());
  }
  // ล็อกตารางถึงเมื่อวาน (เก็บเวรที่ผ่านมาแล้วไว้ตายตัว) — เริ่มได้ตั้งแต่ 1 ธ.ค. 2569
  function autoLock() {
    try {
      var y = yesterdayIso();
      if (y < '2026-12-01') return false;
      var lk = st.data.config.lock;
      if (lk && lk.upTo >= y) return false;
      var L = E.capture(st.data.people, st.data.leaves, st.data.config, y);
      if (L) { st.data.config.lock = L; return true; }
    } catch (e) { }
    return false;
  }
  function mutate(fn, msg) {
    autoLock();
    fn(); setData(st.data); render(); persist(); if (msg) toast(msg);
  }
  function maxOrd() { return st.data.people.reduce(function (m, p) { return Math.max(m, +p.ord || 0); }, 0); }
  function bind() {
    var app = $('#app');
    var q = $('#q');
    if (q) q.oninput = function () {
      st.q = q.value;
      var M = curMonth();
      $('#results').innerHTML = resultsHtml(M);
      var g = $('#gridscroll'), sl = g.scrollLeft, stp = g.scrollTop;
      g.innerHTML = gridHtml(M); g.scrollLeft = sl; g.scrollTop = stp;
    };
    var pw = $('#pw'); if (pw) pw.onkeydown = function (e) { if (e.key === 'Enter') doLogin(); };
    var tg = $('#tg'); if (tg) tg.onchange = function () { st.data.config.target = parseInt(tg.value, 10) || 0; render(); persist(); };
    var lvq = $('#lvq'); if (lvq) lvq.oninput = function () { st.form.lvq = lvq.value; $('#lvlist').innerHTML = lvListHtml(); };
    var lvl = $('#lvlist'); if (lvl) lvl.onchange = function (e) {
      var k = e.target.getAttribute('data-lk'); if (!k) return;
      var arr = st.form.leaveKeys, i = arr.indexOf(k);
      if (e.target.checked && i < 0) arr.push(k); else if (!e.target.checked && i >= 0) arr.splice(i, 1);
      paintLeaveForm();
    };
    var ff = $('#ff'); if (ff) ff.onchange = function () { st.form.from = ff.value; if (!st.form.to || st.form.to < ff.value) st.form.to = ff.value; render(); };
    var ft = $('#ft'); if (ft) ft.onchange = function () { st.form.to = ft.value; render(); };
    var dgk = $('#dgk'); if (dgk) dgk.onchange = function () { st.form.dKey = dgk.value; render(); };
    var dgf = $('#dgf'); if (dgf) dgf.onchange = function () { st.form.dFrom = dgf.value; if (!st.form.dTo || st.form.dTo < dgf.value) st.form.dTo = dgf.value; render(); };
    var dgt = $('#dgt'); if (dgt) dgt.onchange = function () { st.form.dTo = dgt.value; render(); };
    var swa = $('#swa'); if (swa) swa.onchange = function () { st.form.swA = swa.value; st.form.swDa = ''; render(); };
    var swda = $('#swda'); if (swda) swda.onchange = function () { st.form.swDa = swda.value; render(); };
    var swb = $('#swb'); if (swb) swb.onchange = function () { st.form.swB = swb.value; st.form.swDb = ''; render(); };
    var swdb = $('#swdb'); if (swdb) swdb.onchange = function () { st.form.swDb = swdb.value; render(); };
    var nn = $('#nn'); if (nn) nn.oninput = function () { st.form.nName = nn.value; st.form.nErr = ''; };
    var nd = $('#nd'); if (nd) nd.onchange = function () { st.form.nDest = nd.value; };
    var trn = $('#trn'); if (trn) trn.oninput = function () { st.form.trNote = trn.value; };
    var picks = app.querySelectorAll('[data-pick]');
    for (var i = 0; i < picks.length; i++) (function (el) { el.onchange = function () { st.form.pick[el.getAttribute('data-pick')] = el.value; }; })(picks[i]);
    var btns = app.querySelectorAll('[data-act]');
    for (var j = 0; j < btns.length; j++) (function (b) { b.onclick = function () { act(b.getAttribute('data-act'), b.getAttribute('data-v')); }; })(btns[j]);
  }
  function act(a, v) {
    var f = st.form;
    if (a === 'tab') { st.tab = v; if (v === 'view') st._scrollTo = st.sel; render(); }
    else if (a === 'month') { st.mkey = v; var M = st.model[v], t = todayAbsInfo(); st.sel = (M.key === t.key) ? t.d : 1; st._scrollTo = st.sel; render(); }
    else if (a === 'day') { st.sel = +v; render(); }
    else if (a === 'statm') { st.statM = v; render(); }
    else if (a === 'login') doLogin();
    else if (a === 'logout') doLogout();
    else if (a === 'locknow') {
      if (yesterdayIso() < '2026-12-01') { toast('ล็อกได้ตั้งแต่ 2 ธ.ค. 69 เป็นต้นไป'); return; }
      var did = autoLock(); setData(st.data); render(); if (did) persist(); toast(did ? 'ล็อกถึงเมื่อวานแล้ว' : 'ล็อกถึงเมื่อวานอยู่แล้ว');
    }
    else if (a === 'unlock') {
      if (!window.confirm('ปลดล็อกทั้งหมด? ตารางที่ผ่านมาแล้วจะคำนวณใหม่ตามข้อมูลปัจจุบัน และอาจเปลี่ยนไป')) return;
      delete st.data.config.lock; setData(st.data); render(); persist(); toast('ปลดล็อกแล้ว');
    }
    else if (a === 'gsall') syncSheets(true);
    else if (a === 'lvf') { st.lvF = v; render(); }
    else if (a === 'lvopen') { st.openLv = st.openLv || {}; st.openLv[v] = !st.openLv[v]; render(); }
    else if (a === 'ltype') { f.leaveType = v; render(); }
    else if (a === 'addleave') {
      if (!leaveValid()) return;
      var cnt = f.leaveKeys.length;
      mutate(function () {
        f.leaveKeys.forEach(function (k, i) { st.data.leaves.push({ id: 'l' + Date.now().toString(36) + i, key: k, type: f.leaveType, from: f.from, to: f.to }); });
        f.from = ''; f.to = ''; f.leaveKeys = []; f.lvq = '';
      }, 'เพิ่มรายการลา ' + cnt + ' คนแล้ว');
    }
    else if (a === 'adddong') {
      if (!f.dKey || !f.dFrom || !f.dTo || f.dTo < f.dFrom) return;
      mutate(function () {
        var c = st.data.config; c.dong = (c.dong || []).slice();
        c.dong.push({ id: 'g' + Date.now().toString(36), key: f.dKey, from: f.dFrom, to: f.dTo });
        f.dKey = ''; f.dFrom = ''; f.dTo = '';
      }, 'เพิ่มดองเวรแล้ว');
    }
    else if (a === 'addswap') {
      if (!f.swA || !f.swB || f.swA === f.swB || !f.swDa) return;
      mutate(function () {
        var c = st.data.config; c.swap = (c.swap || []).slice();
        c.swap.push({ id: 'w' + Date.now().toString(36), a: f.swA, da: f.swDa, b: f.swB, db: f.swDb || '' });
        f.swA = ''; f.swDa = ''; f.swB = ''; f.swDb = '';
      }, 'เพิ่มสลับเวรแล้ว');
    }
    else if (a === 'delswap') mutate(function () { st.data.config.swap = (st.data.config.swap || []).filter(function (w) { return w.id !== v; }); });
    else if (a === 'deldong') mutate(function () { st.data.config.dong = (st.data.config.dong || []).filter(function (g) { return g.id !== v; }); });
    else if (a === 'delleave') mutate(function () { st.data.leaves = st.data.leaves.filter(function (l) { return l.id !== v; }); });
    else if (a === 'addperson') {
      var n = (f.nName || '').trim().replace(/\s+/g, ' ');
      if (!n) { f.nErr = 'ใส่ชื่อก่อน'; return render(); }
      var dup = st.data.people.filter(function (p) { return p.name === n; })[0];
      if (dup) { f.nErr = 'มีชื่อนี้อยู่แล้วในส่วน ' + SEC_LABEL[dup.section]; return render(); }
      var d = f.nDest;
      mutate(function () {
        st.data.people.push({ key: 'n' + Date.now().toString(36), name: n, section: (d === 'rotw' || d === 'rotg') ? 'rot' : d, queue: d === 'rotw' ? 'w' : (d === 'rotg' ? 'g' : ''), core: 0, note: '', ord: maxOrd() + 1 });
        f.nName = ''; f.nErr = '';
      }, 'เพิ่มคนแล้ว');
    }
    else if (a === 'moveto') {
      var key = f.pick[v]; if (!key) return;
      mutate(function () {
        var p = st.byKey[key]; p.section = v; p.note = v === 'tr' ? (f.trNote || '').trim() : '';
        f.pick[v] = ''; if (v === 'tr') f.trNote = '';
      });
    }
    else if (a === 'ret') mutate(function () { var p = st.byKey[v]; p.section = home(p); p.note = ''; });
    else if (a === 'delperson') {
      if (!confirm('ลบชื่อนี้ออกจากระบบ? (ถ้าแค่ปรับย้าย ให้ใช้ "ย้ายเข้า" ที่การ์ดปรับย้ายแทน)')) return;
      mutate(function () { st.data.people = st.data.people.filter(function (p) { return p.key !== v; }); st.data.leaves = st.data.leaves.filter(function (l) { return l.key !== v; }); st.data.config.dong = (st.data.config.dong || []).filter(function (g) { return g.key !== v; }); st.data.config.swap = (st.data.config.swap || []).filter(function (w) { return w.a !== v && w.b !== v; }); });
    }
    else if (a === 'chpw') {
      var op = ($('#op') || {}).value, np = ($('#np') || {}).value;
      api('changePassword', { token: st.token, oldPassword: op, newPassword: np }).then(function (r) {
        f.pwMsg = r.ok ? 'เปลี่ยนรหัสแล้ว' : (r.error === 'wrong_password' ? 'รหัสปัจจุบันไม่ถูกต้อง' : (r.error === 'too_short' ? 'รหัสใหม่สั้นเกินไป' : (r.error === 'demo' ? 'โหมดทดลองเปลี่ยนรหัสไม่ได้' : 'เปลี่ยนรหัสไม่สำเร็จ')));
        render();
      });
    }
  }

  /* ---------- เริ่มต้น ---------- */
  function start() {
    api('state', null, 'GET').then(function (r) {
      var state = DEMO ? r.state : (r.state || r);
      if (!state || !state.people) throw new Error('bad state');
      setData(state);
      var t = todayAbsInfo();
      st.mkey = st.model[t.key] ? t.key : '2026-12';
      st.sel = st.model[st.mkey].key === t.key ? t.d : 1;
      st.statM = 'all'; st._scrollTo = st.sel;
      render();
    }).catch(function () {
      $('#app').innerHTML = '<div class="sk">โหลดข้อมูลไม่สำเร็จ ลองรีเฟรชหน้านี้อีกครั้ง</div>';
    });
  }
  start();
})();

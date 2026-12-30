/* =====================================================================
 * Daily Inspection Route (일일 점검 경로) v1.0.0
 * 에스텍 그룹 사업장 점검 경로 — 카카오맵 주화면 · 구간별 실제 출발/도착 · 운행거리 · 통행료 · 차량일지 엑셀
 * 통합 로그인(에스텍 Supabase) · 기록은 기본 「본인만 보기」 · 본인/제작자가 특정인에게 공개·제한
 * Designed & Developed by Rat Rae Choi
 * ===================================================================== */
(function () {
'use strict';
const APP = { code: 'stdr', name: 'Daily Inspection Route (일일 점검 경로)', ver: '1.5.3',
  web: 'https://sadness500-boop.github.io/Daily-Inspection-Route/',
  apk: 'https://github.com/sadness500-boop/Daily-Inspection-Route/releases/download/app-latest/stdr-latest.apk',
  main: 'https://sadness500-boop.github.io/S-Tec-Operations-and-Sales-Integrated-Management-System/',
  manual: 'https://sadness500-boop.github.io/Daily-Inspection-Route/manuals/Daily-Inspection-Route_사용자매뉴얼.pdf',
  credit: 'Designed & Developed by Rat Rae Choi' };
const SB_CFG = { url: 'https://mnsuebexlzhvomxhrear.supabase.co', key: 'sb_publishable_QAD9rHyR_zI8Oyl30VuXqw_tDof_Ctx' };
const KAKAO_JS = '8453c0a68310133484b3b92ed0f0a1f7';   // 카카오맵 JavaScript 키(도메인 제한 공개키 — https://sadness500-boop.github.io 에서만 동작). 서버 설정(dr_config)이 있으면 그 값이 우선
const SESSION_KEY = 'stec_auth_session';          // 통합관리 시스템과 같은 로그인 저장 키 — 한 번 로그인으로 함께 열림
const QS = new URLSearchParams(location.search);
const DEMO = QS.get('demo') === '1';

/* ---------- 이동수단 ---------- */
const MODES = {
  walk:    { n: '도보',     c: '#0ca678', api: 'walk',    v: 4.5 },
  transit: { n: '대중교통', c: '#7048e8', api: 'transit', v: 22 },
  bike:    { n: '자전거',   c: '#f08c00', api: 'bicycle', v: 15 },
  moto:    { n: '오토바이', c: '#e8590c', api: 'navi', ct: 7, v: 38 },
  car:     { n: '자동차',   c: '#1c7ed6', api: 'navi', ct: 1, v: 45 },
  light:   { n: '경차',     c: '#0c8599', api: 'navi', ct: 6, v: 45 },
  van:     { n: '승합차',   c: '#364fc7', api: 'navi', ct: 1, v: 42 },
  bus:     { n: '대형버스', c: '#c2255c', api: 'navi', ct: 3, v: 40 } };
const OWN = ['bike', 'moto', 'car', 'light', 'van', 'bus'];
const BASES = [['walk', '🚶 도보'], ['transit', '🚌 대중교통'], ['own', '🚗 자차']];
const BR_COL = { '동부': '#1c7ed6', '서부': '#2f9e44', '남부': '#e8590c', '중부': '#7048e8' };
const LET = i => { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };

/* ---------- 도구 ---------- */
const $ = id => document.getElementById(id);
const E = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => ymd(new Date());
const nowHM = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const toMin = s => { if (!s) return null; const m = String(s).match(/(\d{1,2}):(\d{2})/); return m ? +m[1] * 60 + +m[2] : null; };
const hm = m => { if (m == null || m === '' || isNaN(m)) return ''; m = Math.round(m); return `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`; };
const durTxt = s => { if (s == null || isNaN(s)) return '-'; s = Math.round(s / 60); const h = Math.floor(s / 60); return h ? `${h}시간 ${s % 60}분` : `${s}분`; };
const won = n => (Math.round(n || 0)).toLocaleString('ko-KR');
const km1 = n => (Math.round((n || 0) * 10) / 10).toLocaleString('ko-KR', { maximumFractionDigits: 1 });
const R = 6371000, rad = Math.PI / 180;
const hav = (a, b) => { const dl = (b.lat - a.lat) * rad, dg = (b.lng - a.lng) * rad, x = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dg / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
const dA = (a, b) => hav({ lat: a[0], lng: a[1] }, { lat: b[0], lng: b[1] });
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } };
const jGet = (k, d) => { try { return JSON.parse(lsGet(k)) ?? d; } catch (e) { return d; } };
const uid = () => Math.random().toString(36).slice(2, 9);
let toastT;
function toast(m, ms = 2600) { let t = document.querySelector('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); } t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.remove(), ms); }
window.toast = toast;
const norm = s => String(s || '').replace(/\(주\)|㈜|주식회사|\s|[()\-·.,]/g, '').replace(/엔/g, '앤').replace(/사원주택아파트|사원주택/g, '사택').toLowerCase();
function dice(a, b) { a = norm(a); b = norm(b); if (!a || !b) return 0; if (a === b) return 1; if (a.includes(b) || b.includes(a)) return 0.9; const bg = s => { const o = {}; for (let i = 0; i < s.length - 1; i++) { const k = s.slice(i, i + 2); o[k] = (o[k] || 0) + 1; } return o; }; const x = bg(a), y = bg(b); let n = 0, t = 0; for (const k in x) { t += x[k]; if (y[k]) n += Math.min(x[k], y[k]); } for (const k in y) t += y[k]; return t ? 2 * n / t : 0; }

/* ---------- 상태 ---------- */
const S = { me: null, owner: false, view: null, date: today(), route: null, places: [], prefs: { base: 'own', veh: 'car', branch: '' },
  cfg: { kakao_js: '' }, cache: {}, noEdge: false, cur: -1, two: { a: null, b: null, mode: '', dep: '' }, siteOn: true, tab: 'day' };
let SB = null;

/* ---------- 사업장 데이터(사업장 현황 지도) ---------- */
const PLACES0 = [];
PLACES0.push({ key: 'hq', kind: 'hq', name: STEC.hq.name, addr: STEC.hq.addr, lat: STEC.hq.lat, lng: STEC.hq.lng });
STEC.branches.forEach(b => PLACES0.push({ key: 'br:' + b.key, kind: 'branch', br: b.key, name: b.name, addr: b.addr, lat: b.lat, lng: b.lng }));
STEC.sites.forEach(s => PLACES0.push({ key: 'site:' + s.id, kind: 'site', br: s.br, name: s.name, addr: s.addr, lat: s.lat, lng: s.lng, s }));
const ALIAS = { '본사': 'hq', '에스텍베스트본사': 'hq', '울과대서부': 'br:동부', '동부지사': 'br:동부', '서부지사': 'br:서부', '남부지사': 'br:남부', '중부지사': 'br:중부', '울과대동부': 'site:15', '울산과학대동부': 'site:15' };
const byKey = k => PLACES0.find(p => p.key === k);
function matchPlace(name) {
  const n = norm(name); if (!n) return null;
  if (ALIAS[n]) { const p = byKey(ALIAS[n]); if (p) return p; }
  let best = null, sc = 0;
  for (const p of [...S.places.map(x => ({ ...x, kind: 'place' })), ...PLACES0]) {
    const d = dice(name, p.name) + (S.prefs.branch && p.br === S.prefs.branch ? 0.05 : 0);
    if (d > sc) { sc = d; best = p; }
  }
  return sc >= 0.55 ? best : null;
}
const ptOf = p => p ? { name: p.name, lat: p.lat, lng: p.lng, addr: p.addr || '', key: p.key || '', kind: p.kind || 'place' } : null;

/* =====================================================================
 * 지도: 카카오맵(주화면) — 키가 없거나 불러오지 못하면 기본 지도(OpenStreetMap)
 * ===================================================================== */
let M = null;
function kakaoAdapter(el) {
  const K = kakao.maps, m = new K.Map(el, { center: new K.LatLng(35.35, 129.15), level: 9 }), LL = p => new K.LatLng(p[0], p[1]);
  m.addControl(new K.ZoomControl(), K.ControlPosition.RIGHT);
  m.addControl(new K.MapTypeControl(), K.ControlPosition.TOPRIGHT);
  const geo = K.services ? new K.services.Geocoder() : null, ps = K.services ? new K.services.Places() : null;
  return { kind: 'kakao', raw: m,
    line(p, o) { const l = new K.Polyline({ map: m, path: p.map(LL), strokeColor: o.color, strokeWeight: o.weight || 6, strokeOpacity: o.opacity ?? .9, strokeStyle: o.dash ? 'shortdash' : 'solid', zIndex: o.z || 2 }); return { set: q => l.setPath(q.map(LL)), remove: () => l.setMap(null) }; },
    overlay(lat, lng, el, z, yA) { const ov = new K.CustomOverlay({ map: m, position: LL([lat, lng]), content: el, xAnchor: .5, yAnchor: yA ?? .5, zIndex: z || 3, clickable: true }); return { move: (a, b) => ov.setPosition(LL([a, b])), remove: () => ov.setMap(null), show: v => ov.setMap(v ? m : null) }; },
    fit(p) { if (!p.length) return; const b = new K.LatLngBounds(); p.forEach(q => b.extend(LL(q))); const st = document.body.classList.contains('stack'); st ? m.setBounds(b, 50, 50, 50, 40) : m.setBounds(b, 70, 40, 100, 440); },
    center(a, b, lv) { m.setCenter(LL([a, b])); if (lv) m.setLevel(lv); },
    pan(a, b) { m.panTo(LL([a, b])); },
    onClick(cb) { K.event.addListener(m, 'click', e => cb(e.latLng.getLat(), e.latLng.getLng())); },
    relayout() { m.relayout(); },
    near() { return m.getLevel() <= 6; }, onZoom(cb) { K.event.addListener(m, 'zoom_changed', cb); },
    async addr(lat, lng) { if (!geo) return ''; return new Promise(r => geo.coord2Address(lng, lat, (res, st) => r(st === K.services.Status.OK && res[0] ? (res[0].road_address?.address_name || res[0].address?.address_name || '') : ''))); },
    async search(q, near) { if (!ps) return []; return new Promise(r => ps.keywordSearch(q, (res, st) => r(st === K.services.Status.OK ? res.slice(0, 12).map(x => ({ name: x.place_name, addr: x.road_address_name || x.address_name, lat: +x.y, lng: +x.x, kind: 'search', cat: x.category_group_name })) : []), near ? { location: LL(near), sort: K.services.SortBy.ACCURACY } : {})); } };
}
function leafletAdapter(el) {
  const m = L.map(el, { zoomControl: false }).setView([35.35, 129.15], 10);
  L.control.zoom({ position: 'bottomright' }).addTo(m);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(m);
  const LV = lv => Math.max(5, 19 - lv);
  return { kind: 'osm', raw: m,
    line(p, o) { const l = L.polyline(p, { color: o.color, weight: o.weight || 6, opacity: o.opacity ?? .9, dashArray: o.dash ? '8 10' : null }).addTo(m); return { set: q => l.setLatLngs(q), remove: () => l.remove() }; },
    overlay(lat, lng, el, z, yA) { const mk = L.marker([lat, lng], { icon: L.divIcon({ className: '', html: '', iconSize: null }), zIndexOffset: (z || 3) * 100 }).addTo(m); const w = document.createElement('div'); w.style.transform = `translate(-50%,${yA === 1 ? '-100%' : '-50%'})`; w.appendChild(el); mk.getElement().appendChild(w); return { move: (a, b) => mk.setLatLng([a, b]), remove: () => mk.remove(), show: v => v ? mk.addTo(m) : mk.remove() }; },
    fit(p) { if (!p.length) return; const st = document.body.classList.contains('stack'); m.fitBounds(p, st ? { padding: [40, 40], maxZoom: 16 } : { paddingTopLeft: [440, 80], paddingBottomRight: [70, 110], maxZoom: 16 }); },
    center(a, b, lv) { m.setView([a, b], lv ? LV(lv) : m.getZoom()); },
    pan(a, b) { m.panTo([a, b]); },
    onClick(cb) { m.on('click', e => cb(e.latlng.lat, e.latlng.lng)); },
    relayout() { m.invalidateSize(); },
    near() { return m.getZoom() >= 13; }, onZoom(cb) { m.on('zoomend', cb); },
    async addr() { return ''; }, async search() { return []; } };
}
const loadScript = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
async function initMap() {
  const key = (QS.get('kakao') || S.cfg.kakao_js || lsGet('stdr_kakao_js') || KAKAO_JS || '').trim();
  if (key) {
    try {
      await loadScript(`https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(key)}&autoload=false&libraries=services`);
      await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('timeout')), 9000); kakao.maps.load(() => { clearTimeout(t); res(); }); });
      M = kakaoAdapter($('map')); mapNote(''); return;
    } catch (e) {
      mapNote('<b>카카오맵을 불러오지 못했습니다.</b> 카카오 개발자 사이트 → 내 애플리케이션 → 플랫폼 → Web 사이트 도메인에 <b>https://sadness500-boop.github.io</b> 가 등록되어 있는지, JavaScript 키가 맞는지 확인하세요. 지금은 기본 지도로 표시합니다.');
    }
  } else {
    mapNote(S.owner ? '<b>카카오맵 키가 아직 없습니다.</b> 상단 「🛠 제작자 관리 › 카카오맵·서버」에서 JavaScript 키를 한 번 등록하면 모든 사용자 화면이 카카오맵으로 바뀝니다.' : '<b>기본 지도로 표시 중</b> — 제작자가 카카오맵 키를 등록하면 카카오맵으로 바뀝니다.');
  }
  const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css'; document.head.appendChild(css);
  try { await loadScript('https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js'); M = leafletAdapter($('map')); }
  catch (e) {   /* v1.5.1 지도를 하나도 못 불러와도(인터넷 차단 · 오프라인) 경로 기록 · 계산 화면은 그대로 쓰도록 빈 지도로 */
    M = nullAdapter(); mapNote('<b>지도를 불러오지 못했습니다</b> — 인터넷 연결을 확인하세요. 경로 기록 · 거리 입력은 그대로 쓸 수 있습니다.');
  }
}
function nullAdapter() { const no = () => ({ set() { }, remove() { } });
  return { kind: 'none', raw: null, line: no, overlay: no, fit() { }, center() { }, pan() { }, onClick() { }, relayout() { }, near() { return false; }, onZoom() { },
    async addr() { return ''; }, async search() { return []; } }; }
function mapNote(h) { const n = $('mapNote'); n.classList.toggle('hidden', !h); n.innerHTML = h + (h ? ' <button class="sm" id="bNoteX">닫기</button>' : ''); const x = $('bNoteX'); if (x) x.onclick = () => n.classList.add('hidden'); $('mtools').style.top = h ? (n.offsetHeight + 74) + 'px' : '66px'; }

/* ---------- 사업장 표시 ---------- */
let siteOv = [], infoOv = null;
function el(html, cls) { const d = document.createElement('div'); if (cls) d.className = cls; d.innerHTML = html; return d; }
function drawSites() {
  siteOv.forEach(o => o.remove()); siteOv = [];
  if (!S.siteOn) return;
  PLACES0.forEach(p => {
    const d = el(p.kind === 'hq' ? '본' : p.kind === 'branch' ? '지' : '', 'dot ' + (p.kind === 'hq' ? 'hq' : p.kind === 'branch' ? 'br' : ''));
    if (p.kind === 'site') d.style.background = BR_COL[p.br] || '#555';
    d.title = p.name; d.onclick = ev => { ev.stopPropagation(); showInfo(p); };
    siteOv.push(M.overlay(p.lat, p.lng, withLabel(d, p.name, p.kind), p.kind === 'site' ? 3 : 4));
  });
  S.places.forEach(p => { const d = el('', 'dot pl'); d.title = p.name + ' (내 장소)'; d.onclick = ev => { ev.stopPropagation(); showInfo({ ...p, kind: 'place' }); }; siteOv.push(M.overlay(p.lat, p.lng, withLabel(d, p.name, 'place'), 4)); });
  zoomLabels();
}
/* 지도를 확대하면(카카오맵 레벨 6 이하) 사업장 이름이 점 아래에 보임 */
const shortName = n => String(n || '').replace(/^\s*(주식회사|㈜|\(주\))\s*/, '').replace(/\s*(주식회사|㈜|\(주\))\s*$/, '').trim();
function withLabel(d, name, kind) { const w = el('', 'spt ' + (kind || '')); w.appendChild(d); w.appendChild(el(E(shortName(name)), 'dl')); return w; }
let zoomHooked = false;
function zoomLabels() { if (!M || !M.near) return; $('map').classList.toggle('lbls', M.near()); if (!zoomHooked) { zoomHooked = true; M.onZoom(() => $('map').classList.toggle('lbls', M.near())); } }
function showInfo(p) {
  if (infoOv) infoOv.remove();
  const s = p.s;
  const box = el(`<button class="x" aria-label="닫기">✕</button><b>${E(p.name)}</b><div style="color:var(--mut)">${E(p.addr || '')}</div>
    ${s ? `<div>${E(s.br)}지사 · ${E(s.work || '')} · ${E(s.type || '')} · ${s.total || 0}명${s.mgr ? ' · 담당 ' + E(s.mgr) + ' ' + E(s.pos || '') : ''}</div>` : ''}
    ${p.kind === 'hq' ? '<div>에스텍베스트 본사</div>' : ''}
    <div class="btns">${S.view ? '' : '<button class="sm grn" data-a="from">출발지로</button><button class="sm red" data-a="to">도착지로</button>'}<button class="sm" data-a="ta">두 지점 ①</button><button class="sm" data-a="tb">두 지점 ②</button></div>`, 'minfo');
  box.querySelector('.x').onclick = () => { infoOv.remove(); infoOv = null; };
  box.onclick = ev => { ev.stopPropagation(); const a = ev.target.dataset.a; if (!a) return; const pt = ptOf(p);
    if (a === 'from' || a === 'to') { const L = S.route.legs; let i = S.cur >= 0 ? S.cur : -1; if (i < 0) { const j = L.findIndex(l => !l[a]); i = j; } setLegPoint(i >= 0 ? i : null, a, pt); }
    else { S.two[a === 'ta' ? 'a' : 'b'] = pt; setTab('two'); }
    infoOv.remove(); infoOv = null; };
  infoOv = M.overlay(p.lat, p.lng, box, 9, 1.15);
}

/* =====================================================================
 * 카카오 경로: ① Supabase Edge Function(dr-route) ② 이 기기의 REST 키 ③ 직선 추정
 * ===================================================================== */
const KURL = { navi: 'https://apis-navi.kakaomobility.com/v1/directions', walk: 'https://dapi.kakao.com/v2/routing/walk',
  bicycle: 'https://dapi.kakao.com/v2/routing/bicycle', transit: 'https://dapi.kakao.com/v2/routing/publictraffic' };
const RCACHE = jGet('stdr_rcache', {});
async function kakaoCall(api, query) {
  const ck = api + '|' + JSON.stringify(query);
  if (RCACHE[ck]) return RCACHE[ck];
  let j = null;
  if (SB && !DEMO && !S.noEdge) {
    try { const r = await SB.functions.invoke('dr-route', { body: { api, query } }); if (!r.error && r.data && !r.data.error) j = r.data; else S.noEdge = true; }
    catch (e) { S.noEdge = true; }
  }
  if (!j) {
    const key = lsGet('stdr_rest');
    if (!key) return null;
    const q = new URLSearchParams(); Object.entries(query).forEach(([k, v]) => q.set(k, v));
    const r = await fetch(KURL[api] + '?' + q, { headers: { Authorization: 'KakaoAK ' + key } });
    if (r.status === 401 || r.status === 403) { toast('카카오 REST 키를 확인하세요 (' + r.status + ')'); return null; }
    j = await r.json().catch(() => null);
  }
  if (j) { RCACHE[ck] = j; const ks = Object.keys(RCACHE); if (ks.length > 300) delete RCACHE[ks[0]]; lsSet('stdr_rcache', JSON.stringify(RCACHE)); }
  return j;
}
function deepNum(o, re) { let v = null; (function walk(x) { if (!x || typeof x !== 'object' || v != null) return; for (const k in x) { if (re.test(k) && typeof x[k] === 'number') { v = x[k]; return; } walk(x[k]); } })(o); return v; }
async function routeFor(mode, a, b) {
  const m = MODES[mode] || MODES.car, est = () => {
    const d = hav(a, b) * (mode === 'walk' ? 1.2 : 1.25) / 1000;
    return { km: d, sec: d / m.v * 3600, toll: 0, path: [[a.lat, a.lng], [b.lat, b.lng]], src: 'est' };
  };
  try {
    if (m.api === 'navi') {
      const j = await kakaoCall('navi', { origin: `${a.lng},${a.lat}`, destination: `${b.lng},${b.lat}`, priority: 'RECOMMEND', car_type: m.ct, car_fuel: 'GASOLINE', summary: 'false' });
      const r = j?.routes?.[0];
      if (r && r.result_code === 0) { const p = []; r.sections.forEach(s => (s.roads || []).forEach(rd => { for (let i = 0; i + 1 < rd.vertexes.length; i += 2) p.push([rd.vertexes[i + 1], rd.vertexes[i]]); }));
        return { km: r.summary.distance / 1000, sec: r.summary.duration, toll: r.summary.fare?.toll || 0, taxi: r.summary.fare?.taxi || 0, path: p.length > 1 ? p : est().path, src: 'kakao' }; }
      if (r && r.result_code) return { ...est(), note: r.result_msg || '' };
    } else if (m.api === 'walk' || m.api === 'bicycle') {
      const j = await kakaoCall(m.api, { start_x: a.lng, start_y: a.lat, end_x: b.lng, end_y: b.lat });
      if (j && j.status === 'OK' && j.route) { const p = []; (j.route.legs || []).forEach(l => (l.steps || []).forEach(s => (s.path?.points || []).forEach(q => p.push([q[1], q[0]]))));
        return { km: (j.route.properties?.totalDistance || 0) / 1000, sec: j.route.properties?.totalTime || 0, toll: 0, path: p.length > 1 ? p : est().path, src: 'kakao' }; }
    } else if (m.api === 'transit') {
      const j = await kakaoCall('transit', { start_x: a.lng, start_y: a.lat, end_x: b.lng, end_y: b.lat });
      const r = j?.routes?.[0] || j?.route;
      if (r) { const p = []; (function walk(x) { if (!x || typeof x !== 'object') return; if (x.path && Array.isArray(x.path.points)) x.path.points.forEach(q => p.push([q[1], q[0]])); for (const k in x) if (k !== 'path') walk(x[k]); })(r);
        const dist = deepNum(r, /^(total)?distance$/i), time = deepNum(r, /^(total)?time$/i), fare = deepNum(r, /fare|payment|cost/i);
        if (dist || time) return { km: (dist || hav(a, b) * 1.3) / 1000, sec: time || 0, toll: 0, fare: fare || 0, path: p.length > 1 ? p : est().path, src: 'kakao' }; }
    }
  } catch (e) { console.warn(e); }
  return est();
}

/* =====================================================================
 * 로그인 (에스텍 통합 로그인)
 * ===================================================================== */
const REASON = { no_app_access: '이 계정에는 「일일 점검 경로」 사용 권한이 아직 없습니다. 제작자에게 요청하세요.', app_expired: '이 프로그램 사용기한이 지났습니다.',
  account: '계정이 승인 대기·차단·만료 상태입니다.', org_closed: '소속 조직에 이 프로그램이 열려 있지 않습니다.', trial_locked: '체험 계정은 다른 프로그램을 선택했습니다.', no_profile: '계정 정보가 없습니다.' };
function gate(html) { const g = $('gate'); g.classList.remove('hidden'); g.style.backgroundImage = `url(${ASSET.heroAnim})`;
  $('gbox').innerHTML = `<div class="gb"><img src="${ASSET.icon}" alt=""><div><b>Daily Inspection Route</b><small>일일 점검 경로 · 에스텍 통합 로그인</small></div></div>${html}<div class="sign">${APP.credit}</div>`; }
function viewLogin(msg) {
  gate(`<form id="fLogin"><label>아이디(이메일)</label><input id="lEmail" type="email" autocomplete="username" required value="${E(lsGet('stec_last_email') || '')}">
    <label>비밀번호</label><input id="lPw" type="password" autocomplete="current-password" required>
    <div class="msg ${msg ? '' : 'hidden'}" id="lMsg">${E(msg || '')}</div>
    <button class="pri" style="width:100%;margin-top:14px;min-height:44px" id="lBtn">로그인</button></form>
    <div class="links"><a href="${APP.main}" target="_blank" rel="noopener">가입 신청 · 비밀번호 찾기 ›</a><a href="?demo=1">미리보기(데모)</a></div>
    <p style="font-size:12px;color:#5f6b7d;margin:10px 0 0">에스텍 통합관리 시스템과 같은 아이디를 씁니다. 통합관리 시스템에 로그인되어 있으면 바로 열립니다.</p>`);
  $('fLogin').onsubmit = async ev => { ev.preventDefault(); const b = $('lBtn'); b.disabled = true; b.textContent = '확인 중…';
    const { error } = await SB.auth.signInWithPassword({ email: $('lEmail').value.trim(), password: $('lPw').value });
    if (error) { b.disabled = false; b.textContent = '로그인'; const m = $('lMsg'); m.classList.remove('hidden'); m.textContent = /invalid/i.test(error.message) ? '아이디 또는 비밀번호가 맞지 않습니다.' : '로그인하지 못했습니다: ' + error.message; return; }
    lsSet('stec_last_email', $('lEmail').value.trim()); afterLogin(); };
}
async function afterLogin() {
  gate('<p style="text-align:center;padding:20px 0">접속 확인 중…</p>');
  let me = null;
  const w = await SB.rpc('dr_whoami');
  if (!w.error && w.data) me = w.data;
  else { const { data: { user } } = await SB.auth.getUser(); const p = await SB.from('profiles').select('id,name,email,dept,role,status').eq('id', user.id).maybeSingle(); me = p.data || { id: user.id, name: user.email, email: user.email, role: 'user' }; me.owner = me.role === 'owner' && me.status === 'active'; }
  const ac = await SB.rpc('app_check', { p_app: APP.code });
  if (!ac.error && ac.data && ac.data.ok === false && !me.owner) {
    gate(`<p style="font-size:15px"><b>사용할 수 없습니다</b></p><p>${E(REASON[ac.data.reason] || ac.data.reason)}</p><button class="pri" id="gOut" style="width:100%">다른 계정으로 로그인</button>`);
    $('gOut').onclick = async () => { await SB.auth.signOut({scope:'local'}); viewLogin(); }; return;
  }
  S.me = me; S.owner = !!me.owner;
  const c = await SB.from('dr_config').select('k,v');
  if (!c.error) (c.data || []).forEach(r => S.cfg[r.k] = r.v);
  const pl = await SB.from('dr_places').select('places,prefs').eq('owner', me.id).maybeSingle();
  if (pl.data) { S.places = pl.data.places || []; Object.assign(S.prefs, pl.data.prefs || {}); }
  else { const lc = jGet('stdr_local_' + me.id, null); if (lc) { S.places = lc.places || []; Object.assign(S.prefs, lc.prefs || {}); } }
  if (!S.prefs.branch) S.prefs.branch = (['동부', '서부', '남부', '중부'].find(b => (me.dept || '').includes(b)) || '');
  $('gate').classList.add('hidden');
  start();
}
async function logout() { if (DEMO) { location.href = location.pathname; return; } await SB.auth.signOut({scope:'local'}); location.reload(); }

/* =====================================================================
 * 기록 불러오기·저장 (서버 dr_routes — 기본 본인만, 로컬 캐시)
 * ===================================================================== */
const ownerId = () => S.view ? S.view.id : S.me.id;
const cacheKey = id => 'stdr_cache_' + id;
function cacheGet(id) { return S.cache[id] || (S.cache[id] = jGet(cacheKey(id), {})); }
function newRoute(date) { return { date, base: S.prefs.base, veh: S.prefs.veh, legs: [], memo: '' }; }
async function loadDay() {
  const id = ownerId(), d = S.date, c = cacheGet(id);
  let r = c[d] ? JSON.parse(JSON.stringify(c[d])) : null;
  if (!DEMO && SB) {
    const q = await SB.from('dr_routes').select('data,updated_at').eq('owner', id).eq('route_date', d).maybeSingle();
    /* v1.5.3 이 기기에서 고쳤는데 서버에 아직 못 올린 기록(_local)이 서버 것보다 새것이면 이 기기 것을 쓰고 다시 올림 */
    const keepLocal = !S.view && r && r._local && (!q.data || String(r.updated || '') > String(q.data.updated_at || ''));
    if (!q.error) r = keepLocal ? r : q.data ? q.data.data : (S.view ? null : r && r._local ? r : null);
    if (!q.error && keepLocal) setTimeout(pushDay, 1200);
    else if (S.view) toast('기록을 불러오지 못했습니다 — 보기 권한이 없거나 연결 오류');
  }
  S.route = r || newRoute(d); S.route.date = d; S.cur = -1;
  if (S.tab !== 'day') setTab('day'); else renderPanel();
  drawRoute(true); summary();
  if (S.route.legs.some(l => l.from?.lat != null && l.to?.lat != null && !l.path)) calcAll();
  loadTrack(d).then(() => { drawTrack(); if (!S.view && TRK.pts.length) autoLegs(); });
}
let saveT;
function save() {
  if (S.view) return;
  const r = S.route; r.updated = new Date().toISOString();
  const c = cacheGet(S.me.id); c[r.date] = { ...r, _local: true }; lsSet(cacheKey(S.me.id), JSON.stringify(c));
  clearTimeout(saveT); saveT = setTimeout(pushDay, 900);
}
async function pushDay() {
  if (DEMO || !SB) return;
  const r = S.route, t = totals(r);
  const empty = !r.legs.length && !r.memo;
  const q = empty ? await SB.from('dr_routes').delete().eq('owner', S.me.id).eq('route_date', r.date)
    : await SB.from('dr_routes').upsert({ owner: S.me.id, route_date: r.date, data: { ...r, _local: undefined }, km: Math.round(t.km * 10) / 10, toll: t.toll, legs: r.legs.length, updated_at: new Date().toISOString() });
  if (q.error) toast('서버 저장 실패 — 이 기기에 보관했다가 다시 올립니다: ' + q.error.message);
  else { const c = cacheGet(S.me.id); if (c[r.date]) { delete c[r.date]._local; lsSet(cacheKey(S.me.id), JSON.stringify(c)); } }
}
async function savePlaces() {
  lsSet('stdr_local_' + (S.me?.id || 'x'), JSON.stringify({ places: S.places, prefs: S.prefs }));
  if (!DEMO && SB) await SB.from('dr_places').upsert({ owner: S.me.id, places: S.places, prefs: S.prefs, updated_at: new Date().toISOString() });
}
async function routesBetween(id, from, to) {
  const out = {};
  const c = cacheGet(id); Object.keys(c).forEach(d => { if (d >= from && d <= to) out[d] = c[d]; });
  if (!DEMO && SB) { const q = await SB.from('dr_routes').select('route_date,data').eq('owner', id).gte('route_date', from).lte('route_date', to).order('route_date');
    if (!q.error) (q.data || []).forEach(x => out[x.route_date] = x.data); }
  return out;
}
async function recordedDates(id) {
  const set = new Set(Object.keys(cacheGet(id)).filter(d => (cacheGet(id)[d].legs || []).length));
  if (!DEMO && SB) { const q = await SB.from('dr_routes').select('route_date').eq('owner', id).order('route_date', { ascending: false }).limit(90); if (!q.error) (q.data || []).forEach(x => set.add(x.route_date)); }
  return [...set].sort().reverse();
}

/* =====================================================================
 * 구간 계산·합계
 * ===================================================================== */
const legMode = (r, l) => l.mode || (r.base === 'own' ? r.veh : r.base);
function totals(r) {
  let km = 0, toll = 0, first = null, last = null;
  (r.legs || []).forEach(l => { km += +(l.kmM ?? l.km ?? 0) || 0; toll += +(l.tollM ?? l.toll ?? 0) || 0;
    const d = toMin(l.dep), a = toMin(l.arr) ?? (d != null && l.sec ? d + l.sec / 60 : null);
    if (d != null && (first == null || d < first)) first = d; if (a != null && (last == null || a > last)) last = a; });
  return { km, toll, first, last, n: (r.legs || []).length };
}
async function calcLeg(i, quiet) {
  const r = S.route, l = r.legs[i]; if (!l || !l.from || !l.to || l.from.lat == null || l.to.lat == null) return;
  if (l.src === 'gps' && !l.fromFixed && !l.toFixed) return;   // GPS로 기록된 구간은 실제 이동 경로·km를 그대로 둠
  const mode = legMode(r, l), key = [mode, l.from.lat, l.from.lng, l.to.lat, l.to.lng].join(',');
  if (l.ck === key && l.path) return;
  const res = await routeFor(mode, l.from, l.to);
  Object.assign(l, { km: Math.round(res.km * 10) / 10, toll: res.toll || 0, fare: res.fare || 0, sec: res.sec, path: simplify(res.path), src: res.src, ck: key });
  if (!quiet) { save(); renderPanel(); drawRoute(); summary(); }
}
async function calcAll(force) {
  const r = S.route; for (let i = 0; i < r.legs.length; i++) { if (force) r.legs[i].ck = ''; await calcLeg(i, true); }
  save(); renderPanel(); drawRoute(true); summary();
}
function simplify(p, tol = 8) {   // 저장 용량을 줄이려고 경로 점을 8m 기준으로 솎아 냄
  if (!p || p.length < 3) return p; const out = [p[0]];
  for (let i = 1; i < p.length - 1; i++) if (dA(out[out.length - 1], p[i]) > tol) out.push([+p[i][0].toFixed(6), +p[i][1].toFixed(6)]);
  out.push(p[p.length - 1]); return out;
}
function setLegPoint(i, end, pt) {
  const r = S.route; if (S.view) return;
  if (i == null) { r.legs.push(newLeg()); i = r.legs.length - 1; }
  const l = r.legs[i]; l[end] = pt; if (l.auto) l[end + 'Fixed'] = true;
  if (end === 'to' && r.legs[i + 1] && !r.legs[i + 1].from) r.legs[i + 1].from = pt;
  S.cur = i; save(); setTab('day'); calcLeg(i);
}
function newLeg() { const r = S.route, prev = r.legs[r.legs.length - 1]; return { id: uid(), from: prev ? prev.to : null, to: null, mode: '', purpose: '', dep: '', arr: '' }; }
function summary() {
  const t = totals(S.route || { legs: [] });
  $('sLegs').textContent = t.n; $('sKm').textContent = km1(t.km); $('sToll').textContent = won(t.toll);
  $('sTime').textContent = t.first != null ? `${hm(t.first)}~${hm(t.last)}` : '-';
  buildTimeline();
}

/* =====================================================================
 * 지도에 경로 그리기
 * ===================================================================== */
let rShapes = [];
function drawRoute(fit) {
  if (!M) return;
  rShapes.forEach(s => s.remove()); rShapes = [];
  const r = S.route, all = [], tags = {};
  (r.legs || []).forEach((l, i) => {
    const c = (MODES[legMode(r, l)] || MODES.car).c;
    if (l.path && l.path.length > 1) {
      rShapes.push(M.line(l.path, { color: '#ffffff', weight: 10, opacity: .9, z: 1 }));
      rShapes.push(M.line(l.path, { color: c, weight: i === S.cur ? 8 : 6, opacity: .95, dash: l.src === 'est', z: 2 }));
      all.push(...l.path);
      const cum = [0]; for (let k = 1; k < l.path.length; k++) cum.push(cum[k - 1] + dA(l.path[k - 1], l.path[k]));
      const half = cum[cum.length - 1] / 2; let k = cum.findIndex(c => c >= half); if (k < 1) k = 1;
      const f = (half - cum[k - 1]) / ((cum[k] - cum[k - 1]) || 1), mid = [l.path[k - 1][0] + (l.path[k][0] - l.path[k - 1][0]) * f, l.path[k - 1][1] + (l.path[k][1] - l.path[k - 1][1]) * f];
      rShapes.push(M.overlay(mid[0], mid[1], el(`${i + 1}구간 ${km1(+(l.kmM ?? l.km) || 0)}km`, 'ptag leg'), 5));
    }
    [['from', 2 * i], ['to', 2 * i + 1]].forEach(([e, n]) => { const p = l[e]; if (!p || p.lat == null) return; const k = p.lat.toFixed(5) + ',' + p.lng.toFixed(5);
      (tags[k] = tags[k] || { p, ls: [], s: e === 'from' && i === 0, e: e === 'to' && i === r.legs.length - 1 }).ls.push(LET(n)); all.push([p.lat, p.lng]); });
  });
  Object.values(tags).forEach(t => rShapes.push(M.overlay(t.p.lat, t.p.lng, el(`${t.ls.join('·')} ${E(t.p.name)}`, 'ptag ' + (t.s ? 's' : t.e ? 'e' : '')), 6, 1.4)));
  if (S.twoRes && S.twoRes.path) { rShapes.push(M.line(S.twoRes.path, { color: '#e03131', weight: 6, dash: true, z: 3 })); }
  if (TRK.date === S.date && TRK.pts.length > 1 && fit) TRK.pts.forEach(p => all.push([p[1], p[2]]));
  if (fit && all.length) M.fit(all);
}

/* =====================================================================
 * 왼쪽 패널
 * ===================================================================== */
function setTab(t) { S.tab = t; document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t)); renderPanel(); }
function renderPanel() { if (!S.route) S.route = newRoute(S.date); ({ day: renderDay, two: renderTwo, site: renderSites, view: renderView })[S.tab](); }
const ro = () => S.view ? 'disabled' : '';
function modePicker(cur, base) {
  return `<select data-k="mode" ${ro()}><option value="">기본(${E((MODES[base] || {}).n || '')})</option>${Object.entries(MODES).map(([k, v]) => `<option value="${k}"${cur === k ? ' selected' : ''}>${v.n}</option>`).join('')}</select>`;
}
function ptBox(p, ab, letter, i, end) {
  return `<div class="pt ${p ? '' : 'empty'}" data-pick="${i}:${end}"><span class="ab ${ab}">${letter}</span><span class="nm">${p ? E(p.name) + `<small>${E(p.addr || '')}</small>` : (S.view ? '-' : '지점 선택 (사업장·검색·지도)')}</span></div>`;
}
function renderDay() {
  const r = S.route, b = $('pbody'), base = r.base === 'own' ? r.veh : r.base, t = totals(r);
  b.innerHTML = `
    <div class="row"><button class="sm" id="dPrev" title="전날">◀</button><input type="date" id="dDate" value="${S.date}" style="flex:2"><button class="sm" id="dNext" title="다음 날">▶</button><button class="sm" id="dToday">오늘</button></div>
    ${S.view ? `<div class="info" style="margin-top:8px">👀 <b>${E(S.view.name)}</b> 님의 기록 — 보기 전용</div>` : ''}
    <div class="sec">이동수단 <small style="font-weight:500;color:var(--mut);font-size:12px">— 처음에 정하고, 필요한 구간만 따로 바꿉니다</small></div>
    <div class="modes" id="bases">${BASES.map(([k, n]) => `<button data-b="${k}" class="${r.base === k ? 'on' : ''}" ${ro()}>${n}</button>`).join('')}</div>
    ${r.base === 'own' ? `<div class="modes sub" id="vehs" style="margin-top:6px">${OWN.map(k => `<button data-v="${k}" class="${r.veh === k ? 'on' : ''}" ${ro()}>${MODES[k].n}</button>`).join('')}</div>` : ''}
    <div class="sec">구간 <small style="font-weight:500;color:var(--mut);font-size:12px">${t.n}개 · ${km1(t.km)}km · 통행료 ${won(t.toll)}원</small></div>
    <div id="legs">${r.legs.map((l, i) => legCard(l, i, base)).join('') || `<div class="empty">아직 구간이 없습니다.<br>${S.view ? '' : '아래 「＋ 구간 추가」를 누르거나 지도의 사업장을 눌러 「출발지로」를 고르세요.'}</div>`}</div>
    ${S.view ? '' : `${gpsId != null && S.date === today() ? `<div class="row" style="margin-top:6px"><button id="bCut" title="지금 위치를 도착지로 하고, 여기서 다음 구간을 시작">✂ 지금 여기서 구간 나누기</button></div>` : ''}<div class="row" style="margin-top:6px"><button class="pri" id="bAddLeg">＋ 구간 추가</button><button id="bRecalc">↻ 다시 계산</button></div>
    <div class="tagline">📡 GPS 기록 중에는 등록된 사업장·본사·지사·내 장소 1km 안으로 지나가거나 머물면 자동으로 구간의 도착지·출발지가 됩니다. 그 밖의 지점은 「✂ 지금 여기서 구간 나누기」나 구간의 「✂ 중간에서 나누기」로 직접 정합니다.</div>`}
    <div class="lab">메모 (익일 계획 등)</div><textarea id="dMemo" ${ro()} placeholder="예) 익일계획: PHA외동2, 씨티알모빌리티">${E(r.memo || '')}</textarea>
    <div class="tagline">거리·통행료는 카카오 길찾기 기준(자동차·승합·대형버스는 차종별 통행료). 실제 값이 다르면 숫자를 눌러 고칠 수 있습니다.</div>`;
  b.querySelector('#dDate').onchange = e => { if (e.target.value) { S.date = e.target.value; loadDay(); } };
  b.querySelector('#dPrev').onclick = () => shiftDay(-1); b.querySelector('#dNext').onclick = () => shiftDay(1); b.querySelector('#dToday').onclick = () => { S.date = today(); loadDay(); };
  if (S.view) return bindLegClicks(b);
  b.querySelectorAll('#bases button').forEach(x => x.onclick = () => { r.base = x.dataset.b; S.prefs.base = r.base; savePlaces(); save(); renderPanel(); calcAll(); });
  b.querySelectorAll('#vehs button').forEach(x => x.onclick = () => { r.veh = x.dataset.v; S.prefs.veh = r.veh; savePlaces(); save(); renderPanel(); calcAll(); });
  b.querySelector('#bAddLeg').onclick = () => { r.legs.push(newLeg()); S.cur = r.legs.length - 1; save(); renderPanel(); const L = b.querySelectorAll('.leg'); L[L.length - 1]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); };
  b.querySelector('#bRecalc').onclick = () => { toast('모든 구간을 다시 계산합니다'); calcAll(true); };
  if (b.querySelector('#bCut')) b.querySelector('#bCut').onclick = cutHere;
  b.querySelector('#dMemo').oninput = e => { r.memo = e.target.value; save(); };
  bindLegClicks(b);
}
function legCard(l, i, base) {
  const m = legMode(S.route, l), mm = MODES[m] || MODES.car, d = toMin(l.dep), a = toMin(l.arr);
  const est = d != null && l.sec ? hm(d + l.sec / 60) : '';
  const act = d != null && a != null ? durTxt((a - d) * 60) : '-';
  const kmV = l.kmM ?? l.km, tollV = l.tollM ?? l.toll;
  return `<div class="leg ${i === S.cur ? 'cur' : ''}" data-i="${i}">
    <div class="lh"><span class="no">${i + 1}구간</span><span style="font-size:12.5px;color:var(--mut)">지점 ${LET(2 * i)} → 지점 ${LET(2 * i + 1)}</span><span class="sp"></span>
      <i style="width:14px;height:4px;border-radius:2px;background:${mm.c};display:inline-block"></i>${modePicker(l.mode, base).replace('<select', `<select style="width:auto;min-height:30px;font-size:13px"`)}
      ${S.view ? '' : `<button class="sm" data-del="${i}" aria-label="구간 삭제">✕</button>`}</div>
    <div class="lb">
      ${ptBox(l.from, 'a', LET(2 * i), i, 'from')}
      <div style="text-align:center;color:var(--mut);font-size:12px;line-height:1.2">▼ ${mm.n}</div>
      ${ptBox(l.to, 'b', LET(2 * i + 1), i, 'to')}
      <div class="lab">업무용도</div><input data-k="purpose" value="${E(l.purpose || '')}" ${ro()} placeholder="예) 관리자 면담 및 교육">
      <div class="row">
        <div><div class="lab">실제 출발</div><div class="tm"><input type="time" data-k="dep" value="${E(l.dep || '')}" ${ro()}>${S.view ? '' : `<button class="sm" data-now="dep">지금</button>`}</div></div>
        <div><div class="lab">실제 도착</div><div class="tm"><input type="time" data-k="arr" value="${E(l.arr || '')}" ${ro()}>${S.view ? '' : `<button class="sm" data-now="arr">지금</button>`}</div></div>
      </div>
      <div class="res">
        <div><b class="num" data-edit="kmM" title="눌러서 고치기">${kmV != null ? km1(kmV) : '-'}</b><span>km${l.kmM != null ? ' ✎' : ''}</span></div>
        <div class="toll"><b class="num" data-edit="tollM" title="눌러서 고치기">${tollV != null ? won(tollV) : '-'}</b><span>통행료${l.tollM != null ? ' ✎' : ''}</span></div>
        <div><b class="num">${l.sec ? durTxt(l.sec) : '-'}</b><span>예상 소요</span></div>
        <div><b class="num">${act}</b><span>실제 소요</span></div>
      </div>
      ${l.auto && !S.view ? `<div class="row" style="margin-top:6px">${!l.live ? `<button class="sm" data-cut="${i}">✂ 중간에서 나누기</button>` : ''}${String(l.autoKey).startsWith('cut:') ? `<button class="sm" data-uncut="${E(String(l.autoKey).split('@')[0])}">↺ 이 출발지 나눔 취소</button>` : ''}</div>` : ''}
      <div class="tagline">${l.src === 'gps' ? (l.live ? `📡 <em>GPS 이동 중</em> · ${E(l.dep)} 출발 → 현재 ${E(l.now || '')} · ${km1(l.km)}km` : '📡 GPS 실제 이동 기록') + ' · 통행료는 카카오 길찾기 기준' : l.src === 'kakao' ? '카카오 길찾기' : l.src === 'est' ? '<em>추정값</em>(직선거리×1.25 — 카카오 경로 연결 전)' : l.from && l.to ? '계산 중…' : '두 지점을 정하면 자동 계산'}${est ? ` · 예상 도착 ${est}` : ''}${l.fare ? ` · 대중교통 요금 ${won(l.fare)}원` : ''}${m === 'moto' ? ' · 오토바이는 고속도로·자동차전용도로 제외' : ''}</div>
    </div></div>`;
}
function bindLegClicks(b) {
  b.querySelectorAll('.leg').forEach(card => {
    const i = +card.dataset.i, l = S.route.legs[i];
    card.onclick = ev => { if (S.cur !== i) { S.cur = i; b.querySelectorAll('.leg').forEach(c => c.classList.toggle('cur', +c.dataset.i === i)); drawRoute(); } if (l.path) M.fit(l.path); };
    if (S.view) return;
    card.querySelectorAll('[data-k]').forEach(inp => inp.onchange = () => { const k = inp.dataset.k; l[k] = inp.value; save(); if (k === 'mode') { calcLeg(i); } else { renderPanel(); summary(); } });
    card.querySelectorAll('[data-now]').forEach(x => x.onclick = ev => { ev.stopPropagation(); l[x.dataset.now] = nowHM(); save(); renderPanel(); summary(); });
    card.querySelectorAll('[data-del]').forEach(x => x.onclick = ev => { ev.stopPropagation(); ask('구간 삭제', `${i + 1}구간을 지울까요?`, [['삭제', 'red', () => { const d = S.route.legs[i]; if (d && d.auto) S.route.skip = (S.route.skip || []).concat(d.autoKey); S.route.legs.splice(i, 1); S.cur = -1; save(); renderPanel(); drawRoute(); summary(); }]]); });
    card.querySelectorAll('[data-cut]').forEach(x => x.onclick = ev => { ev.stopPropagation(); cutAt(i); });
    card.querySelectorAll('[data-uncut]').forEach(x => x.onclick = ev => { ev.stopPropagation(); uncut(x.dataset.uncut); });
    card.querySelectorAll('[data-edit]').forEach(x => x.onclick = ev => { ev.stopPropagation(); const k = x.dataset.edit, isKm = k === 'kmM';
      editNum(isKm ? '운행거리(km) 직접 입력' : '통행료(원) 직접 입력', isKm ? (l.kmM ?? l.km) : (l.tollM ?? l.toll), v => { if (v === '') delete l[k]; else l[k] = +v; save(); renderPanel(); summary(); drawRoute(); }); });
  });
  b.querySelectorAll('[data-pick]').forEach(x => x.onclick = ev => { ev.stopPropagation(); if (S.view) return; const [i, end] = x.dataset.pick.split(':'); openPicker(pt => setLegPoint(+i, end, pt), end === 'from' ? '출발 지점' : '도착 지점'); });
}
function shiftDay(n) { const d = new Date(S.date + 'T00:00:00'); d.setDate(d.getDate() + n); S.date = ymd(d); loadDay(); }

/* ---------- 두 지점 조회 ---------- */
function renderTwo() {
  const T = S.two, b = $('pbody'), r = S.route, base = r.base === 'own' ? r.veh : r.base, mode = T.mode || base, res = S.twoRes;
  const d = toMin(T.dep || nowHM());
  b.innerHTML = `<div class="info">불특정 <b>지점 1</b>과 <b>지점 2</b>를 고르면 출발·도착 시각, 운행거리(km), 경로상의 통행료(고속도로·유료도로)를 바로 보여 줍니다.</div>
    <div class="lab">지점 1</div>${ptBox(T.a, 'a', '1', 't', 'a')}
    <div class="lab">지점 2</div>${ptBox(T.b, 'b', '2', 't', 'b')}
    <div class="row"><div><div class="lab">이동수단</div><select id="tMode">${Object.entries(MODES).map(([k, v]) => `<option value="${k}"${mode === k ? ' selected' : ''}>${v.n}</option>`).join('')}</select></div>
      <div><div class="lab">출발 시각</div><input type="time" id="tDep" value="${E(T.dep || nowHM())}"></div></div>
    <div class="row" style="margin-top:10px"><button class="pri" id="tGo">경로 조회</button><button id="tSwap">⇅ 바꾸기</button></div>
    ${res ? `<div class="leg cur" style="margin-top:12px"><div class="lh"><span class="no">결과</span>${E(T.a?.name || '')} → ${E(T.b?.name || '')}</div><div class="lb">
      <div class="res"><div><b class="num">${km1(res.km)}</b><span>km</span></div><div class="toll"><b class="num">${won(res.toll)}</b><span>통행료 원</span></div>
      <div><b class="num">${hm(d)}</b><span>출발</span></div><div><b class="num">${hm(d + res.sec / 60)}</b><span>예상 도착</span></div></div>
      <div class="tagline">예상 소요 ${durTxt(res.sec)} · ${res.src === 'kakao' ? '카카오 길찾기' : '<em>추정값</em>'}${res.taxi ? ` · 참고 택시요금 ${won(res.taxi)}원` : ''}${res.fare ? ` · 대중교통 요금 ${won(res.fare)}원` : ''}</div>
      ${S.view ? '' : '<button class="grn" id="tAdd" style="width:100%;margin-top:8px">오늘 경로에 구간으로 추가</button>'}</div></div>` : ''}`;
  b.querySelectorAll('[data-pick]').forEach(x => x.onclick = () => { const k = x.dataset.pick.split(':')[1]; openPicker(pt => { T[k] = pt; S.twoRes = null; renderTwo(); }, '지점 ' + (k === 'a' ? 1 : 2)); });
  b.querySelector('#tMode').onchange = e => { T.mode = e.target.value; S.twoRes = null; renderTwo(); };
  b.querySelector('#tDep').onchange = e => { T.dep = e.target.value; renderTwo(); };
  b.querySelector('#tSwap').onclick = () => { [T.a, T.b] = [T.b, T.a]; S.twoRes = null; renderTwo(); };
  b.querySelector('#tGo').onclick = async () => { if (!T.a || !T.b) return toast('지점 1과 지점 2를 먼저 고르세요'); $('tGo').disabled = true; $('tGo').textContent = '조회 중…';
    S.twoRes = await routeFor(mode, T.a, T.b); S.twoRes.path = simplify(S.twoRes.path); renderTwo(); drawRoute(); M.fit(S.twoRes.path); };
  const add = b.querySelector('#tAdd');
  if (add) add.onclick = () => { const l = { id: uid(), from: T.a, to: T.b, mode: T.mode && T.mode !== base ? T.mode : '', purpose: '', dep: T.dep || nowHM(), arr: '',
      km: Math.round(res.km * 10) / 10, toll: res.toll, sec: res.sec, path: res.path, src: res.src, ck: [mode, T.a.lat, T.a.lng, T.b.lat, T.b.lng].join(',') };
    S.route.legs.push(l); S.cur = S.route.legs.length - 1; S.twoRes = null; save(); setTab('day'); drawRoute(true); summary(); toast(`${S.route.legs.length}구간으로 추가했습니다`); };
}

/* ---------- 사업장 목록 ---------- */
let siteQ = '', siteBr = '';
function renderSites() {
  const b = $('pbody');
  const list = [...S.places.map(p => ({ ...p, kind: 'place' })), ...PLACES0].filter(p => (!siteBr || p.br === siteBr || (siteBr === 'mine' && p.kind === 'place')) && (!siteQ || norm(p.name + p.addr).includes(norm(siteQ))));
  b.innerHTML = `<input id="sQ" placeholder="사업장 이름·주소 검색" value="${E(siteQ)}">
    <div class="modes" style="margin:8px 0">${[['', '전체'], ['동부', '동부'], ['서부', '서부'], ['남부', '남부'], ['중부', '중부'], ['mine', '내 장소']].map(([k, n]) => `<button data-br="${k}" class="${siteBr === k ? 'on' : ''}">${n}</button>`).join('')}</div>
    <div class="info">에스텍 그룹 사업장 ${STEC.sites.length}곳 · 본사 · 지사 4곳 (사업장 현황 지도 기준). 지도에서 점을 눌러도 됩니다.</div>
    <ul class="list">${list.slice(0, 250).map((p, i) => `<li data-i="${i}"><span class="bdg" style="background:${p.kind === 'hq' ? 'var(--red)' : p.kind === 'place' ? '#7a2e8e' : p.kind === 'branch' ? 'var(--navy)' : BR_COL[p.br]}">${p.kind === 'hq' ? '본사' : p.kind === 'place' ? '내 장소' : p.kind === 'branch' ? '지사' : E(p.br)}</span><span class="t">${E(p.name)}<small>${E(p.addr || '')}</small></span></li>`).join('') || '<li class="empty">찾는 사업장이 없습니다</li>'}</ul>
    ${S.view ? '' : '<button id="bMyPlace" style="width:100%;margin-top:10px">＋ 내 장소 추가 (사무실·주차장 등)</button>'}`;
  const q = b.querySelector('#sQ'); q.oninput = () => { siteQ = q.value; const pos = q.selectionStart; renderSites(); const n = $('sQ'); n.focus(); n.setSelectionRange(pos, pos); };
  b.querySelectorAll('[data-br]').forEach(x => x.onclick = () => { siteBr = x.dataset.br; renderSites(); });
  b.querySelectorAll('.list li[data-i]').forEach(li => li.onclick = () => { const p = list[+li.dataset.i]; M.center(p.lat, p.lng, 4); showInfo(p); });
  const mp = b.querySelector('#bMyPlace'); if (mp) mp.onclick = () => openPicker(async pt => {
    const name = await promptText('내 장소 이름', pt.name || ''); if (!name) return; S.places.push({ name, lat: pt.lat, lng: pt.lng, addr: pt.addr || '' }); savePlaces(); drawSites(); renderSites(); toast('내 장소에 추가했습니다'); }, '내 장소 위치', true);
}

/* ---------- 기록 보기 ---------- */
async function renderView() {
  const b = $('pbody');
  b.innerHTML = '<div class="empty">불러오는 중…</div>';
  let owners = [];
  if (DEMO) owners = DEMO_DATA.owners;
  else { const q = await SB.rpc('dr_owners'); if (!q.error) owners = q.data || []; }
  const dates = await recordedDates(ownerId());
  b.innerHTML = `<div class="info">${S.owner ? '<b>제작자</b>는 모든 사용자의 기록을 볼 수 있습니다. 아래 이름이나 상단 「👀」 선택 칸에서 사용자만 고르면 바로 열립니다.' : '기록은 기본적으로 <b>기록한 본인만</b> 볼 수 있습니다. 다른 사람의 기록은 보기 권한이 있는 경우에만 이 목록에 나옵니다.'}</div>
    <div class="sec">누구의 기록</div>
    <ul class="list"><li data-o=""><span class="bdg" style="background:var(--green)">나</span><span class="t">${E(S.me.name)} (내 기록)</span>${!S.view ? '✔' : ''}</li>
    ${owners.map(o => `<li data-o="${o.id}"><span class="bdg">${E(o.dept || '-')}</span><span class="t">${E(o.name)}<small>${o.days ? `기록 ${o.days}일 · 마지막 ${E(o.last || '-')}` : '아직 기록 없음'}</small></span>${S.view && S.view.id === o.id ? '✔' : ''}</li>`).join('') || `<li class="empty">${S.owner ? '사용자가 없습니다' : '나에게 공개된 다른 사람의 기록이 없습니다'}</li>`}</ul>
    <div class="sec">${S.view ? E(S.view.name) + ' 님' : '내'} 기록이 있는 날</div>
    <ul class="list">${dates.slice(0, 60).map(d => `<li data-d="${d}"><span class="t">${d}</span>${d === S.date ? '✔' : ''}</li>`).join('') || '<li class="empty">기록이 없습니다</li>'}</ul>`;
  b.querySelectorAll('[data-o]').forEach(li => li.onclick = () => { const id = li.dataset.o; viewAs(id ? owners.find(o => o.id === id) : null); });
  b.querySelectorAll('[data-d]').forEach(li => li.onclick = () => { S.date = li.dataset.d; loadDay(); });
}
function viewBar() { $('viewbar').classList.toggle('hidden', !S.view); if (S.view) $('viewTxt').textContent = `👀 ${S.view.name} 님의 기록을 보는 중 (보기 전용)`; const w = $('bWho'); if (w) w.value = S.view ? S.view.id : ''; }
function viewAs(o) { S.view = o && o.id !== S.me.id ? o : null; viewBar(); loadDay().then(() => { if (S.tab === 'view') renderView(); }); }
/* 제작자: 상단에서 사용자만 고르면 바로 그 사람의 기록 */
let WHO = [];
async function loadWho() {
  const w = $('bWho'); if (!w) return; w.classList.toggle('hidden', !S.owner); if (!S.owner) return;
  WHO = DEMO ? DEMO_DATA.owners : ((await SB.rpc('dr_owners')).data || []);
  w.innerHTML = `<option value="">👀 내 기록</option>` + WHO.map(o => `<option value="${o.id}">${E(o.name)}${o.dept ? ' · ' + E(o.dept) : ''}${o.days ? '' : ' (기록 없음)'}</option>`).join('');
  w.value = S.view ? S.view.id : '';
  w.onchange = () => { const o = WHO.find(x => x.id === w.value); viewAs(o ? { id: o.id, name: o.name, dept: o.dept } : null); };
}

/* =====================================================================
 * 지점 고르기 창 — 내 장소 · 사업장 · 카카오 장소 검색 · 지도에서 찍기 · 현재 위치
 * ===================================================================== */
let pickCb = null, pickMk = null;
function openPicker(cb, title, noSites) {
  dlg(`<div class="bh"><h3>${E(title)} 고르기</h3><button class="sm" data-close>✕</button></div><div class="bb">
    <div class="row"><input id="pQ" placeholder="사업장 이름 · 주소 · 장소(카카오 검색)" autofocus><button class="pri" id="pGo" style="flex:none">검색</button></div>
    <div class="row" style="margin-top:8px"><button id="pMap">🗺 지도에서 찍기</button><button id="pGps">📍 현재 위치</button></div>
    <ul class="list" id="pList" style="margin-top:8px"></ul></div>`);
  const show = items => { $('pList').innerHTML = items.map((p, i) => `<li data-i="${i}"><span class="bdg" style="background:${p.kind === 'search' ? '#e8750a' : p.kind === 'place' ? '#7a2e8e' : p.kind === 'hq' ? 'var(--red)' : p.kind === 'branch' ? 'var(--navy)' : BR_COL[p.br] || '#555'}">${p.kind === 'search' ? '검색' : p.kind === 'place' ? '내 장소' : p.kind === 'hq' ? '본사' : p.kind === 'branch' ? '지사' : E(p.br)}</span><span class="t">${E(p.name)}<small>${E(p.addr || '')}</small></span></li>`).join('') || '<li class="empty">결과가 없습니다 — 「지도에서 찍기」를 쓰세요</li>';
    $('pList').querySelectorAll('li[data-i]').forEach(li => li.onclick = () => { closeDlg(); cb(ptOf(items[+li.dataset.i])); }); };
  const local = q => [...S.places.map(p => ({ ...p, kind: 'place' })), ...(noSites ? [] : PLACES0)].filter(p => !q || norm(p.name + p.addr).includes(norm(q))).slice(0, 40);
  show(local(''));
  const go = async () => { const q = $('pQ').value.trim(); const a = local(q); show(a); if (q.length >= 2) { const near = S.route.legs.length && S.route.legs[S.route.legs.length - 1].to; const k = await M.search(q, near ? [near.lat, near.lng] : null); show([...a, ...k]); } };
  $('pQ').oninput = () => show(local($('pQ').value.trim())); $('pQ').onkeydown = e => { if (e.key === 'Enter') go(); };
  $('pGo').onclick = go;
  $('pMap').onclick = () => { closeDlg(); pickCb = cb; toast('지도에서 위치를 누르세요 (취소: Esc)', 4000); document.body.style.cursor = 'crosshair'; };
  $('pGps').onclick = () => { if (!navigator.geolocation) return toast('위치 기능을 쓸 수 없습니다');
    navigator.geolocation.getCurrentPosition(async p => { const a = await M.addr(p.coords.latitude, p.coords.longitude); closeDlg(); cb({ name: '현재 위치', addr: a, lat: p.coords.latitude, lng: p.coords.longitude, kind: 'gps' }); }, e => toast('현재 위치를 가져오지 못했습니다: ' + e.message), { enableHighAccuracy: true, timeout: 15000 }); };
}
async function mapClicked(lat, lng) {
  if (!pickCb) { if (infoOv) { infoOv.remove(); infoOv = null; } return; }
  const cb = pickCb; pickCb = null; document.body.style.cursor = '';
  const a = await M.addr(lat, lng); const near = PLACES0.find(p => hav(p, { lat, lng }) < 120);
  cb(near ? ptOf(near) : { name: a ? a.split(' ').slice(-2).join(' ') : `지도 지점 (${lat.toFixed(4)}, ${lng.toFixed(4)})`, addr: a, lat, lng, kind: 'map' });
}
document.addEventListener('keydown', e => { if (e.key === 'Escape') { pickCb = null; document.body.style.cursor = ''; closeDlg(); } });

/* =====================================================================
 * 창 도구
 * ===================================================================== */
function dlg(html, wide) { const d = $('dlg'), bx = $('dlgBox'); bx.className = 'box' + (wide ? ' wide' : ''); bx.innerHTML = html + `<div class="sign">${APP.credit}</div>`; d.classList.remove('hidden'); bx.querySelectorAll('[data-close]').forEach(b => b.onclick = closeDlg); }
function closeDlg() { $('dlg').classList.add('hidden'); $('dlgBox').innerHTML = ''; }
$('dlg').onclick = e => { if (e.target.id === 'dlg') closeDlg(); };
function ask(t, p, btns) { dlg(`<div class="bh"><h3>${E(t)}</h3></div><div class="bb">${E(p)}</div><div class="bf">${btns.map((b, i) => `<button class="${b[1]}" data-b="${i}">${E(b[0])}</button>`).join('')}<button data-close>${btns.length ? '취소' : '확인'}</button></div>`);
  $('dlgBox').querySelectorAll('[data-b]').forEach(x => x.onclick = () => { closeDlg(); btns[+x.dataset.b][2](); }); }
function editNum(t, v, cb) { dlg(`<div class="bh"><h3>${E(t)}</h3></div><div class="bb"><input type="number" step="any" id="nV" value="${v ?? ''}"><div class="tagline">비우고 저장하면 카카오 계산값으로 돌아갑니다.</div></div><div class="bf"><button class="pri" id="nOk">저장</button><button data-close>취소</button></div>`);
  $('nOk').onclick = () => { const x = $('nV').value; closeDlg(); cb(x); }; $('nV').focus(); }
/* 휴대폰·폴드(터치 화면 1180px 이하, 또는 700px 이하): 경로 패널은 위에 넓게, 지도는 패널 아래에 전체 폭으로 */
const STACKQ = matchMedia('(max-width:700px), (max-width:1180px) and (pointer:coarse)');
function setupStack() {
  if (!$('mapWrap')) { const w = document.createElement('div'); w.id = 'mapWrap'; $('panel').after(w); ['map', 'mapNote'].forEach(id => $(id) && w.appendChild($(id))); document.querySelectorAll('.mtools').forEach(x => w.appendChild(x)); }
  const apply = () => { const touch = (navigator.maxTouchPoints || 0) > 0 || !!window.Capacitor; document.body.classList.toggle('stack', STACKQ.matches || (touch && Math.min(innerWidth, screen.width || innerWidth) <= 1180));
    document.documentElement.style.setProperty('--toph', $('top').offsetHeight + 'px'); document.documentElement.style.setProperty('--barh', $('bar').offsetHeight + 'px');
    if (M) setTimeout(() => M.relayout(), 60); };
  apply(); STACKQ.addEventListener ? STACKQ.addEventListener('change', apply) : STACKQ.addListener(apply); addEventListener('resize', () => setTimeout(apply, 80));
  if ($('bMapJump')) $('bMapJump').onclick = () => { const w = $('mapWrap'), r = w.getBoundingClientRect(); if (r.top > innerHeight * .5) w.scrollIntoView({ behavior: 'smooth', block: 'start' }); else scrollTo({ top: 0, behavior: 'smooth' }); };
}
function editText(t, label, v, cb) { dlg(`<div class="bh"><h3>${E(t)}</h3></div><div class="bb"><div class="lab">${E(label)}</div><input id="eV" value="${E(v || '')}"></div><div class="bf"><button class="pri" id="eOk">확인</button><button data-close>취소</button></div>`);
  $('eOk').onclick = () => { const x = $('eV').value.trim(); closeDlg(); cb(x); }; $('eV').onkeydown = e => { if (e.key === 'Enter') $('eOk').click(); }; $('eV').focus(); }
function promptText(t, v) { return new Promise(res => { dlg(`<div class="bh"><h3>${E(t)}</h3></div><div class="bb"><input id="tV" value="${E(v || '')}"></div><div class="bf"><button class="pri" id="tOk">확인</button><button data-close>취소</button></div>`);
  $('tOk').onclick = () => { const x = $('tV').value.trim(); closeDlg(); res(x); }; $('tV').focus(); }); }

/* =====================================================================
 * 공개 설정 (본인) — 기본: 나만 보기 · 특정인에게 허용/해제 (제작자가 정한 설정은 사용자에게 보이지 않음 — dr_admin_shares)
 * ===================================================================== */
async function loadPeople() { if (DEMO) return DEMO_DATA.people; const q = await SB.rpc('dr_people'); return q.error ? [] : q.data || []; }
async function shareList(owner) { if (DEMO) return DEMO_DATA.shares[owner] || []; const q = await SB.rpc('dr_share_list', { p_owner: owner }); if (q.error) { toast('공개 설정을 불러오지 못했습니다 — 서버 SQL(supabase_stdr.sql) 실행 여부를 확인하세요'); return []; } return q.data || []; }
async function shareSet(owner, viewer, allowed, locked) {
  if (DEMO) { const L = DEMO_DATA.shares[owner] = DEMO_DATA.shares[owner] || []; let x = L.find(s => s.viewer === viewer); if (!x) { const p = DEMO_DATA.people.find(p => p.id === viewer) || {}; x = { viewer, name: p.name, dept: p.dept }; L.push(x); } x.allowed = allowed; if (locked != null) x.locked = locked; return true; }
  const q = await SB.rpc('dr_share_set', { p_owner: owner, p_viewer: viewer, p_allowed: allowed, p_locked: locked ?? null });
  if (q.error) { toast('저장 실패: ' + q.error.message); return false; } return true;
}
async function shareClear(owner, viewer) { if (DEMO) { const L = DEMO_DATA.shares[owner] || []; const i = L.findIndex(s => s.viewer === viewer); if (i >= 0) L.splice(i, 1); return true; }
  const q = await SB.rpc('dr_share_clear', { p_owner: owner, p_viewer: viewer }); if (q.error) { toast('저장 실패: ' + q.error.message); return false; } return true; }
async function adminList(owner) { if (DEMO) { const A = DEMO_DATA.admin[owner] || {}, U = owner === 'me' ? {} : (DEMO_DATA.ushares[owner] || {}); return DEMO_DATA.people.filter(p => p.id !== owner).map(p => ({ viewer: p.id, name: p.name, dept: p.dept, user: U[p.id] ?? null, admin: A[p.id] ?? null })); }
  const q = await SB.rpc('dr_admin_list', { p_owner: owner }); if (q.error) { toast('제작자 설정을 불러오지 못했습니다 — 서버 SQL(supabase_stdr.sql v1.2.0) 실행 여부를 확인하세요'); return []; } return q.data || []; }
async function adminSet(owner, viewer, allowed) { if (DEMO) { (DEMO_DATA.admin[owner] = DEMO_DATA.admin[owner] || {})[viewer] = allowed; return true; }
  const q = await SB.rpc('dr_admin_set', { p_owner: owner, p_viewer: viewer, p_allowed: allowed }); if (q.error) { toast('저장 실패: ' + q.error.message); return false; } return true; }
async function adminClear(owner, viewer) { if (DEMO) { delete (DEMO_DATA.admin[owner] || {})[viewer]; return true; }
  const q = await SB.rpc('dr_admin_clear', { p_owner: owner, p_viewer: viewer }); if (q.error) { toast('저장 실패: ' + q.error.message); return false; } return true; }
async function openShare() {
  if (S.owner) return dlg(`<div class="bh"><h3>🔒 내 기록 공개 설정</h3><button class="sm" data-close>✕</button></div><div class="bb"><div class="info">제작자 계정의 「일일 점검 경로」 기록과 GPS 위치는 <b>제작자 본인만</b> 볼 수 있습니다. 공개 설정이 없습니다.</div></div><div class="bf"><button class="pri" data-close>닫기</button></div>`);
  const [people, list] = await Promise.all([loadPeople(), shareList(S.me.id)]);
  const st = id => list.find(s => s.viewer === id);
  let q = '';
  const draw = () => { const rows = people.filter(p => !q || norm(p.name + p.dept).includes(norm(q)));
    $('shRows').innerHTML = rows.map(p => { const s = st(p.id), on = !!(s && s.allowed);
      return `<div class="sw"><span class="t"><b>${E(p.name)}</b> <small>${E(p.dept || '')} ${E(p.mail || '')}</small></span>
        <label class="tg" title="내 기록 보기 허용"><input type="checkbox" data-id="${p.id}" ${on ? 'checked' : ''}><span></span></label></div>`; }).join('') || '<div class="empty">사람이 없습니다</div>';
    $('shRows').querySelectorAll('input[data-id]').forEach(x => x.onchange = async () => { const ok = x.checked ? await shareSet(S.me.id, x.dataset.id, true) : await shareClear(S.me.id, x.dataset.id);
      if (!ok) { x.checked = !x.checked; return; } const s = st(x.dataset.id); if (x.checked) { if (s) s.allowed = true; else list.push({ viewer: x.dataset.id, allowed: true }); } else { const i = list.findIndex(z => z.viewer === x.dataset.id); if (i >= 0) list.splice(i, 1); }
      $('shCnt').textContent = list.filter(z => z.allowed).length; toast(x.checked ? '보기를 허용했습니다' : '허용을 해제했습니다 (나만 보기)'); }); };
  dlg(`<div class="bh"><h3>🔒 내 기록 공개 설정</h3><button class="sm" data-close>✕</button></div><div class="bb">
    <div class="info">내 「일일 점검 경로」 기록은 처음에 <b>나만 볼 수 있습니다</b>. 보여 줄 사람만 켜세요. 지금 허용한 사람: <b id="shCnt">${list.filter(z => z.allowed).length}</b>명</div>
    <input id="shQ" placeholder="이름·소속 검색" style="margin:10px 0">
    <div id="shRows"></div></div><div class="bf"><button class="pri" data-close>닫기</button></div>`);
  $('shQ').oninput = e => { q = e.target.value; draw(); }; draw();
}

/* =====================================================================
 * 제작자 관리 — 누구의 기록이든 보기 허용·제한·잠금 · 카카오 키 · 사용 현황
 * ===================================================================== */
async function openOwner(tab = 'share') {
  if (!S.owner) return;
  const head = `<div class="bh"><h3>🛠 제작자 관리</h3><button class="sm" data-close>✕</button></div>
    <div class="tabs"><button data-ot="share" class="${tab === 'share' ? 'on' : ''}">👥 공개·제한 관리</button><button data-ot="key" class="${tab === 'key' ? 'on' : ''}">🗺 카카오맵·서버</button><button data-ot="use" class="${tab === 'use' ? 'on' : ''}">📈 사용 현황</button></div>`;
  if (tab === 'share') {
    const people = await loadPeople();
    dlg(head + `<div class="bb"><div class="info">사용자를 고르면 그 사람의 기록을 <b>볼 수 있는 사람(허용)</b>과 <b>볼 수 없는 사람(제한)</b>을 정할 수 있습니다. 여기서 정한 내용은 <b>제작자만 보며, 기록 주인에게는 전혀 표시되지 않습니다.</b> 제작자 설정이 있으면 사용자 본인 설정보다 우선하고, 「처음으로」를 누르면 사용자 본인 설정을 따릅니다. 제작자 계정의 기록은 제작자만 봅니다.</div>
      <div class="lab">기록 주인 (사용자)</div><select id="oOwner">${people.map(p => `<option value="${p.id}">${E(p.name)} ${E(p.dept || '')}</option>`).join('')}</select>
      <table class="t" style="margin-top:10px"><thead><tr><th style="text-align:left">보는 사람</th><th>사용자 본인 설정</th><th>제작자 설정: 보기</th><th>처음으로</th></tr></thead><tbody id="oRows"></tbody></table>
      <button id="oView" style="margin-top:10px">👀 이 사람의 기록 열기</button></div>`, true);
    if (!people.length) { $('oRows').innerHTML = '<tr><td colspan="4" class="empty">사용자가 없습니다</td></tr>'; return; }
    const drawRows = async () => { const ow = $('oOwner').value, list = await adminList(ow);
      $('oRows').innerHTML = list.map(s => { const eff = s.admin != null ? s.admin : !!s.user;
        return `<tr><td style="text-align:left"><b>${E(s.name)}</b> <small style="color:var(--mut)">${E(s.dept || '')}</small><br><small style="color:${eff ? 'var(--green)' : 'var(--mut)'}">${eff ? '볼 수 있음' : '못 봄'} · ${s.admin == null ? (s.user ? '사용자 본인이 허용' : '설정 없음') : s.admin ? '제작자 허용' : '제작자 제한'}</small></td>
          <td><small>${s.user ? '허용' : '-'}</small></td>
          <td><label class="tg"><input type="checkbox" data-a="${s.viewer}" ${eff ? 'checked' : ''}><span></span></label></td>
          <td><button class="sm" data-c="${s.viewer}" ${s.admin == null ? 'disabled' : ''}>처음으로</button></td></tr>`; }).join('') || '<tr><td colspan="4" class="empty">사람이 없습니다</td></tr>';
      $('oRows').querySelectorAll('[data-a]').forEach(x => x.onchange = async () => { if (await adminSet(ow, x.dataset.a, x.checked)) { toast(x.checked ? '보기 허용 (기록 주인에게 표시되지 않음)' : '보기 제한 (기록 주인에게 표시되지 않음)'); drawRows(); } else x.checked = !x.checked; });
      $('oRows').querySelectorAll('[data-c]').forEach(x => x.onclick = async () => { if (await adminClear(ow, x.dataset.c)) { toast('제작자 설정을 지웠습니다 — 사용자 본인 설정을 따릅니다'); drawRows(); } }); };
    $('oOwner').onchange = drawRows; drawRows();
    $('oView').onclick = () => { const ow = $('oOwner').value; closeDlg(); const p = people.find(x => x.id === ow); viewAs(p ? { id: ow, name: p.name, dept: p.dept } : null); };
  } else if (tab === 'key') {
    dlg(head + `<div class="bb">
      <div class="sec">① 카카오맵 JavaScript 키 (모든 사용자 공통)</div>
      <ol class="guide" style="font-size:13px;color:var(--mut)"><li>developers.kakao.com → 내 애플리케이션 → 앱 선택(없으면 추가)</li><li>앱 설정 › 플랫폼 › Web › 사이트 도메인: <b>https://sadness500-boop.github.io</b> 한 줄 등록 — 웹·PC 프로그램·안드로이드 앱이 모두 이 주소로 열려서 한 번이면 됩니다</li><li>제품 설정 › 카카오맵 › 사용 설정 ON</li><li>앱 키의 <b>JavaScript 키</b>를 아래에 붙여넣고 저장</li></ol>
      <div class="row"><input id="kJs" value="${E(S.cfg.kakao_js || '')}" placeholder="JavaScript 키"><button class="pri" id="kJsSave" style="flex:none">서버에 저장</button></div>
      <div class="sec">② 길찾기(거리·통행료) — Supabase Edge Function 「dr-route」</div>
      <div class="info">REST API 키는 공개 저장소에 넣지 않고 Supabase 비밀값 <b>KAKAO_REST_KEY</b>로 보관합니다. 설정 방법은 제작자 관리매뉴얼 4장을 보세요.</div>
      <div class="row" style="margin-top:8px"><button id="kTest">연결 시험(부산 본사 → 동부지사)</button></div><div id="kRes" class="tagline"></div>
      <div class="sec">③ (임시) 이 기기에서만 쓰는 REST 키</div>
      <div class="tagline">Edge Function을 만들기 전 시험용입니다. 이 기기 브라우저에만 저장됩니다.</div>
      <div class="row"><input id="kRest" value="${E(lsGet('stdr_rest') || '')}" placeholder="REST API 키"><button id="kRestSave" style="flex:none">이 기기에 저장</button></div></div>`, true);
    $('kJsSave').onclick = async () => { const v = $('kJs').value.trim(); if (DEMO) { lsSet('stdr_kakao_js', v); toast('데모: 이 기기에 저장'); return; }
      const q = await SB.rpc('dr_config_set', { p_k: 'kakao_js', p_v: v }); lsSet('stdr_kakao_js', v); if (q.error) return toast('서버 저장 실패(서버 SQL 실행 전) — 이 기기에만 저장했습니다: ' + q.error.message); S.cfg.kakao_js = v; toast('저장했습니다 — 새로고침하면 카카오맵으로 열립니다'); };
    $('kRestSave').onclick = () => { lsSet('stdr_rest', $('kRest').value.trim()); S.noEdge = false; toast('이 기기에 저장했습니다'); };
    $('kTest').onclick = async () => { S.noEdge = false; Object.keys(RCACHE).forEach(k => delete RCACHE[k]); const hq = byKey('hq'), br = byKey('br:동부'); $('kRes').textContent = '시험 중…';
      const r = await routeFor('car', hq, br); $('kRes').innerHTML = r.src === 'kakao' ? `✔ 연결됨 — ${km1(r.km)}km · 통행료 ${won(r.toll)}원 · ${durTxt(r.sec)} (${S.noEdge ? '이 기기 REST 키' : 'Edge Function'})` : '✖ 카카오 경로에 연결되지 않았습니다 — Edge Function 배포·KAKAO_REST_KEY 또는 이 기기 REST 키를 확인하세요'; };
  } else {
    let owners = DEMO ? DEMO_DATA.owners : ((await SB.rpc('dr_owners')).data || []);
    dlg(head + `<div class="bb"><table class="t"><thead><tr><th>이름</th><th>소속</th><th>기록 일수</th><th>마지막 기록</th></tr></thead><tbody>${owners.map(o => `<tr><td>${E(o.name)}</td><td>${E(o.dept || '')}</td><td>${o.days || 0}</td><td>${E(o.last || '-')}</td></tr>`).join('') || '<tr><td colspan="4">아직 다른 사람의 기록이 없습니다</td></tr>'}</tbody></table></div>`, true);
  }
  $('dlgBox').querySelectorAll('[data-ot]').forEach(b => b.onclick = () => openOwner(b.dataset.ot));
}

/* =====================================================================
 * 엑셀 — 업로드 양식 「일일 점검 경로 data」의 ■ 차량일지 형식으로 만들기 / 불러오기
 * ===================================================================== */
function openXls() {
  const d = new Date(S.date + 'T00:00:00'), m1 = ymd(new Date(d.getFullYear(), d.getMonth(), 1)), m2 = ymd(new Date(d.getFullYear(), d.getMonth() + 1, 0));
  dlg(`<div class="bh"><h3>📊 차량일지 엑셀</h3><button class="sm" data-close>✕</button></div><div class="bb">
    <div class="info">「일일 점검 경로 data」 양식의 <b>■ 차량일지</b>(운행시간 · 출발지명 · 도착지명 · 업무용도 · 운행거리(km) · 통행료) 형식으로 만듭니다. 날짜마다 시트 하나(시트 이름 = 일자), 여러 날이면 「월간 합계」 시트가 붙습니다.</div>
    <div class="row" style="margin-top:10px"><div><div class="lab">시작일</div><input type="date" id="xF" value="${S.date}"></div><div><div class="lab">종료일</div><input type="date" id="xT" value="${S.date}"></div></div>
    <div class="row" style="margin-top:6px"><button class="sm" id="xDay">이 날짜</button><button class="sm" id="xMon">이번 달 전체</button></div>
    <div class="lab">지사(제목에 표시)</div><select id="xBr">${['동부', '서부', '남부', '중부', ''].map(b => `<option value="${b}"${S.prefs.branch === b ? ' selected' : ''}>${b ? b + '지사' : '(지사 표시 없음)'}</option>`).join('')}</select>
    <div class="sec">불러오기</div><div class="tagline">기존 「일일동향보고」 엑셀(■ 차량일지가 있는 파일)을 고르면 구간으로 불러옵니다. 사업장 이름은 사업장 현황 지도와 자동으로 맞춥니다.</div>
    <input type="file" id="xIn" accept=".xlsx" ${S.view ? 'disabled' : ''}></div>
    <div class="bf"><button class="grn" id="xGo">엑셀 만들기</button><button data-close>닫기</button></div>`);
  $('xDay').onclick = () => { $('xF').value = $('xT').value = S.date; };
  $('xMon').onclick = () => { $('xF').value = m1; $('xT').value = m2; };
  $('xGo').onclick = async () => { $('xGo').disabled = true; $('xGo').textContent = '만드는 중…'; try { await exportXls($('xF').value, $('xT').value, $('xBr').value); closeDlg(); } catch (e) { toast('만들지 못했습니다: ' + e.message); $('xGo').disabled = false; $('xGo').textContent = '엑셀 만들기'; } };
  $('xIn').onchange = async e => { const f = e.target.files[0]; if (f) { closeDlg(); await importXls(f); } };
}
const HD_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF11ECF7' } };
const BORDER = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
const MED = { top: { style: 'medium' }, left: { style: 'medium' }, bottom: { style: 'medium' }, right: { style: 'medium' } };
function logRows(r) {
  return (r.legs || []).map(l => ({ time: l.dep || l.arr ? `${l.dep || ''}~${l.arr || (toMin(l.dep) != null && l.sec ? hm(toMin(l.dep) + l.sec / 60) : '')}` : '',
    from: l.from?.name || '', to: l.to?.name || '', purpose: l.purpose || '', km: +(l.kmM ?? l.km ?? 0) || 0, toll: +(l.tollM ?? l.toll ?? 0) || 0, mode: (MODES[legMode(r, l)] || {}).n || '', est: l.sec ? durTxt(l.sec) : '', act: toMin(l.dep) != null && toMin(l.arr) != null ? durTxt((toMin(l.arr) - toMin(l.dep)) * 60) : '' }));
}
async function exportXls(from, to, br) {
  if (from > to) [from, to] = [to, from];
  const data = await routesBetween(ownerId(), from, to);
  if (S.route && S.route.date >= from && S.route.date <= to) data[S.route.date] = S.route;
  const days = Object.keys(data).filter(d => (data[d].legs || []).length).sort();
  if (!days.length) throw new Error('이 기간에 기록된 구간이 없습니다');
  const wb = new ExcelJS.Workbook(); wb.creator = 'Daily Inspection Route — Rat Rae Choi';
  const who = S.view ? S.view.name : S.me.name;
  const font = (sz, b) => ({ name: '맑은 고딕', size: sz, bold: !!b });
  days.forEach(d => {
    const [Y, Mo, D] = d.split('-').map(Number), ws = wb.addWorksheet(pad(D) + (days.some(x => x !== d && x.slice(8) === d.slice(8)) ? `(${Mo}월)` : ''), { pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
    ws.columns = [{ width: 1 }, { width: 12.9 }, { width: 15.9 }, { width: 16.2 }, { width: 15.2 }, { width: 14.4 }, { width: 9 }, { width: 9 }, { width: 20.9 }, { width: 14.4 }, { width: 26.4 }];
    ws.getCell('B1').value = `${br ? br + '지사 ' : ''}일일 점검 경로(${Y}년 ${Mo}월)`; ws.getCell('B1').font = font(20, 1); ws.getRow(1).height = 34;
    ws.getCell('B2').value = `작성: ${who}`; ws.getCell('B2').font = font(11);
    ws.getCell('K2').value = new Date(Date.UTC(Y, Mo - 1, D)); ws.getCell('K2').numFmt = 'yyyy"년" mm"월" dd"일"'; ws.getCell('K2').font = font(11, 1); ws.getCell('K2').alignment = { horizontal: 'right' };
    ws.getCell('B3').value = '■ 차량일지'; ws.getCell('B3').font = font(14, 1); ws.mergeCells('B3:C3'); ws.getRow(3).height = 30;
    const H = [['B', '운행시간'], ['C', '출발지명\n(사업장명)'], ['D', '도착지명\n(사업장명)'], ['E', '업무용도'], ['J', '운행거리\n(km)'], ['K', '통행료']];
    H.forEach(([c, t]) => { const x = ws.getCell(c + '4'); x.value = t; x.font = font(12, 1); x.fill = HD_FILL; x.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; });
    ws.mergeCells('E4:I4'); ['B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'].forEach(c => { ws.getCell(c + '4').border = MED; ws.getCell(c + '4').fill = HD_FILL; }); ws.getRow(4).height = 33.8;
    const rows = logRows(data[d]); let rn = 5;
    rows.forEach(x => { const row = ws.getRow(rn); row.height = 19.55;
      ws.getCell('B' + rn).value = x.time; ws.getCell('C' + rn).value = x.from; ws.getCell('D' + rn).value = x.to; ws.getCell('E' + rn).value = x.purpose; ws.mergeCells(`E${rn}:I${rn}`);
      ws.getCell('J' + rn).value = Math.round(x.km * 10) / 10; ws.getCell('J' + rn).numFmt = '#,##0.0" km"'; ws.getCell('J' + rn).font = font(11, 1);
      ws.getCell('K' + rn).value = x.toll || null; ws.getCell('K' + rn).numFmt = '#,##0"원"';
      ['B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'].forEach(c => { const cl = ws.getCell(c + rn); cl.border = { ...BORDER, left: { style: c === 'B' ? 'medium' : 'thin' }, right: { style: c === 'K' ? 'medium' : 'thin' } }; cl.alignment = { horizontal: 'center', vertical: 'middle', shrinkToFit: true }; if (!cl.font || !cl.font.bold) cl.font = font(11); });
      rn++; });
    const first = 5, last = rn - 1;
    ws.getCell('B' + rn).value = '합 계'; ws.mergeCells(`B${rn}:I${rn}`); ws.getCell('B' + rn).font = font(11, 1); ws.getCell('B' + rn).alignment = { horizontal: 'center' };
    ws.getCell('J' + rn).value = { formula: `SUM(J${first}:J${last})`, result: rows.reduce((s, x) => s + x.km, 0) }; ws.getCell('J' + rn).numFmt = '#,##0.0" km"';
    ws.getCell('K' + rn).value = { formula: `SUM(K${first}:K${last})`, result: rows.reduce((s, x) => s + x.toll, 0) }; ws.getCell('K' + rn).numFmt = '#,##0"원"';
    ['B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'].forEach(c => { const cl = ws.getCell(c + rn); cl.border = MED; cl.font = font(11, 1); cl.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEF2F8' } }; cl.alignment = { horizontal: 'center' }; });
    rn += 2;
    ws.getCell('B' + rn).value = '■ 구간 상세 (Daily Inspection Route)'; ws.getCell('B' + rn).font = font(12, 1); rn++;
    const H2 = ['구간', '지점', '이동수단', '실제 출발', '실제 도착', '예상 소요', '실제 소요', '운행거리(km)', '통행료(원)', '업무용도'];
    ['B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'].forEach((c, i) => { const cl = ws.getCell(c + rn); cl.value = H2[i]; cl.font = font(10, 1); cl.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF00FFFF' } }; cl.border = BORDER; cl.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; });
    rn++;
    (data[d].legs || []).forEach((l, i) => { const x = rows[i];
      [`${i + 1}구간`, `${LET(2 * i)}→${LET(2 * i + 1)}`, x.mode, l.dep || '', l.arr || '', x.est, x.act, Math.round(x.km * 10) / 10, x.toll, x.purpose].forEach((v, j) => { const cl = ws.getCell(['B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'][j] + rn); cl.value = v; cl.border = BORDER; cl.font = font(10); cl.alignment = { horizontal: 'center', vertical: 'middle', shrinkToFit: true }; if (j === 8) cl.numFmt = '#,##0'; });
      rn++; });
    if (data[d].memo) { rn++; ws.getCell('B' + rn).value = '메모'; ws.getCell('B' + rn).font = font(11, 1); ws.getCell('B' + rn).alignment = { vertical: 'top' }; ws.getCell('C' + rn).value = data[d].memo; ws.mergeCells(`C${rn}:K${rn}`); ws.getCell('C' + rn).alignment = { wrapText: true, vertical: 'top' }; ws.getRow(rn).height = 40; }
    ws.getCell('K' + (rn + 2)).value = APP.credit; ws.getCell('K' + (rn + 2)).font = { name: '맑은 고딕', size: 8, italic: true, color: { argb: 'FF8A94A6' } }; ws.getCell('K' + (rn + 2)).alignment = { horizontal: 'right' };
    ws.pageSetup.printArea = `B1:K${rn + 2}`;
  });
  if (days.length > 1) {
    const ws = wb.addWorksheet('월간 합계'); ws.columns = [{ width: 1 }, { width: 14 }, { width: 10 }, { width: 16 }, { width: 16 }, { width: 18 }];
    ws.getCell('B1').value = `${br ? br + '지사 ' : ''}일일 점검 경로 합계 (${from} ~ ${to}) — ${who}`; ws.getCell('B1').font = font(14, 1);
    ['일자', '구간 수', '운행거리(km)', '통행료(원)', '운행시간'].forEach((t, i) => { const c = ws.getCell(3, i + 2); c.value = t; c.font = font(11, 1); c.fill = HD_FILL; c.border = BORDER; c.alignment = { horizontal: 'center' }; });
    days.forEach((d, i) => { const t = totals(data[d]); [d, t.n, Math.round(t.km * 10) / 10, t.toll, t.first != null ? `${hm(t.first)}~${hm(t.last)}` : ''].forEach((v, j) => { const c = ws.getCell(4 + i, j + 2); c.value = v; c.border = BORDER; c.alignment = { horizontal: 'center' }; if (j === 2) c.numFmt = '#,##0.0'; if (j === 3) c.numFmt = '#,##0'; }); });
    const e = 4 + days.length; ws.getCell(e, 2).value = '합 계'; ['C', 'D', 'E'].forEach(c => { ws.getCell(c + e).value = { formula: `SUM(${c}4:${c}${e - 1})` }; ws.getCell(c + e).numFmt = c === 'D' ? '#,##0.0' : '#,##0'; });
    for (let j = 2; j <= 6; j++) { ws.getCell(e, j).font = font(11, 1); ws.getCell(e, j).border = MED; ws.getCell(e, j).alignment = { horizontal: 'center' }; }
  }
  const buf = await wb.xlsx.writeBuffer();
  const name = `일일점검경로_차량일지_${who}_${from === to ? from : from + '~' + to}.xlsx`;
  await saveFile(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), name);
  toast('엑셀을 만들었습니다: ' + name, 4000);
}
async function saveFile(blob, name) {
  const C = window.Capacitor, P = C && C.Plugins;
  if (C && C.isNativePlatform && C.isNativePlatform() && P && P.Filesystem) {   // 안드로이드 앱: 문서 폴더에 저장 후 공유
    const b64 = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(',')[1]); fr.readAsDataURL(blob); });
    const w = await P.Filesystem.writeFile({ path: name, data: b64, directory: 'CACHE' });
    if (P.Share) { try { await P.Share.share({ title: name, files: [w.uri], dialogTitle: '파일 저장·보내기' }); } catch (e) { } } else toast('파일을 만들었습니다: ' + name);
    return;
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
async function importXls(file) {
  if (S.view) return;
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await file.arrayBuffer());
  const txt = v => v == null ? '' : typeof v === 'object' ? (v.richText ? v.richText.map(t => t.text).join('') : v.result ?? v.text ?? '') : String(v);
  let got = 0, unmatched = new Set(), dates = [];
  for (const ws of wb.worksheets) {
    let hr = 0; ws.eachRow((row, n) => { if (!hr && /■\s*차량일지/.test(txt(row.getCell(2).value))) hr = n; });
    if (!hr) continue;
    let date = null; const k2 = ws.getCell('K2').value;
    if (k2 instanceof Date) date = `${k2.getUTCFullYear()}-${pad(k2.getUTCMonth() + 1)}-${pad(k2.getUTCDate())}`;
    if (!date) { const t = txt(ws.getCell('B1').value).match(/(\d{4})년\s*(\d{1,2})월/), dd = ws.name.match(/^(\d{1,2})/); if (t && dd) date = `${t[1]}-${pad(t[2])}-${pad(dd[1])}`; }
    if (!date) date = S.date;
    const legs = [];
    for (let n = hr + 2; n <= ws.rowCount; n++) {
      const b = txt(ws.getCell(n, 2).value).trim(); if (/^■/.test(b) || /^합\s*계/.test(b)) break;
      const from = txt(ws.getCell(n, 3).value).trim(), to = txt(ws.getCell(n, 4).value).trim(); if (!from && !to && !b) continue;
      const tm = b.match(/(\d{1,2}:\d{2})\s*~\s*(\d{1,2}:\d{2})?/), kmv = parseFloat(txt(ws.getCell(n, 10).value).replace(/[^\d.]/g, '')), tl = parseFloat(txt(ws.getCell(n, 11).value).replace(/[^\d.]/g, ''));
      const pf = matchPlace(from), pt = matchPlace(to); if (from && !pf) unmatched.add(from); if (to && !pt) unmatched.add(to);
      legs.push({ id: uid(), from: pf ? { ...ptOf(pf), name: from } : (from ? { name: from } : null), to: pt ? { ...ptOf(pt), name: to } : (to ? { name: to } : null), mode: '', purpose: txt(ws.getCell(n, 5).value).trim(),
        dep: tm ? hm(toMin(tm[1])) : '', arr: tm && tm[2] ? hm(toMin(tm[2])) : '', kmM: isNaN(kmv) ? undefined : kmv, tollM: isNaN(tl) ? undefined : tl });
    }
    if (!legs.length) continue;
    const c = cacheGet(S.me.id), r = c[date] || newRoute(date); r.legs = legs; r.date = date;
    S.date = date; S.route = r; await calcAll(); got += legs.length; dates.push(date);
  }
  if (!got) return ask('불러올 차량일지가 없습니다', '엑셀에서 「■ 차량일지」 표를 찾지 못했습니다. 「일일 점검 경로 data」와 같은 양식인지 확인하세요.', []);
  await loadDay();
  ask('불러오기 완료', `${dates.join(', ')} — 구간 ${got}개를 불러왔습니다. 운행거리·통행료는 엑셀 값을 그대로 두고(✎ 표시), 경로선은 카카오 길찾기로 그렸습니다.${unmatched.size ? ' 위치를 찾지 못한 지점: ' + [...unmatched].join(', ') + ' — 구간의 지점을 눌러 위치를 정해 주세요(내 장소로 저장하면 다음부터 자동).' : ''}`, []);
}

/* =====================================================================
 * 경로 재생 — 실제 출발·도착 시각대로 지도 위를 이동(내비 재생)
 * ===================================================================== */
let TL = null, veh = null, vehEl = null, playing = false, simT = 0, lastTs = 0;
function buildTimeline() {
  const r = S.route, t = [], la = [], ln = [];
  (r.legs || []).forEach(l => { const d = toMin(l.dep); if (d == null || !l.path || l.path.length < 2) return; const a = toMin(l.arr) ?? d + (l.sec || 600) / 60;
    const c = [0]; for (let i = 1; i < l.path.length; i++) c.push(c[i - 1] + dA(l.path[i - 1], l.path[i])); const L = c[c.length - 1] || 1;
    l.path.forEach((p, i) => { t.push(d + (a - d) * c[i] / L); la.push(p[0]); ln.push(p[1]); }); });
  const ord = t.map((x, i) => i).sort((a, b) => t[a] - t[b]);
  TL = t.length ? { t: ord.map(i => t[i]), la: ord.map(i => la[i]), ln: ord.map(i => ln[i]) } : null;
  const s = $('slider');
  if (TL) { s.min = Math.floor(TL.t[0]); s.max = Math.ceil(TL.t[TL.t.length - 1]); s.disabled = false; $('bPlay').disabled = false; if (!playing) { s.value = s.min; simT = +s.min; $('clock').textContent = hm(+s.min); } }
  else { s.disabled = true; $('bPlay').disabled = true; $('clock').textContent = '--:--'; if (veh) { veh.remove(); veh = null; } }
}
function posAt(m) { const T = TL.t, n = T.length; if (m <= T[0]) return [TL.la[0], TL.ln[0], 0]; if (m >= T[n - 1]) return [TL.la[n - 1], TL.ln[n - 1], 0];
  let lo = 0, hi = n - 1; while (hi - lo > 1) { const k = (lo + hi) >> 1; if (T[k] <= m) lo = k; else hi = k; }
  const f = T[hi] === T[lo] ? 1 : (m - T[lo]) / (T[hi] - T[lo]); const p = [TL.la[lo] + (TL.la[hi] - TL.la[lo]) * f, TL.ln[lo] + (TL.ln[hi] - TL.ln[lo]) * f];
  const y = Math.sin((TL.ln[hi] - TL.ln[lo]) * rad) * Math.cos(TL.la[hi] * rad), x = Math.cos(TL.la[lo] * rad) * Math.sin(TL.la[hi] * rad) - Math.sin(TL.la[lo] * rad) * Math.cos(TL.la[hi] * rad) * Math.cos((TL.ln[hi] - TL.ln[lo]) * rad);
  return [p[0], p[1], Math.atan2(y, x) / rad]; }
function setT(m, follow) {
  if (!TL) return; simT = m; $('slider').value = m; $('clock').textContent = hm(m);
  const [a, b, h] = posAt(m);
  if (!veh) { vehEl = el('<svg viewBox="0 0 34 34" width="34" height="34"><circle cx="17" cy="17" r="15" fill="#e03131" stroke="#fff" stroke-width="3"/><path d="M17 6 L25 25 L17 21 L9 25 Z" fill="#fff"/></svg>', 'veh'); veh = M.overlay(a, b, vehEl, 10); }
  veh.move(a, b); vehEl.firstChild.style.transform = `rotate(${h}deg)`;
  if (follow) M.center(a, b);
}
function tick(ts) { if (!playing) return; const dt = lastTs ? (ts - lastTs) / 1000 : 0; lastTs = ts;
  let m = simT + dt * (+$('speed').value) / 60; const end = +$('slider').max;
  // 구간 사이(머문 시간)는 건너뜀
  const nx = TL.t.find(x => x > m); if (nx != null && nx - m > 3) m = nx;
  if (m >= end) { m = end; stopPlay(); } setT(m, true); requestAnimationFrame(tick); }
function stopPlay() { playing = false; $('bPlay').textContent = '▶'; }
$('bPlay').onclick = () => { if (!TL) return toast('실제 출발 시각과 경로가 있는 구간이 있어야 재생됩니다'); if (playing) return stopPlay();
  if (simT >= +$('slider').max || simT < +$('slider').min) simT = +$('slider').min; playing = true; lastTs = 0; $('bPlay').textContent = '❚❚'; M.center(TL.la[0], TL.ln[0], 4); requestAnimationFrame(tick); };
$('slider').oninput = e => setT(+e.target.value, true);

/* =====================================================================
 * 사용자 매뉴얼(프로그램 안)
 * ===================================================================== */
function openGuide() {
  dlg(`<div class="bh"><h3>📘 사용자 매뉴얼 — Daily Inspection Route</h3><button class="sm" data-close>✕</button></div><div class="bb guide">
    <p><a href="${APP.manual}" target="_blank" rel="noopener">📄 화면 사진이 들어간 사용자 매뉴얼(PDF) 열기</a></p>
    <h4>1. 화면 구성</h4><ul><li><b>가운데 지도</b>: 카카오맵. 색 점 = 에스텍 그룹 사업장(파랑 동부 · 초록 서부 · 주황 남부 · 보라 중부), 빨강 「본」 = 본사, 남색 「지」 = 지사.</li><li><b>왼쪽 패널</b>: 오늘 경로 · 두 지점 · 사업장 · 기록 보기.</li><li><b>아래 막대</b>: 하루 구간 수 · 운행거리 · 통행료 · 운행시간 · ▶ 경로 재생.</li></ul>
    <h4>📡 휴대폰 GPS 자동 기록(기본 구동 방식)</h4><ol><li><b>하루 종일 기록은 안드로이드 앱(APK)에서만 됩니다.</b> 크롬에서 「홈 화면에 추가/설치」한 화면은 화면이 켜져 있을 때만 기록합니다.</li><li>안드로이드 앱을 설치하고 처음 열어 로그인하면 위치 권한을 묻습니다 — 「앱 사용 중에만 허용」(정확한 위치 켜기)과 알림을 허용하세요. 「항상 허용」은 필요 없습니다.</li><li>그 순간부터 화면이 꺼져도 24시간 위치를 기록합니다(알림 표시줄에 「위치 기록 중」).</li><li>등록된 사업장·본사·지사·내 장소 <b>1km 안으로 지나가면</b> 그곳이 구간의 도착지 겸 다음 구간의 출발지가 됩니다 — 실제 출발·도착 시각, 실제 이동 km, 통행료. 그 밖의 지점은 「✂ 구간 나누기」로 직접 정합니다.</li><li>최근 앱 목록에서 앱을 밀어 지우지 말고, 휴대폰 설정 › 배터리 › 「사용하지 않는 앱 절전」에서 이 앱을 빼 두세요.</li><li>업무용도만 적으면 차량일지가 완성됩니다. 지점 이름이 틀리면 지점을 눌러 고칩니다.</li><li>정지하려면 화면 아래 「📡 GPS」 또는 상단 이름 → 내 정보 → 「GPS로 점검 경로 자동 기록 (이 기기)」를 끕니다. 켜고 끄는 것은 기기마다 따로이며, PC는 기본으로 기록하지 않습니다.</li></ol>
    <h4>2. 하루 점검 경로 만들기</h4><ol><li>날짜를 고릅니다(기본 오늘).</li><li><b>이동수단</b>을 처음에 정합니다: 도보 / 대중교통 / 자차(자전거·오토바이·자동차·경차·승합차·대형버스).</li><li>「＋ 구간 추가」 → 지점 A(출발)·지점 B(도착)를 고릅니다. 사업장 목록 · 카카오 장소 검색 · 지도에서 찍기 · 현재 위치 중 편한 방법을 씁니다.</li><li>다음 구간을 추가하면 앞 구간의 도착지가 자동으로 출발지가 됩니다(1구간 A→B, 2구간 C→D, 3구간 E→F …).</li><li>특정 구간만 다른 이동수단이면 구간 머리의 선택 칸에서 바꿉니다.</li><li>출발·도착할 때 「지금」을 누르면 <b>실제 출발시간·도착시간</b>이 들어갑니다(직접 입력도 됨).</li><li>운행거리(km)·통행료(고속도로·유료도로)·예상 소요가 자동 계산됩니다. 숫자를 누르면 직접 고칠 수 있습니다(✎).</li></ol>
    <h4>3. 두 지점 조회</h4><p>불특정 지점 1·2를 고르고 이동수단·출발 시각을 정한 뒤 「경로 조회」 → km · 통행료 · 예상 도착. 「오늘 경로에 구간으로 추가」로 바로 기록합니다.</p>
    <h4>4. 차량일지 엑셀</h4><p>상단 📊 엑셀 → 기간을 고르고 「엑셀 만들기」. 「일일 점검 경로 data」의 ■ 차량일지 양식(운행시간 · 출발지명 · 도착지명 · 업무용도 · 운행거리 · 통행료)으로 만들어집니다. 기존 일일동향보고 엑셀을 불러와 구간으로 바꿀 수도 있습니다.</p>
    <h4>5. 경로 재생</h4><p>아래 ▶ 를 누르면 실제 출발·도착 시각대로 차량 표시가 도로를 따라 이동합니다. 막대를 끌어 원하는 시각으로 이동할 수 있습니다.</p>
    <h4>6. 공개 설정(중요)</h4><p>${S.owner ? '제작자 계정의 기록은 <b>제작자 본인만</b> 봅니다(공개 설정 없음). 사용자의 기록은 상단 「👀」 선택 칸에서 사용자만 고르면 바로 열리고, 누가 볼 수 있는지는 🛠 제작자 관리에서 정합니다(사용자에게는 표시되지 않음).' : '내 기록은 처음부터 <b>나만</b> 봅니다. 🔒 공개 설정에서 보여 줄 사람만 켭니다. 허용받은 다른 사람의 기록은 「👀 기록 보기」에서 봅니다(보기 전용).'}</p>
    <h4>7. 자주 묻는 질문</h4><ul><li><b>지도가 회색/기본 지도</b>: 제작자가 카카오맵 키를 등록해야 합니다.</li><li><b>km가 「추정값」</b>: 카카오 길찾기 연결 전이라 직선거리×1.25로 계산한 값입니다.</li><li><b>오토바이 통행료</b>: 오토바이는 고속도로를 다닐 수 없어 일반도로 경로로 계산됩니다.</li></ul>
    <p style="color:var(--mut);font-size:12px">버전 ${APP.ver} · 문의: 제작자</p></div>`, true);
}

/* =====================================================================
 * 데모(미리보기) — 서버 연결 없이 예시 자료
 * ===================================================================== */
const DEMO_DATA = {
  people: [{ id: 'u2', name: '김종구', dept: '동부지사', mail: 'ki***@stec.kr' }, { id: 'u3', name: '이현진', dept: '동부지사', mail: 'le***@stec.kr' }, { id: 'u4', name: '전외환', dept: '서부지사', mail: 'je***@stec.kr' }, { id: 'u5', name: '강병영', dept: '남부지사', mail: 'ka***@stec.kr' }],
  shares: { me: [{ viewer: 'u2', name: '김종구', dept: '동부지사', allowed: true }] }, admin: { u5: { u2: true } }, ushares: { u3: { u4: true } },
  owners: [{ id: 'u2', name: '김종구', dept: '동부지사', days: 0 }, { id: 'u3', name: '이현진', dept: '동부지사', days: 12, last: '2026-12-07' }, { id: 'u4', name: '전외환', dept: '서부지사', days: 3, last: '2026-12-05' }, { id: 'u5', name: '강병영', dept: '남부지사', days: 0 }]
};
function demoRoute() {
  const P = k => ptOf(byKey(k));
  const L = (f, t, dep, arr, purpose) => ({ id: uid(), from: f, to: t, mode: '', purpose, dep, arr });
  const hq = P('hq'), mr = { ...P('site:3'), name: '무림피엔피사택' }, hk = { ...P('site:17'), name: '한국제지사택' }, ul = { ...P('br:동부'), name: '울과대서부' }, sm = P('site:7'), st = P('site:8');
  return { date: '2026-12-07', base: 'own', veh: 'car', memo: '익일계획: PHA외동2, 씨티알모빌리티, 모팜, 태화SK아파트',
    legs: [L(hq, mr, '10:40', '11:20', '퇴직원 회수'), L(mr, hk, '11:40', '11:50', '관리자 면담 및 교육'), L(hk, ul, '12:10', '12:40', '행정업무'), L(ul, sm, '15:20', '15:50', '계약 갱신案 제출'), L(sm, st, '16:10', '16:20', '해약사업장 퇴직원 징구'), L(st, ul, '17:00', '17:30', '복귀')] };
}

/* =====================================================================
 * 시작
 * ===================================================================== */
function start() {
  $('whoName').textContent = S.me.name; $('whoRole').textContent = S.owner ? '제작자' : S.me.role === 'admin' ? '관리자' : '사용자';
  $('bOwner').classList.toggle('hidden', !S.owner); $('bShare').classList.toggle('hidden', !!S.owner); loadWho();
  setupStack();
  initMap().then(() => { M.onClick(mapClicked); drawSites(); loadDay(); addEventListener('resize', () => M.relayout()); gpsAuto(); });
}
function boot() {
  $('appIcon').src = ASSET.icon; $('hero').style.backgroundImage = `url(${ASSET.heroAnim})`;
  const th = lsGet('stdr_theme'); if (th) document.documentElement.dataset.theme = th;
  if (lsGet('stdr_hero') === 'off') $('panel').classList.add('nohero');
  const heroLbl = () => $('bHeroX').textContent = $('panel').classList.contains('nohero') ? '프로그램 소개 펼치기 ▾' : '접기 ▴';
  $('bHeroX').onclick = () => { const p = $('panel'); p.classList.toggle('nohero'); lsSet('stdr_hero', p.classList.contains('nohero') ? 'off' : 'on'); heroLbl(); };
  $('tabs').onclick = e => { const t = e.target.closest('button')?.dataset.t; if (t === 'fold') { $('panel').classList.add('fold'); return; } if (t) { $('panel').classList.remove('fold'); setTab(t); } };
  $('bGuide').onclick = openGuide; $('bXls').onclick = openXls; $('bShare').onclick = openShare; $('bOwner').onclick = () => openOwner();
  $('bTheme').onclick = () => { const d = document.documentElement, v = d.dataset.theme === 'dark' ? 'light' : 'dark'; d.dataset.theme = v; lsSet('stdr_theme', v); };
  $('brand').onclick = () => { S.view = null; viewBar(); S.date = today(); loadDay(); };
  $('bViewMine').onclick = () => { S.view = null; viewBar(); loadDay(); };
  $('who').onclick = openMe;
  $('gpsBadge').onclick = openMe;
  $('tSites').onclick = () => { S.siteOn = !S.siteOn; $('tSites').classList.toggle('on', S.siteOn); drawSites(); };
  $('tFit').onclick = () => drawRoute(true);
  $('tGps').onclick = () => {   // 내 위치로 이동 + 따라가기(다시 누르면 해제)
    if (meFollow) { meFollow = false; $('tGps').classList.remove('follow'); return toast('내 위치 따라가기를 껐습니다'); }
    meFollow = true; $('tGps').classList.add('follow');
    if (gpsLast) M.center(gpsLast.lat, gpsLast.lng, 4); else toast('내 위치를 찾는 중입니다…');
    liveStart(true);
  };
  if (innerWidth < 700) { $('panel').classList.add('nohero'); setTimeout(() => $('mapNote').classList.add('hidden'), 12000); }
  heroLbl();
  $('verTag').textContent = 'v' + APP.ver;
  $('bUnfold').onclick = () => $('panel').classList.remove('fold');
  if (DEMO) {
    S.me = { id: 'me', name: '최민영', dept: '동부지사', role: 'owner', email: 'demo@stec.kr' }; S.owner = QS.get('as') !== 'user'; if (!S.owner) S.me.role = 'user';
    S.prefs.branch = '동부'; S.date = QS.get('date') || '2026-12-07';
    const c = cacheGet('me'); if (!c['2026-12-07']) { c['2026-12-07'] = demoRoute(); }
    gpsLast = { lat: STEC.hq.lat, lng: STEC.hq.lng, acc: 12, ts: new Date() };
    return start();
  }
  SB = supabase.createClient(SB_CFG.url, SB_CFG.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: SESSION_KEY } });
  SB.auth.getSession().then(({ data }) => data.session ? afterLogin() : viewLogin());
}
/* 새 버전 안내 · 앱 설치(PWA) */
const vNum = s => String(s || '0').split('.').reduce((t, x) => t * 1000 + (+x || 0), 0);
async function verCheck() { try { const v = await (await fetch('version.json?ts=' + Date.now(), { cache: 'no-store' })).json();
  if (v.version && v.version !== APP.ver && vNum(v.version) > vNum(APP.ver)) {   // 새 버전: 한 번은 자동으로 새로 받음(휴대폰·앱에 예전 화면이 남지 않게)
    const k = 'stdr_autoreload_' + v.version; if (!sessionStorage.getItem(k)) { sessionStorage.setItem(k, '1'); const u = new URL(location.href); u.searchParams.set('r', Date.now()); location.replace(u.toString()); return; }
    const b = el(`새 버전 v${E(v.version)}이 있습니다 — <button class="sm pri" id="bReload">새로고침</button>`, 'toast'); document.body.appendChild(b); $('bReload').onclick = () => location.reload(); } } catch (e) { } }
if (/^https:/.test(location.protocol) && !window.Capacitor && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
if (/^https?:/.test(location.protocol)) { setTimeout(verCheck, 2500); document.addEventListener('visibilitychange', () => { if (!document.hidden) verCheck(); }); setInterval(verCheck, 30 * 60000); }

/* =====================================================================
 * 📡 휴대폰 GPS 기반 구동 — 앱 설치 후 첫 실행부터 24시간 자동 기록(안드로이드 앱: 화면이 꺼져도 기록)
 *   · 위치는 본인 기록(dr_tracks)으로만 저장 — 공개 설정 규칙(본인 · 제작자 · 허용한 사람)을 그대로 따름
 *   · 머문 곳(5분 이상)을 찾아 사업장과 맞추고, 머문 곳 사이를 구간으로 자동 생성(실제 출발·도착 · 실제 km · 통행료)
 *   · 사용자 정보(이름 단추)에서 언제든 정지 · 재개
 * ===================================================================== */
let TRK = { date: '', pts: [], dirty: false };   // 지도에 보이는 날의 위치 기록
let REC = { date: '', pts: [], dirty: false };   // 이 휴대폰이 지금 기록 중인 내 위치(오늘) — 다른 사람 기록을 보는 중에도 따로 저장
const NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
const MOBILE = NATIVE || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
const BGP = () => window.Capacitor?.Plugins?.BackgroundGeolocation;
/* 실행 방식: app = 일일 점검 경로 앱(24시간 기록) / inapp = 다른 앱(통합관리 등) 안 / web = 크롬·브라우저 / pc */
const RUNMODE = () => BGP() ? 'app' : NATIVE ? 'inapp' : MOBILE ? 'web' : 'pc';
let logAt = 0;
async function gpsLog(note) {
  if (DEMO || !SB || !S.me) return; if (note === 'push' && Date.now() - logAt < 10 * 60000) return; logAt = Date.now();
  try { await SB.from('dr_gps_log').insert({ owner: S.me.id, ver: APP.ver, mode: RUNMODE(), on: gpsId != null, n: REC.pts.length, note, ua: navigator.userAgent.slice(0, 200) }); } catch (e) { }
}
let gpsId = null, gpsLast = null, meOv = null, meEl = null, trkShapes = [], autoT = null, pushT = null;
const trkKey = d => `stdr_trk_${S.me?.id}_${d}`;
/* 24시간 기록이 안 되는 화면이면 위에 안내 + 「일일 점검 경로 앱으로 열기」 */
function modeBanner() {
  const m = RUNMODE(); let b = $('modeBan'); if (m === 'app' || m === 'pc') { if (b) b.remove(); return; }
  if (!b) { b = el('', 'modeban'); b.id = 'modeBan'; $('panel').prepend(b); }
  b.innerHTML = `⚠ 지금은 <b>${m === 'inapp' ? '다른 앱(통합관리 등) 화면 안' : '크롬(브라우저) 화면'}</b>에서 열려 있어, <b>이 화면이 켜져 있을 때만</b> 경로가 기록됩니다. <a href="stdr://open">📲 일일 점검 경로 앱으로 열기</a> <a href="${APP.apk}" target="_blank" rel="noopener">앱 설치</a> <button class="sm" onclick="this.parentNode.remove()">✕</button>`;
}
/* GPS 켜짐/꺼짐은 「기기마다」 따로 — 휴대폰은 기본 켜짐, PC는 기본 꺼짐(PC가 휴대폰 기록을 덮어쓰지 않게) */
const gpsWanted = () => { const v = lsGet('stdr_gps_dev'); return v === '1' ? true : v === '0' ? false : MOBILE; };
const sentKey = d => `stdr_trk_sent_${S.me?.id}_${d}`;
let lastPush = 0, lastPushOk = null, lastPushErr = '', pushing = false;
async function loadTrack(d) {
  const own = !S.view, id = ownerId(); let T;
  if (own && d === today()) { if (REC.date !== d) REC = { date: d, pts: jGet(trkKey(d), []), dirty: false }; T = REC; }
  else T = { date: d, pts: own ? jGet(trkKey(d), []) : [], dirty: false };
  if (!DEMO && SB) { const q = await SB.from('dr_tracks').select('pts').eq('owner', id).eq('track_date', d).maybeSingle();
    if (!q.error && q.data && q.data.pts) { const m = new Map(); [...q.data.pts, ...T.pts].forEach(p => m.set(p[0], p)); T.pts = [...m.values()].sort((a, b) => a[0] - b[0]); } }
  if (DEMO && d === '2026-12-08' && !T.pts.length) T.pts = demoTrack();
  TRK = T;
}
function saveTrack() { if (!S.me) return; lsSet(trkKey(REC.date), JSON.stringify(REC.pts)); REC.dirty = true; clearTimeout(pushT); pushT = setTimeout(pushTrack, 60000); }
/* 서버 저장 — 새로 생긴 점만 보내고 서버가 합침(여러 기기가 서로 덮어쓰지 않음) */
async function pushTrack() {
  if (DEMO || !SB || !S.me || pushing) return; const Rc = REC; if (!Rc.date) return;
  const sent = +(lsGet(sentKey(Rc.date)) || -1), add = Rc.pts.filter(p => p[0] > sent); if (!add.length) { Rc.dirty = false; return; }
  pushing = true;
  try {
    let q = await SB.rpc('dr_track_add', { p_date: Rc.date, p_pts: add });
    if (q.error && /dr_track_add|function|schema cache/i.test(q.error.message || '')) {   // 서버 SQL이 예전 것이면 서버 값과 합쳐서 저장
      const s = await SB.from('dr_tracks').select('pts').eq('owner', S.me.id).eq('track_date', Rc.date).maybeSingle(); const m = new Map(); [...((s.data && s.data.pts) || []), ...Rc.pts].forEach(p => m.set(p[0], p));
      q = await SB.from('dr_tracks').upsert({ owner: S.me.id, track_date: Rc.date, pts: [...m.values()].sort((a, b) => a[0] - b[0]), updated_at: new Date().toISOString() }); }
    if (!q.error) { gpsLog('push'); const lt = add[add.length - 1][0]; lsSet(sentKey(Rc.date), String(lt)); Rc.dirty = Rc.pts.some(p => p[0] > lt); lastPush = Date.now(); lastPushOk = new Date(); lastPushErr = ''; }
    else { lastPushErr = q.error.message || '저장 실패'; lastPush = Date.now(); }
  } catch (e) { lastPushErr = String(e.message || e); lastPush = Date.now(); } finally { pushing = false; }
}
function onFix(lat, lng, acc, ts) {
  if (!S.me || !isFinite(lat) || !isFinite(lng)) return;
  const d = new Date(ts && ts > 1e12 ? ts : Date.now()), day = ymd(d), t = Math.round(d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds());
  gpsLast = { lat, lng, acc: acc || 0, ts: d };
  if (acc > 120) { if (!document.hidden) { showMe(); gpsBadge(); } return; }   // 오차가 너무 큰 점은 저장하지 않음
  if (day !== REC.date) { const prev = REC.date; if (prev && REC.dirty) pushTrack();
    REC = { date: day, pts: jGet(trkKey(day), []), dirty: false };
    if (!S.view) { if (S.date === day) TRK = REC; else if (!prev || S.date === prev) { S.date = day; loadDay(); } } }
  const L = REC.pts[REC.pts.length - 1];
  if (!L || hav({ lat: L[1], lng: L[2] }, { lat, lng }) >= 15 || t - L[0] >= 120) { REC.pts.push([t, +lat.toFixed(6), +lng.toFixed(6), Math.round(acc || 0)]); saveTrack(); }
  if (REC.dirty && Date.now() - lastPush > 45000) pushTrack();   // 백그라운드에서도 위치가 들어올 때 바로 서버 저장(타이머에 기대지 않음)
  if (!document.hidden) { showMe(); gpsBadge(); }
  autoSoon();
}
/* 실시간 갱신 — 위치가 들어올 때마다 늦어도 10초 안에 구간·경로를 다시 그림(예전에는 움직이는 동안 갱신이 계속 미뤄졌음) */
let autoLast = 0;
function autoSoon() {
  const run = () => { autoT = null; autoLast = Date.now(); if (!document.hidden && S.date === TRK.date && !S.view) { autoLegs(); drawTrack(); } };
  if (autoT) return; const wait = Math.max(0, 10000 - (Date.now() - autoLast)); autoT = setTimeout(run, wait);
}
function showMe() {
  if (!M || !gpsLast) return;
  if (!meOv) { meEl = el('', 'me-dot'); meEl.title = '내 위치'; meOv = M.overlay(gpsLast.lat, gpsLast.lng, meEl, 11); } else meOv.move(gpsLast.lat, gpsLast.lng);
  meEl.title = `내 위치 · ${hm(gpsLast.ts.getHours() * 60 + gpsLast.ts.getMinutes())} (오차 ${Math.round(gpsLast.acc)}m)`;
  if (meFollow) M.center(gpsLast.lat, gpsLast.lng);
}
/* 지도에 내 위치 실시간 표시 — GPS 기록을 꺼 둔 때에도 화면에만 보여 줌(저장하지 않음) */
let liveId = null, meFollow = false;
function liveStart(ask) {
  if (DEMO) { showMe(); return; }
  if ((gpsId != null) || liveId != null || !navigator.geolocation || document.hidden) return;
  liveId = navigator.geolocation.watchPosition(p => { if (gpsId != null) return liveStop(); gpsLast = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, ts: new Date(p.timestamp) }; showMe(); },
    e => { liveStop(); if (ask) toast(e.code === 1 ? '위치 권한이 꺼져 있습니다 — 설정(브라우저 주소창 자물쇠)에서 위치를 허용하세요' : '위치를 가져오지 못했습니다: ' + e.message); },
    { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 });
}
function liveStop() { if (liveId != null) { try { navigator.geolocation.clearWatch(liveId); } catch (e) { } liveId = null; } }
async function gpsStart(ask) {
  if (gpsId != null || !S.me) return;
  if (DEMO) { gpsId = 'demo'; return gpsBadge(); }   // 데모: 기록 중 화면만 보여 줌
  const B = BGP();
  try {
    if (B) {
      gpsId = await B.addWatcher({ backgroundTitle: '일일 점검 경로 — 위치 기록 중', backgroundMessage: '점검 경로를 자동 기록하고 있습니다. 정지: 앱 › 이름 › GPS 자동 기록', requestPermissions: true, stale: false, distanceFilter: 8 },
        (loc, err) => { if (err) { if (err.code === 'NOT_AUTHORIZED') gpsDenied(B); return; } onFix(loc.latitude, loc.longitude, loc.accuracy, loc.time); });
    } else if (navigator.geolocation) {
      gpsId = navigator.geolocation.watchPosition(p => onFix(p.coords.latitude, p.coords.longitude, p.coords.accuracy, p.timestamp),
        e => { if (e.code === 1) { gpsStop(true); if (ask) toast('위치 권한이 거부되었습니다 — 브라우저 주소창의 위치 권한을 허용하세요'); } }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 });
    } else return toast('이 기기는 위치 기능을 쓸 수 없습니다');
  } catch (e) { gpsId = null; toast('GPS를 시작하지 못했습니다: ' + (e.message || e)); }
  gpsBadge();
}
function gpsDenied(B) { gpsStop(true); ask('위치 권한이 필요합니다', '일일 점검 경로가 GPS로 점검 경로를 자동 기록하려면 위치 권한이 필요합니다. 설정에서 「위치 → 앱 사용 중에만 허용 · 정확한 위치 켜기」와 「알림 허용」을 켜 주세요.', [['설정 열기', 'pri', () => B.openSettings()]]); }
async function gpsStop(keepPref) {
  const B = BGP();
  if (gpsId != null && gpsId !== 'demo') { try { if (B) await B.removeWatcher({ id: gpsId }); else navigator.geolocation.clearWatch(gpsId); } catch (e) { } }
  gpsId = null; if (REC.dirty) pushTrack(); gpsBadge(); liveStart(false);
}
function gpsAuto() { gpsBadge(); setTimeout(() => gpsLog('start'), 6000); modeBanner(); if (gpsWanted()) gpsStart(false); setTimeout(() => liveStart(false), 1500);
  setTimeout(() => { if (!S.me) return; const d = today(); if (REC.date !== d) REC = { date: d, pts: jGet(trkKey(d), []), dirty: false }; REC.dirty = true; pushTrack(); }, 4000);
  try { const old = ymd(new Date(Date.now() - 21 * 864e5)); Object.keys(localStorage).filter(k => k.startsWith('stdr_trk_') && k.slice(-10) < old).forEach(k => localStorage.removeItem(k)); } catch (e) { } }
let lastToday = today();
document.addEventListener('visibilitychange', () => { if (!document.hidden && today() !== lastToday) { if (!S.view && S.date === lastToday) { S.date = today(); loadDay(); } lastToday = today(); }
  if (document.hidden) { liveStop(); if (REC.dirty) pushTrack(); } else liveStart(false);
  /* v1.5.3 다른 기기(PC·휴대폰·태블릿)에서 고친 오늘 경로를 화면으로 돌아올 때 다시 불러옴 — 입력 중이거나 아직 못 올린 변경이 있으면 건너뜀 */
  if (!document.hidden && !DEMO && SB && S.me && S.tab === 'day' && !S.view && Date.now() - (window.__drPullAt || 0) > 20000) { const a = document.activeElement, busyIn = a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName);
    if (!busyIn && !document.querySelector('.modal.on,.modal.show,.sheet.on')) { window.__drPullAt = Date.now(); setTimeout(() => { const c = cacheGet(S.me.id)[S.date]; if (!(c && c._local)) loadDay(); }, 600); } } if (document.hidden) { } else if (gpsId != null && TRK.date === S.date && !S.view) { showMe(); autoLegs(); drawTrack(); } });
function gpsBadge() {
  const b = $('gpsBadge'); if (!b) return;
  const on = gpsId != null;
  b.className = 'gps ' + (on ? 'on' : 'off');
  b.innerHTML = on ? `📡 GPS 기록 중<small>${gpsLast ? '마지막 ' + hm(gpsLast.ts.getHours() * 60 + gpsLast.ts.getMinutes()) : '위치 찾는 중…'}</small>` : `📡 GPS 정지<small>${gpsWanted() ? '시작 중…' : '내 정보에서 켜기'}</small>`;
}
/* 실제로 움직인 모든 경로(GPS) — 파란 굵은 선 + 출발·현재(마지막) 표시 */
let trkFitted = '';
function drawTrack() {
  trkShapes.forEach(x => x.remove()); trkShapes = [];
  if (!M || TRK.date !== S.date || !TRK.pts.length) return;
  const pts = TRK.pts.map(p => [p[1], p[2]]), f = TRK.pts[0], l = TRK.pts[TRK.pts.length - 1];
  if (pts.length > 1) {
    trkShapes.push(M.line(pts, { color: '#ffffff', weight: 9, opacity: .95, z: 1 }));
    trkShapes.push(M.line(pts, { color: '#1c64f2', weight: 5, opacity: .9, z: 1 }));
  }
  trkShapes.push(M.overlay(f[1], f[2], el(`🟢 출발 ${hm(f[0] / 60)}`, 'ptag s'), 7, 1.4));
  if (TRK.pts.length > 1) trkShapes.push(M.overlay(l[1], l[2], el(`${S.date === today() ? '📍 마지막' : '🏁 끝'} ${hm(l[0] / 60)}`, 'ptag e'), 7, 1.4));
  const key = S.date + '|' + (S.view ? S.view.id : 'me');   // 그날 처음 그릴 때 경로 전체가 보이게
  if (trkFitted !== key && !(S.route && S.route.legs && S.route.legs.length)) { trkFitted = key; M.fit(pts); }
}
/* =====================================================================
 * GPS → 구간 자동 생성 (v1.3.0)
 *   · 등록된 사업장·본사·지사·내 장소 반경 안을 지나거나 머물면 그곳이 구간의 도착지 겸 다음 구간의 출발지
 *   · 그 밖의 임의 지점은 자동으로 나누지 않음 → 「✂ 여기서 구간 나누기」로 수동 지정(r.cuts)
 *   · 하루 첫 위치(사업장이 아니면 「출발 위치」)에서 시작, 마지막 지점 → 현재 위치는 「이동 중」 구간으로 실시간 표시
 * ===================================================================== */
const SITE_R = 1000;                      // 이 거리 안으로 지나가면 그 사업장을 구간 경계로(m)
const SITE_HIT = 300;                      // 이 거리 안이면 「들른 것」(도착·출발 시각을 그 안에서 계산)
function allPlaces() { return [...S.places.map(x => ({ ...x, kind: 'place', key: x.key || 'pl:' + x.name })), ...PLACES0]; }
function placeAt(p, R0 = SITE_R) { let best = null, bd = 1e9; allPlaces().forEach(q => { const d = hav(p, q); if (d < bd) { bd = d; best = q; } }); return bd <= R0 ? best : null; }
function nearPlace(p) { return placeAt(p, 250); }
const P2 = p => ({ lat: p[1], lng: p[2] });
function leaveT(P, j, at, tLast) {         // j번째 점이 처음 벗어난 점 → 실제 출발 시각 추정(30km/h 기준으로 거슬러 계산)
  if (j >= P.length) return tLast; return Math.max(tLast, P[j][0] - Math.round(hav(at, P2(P[j])) / 8.3));
}
/* 사업장 근처 통과 찾기 — 1km 안에 들어온 구간마다 가장 가까운 사업장 하나(300m 안으로 들어간 곳은 모두) */
function visits(P) {
  const PL = allPlaces(), near = P.map(p => { let b = null, bd = 1e9; for (const q of PL) { const d0 = hav(P2(p), q); if (d0 < bd) { bd = d0; b = q; } } return bd <= SITE_R ? { q: b, d: bd } : null; });
  const V = [];
  for (let i = 0; i < P.length;) {
    if (!near[i]) { i++; continue; }
    let j = i; while (j + 1 < P.length && near[j + 1]) j++;
    const subs = [];
    for (let k = i; k <= j;) { const q = near[k].q; let m = k, md = near[k].d, mi = k; while (m + 1 <= j && near[m + 1].q === q) { m++; if (near[m].d < md) { md = near[m].d; mi = m; } } subs.push({ q, i0: k, i1: m, md, mi }); k = m + 1; }
    let keep = subs.filter(s => s.md <= SITE_HIT); if (!keep.length) keep = [subs.reduce((x, y) => y.md < x.md ? y : x)];
    keep.forEach(s => { let a0 = s.mi, b0 = s.mi;
      if (s.md <= SITE_HIT) { a0 = s.i0; while (a0 < s.i1 && near[a0].d > SITE_HIT) a0++; b0 = s.i1; while (b0 > a0 && near[b0].d > SITE_HIT) b0--; }
      V.push({ q: s.q, a: a0, b: b0, hit: s.md <= SITE_HIT }); });
    i = j + 1;
  }
  return V;
}
function bounds(P, r) {
  const B = [];
  visits(P).forEach(v => B.push({ key: v.q.key, hit: v.hit, pt: ptOf(v.q), tIn: P[v.a][0], tOut: v.hit ? leaveT(P, v.b + 1, v.q, P[v.b][0]) : P[v.b][0], i0: v.a, i1: v.b, left: v.b < P.length - 1 }));
  (r.cuts || []).forEach(c => {          // 수동으로 나눈 지점
    let k = 0; while (k + 1 < P.length && P[k + 1][0] <= c.t) k++;
    B.push({ key: 'cut:' + c.t, cut: true, pt: { name: c.name, lat: c.lat, lng: c.lng, kind: 'gps', addr: c.addr || '' }, tIn: c.t, tOut: c.t, i0: k, i1: k, left: k < P.length - 1 });
  });
  B.sort((x, y) => x.tIn - y.tIn);
  // 지나가기만 한 사업장(300m 밖)이 들른 곳과 800m 안이면 빼서 아주 짧은 구간이 생기지 않게
  for (let k = 0; k < B.length; k++) { const b = B[k]; if (b.hit !== false) continue;
    const pv = B[k - 1], nx = B[k + 1];
    if ((pv && pv.hit !== false && pathM(P.slice(pv.i1, b.i0 + 1)) < 800) || (nx && nx.hit !== false && pathM(P.slice(b.i1, nx.i0 + 1)) < 800)) B.splice(k--, 1); }
  // 같은 곳을 잠깐 벗어났다 돌아온 것은 한 번으로 합침
  for (let k = 1; k < B.length; k++) { const a = B[k - 1], b = B[k];
    if (a.key === b.key && pathM(P.slice(a.i1, b.i0 + 1)) < 400) { a.tOut = b.tOut; a.i1 = b.i1; a.left = b.left; B.splice(k--, 1); } }
  // 하루 시작: 첫 위치가 사업장이 아니면 「출발 위치」
  if (P.length && (!B.length || B[0].i0 > 0)) {
    let k = 1; while (k < P.length && hav(P2(P[0]), P2(P[k])) < 120) k++;
    if (!B.length || pathM(P.slice(0, B[0].i0 + 1)) >= 300)
      B.unshift({ key: 'start', start: true, pt: { name: `출발 위치 ${hm(P[0][0] / 60)}`, lat: P[0][1], lng: P[0][2], kind: 'gps' }, tIn: P[0][0], tOut: leaveT(P, k, P2(P[0]), P[k - 1][0]), i0: 0, i1: k - 1, left: k < P.length });
  }
  return B;
}
function pathM(seg) { let m = 0; for (let x = 1; x < seg.length; x++) m += hav(P2(seg[x - 1]), P2(seg[x])); return m; }
let autoBusy = false;
async function autoLegs() {
  if (autoBusy || S.view || !S.route || TRK.date !== S.route.date) return; autoBusy = true;
  try {
    const P = TRK.pts, r = S.route, B = bounds(P, r), skip = new Set(r.skip || []);
    const olds = r.legs.filter(l => l.auto), prev = new Map(olds.map(l => [l.autoKey, l])), prevFrom = new Map(olds.map(l => [String(l.autoKey).split('>')[0], l]));
    const auto = [], bk = b => `${b.key}@${b.tIn}`;
    const make = (a, b, live) => {
      const seg = P.slice(a.i1, live ? P.length : b.i0 + 1); if (seg.length < 2) return null;
      const m = pathM(seg); if (m < (live ? 150 : 200)) return null;
      const key = `${bk(a)}>${live ? 'live' : bk(b)}`; if (skip.has(key)) return null;
      const old = prev.get(key) || prevFrom.get(bk(a)) || {};
      const last = seg[seg.length - 1], tEnd = live ? last[0] : b.tIn, v = m / Math.max(60, tEnd - a.tOut) * 3.6;
      const to = live ? { name: '이동 중 · 현재 위치', lat: last[1], lng: last[2], kind: 'gps' } : b.pt;
      return { id: old.id || uid(), auto: true, autoKey: key, live: !!live, from: old.fromFixed ? old.from : a.pt, to: !live && old.toFixed && old.autoKey === key ? old.to : to,
        fromFixed: old.fromFixed, toFixed: !live && old.autoKey === key ? old.toFixed : false, mode: old.mode ?? (v < 7 ? 'walk' : ''), purpose: old.purpose || '',
        dep: hm(a.tOut / 60), arr: live ? '' : hm(b.tIn / 60), km: Math.round(m / 100) / 10, gpsKm: Math.round(m / 100) / 10,
        path: simplify(seg.map(p => [p[1], p[2]]), 15), src: 'gps', toll: old.autoKey === key ? old.toll : undefined, tollM: old.tollM, kmM: old.kmM, sec: tEnd - a.tOut, ck: old.ck, now: live ? hm(last[0] / 60) : '' };
    };
    for (let k = 0; k + 1 < B.length; k++) { const leg = make(B[k], B[k + 1]); if (!leg) continue;
      const lm = legMode(r, leg);   // 통행료는 같은 출발·도착을 카카오 길찾기로 확인(차량일 때만)
      if (MODES[lm]?.api === 'navi' && leg.toll == null) { const res = await routeFor(lm, leg.from, leg.to); if (res.src === 'kakao') leg.toll = res.toll || 0; }
      if (leg.toll == null) leg.toll = 0; auto.push(leg); }
    const L = B[B.length - 1]; if (L && L.left) { const lv = make(L, null, true); if (lv) { lv.toll = 0; auto.push(lv); } }
    const manual = r.legs.filter(l => !l.auto);
    const sig = () => JSON.stringify(r.legs.map(l => [l.autoKey, l.dep, l.arr, l.km, l.now, l.from?.name, l.to?.name]));
    const before = sig();
    r.legs = [...manual, ...auto].sort((x, y) => (toMin(x.dep) ?? 9999) - (toMin(y.dep) ?? 9999));
    if (sig() !== before) { save(); if (S.tab === 'day') safeRender(); drawRoute(false); summary(); }
  } finally { autoBusy = false; }
}
/* 입력 중에는 화면을 다시 그리지 않음(글자가 지워지지 않게) — 입력을 마치면 그림 */
let pendRender = false;
function safeRender() { const f = document.activeElement; if (f && $('pbody').contains(f) && /INPUT|TEXTAREA|SELECT/.test(f.tagName)) { pendRender = true; return; } renderPanel(); }
document.addEventListener('focusout', () => setTimeout(() => { if (pendRender) { const f = document.activeElement; if (!(f && $('pbody').contains(f) && /INPUT|TEXTAREA|SELECT/.test(f.tagName))) { pendRender = false; if (S.tab === 'day') renderPanel(); } } }, 200));
/* 임의 지점을 구간 경계로 — 수동 */
function cutHere() {
  if (S.view) return; if (!gpsLast) return toast('아직 현재 위치를 받지 못했습니다');
  const d = gpsLast.ts, t = d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds();
  if (ymd(d) !== S.date) return toast('오늘 날짜에서만 나눌 수 있습니다');
  editText('여기서 구간 나누기', '이 지점의 이름 (도착지 겸 다음 구간 출발지)', `지정 위치 ${hm(t / 60)}`, async name => {
    const r = S.route; r.cuts = (r.cuts || []).concat({ t, lat: +gpsLast.lat.toFixed(6), lng: +gpsLast.lng.toFixed(6), name: name || `지정 위치 ${hm(t / 60)}` });
    if (M.addr) { try { const ad = await M.addr(gpsLast.lat, gpsLast.lng); if (ad) r.cuts[r.cuts.length - 1].addr = ad; } catch (e) { } }
    save(); await autoLegs(); renderPanel(); toast('지금 위치를 구간 경계로 정했습니다'); });
}
function cutAt(i) {   // 자동 구간 안의 시각을 골라 나누기
  const l = S.route.legs[i]; if (!l || !l.auto) return;
  editText('구간 나누기', `나눌 시각 (${l.dep}~${l.arr || l.now || ''})`, l.dep, v => {
    const m = toMin(v); if (m == null) return toast('시각을 HH:MM 으로 적어 주세요'); const t = m * 60;
    const P = TRK.pts; let k = 0; while (k + 1 < P.length && P[k + 1][0] <= t) k++; const p = P[k]; if (!p) return;
    const r = S.route; r.cuts = (r.cuts || []).concat({ t, lat: p[1], lng: p[2], name: `지정 위치 ${hm(m)}` }); save(); autoLegs().then(renderPanel); toast(`${hm(m)} 지점에서 구간을 나눴습니다`); });
}
function uncut(key) { const r = S.route, t = +String(key).slice(4); r.cuts = (r.cuts || []).filter(c => c.t !== t); save(); autoLegs().then(renderPanel); toast('구간 나누기를 취소했습니다'); }
function demoTrack() {   // 데모: 예시 동선(본사 → 무림피앤피 사택)의 GPS 점
  const h = byKey('hq'), a = byKey('br:동부') || h, b = byKey('site:3'), out = []; let t = 8 * 3600 + 40 * 60;
  const go = (p, q, n, dt) => { for (let k = 1; k <= n; k++) { const f = k / n; out.push([t, +(p.lat + (q.lat - p.lat) * f).toFixed(6), +(p.lng + (q.lng - p.lng) * f + Math.sin(f * 7) * 0.004).toFixed(6), 8]); t += dt; } };
  out.push([t, h.lat, h.lng, 10]); t += 1500;            // 본사에서 출발
  go(h, a, 30, 60); t += 1800; out.push([t, a.lat, a.lng + 2e-5, 9]);   // 동부지사 도착·머묾
  go(a, b, 35, 70); t += 900; out.push([t, b.lat + 2e-5, b.lng, 9]);
  go(b, { lat: b.lat + 0.04, lng: b.lng + 0.05 }, 12, 60);               // 이동 중(현재)
  return out;
}
/* 사용자 정보 — GPS 자동 기록 켜기/끄기 */
function openMe() {
  const on = gpsWanted(), run = gpsId != null;
  dlg(`<div class="bh"><h3>👤 내 정보 — ${E(S.me.name)}</h3><button class="sm" data-close>✕</button></div><div class="bb">
    <div class="info">${E(S.me.dept || '')} · ${E(S.owner ? '제작자' : S.me.role === 'admin' ? '관리자' : '사용자')}<br>${E(S.me.email || '')}</div>
    <div class="sec">📡 휴대폰 GPS 자동 기록 (24시간)</div>
    <div class="sw"><span class="t"><b>GPS로 점검 경로 자동 기록 (이 기기)</b><small>${NATIVE ? '앱을 설치하고 처음 실행한 순간부터 화면이 꺼져도 24시간 기록합니다. 기록 중에는 알림 표시줄에 「위치 기록 중」이 보입니다.' : '이 브라우저가 열려 있는 동안 기록합니다. 화면이 꺼져도 기록하려면 안드로이드 앱을 설치하세요.'}</small></span>
      <label class="tg"><input type="checkbox" id="meGps" ${on ? 'checked' : ''}><span></span></label></div>
    <div class="info" style="margin-top:8px">${RUNMODE() === 'inapp' ? '⚠ <b>통합관리 등 다른 앱 화면 안에서 열림</b> — 이 화면에서는 <b>켜져 있을 때만</b> 기록됩니다. 하루 종일 기록하려면 <a href="stdr://open"><b>일일 점검 경로 앱으로 열기</b></a>(앱이 없으면 <a href="' + APP.apk + '">설치</a>).' : NATIVE ? '📱 <b>일일 점검 경로 앱</b> — 화면이 꺼져도 기록합니다. 알림 표시줄의 「위치 기록 중」이 떠 있어야 하며, 최근 앱 목록에서 앱을 밀어 지우면 기록이 멈춥니다.' : MOBILE ? '⚠ <b>브라우저(크롬) 화면에서 실행 중</b> — 이 방식은 <b>화면이 켜져 있고 이 앱이 앞에 있을 때만</b> 기록됩니다. 하루 종일 기록하려면 <a href="https://github.com/sadness500-boop/Daily-Inspection-Route/releases/download/app-latest/stdr-latest.apk"><b>안드로이드 앱(APK)</b></a>을 설치해 그 앱으로 쓰세요.' : '💻 <b>PC</b> — PC는 기본으로 기록하지 않습니다(휴대폰 기록만 사용).'}</div>
    <div class="tagline">이 기기: <b>${run ? '기록 중' : '정지'}</b>${gpsLast ? ` · 마지막 위치 ${hm(gpsLast.ts.getHours() * 60 + gpsLast.ts.getMinutes())} (오차 ${Math.round(gpsLast.acc)}m)` : ''} · 오늘 기록 점 ${REC.date === today() ? REC.pts.length : 0}개 · 서버 저장 ${lastPushOk ? hm(lastPushOk.getHours() * 60 + lastPushOk.getMinutes()) : '아직 없음'}${lastPushErr ? ` · <span style="color:var(--red)">저장 오류: ${E(lastPushErr)}</span>` : ''}</div>
    <div class="tagline">기록된 위치는 내 「일일 점검 경로」 기록과 같은 공개 규칙을 따릅니다(기본: 나만 보기). 등록된 사업장·본사·지사·내 장소 1km 안으로 지나가거나 머물면 그곳을 구간의 도착지·출발지로 삼아 구간(실제 출발·도착 · 실제 km · 통행료)을 자동으로 만듭니다. 임의 지점은 「✂ 구간 나누기」로 직접 정합니다.</div>
    <div class="row" style="margin-top:12px"><button id="meAuto">↻ GPS로 오늘 구간 다시 만들기</button></div>
    <div class="row" style="margin-top:10px"><a href="${APP.main}" target="_blank" rel="noopener"><button>🏠 통합관리 시스템</button></a><button class="red" id="bOut">로그아웃</button></div></div>`);
  $('bOut').onclick = logout;
  $('meGps').onchange = async e => { lsSet('stdr_gps_dev', e.target.checked ? '1' : '0');
    if (e.target.checked) { await gpsStart(true); toast('GPS 자동 기록을 시작했습니다'); } else { await gpsStop(); toast('GPS 자동 기록을 정지했습니다 — 다시 켜기 전까지 기록하지 않습니다'); } openMe(); };
  $('meAuto').onclick = async () => { closeDlg(); if (S.date !== today()) { S.date = today(); await loadDay(); } await pushTrack(); await loadTrack(today()); drawTrack(); await autoLegs(); toast('GPS 기록으로 오늘 구간을 만들었습니다'); };
}

window.DIR = { S, APP, autoLegs, openMe, calcAll, exportXls, openGuide, openShare, openOwner, openXls, setTab };
boot();
})();

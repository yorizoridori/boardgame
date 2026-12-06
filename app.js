// supabase-js 2.120.0 을 web 폴더에 같이 둠 (esm.sh 에서 조각 파일 여러 개를 받느라 느렸음)
const { createClient } = window.supabase;
import { SUPABASE_URL, SUPABASE_KEY, APP_NAME } from './config.js?v=3';
import { createSudoku } from './sudoku.js?v=2';
import { createSlither } from './slither.js?v=2';

const sb = createClient(SUPABASE_URL, SUPABASE_KEY);
const app = document.getElementById('app');
document.title = APP_NAME;

// ======================= 상수 =======================
const MEEPLE = 'M50 9c-9 0-16 7-16 15 0 6 3 10 7 13l-21 8c-6 2-10 7-10 12 0 5 4 8 9 8h10l-9 23c-2 5 2 10 7 10h13l10-16 10 16h13c5 0 9-5 7-10l-9-23h10c5 0 9-3 9-8 0-5-4-10-10-12l-21-8c4-3 7-7 7-13 0-8-7-15-16-15z';
const COLORS = [
  ['#c8524a', '빨강'], ['#4c8fd1', '파랑'], ['#e2a643', '겨자'], ['#5ba55e', '초록'], ['#e07b9b', '분홍'],
  ['#8a6fc7', '보라'], ['#3a9e98', '청록'], ['#e8834a', '주황'], ['#3d5a80', '남색'], ['#a8c94a', '연두'],
];
const KINDS = { hfk: '보드게임클럽', saii: '게임하는 사이', corn: '콘브래드', bungae: '번개' };
const GROUP_NAMES = { hfk: KINDS.hfk, saii: KINDS.saii, corn: KINDS.corn, guest: '게스트' };
const groupLabel = (groups) => (groups || []).map((g) => GROUP_NAMES[g]).filter(Boolean).join(' · ');
const TILE_COLORS = ['#16181D', '#0F766E', '#7C3AED', '#C2410C', '#1D4ED8', '#BE185D', '#3d5a80'];
const ICONS = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  record: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  share: '<path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  chevron: '<path d="M9 5l7 7-7 7"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1.2" fill="currentColor"/><circle cx="15" cy="15" r="1.2" fill="currentColor"/><circle cx="15" cy="9" r="1.2" fill="currentColor"/><circle cx="9" cy="15" r="1.2" fill="currentColor"/>',
};
const icon = (n, s = 22) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`;

// ======================= 상태 · 도우미 =======================
const S = { me: null, members: new Map(), form: null, gameSort: 'wins', gamesSort: 'plays', saving: false, clockOffset: 0 };

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeColor = (c) => (/^#[0-9a-fA-F]{6}$/.test(c || '') ? c : '#8a909c');
const meeple = (color, size = 40) => {
  const c = safeColor(color);
  return `<span class="ava" style="--c:${c};width:${size}px;height:${size}px"><svg viewBox="0 0 100 100" aria-hidden="true"><path d="${MEEPLE}" fill="${c}"/></svg></span>`;
};
const memberOf = (id) => S.members.get(id);
const nameOf = (id) => memberOf(id)?.nickname || '(알 수 없음)';
const colorOf = (id) => memberOf(id)?.color;
// 게임 타일: 첫 번째 장르의 선 아이콘 + 장르 색 (장르 없으면 보드 아이콘 + 이름 기반 색)
const GENRE_TILE = {
  '파티': ['#DB2777', '<path d="M4 20l5-13 8 8z"/><path d="M14 4v2M19 9h2M17.5 5.5l1.5-1.5M13 9.5c1-1 2.5-1.5 4-1"/>'],
  '전략': ['#1D4ED8', '<path d="M8 21h8M9 21l1-7h4l1 7M8 6h8l-1 4H9z"/><path d="M8 3v3M12 3v3M16 3v3"/>'],
  '마피아·추리': ['#6D28D9', '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5.5 5.5"/>'],
  '협력': ['#0F766E', '<path d="m11 17 2 2a1 1 0 1 0 3-3"/><path d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4"/><path d="m21 3 1 11h-2"/><path d="M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3"/><path d="M3 4h8"/>'],  // 악수 (Lucide handshake, ISC)
  '카드': ['#C2410C', '<rect x="4" y="6" width="11" height="15" rx="2" transform="rotate(-10 9.5 13.5)"/><rect x="10" y="3" width="11" height="15" rx="2"/>'],
  '주사위': ['#16181D', '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1.2" fill="currentColor"/><circle cx="15" cy="15" r="1.2" fill="currentColor"/><circle cx="15" cy="9" r="1.2" fill="currentColor"/><circle cx="9" cy="15" r="1.2" fill="currentColor"/>'],
  '경매·거래': ['#A16207', '<path d="M4 8h13l-3-3M20 16H7l3 3"/>'],
  '타일·퍼즐': ['#3d5a80', '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>'],
  '순발력': ['#DC2626', '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>'],
  '말빨·블러핑': ['#475569', '<path d="M4 5h16v11H10l-5 4v-4H4z"/><path d="M9 10.5h.01M12 10.5h.01M15 10.5h.01"/>'],
  '2인 전용': ['#0E7490', '<path d="M5 4l10.5 10.5M19 4L8.5 14.5"/><path d="M13 16.5l4.5-4.5M11 16.5L6.5 12"/><path d="M15.5 18.5l2 2M8.5 18.5l-2 2"/>'],
  '레거시·캠페인': ['#7C2D12', '<path d="M12 6c-2-1.5-5-2-8-1.5V19c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V4.5c-3-.5-6 0-8 1.5zM12 6v14.5"/>'],
};
const BOARD_ICON = '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 12h16M12 4v16"/>';
const gameTile = (name, genres) => {
  const g = (genres || []).find((x) => GENRE_TILE[x]);
  let color, svg;
  if (g) [color, svg] = GENRE_TILE[g];
  else { let h = 0; for (const ch of String(name)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; color = TILE_COLORS[h % TILE_COLORS.length]; svg = BOARD_ICON; }
  return `<span class="gtile" style="background:${color}" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${svg}</svg></span>`;
};
const fmtNum = (n) => (Number.isInteger(Number(n)) ? String(Number(n)) : Number(n).toFixed(1));

const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const WD = '일월화수목금토';
const dayIndex = (d) => Math.round(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 86400000);
const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const fmtDate = (iso) => { const d = new Date(iso); return `${d.getMonth() + 1}월 ${d.getDate()}일 ${WD[d.getDay()]}요일`; };
const fmtShort = (iso) => { const d = new Date(iso); return `${d.getMonth() + 1}/${d.getDate()}(${WD[d.getDay()]})`; };
const fmtTime = (iso) => { const d = new Date(iso); const h = d.getHours(); return `${h < 12 ? '오전' : '오후'} ${h % 12 === 0 ? 12 : h % 12}:${pad(d.getMinutes())}`; };
const fmtPlayed = (s) => { const [, m, d] = String(s).split('-'); return `${Number(m)}/${Number(d)}`; };
const dday = (iso) => { const diff = dayIndex(new Date(iso)) - dayIndex(new Date()); return diff === 0 ? '오늘' : diff === 1 ? '내일' : diff > 0 ? `D-${diff}` : '지난 모임'; };
const isToday = (iso) => dayIndex(new Date(iso)) === dayIndex(new Date());
const isPastOrToday = (iso) => dayIndex(new Date(iso)) <= dayIndex(new Date());
const mapUrl = (m) => (m.place_url && /^https:\/\//.test(m.place_url) ? m.place_url : `https://map.naver.com/p/search/${encodeURIComponent(m.place_name)}`);
const meetupLink = (id) => `${location.origin}${location.pathname}#/meetup/${id}`;

function must(res) { if (res.error) throw res.error; return res.data; }

// ---------- 서버 시계 기준 카운트다운 ----------
function syncClock(serverNow) { if (serverNow) S.clockOffset = new Date(serverNow).getTime() - Date.now(); }
function fmtCountdown(ms) {
  if (ms <= 0) return '00:00:00';
  const s = Math.floor(ms / 1000), d = Math.floor(s / 86400);
  return `${d ? `${d}일 ` : ''}${pad(Math.floor((s % 86400) / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}
function tick() {
  const now = Date.now() + S.clockOffset;
  document.querySelectorAll('[data-until]').forEach((el) => {
    const left = new Date(el.dataset.until).getTime() - now;
    el.textContent = fmtCountdown(left);
    if (left <= 0 && el.dataset.reload && !el.dataset.fired) { el.dataset.fired = '1'; setTimeout(() => route(false), 1500); }
  });
}
setInterval(tick, 1000);
async function gateStatus(meetupId) {
  const gs = must(await sb.rpc('gate_status', { p_meetup: meetupId }));
  syncClock(gs?.server_now);
  return gs;
}

function errText(e) {
  const m = (e && (e.message || e.details)) || String(e);
  if (m.includes('wrong_invite')) return '입장 암호가 달라요. 모임장에게 물어봐 주세요.';
  if (m.includes('wrong_code')) return '그 복구 코드를 찾을 수 없어요. 다시 확인해 주세요.';
  if (m.includes('already_member')) return '이 폰은 이미 다른 닉네임으로 들어와 있어요.';
  if (m.includes('not_open')) return '아직 입장퀴즈가 열리지 않았어요.';
  if (m.includes('not_allowed')) return '이 모임의 호스트만 할 수 있어요.';
  if (m.includes('no_gate')) return '이 모임에는 입장퀴즈가 없어요.';
  if (m.includes('nickname') && (e.code === '23505' || m.includes('duplicate'))) return '이미 누가 쓰는 닉네임이에요.';
  if (m.toLowerCase().includes('anonymous sign-ins are disabled')) return 'Supabase에서 익명 로그인이 꺼져 있어요.';
  if (e && (e.code === '42501' || m.includes('row-level security'))) return '이 작업을 할 권한이 없어요.';
  if (m.includes('Failed to fetch') || m.includes('NetworkError')) return '인터넷 연결을 확인해 주세요.';
  return m;
}

let toastTimer;
function toast(msg) {
  document.querySelector('.toast')?.remove();
  const t = document.createElement('div');
  t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg;
  document.body.appendChild(t);
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.remove(), 2600);
}

function navigate(hash) { if (location.hash === hash) route(false); else location.hash = hash; }

// ======================= 화면 뼈대 =======================
function navBar(tab) {
  const item = (href, key, ic, label) => `<a href="${href}" class="${tab === key ? 'on' : ''}" ${tab === key ? 'aria-current="page"' : ''}>${icon(ic)}${label}</a>`;
  return `<nav class="nav" aria-label="하단 메뉴"><div class="in">${item('#/', 'home', 'home', '홈')}${item('#/games', 'games', 'dice', '게임')}${item('#/record', 'record', 'record', '기록하기')}${item('#/me', 'me', 'user', '내 정보')}</div></nav>`;
}
function page({ title, back, right = '', body, tab = null, brand = false }) {
  const head = brand
    ? `<header class="top"><div class="col"><h1 class="brand">${esc(APP_NAME)}</h1><span class="muted">${esc(S.me?.nickname || '')}님, 안녕하세요</span></div><div class="right">${right}</div></header>`
    : `<header class="top">${back ? `<a class="iconbtn" href="${back}" aria-label="뒤로">${icon('back', 24)}</a>` : ''}${title ? `<h1>${esc(title)}</h1>` : ''}<div class="right">${right}</div></header>`;
  app.innerHTML = `<div class="wrap">${head}<main class="stack">${body}</main></div>${tab !== false && S.me ? navBar(tab) : ''}`;
  tick();
}
function loading() { app.innerHTML = '<div class="wrap"><p class="empty" style="padding-top:40vh">불러오는 중…</p></div>'; }

// ======================= 데이터 =======================
async function loadMe() {
  S.membersAt = 0;   // 내 정보가 바뀌었을 수 있으니 멤버 목록도 다음에 새로 받기
  const { data: { session } } = await sb.auth.getSession();   // getUser()는 서버를 한 번 더 다녀와서 느림
  const user = session?.user;
  if (!user) { S.me = null; return; }
  S.me = must(await sb.from('members').select('*').eq('user_id', user.id).maybeSingle());
}
// 멤버 목록은 화면 옮길 때마다 기다리지 않음: 1분 안이면 그대로 쓰고, 오래됐으면 뒤에서 조용히 새로 받기
async function loadMembers() {
  const fresh = S.membersAt && Date.now() - S.membersAt < 60000;
  if (fresh) return;
  const p = sb.from('members').select('id,nickname,color,is_admin,groups,created_at,last_seen_at').order('nickname').then(must)
    .then((rows) => { S.members = new Map(rows.map((r) => [r.id, r])); S.membersAt = Date.now(); });
  if (S.membersAt) { p.catch(console.error); return; }
  await p;
}

// ======================= 라우터 =======================
function parseHash() {
  const h = location.hash.replace(/^#/, '') || '/';
  const [path, qs] = h.split('?');
  return { parts: path.split('/').filter(Boolean), q: new URLSearchParams(qs || '') };
}
async function route(showLoading = true) {
  const { parts, q } = parseHash();
  const name = parts[0] || '';
  try {
    if (!S.me) return name === 'restore' ? viewRestore() : viewJoin();
    if (showLoading) loading();
    await loadMembers();
    switch (name) {
      case '': return await viewHome();
      case 'new': return await viewMeetupForm(null);
      case 'edit': return await viewMeetupForm(parts[1]);
      case 'meetup': return await viewMeetup(parts[1]);
      case 'past': return await viewPast();
      case 'record': return await viewRecord(q);
      case 'me': return await viewMember(S.me.id);
      case 'member': return await viewMember(parts[1]);
      case 'games': return await viewGames();
      case 'game': return await viewGame(parts[1]);
      case 'gate': return await viewGateForm(parts[1]);
      case 'sudoku': return await viewSudoku(parts[1]);
      case 'slither': return await viewSlither(parts[1]);
      default: location.hash = '#/';
    }
  } catch (err) {
    console.error(err);
    page({ title: '문제가 생겼어요', back: '#/', tab: false, body: `<div class="card"><p>${esc(errText(err))}</p><button class="btn" data-act="reload">다시 시도</button></div>` });
  }
}

// ======================= 첫 입장 =======================
function viewJoin(step = 'form', code = '') {
  if (step === 'code') {
    return page({ title: '반가워요!', tab: false, body: `
      <div class="row">${meeple(S.me?.color, 72)}<div class="col"><span class="display" style="font-size:28px">${esc(S.me?.nickname)}님,</span><span class="display" style="font-size:28px">반가워요!</span></div></div>
      <p class="muted" style="font-size:15px;line-height:1.6">폰을 바꾸거나 브라우저 기록을 지우면 처음 화면이 다시 나와요. 그때 아래 코드를 넣으면 기록이 그대로 돌아와요.</p>
      <section class="card dark center" style="align-items:center"><span class="muted">내 복구 코드</span><span class="code">${esc(code)}</span><span class="muted">캡처해 두거나 메모장에 적어 두세요</span></section>
      <button class="btn" data-act="copy" data-text="${esc(code)}">코드 복사하기</button>
      <p class="info">${(S.me?.groups || []).includes('guest') ? '<b>게스트</b>로 들어왔어요. 반가워요!' : `<b>${esc(groupLabel(S.me?.groups))}</b> 멤버로 들어왔어요.`}${S.me?.is_admin ? ' 첫 번째로 들어오셔서 <b>관리자</b>도 되었어요.' : ''}</p>
      <button class="btn primary big" data-act="go-home">홈으로 가기</button>` });
  }
  const ua = navigator.userAgent;
  const kakao = /KAKAOTALK/i.test(ua);
  const ios = /iPhone|iPad|iPod/.test(ua) && !navigator.standalone;
  if ((ios || kakao) && step !== 'here') {
    return page({ title: '', tab: false, body: `
    <div class="col" style="gap:10px;padding-top:24px">
      <span class="display" style="font-size:20px;color:var(--accent)">${esc(APP_NAME)}</span>
      <h2 style="font-size:26px;line-height:1.3">${kakao ? '카톡 안에서 열렸어요' : '먼저 홈 화면에<br>추가해 주세요'}</h2>
      <p class="muted" style="font-size:15px;line-height:1.6">${kakao ? '카톡 안에서 가입하면 나중에 다시 가입해야 해요.' : '사파리에서 가입하면 홈 화면 아이콘에서는<br>처음부터 다시 가입해야 해요.'}</p>
    </div>
    <section class="card"><ol style="margin:0;padding-left:20px;line-height:1.9;font-size:15px">
      ${kakao ? `<li>${ios ? '오른쪽 아래' : '오른쪽 위'} <b>⋯ / ⋮ 메뉴</b> 누르기</li><li><b>다른 브라우저로 열기</b> 누르기</li><li>${ios ? '사파리에서' : '크롬에서'} 홈 화면에 추가하기</li>`
        : `<li>아래쪽 <b>공유 버튼(□↑)</b> 누르기</li><li><b>홈 화면에 추가</b> 누르기</li><li>홈 화면의 <b>주황 미플 아이콘</b>으로 들어와서 가입하기</li>`}
    </ol></section>
    <a class="btn link" href="#/restore">이미 가입했어요 · 복구 코드로 들어가기</a>
    <button class="btn link small" data-act="join-here">그래도 여기서 시작할래요</button>` });
  }
  page({ title: '', tab: false, body: `
    <div class="col" style="gap:10px;padding-top:24px">
      <span class="display" style="font-size:20px;color:var(--accent)">${esc(APP_NAME)}</span>
      <h2 style="font-size:28px;line-height:1.3">처음 오셨네요.<br>뭐라고 부를까요?</h2>
      <p class="muted" style="font-size:15px;line-height:1.5">한 번만 정하면 이 폰에서는 다음부터 바로 들어와져요. 닉네임은 나중에 바꿀 수 있어요.</p>
    </div>
    <form id="joinForm" class="stack" style="padding:0" novalidate>
      <div class="field"><label for="jInvite">입장 암호</label><input id="jInvite" name="invite" class="input" autocomplete="off" placeholder="모임장에게 받은 암호" required></div>
      <div class="field"><label for="jNick">닉네임</label><input id="jNick" name="nickname" class="input strong" maxlength="10" placeholder="예: 미플러버" autocomplete="nickname" required><span class="muted small">최대 10자</span></div>
      <fieldset style="border:none;padding:0;margin:0" class="field"><legend class="label" style="margin-bottom:8px">내 미플 색</legend>
        <div class="chips">${COLORS.map(([c, n], i) => `<label class="colorpick"><input class="sr" type="radio" name="color" value="${c}" ${i === 1 ? 'checked' : ''}><span class="sr">${n}</span>${meeple(c, 46)}</label>`).join('')}</div>
      </fieldset>
      <p class="form-error" role="alert"></p>
      <button class="btn primary big" type="submit">시작하기</button>
    </form>
    <a class="btn link" href="#/restore">이미 가입했어요 · 복구 코드로 들어가기</a>` });
}

function viewRestore() {
  page({ title: '복구 코드로 들어가기', back: '#/', tab: false, body: `
    <form id="restoreForm" class="stack" style="padding:0" novalidate>
      <div class="field"><label for="rCode">복구 코드</label><input id="rCode" name="code" class="input strong" placeholder="DICE-0000-0000" autocomplete="off" autocapitalize="characters" required></div>
      <p class="muted" style="line-height:1.5">코드를 모르면 모임장에게 말해 주세요. 바로 알려 드려요.<br><b>새로 가입하지 말고</b> 코드로 들어와야 기록이 이어져요.</p>
      <p class="form-error" role="alert"></p>
      <button class="btn ink big" type="submit">기록 되찾기</button>
    </form>` });
}

// ======================= 홈 =======================
function rsvpOf(m) { return m.rsvps?.find((r) => r.member_id === S.me.id)?.status || null; }

function gateLine(m, gs) {
  if (!gs?.has_gate) return '';
  const box = (inner) => `<div class="row between" style="background:rgba(255,255,255,.08);border-radius:12px;padding:10px 12px">${inner}</div>`;
  if (gs.solved) return box('<b>입장퀴즈 통과</b><span class="badge ok">출석 완료</span>');
  if (gs.is_open) return box(`<b>입장퀴즈가 열렸어요</b><a href="#/meetup/${m.id}" class="btn primary sm">입장퀴즈 풀기</a>`);
  return box(`<div class="col" style="gap:0"><span class="muted small">퀴즈 공개까지</span><span class="display" style="font-size:24px;font-variant-numeric:tabular-nums" data-until="${esc(gs.opens_at)}" data-reload="1">--</span></div><span class="muted small">${fmtTime(gs.opens_at)} 공개</span>`);
}

function gateCard(m, gs) {
  if (!gs?.has_gate) return '';
  if (gs.solved) {
    const mins = Math.max(0, Math.round((new Date(gs.solved_at) - new Date(gs.opens_at)) / 60000));
    return `<section class="card dark center" style="align-items:center;text-align:center">
      <span class="muted" style="font-weight:600">입장퀴즈 통과! 문 비밀번호</span>
      <span class="display" style="font-size:48px;letter-spacing:6px;line-height:1.1">${esc(gs.door_code)}</span>
      <span class="muted">퀴즈 공개 ${mins}분 만에 맞혔어요 · 오답 ${gs.wrong_count}회</span></section>`;
  }
  if (!gs.is_open) {
    return `<section class="card dark"><span class="muted" style="font-weight:600">입장퀴즈</span>
      <span style="line-height:1.5">모임 ${fmtTime(gs.opens_at)}에 퀴즈가 열려요. 맞혀야 <b>문 비밀번호</b>를 알 수 있어요.</span>
      <div class="col" style="gap:0"><span class="muted small">퀴즈 공개까지</span><span class="display" style="font-size:34px;font-variant-numeric:tabular-nums" data-until="${esc(gs.opens_at)}" data-reload="1">--</span></div></section>`;
  }
  return `<section class="card" style="border:2px solid var(--accent)">
    <span class="badge new" style="align-self:flex-start">입장퀴즈가 열렸어요</span>
    <p style="font-size:18px;font-weight:700;line-height:1.5;white-space:pre-line">${esc(gs.question)}</p>
    ${gs.hint ? `<p class="muted">힌트: ${esc(gs.hint)}</p>` : ''}
    <form id="gateTryForm" data-id="${m.id}" class="col" style="gap:8px" novalidate>
      <div class="row"><label class="sr" for="gAns">정답</label><input id="gAns" name="answer" class="input strong grow" autocomplete="off" placeholder="정답"><button class="btn primary" type="submit">확인</button></div>
      <p class="form-error" role="alert"></p></form>
    ${gs.wrong_count ? `<span class="muted">지금까지 ${gs.wrong_count}번 틀렸어요</span>` : ''}</section>`;
}

function heroCard(m, label, gs = null) {
  const going = m.rsvps.filter((r) => r.status === 'going');
  const mine = rsvpOf(m);
  const attended = m.attendance.some((a) => a.member_id === S.me.id);
  const today = isToday(m.starts_at);
  return `<section class="card dark">
    <div class="row between"><span class="muted" style="font-weight:600">${label} · ${dday(m.starts_at)}</span><span class="pill">${esc(KINDS[m.kind])}</span></div>
    <div class="col">
      <span class="display big-date">${fmtDate(m.starts_at)}</span>
      <span style="color:#E4E6EB">${fmtTime(m.starts_at)} · 호스트 ${esc(nameOf(m.host_id))}</span>
      <a class="maplink" href="${esc(mapUrl(m))}" target="_blank" rel="noopener">${icon('pin', 16)}${esc(m.place_name)} · 네이버지도</a>
      ${m.games.length ? `<span class="muted">할 게임: ${m.games.map(esc).join(', ')}</span>` : ''}
    </div>
    ${gateLine(m, gs)}
    <div class="row"><div class="ava-stack">${going.slice(0, 5).map((r) => meeple(colorOf(r.member_id), 30)).join('')}</div>
      <span style="font-size:13px;color:#E4E6EB">참석 예정 ${going.length}명${m.capacity ? ` / 정원 ${m.capacity}` : ''}</span></div>
    <div class="grid2">
      <button class="btn ${mine === 'going' ? 'on' : ''}" data-act="rsvp" data-id="${m.id}" data-status="going" aria-pressed="${mine === 'going'}">참석할게요</button>
      <button class="btn ${mine === 'not_going' ? 'on' : ''}" data-act="rsvp" data-id="${m.id}" data-status="not_going" aria-pressed="${mine === 'not_going'}">이번엔 불참</button>
    </div>
    ${today && attended && !gs?.has_gate ? `<div class="info row">${icon('check', 22)}<b>출석 완료!</b></div>` : ''}
    <a href="#/meetup/${m.id}" class="muted row center" style="min-height:36px;text-decoration:none;font-weight:600">참석자 명단 · 모임 자세히 보기 ›</a>
  </section>`;
}

function meetupRow(m) {
  const d = new Date(m.starts_at);
  const mine = rsvpOf(m);
  const fresh = Date.now() - new Date(m.created_at).getTime() < 3 * 86400000 && !mine && m.host_id !== S.me.id;
  const status = mine === 'going' ? '<span class="badge ok">참석</span>' : mine === 'not_going' ? '<span class="muted small">불참</span>' : '<span class="muted small">미응답</span>';
  return `<a class="list-row" href="#/meetup/${m.id}">
    <div class="datebox"><span class="muted small">${d.getMonth() + 1}월</span><b>${d.getDate()}</b></div>
    <div class="col grow"><span class="title row" style="gap:6px">${esc(KINDS[m.kind])}${m.games[0] ? ` · ${esc(m.games[0])}` : ''} ${fresh ? '<span class="badge new">NEW</span>' : ''}</span>
      <span class="muted">${WD[d.getDay()]} ${fmtTime(m.starts_at)} · ${esc(m.place_name)} · 호스트 ${esc(nameOf(m.host_id))}</span></div>
    ${status}</a>`;
}

function playResult(p) {
  const pl = p.play_players || [];
  const winners = pl.filter((x) => x.is_winner).map((x) => nameOf(x.member_id));
  if (!winners.length) return '결과 없음';
  let s = `${winners.join(', ')} 승`;
  if (p.result_mode === 'score') { const top = Math.max(...pl.map((x) => Number(x.score) || 0)); s += ` (${fmtNum(top)}점)`; }
  return s;
}
function playRow(p, withGame = true) {
  const name = p.game?.name || '';
  return `<a class="list-row" href="#/game/${p.game?.id || p.game_id}">
    ${withGame ? gameTile(name, p.game?.genres) : ''}
    <div class="col grow"><span class="title">${withGame ? `${esc(name)} · ` : ''}${esc(playResult(p))}</span>
      <span class="muted">${fmtPlayed(p.played_on)} · ${(p.play_players || []).length}명 · 기록 ${esc(nameOf(p.recorded_by))}</span></div></a>`;
}

async function viewHome() {
  const t0 = startOfToday();
  const monthStart = new Date(t0.getFullYear(), t0.getMonth(), 1);
  const [meetups, plays, monthAtt] = await Promise.all([
    sb.from('meetups').select('*, rsvps(member_id,status), attendance(member_id)').eq('canceled', false).gte('starts_at', t0.toISOString()).order('starts_at').limit(15).then(must),
    sb.from('plays').select('id, played_on, result_mode, recorded_by, game_id, game:games(id,name,genres), play_players(member_id,score,is_winner)').order('played_on', { ascending: false }).order('created_at', { ascending: false }).limit(10).then(must),
    sb.from('attendance').select('member_id').gte('checked_at', monthStart.toISOString()).then(must),
  ]);
  const counts = {};
  monthAtt.forEach((a) => { counts[a.member_id] = (counts[a.member_id] || 0) + 1; });
  const king = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  const [next, ...rest] = meetups;
  const gs = next ? await gateStatus(next.id) : null;

  page({ brand: true, tab: 'home',
    right: `<a class="pillbtn" href="#/new">${icon('plus', 16)}모임 잡기</a><a href="#/me" aria-label="내 정보">${meeple(S.me.color, 44)}</a>`,
    body: `
    ${next ? heroCard(next, '다음 모임', gs) :`<section class="card center" style="align-items:center"><p>다가오는 모임이 아직 없어요.</p><a class="btn primary" href="#/new">${icon('plus', 18)}모임 잡기</a></section>`}
    <section class="card"><div class="row between"><h2>이후 일정</h2><a href="#/new" class="small" style="font-weight:600;text-decoration:none">+ 모임 잡기</a></div>
      ${rest.length ? `<div>${rest.map(meetupRow).join('')}</div>` : '<p class="empty">아직 잡힌 모임이 없어요</p>'}
      <a href="#/past" class="btn link sm">지난 모임 보기 ›</a></section>
    <section class="card"><div class="row between"><h2>최근 플레이</h2><a href="#/record" class="small" style="font-weight:600;text-decoration:none">+ 기록하기</a></div>
      ${plays.length ? `<div>${plays.map((p) => playRow(p)).join('')}</div>` : '<p class="empty">첫 기록을 남겨 보세요</p>'}</section>
    <section class="grid2">
      <div class="stat"><span class="muted">${new Date().getMonth() + 1}월 출석왕</span><span style="font-weight:700">${king ? `${esc(nameOf(king[0]))} · ${king[1]}회` : '-'}</span></div>
      <div class="stat"><span class="muted">이번 달 내 출석</span><span style="font-weight:700">${counts[S.me.id] || 0}회</span></div>
    </section>` });
}

// ======================= 모임 잡기 · 수정 =======================
async function viewMeetupForm(id) {
  let m = null;
  if (id) {
    m = must(await sb.from('meetups').select('*').eq('id', id).maybeSingle());
    if (!m) throw new Error('모임을 찾을 수 없어요');
    if (!(m.host_id === S.me.id || S.me.is_admin)) throw new Error('이 모임은 호스트만 고칠 수 있어요');
  }
  const [games, places, recentPlays] = await Promise.all([
    sb.from('games').select('name').order('name').then(must),
    sb.from('meetups').select('place_name, place_url').order('created_at', { ascending: false }).limit(60).then(must),
    sb.from('plays').select('game:games(name)').order('played_on', { ascending: false }).limit(200).then(must),
  ]);
  const favs = [];
  places.forEach((p) => { if (!favs.find((f) => f.place_name === p.place_name) && favs.length < 6) favs.push(p); });
  // 버튼은 우리 모임에서 해 본 게임(최근 순 20개)만, 나머지는 '다른 게임' 칸 자동완성으로
  const gameNames = [...new Set([...(m?.games || []), ...recentPlays.map((r) => r.game?.name).filter(Boolean)])].slice(0, Math.max(20, (m?.games || []).length));
  const d = m ? new Date(m.starts_at) : new Date();
  const kind = m?.kind || (S.me.groups || []).find((g) => g !== 'bungae' && KINDS[g]) || 'bungae';

  page({ title: id ? '모임 고치기' : '모임 잡기', back: id ? `#/meetup/${id}` : '#/', tab: false, body: `
    <form id="meetupForm" class="stack" style="padding:0" data-id="${id || ''}" novalidate>
      <section class="card"><span class="label">어떤 모임?</span>
        <div class="chips">${Object.entries(KINDS).map(([k, v]) => `<label class="chip"><input class="sr" type="radio" name="kind" value="${k}" ${k === kind ? 'checked' : ''}>${v}</label>`).join('')}</div></section>
      <section class="card"><span class="label">언제?</span>
        <div class="grid2"><div class="field"><label for="mDate" class="small">날짜</label><input id="mDate" name="date" type="date" class="input" value="${ymd(d)}" required></div>
        <div class="field"><label for="mTime" class="small">시간</label><input id="mTime" name="time" type="time" class="input" value="${m ? hm(d) : '19:00'}" required></div></div>
        <div id="dupWarn"></div></section>
      <section class="card"><label for="mPlace" class="label">어디서?</label>
        <input id="mPlace" name="place_name" class="input" maxlength="60" placeholder="장소 이름 (예: 사이시옷 합정)" value="${esc(m?.place_name || '')}" required>
        ${favs.length ? `<div class="chips"><span class="muted small" style="align-self:center">자주 가는 곳</span>${favs.map((f) => `<button type="button" class="chip" data-act="pick-place" data-name="${esc(f.place_name)}" data-url="${esc(f.place_url || '')}">${esc(f.place_name)}</button>`).join('')}</div>` : ''}
        <div class="field"><label for="mUrl" class="small">네이버지도 공유 링크 <span class="muted">(선택 · 없으면 장소 이름으로 검색돼요)</span></label>
          <input id="mUrl" name="place_url" class="input" inputmode="url" placeholder="naver.me/..." value="${esc(m?.place_url || '')}"></div></section>
      <section class="card"><span class="label">할 게임 <span class="muted">(선택)</span></span>
        ${gameNames.length ? `<div class="chips">${gameNames.map((g) => `<label class="chip"><input class="sr" type="checkbox" name="games" value="${esc(g)}" ${m?.games.includes(g) ? 'checked' : ''}>${esc(g)}</label>`).join('')}</div>` : ''}
        <input name="more_games" class="input" list="mGameList" autocomplete="off" placeholder="다른 게임 (백과에서 자동완성, 여러 개는 쉼표로)" aria-label="다른 게임">
        <datalist id="mGameList">${games.map((g) => `<option value="${esc(g.name)}"></option>`).join('')}</datalist>
        <div class="field"><label for="mCap" class="small">정원 <span class="muted">(비우면 제한 없음)</span></label><input id="mCap" name="capacity" type="number" min="2" max="100" inputmode="numeric" class="input" value="${m?.capacity || ''}"></div></section>
      <section class="card"><label for="mNote" class="label">한마디 <span class="muted">(선택)</span></label>
        <textarea id="mNote" name="note" class="input" rows="2" maxlength="300" placeholder="예: 초보 환영, 룰 설명해 드려요">${esc(m?.note || '')}</textarea></section>
      <p class="form-error" role="alert"></p>
      <button class="btn primary big" type="submit">${id ? '고친 내용 저장' : '모임 올리기'}</button>
    </form>` });
  checkDup();
}

async function checkDup() {
  const box = document.getElementById('dupWarn'); const date = document.getElementById('mDate')?.value;
  if (!box || !date) return;
  const [y, mo, d] = date.split('-').map(Number);
  const from = new Date(y, mo - 1, d), to = new Date(y, mo - 1, d + 1);
  const editing = document.getElementById('meetupForm')?.dataset.id;
  const rows = must(await sb.from('meetups').select('id, kind, starts_at, games, host_id').eq('canceled', false).gte('starts_at', from.toISOString()).lt('starts_at', to.toISOString()));
  const others = rows.filter((r) => r.id !== editing);
  box.innerHTML = others.length ? `<p class="notice">이날 ${others.map((r) => `${fmtTime(r.starts_at)}에 <b>${esc(KINDS[r.kind])}${r.games[0] ? ` · ${esc(r.games[0])}` : ''}</b>(호스트 ${esc(nameOf(r.host_id))})`).join(', ')}이 이미 있어요. 합쳐도 괜찮은지 확인해 보세요.</p>` : '';
}

function shareText(m) {
  return `[${KINDS[m.kind]}] ${fmtShort(m.starts_at)} ${fmtTime(m.starts_at)}\n장소: ${m.place_name}${m.games.length ? `\n게임: ${m.games.join(', ')}` : ''}${m.note ? `\n${m.note}` : ''}\n참석 누르기 →`;
}
async function shareMeetup(m) {
  const text = shareText(m), url = meetupLink(m.id);
  if (navigator.share) {
    try { await navigator.share({ title: APP_NAME, text, url }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  await navigator.clipboard.writeText(`${text} ${url}`);
  toast('공유 문구를 복사했어요. 단톡방에 붙여넣어 주세요');
}

function viewMeetupDone(m) {
  page({ title: '모임이 올라갔어요', back: '#/', tab: false, body: `
    <section class="card dark"><span class="muted">호스트 ${esc(S.me.nickname)}</span>
      <span class="display" style="font-size:28px">${esc(KINDS[m.kind])}${m.games[0] ? ` · ${esc(m.games[0])}` : ''}</span>
      <span>${fmtDate(m.starts_at)} ${fmtTime(m.starts_at)} · ${esc(m.place_name)}</span></section>
    <p class="muted" style="font-size:14px;line-height:1.6">멤버들 홈 화면에 <b style="color:var(--ink)">NEW</b> 표시로 떠요. 단톡방에도 알려 주면 더 빨리 모여요.</p>
    <button class="btn primary big" data-act="share" data-id="${m.id}">${icon('share', 20)}단톡방에 공유하기</button>
    <a class="btn" href="#/meetup/${m.id}">모임 페이지 보기</a>` });
}

// ======================= 모임 상세 =======================
async function viewMeetup(id) {
  const m = must(await sb.from('meetups').select('*, rsvps(member_id,status), attendance(member_id, checked_by)').eq('id', id).maybeSingle());
  if (!m) throw new Error('모임을 찾을 수 없어요');
  const past = isPastOrToday(m.starts_at);
  const before = past && !isToday(m.starts_at);   // 어제 이전 모임
  // 이 모임에 연결된 판 + 모임 연결 없이 같은 날 기록한 판
  const [gs, dayPlays] = await Promise.all([
    gateStatus(id),
    past ? sb.from('plays').select('id, played_on, result_mode, recorded_by, game_id, game:games(id,name,genres), play_players(member_id,score,is_winner)')
      .or(`meetup_id.eq.${id},and(meetup_id.is.null,played_on.eq.${ymd(new Date(m.starts_at))})`).order('created_at').then(must) : Promise.resolve([]),
  ]);
  const canManage = m.host_id === S.me.id || S.me.is_admin;
  const mine = rsvpOf(m);
  const attSet = new Set(m.attendance.map((a) => a.member_id));
  const goingIds = m.rsvps.filter((r) => r.status === 'going').map((r) => r.member_id);
  const notGoing = m.rsvps.filter((r) => r.status === 'not_going').length;
  const ids = [...new Set([m.host_id, ...goingIds, ...attSet])].filter((x) => S.members.has(x));
  ids.sort((a, b) => (b === m.host_id) - (a === m.host_id) || attSet.has(b) - attSet.has(a) || nameOf(a).localeCompare(nameOf(b), 'ko'));
  const noAnswer = Math.max(0, S.members.size - m.rsvps.length);
  const today = isToday(m.starts_at);
  const others = [...S.members.values()].filter((x) => !ids.includes(x.id));

  const people = ids.map((pid) => {
    const on = attSet.has(pid);
    const label = `${esc(nameOf(pid))}${pid === m.host_id ? ' <span class="muted small">호스트</span>' : ''}${pid === S.me.id ? ' <span class="muted small">나</span>' : ''}`;
    const going = goingIds.includes(pid);
    const badge = on ? '<span class="badge ok">출석</span>' : going ? '<span class="muted small">아직</span>' : '<span class="muted small">미응답</span>';
    const btn = canManage ? `<button class="btn sm" data-act="att-toggle" data-id="${m.id}" data-member="${pid}" data-on="${on ? 1 : 0}">${on ? '출석 취소' : '출석 체크'}</button>` : badge;
    return `<div class="list-row">${meeple(colorOf(pid), 36)}<span class="grow title">${label}</span>${canManage && on ? '<span class="badge ok">출석</span>' : ''}${btn}</div>`;
  }).join('');

  page({ title: before ? '지난 모임' : '모임 상세', back: before ? '#/past' : '#/', tab: 'home', body: `
    ${m.canceled ? '<p class="notice"><b>취소된 모임이에요.</b></p>' : ''}
    <section class="card dark">
      <div class="row between"><span class="pill">${esc(KINDS[m.kind])}</span><span class="badge ${today ? 'new' : 'line'}" style="${today ? '' : 'color:#C9CDD6'}">${dday(m.starts_at)}</span></div>
      <div class="col"><span class="display big-date">${fmtDate(m.starts_at)}</span><span style="color:#E4E6EB">${fmtTime(m.starts_at)}</span></div>
      <div class="row">${meeple(colorOf(m.host_id), 36)}<div class="col" style="gap:0"><span class="muted small">호스트</span><b>${esc(nameOf(m.host_id))}</b></div></div>
    </section>
    ${m.canceled ? '' : gateCard(m, gs)}
    <section class="card">
      <div class="row">${icon('pin', 22)}<b class="grow">${esc(m.place_name)}</b></div>
      <a class="btn" href="${esc(mapUrl(m))}" target="_blank" rel="noopener">네이버지도에서 보기</a>
      ${m.games.length ? `<div class="col" style="gap:8px"><span class="muted" style="font-weight:600">할 게임</span><div class="chips">${m.games.map((g) => `<span class="chip on" style="cursor:default">${esc(g)}</span>`).join('')}</div></div>` : ''}
      ${m.note ? `<p class="info" style="background:var(--bg);color:var(--ink-2)">"${esc(m.note)}" <span class="muted">— ${esc(nameOf(m.host_id))}</span></p>` : ''}
      ${m.capacity ? `<span class="muted">정원 ${m.capacity}명 · 지금 ${goingIds.length}명</span>` : ''}
    </section>
    ${past && !m.canceled ? `<section class="card"><div class="row between"><h2>이날 한 게임</h2><span class="small" style="color:var(--blue);font-weight:700">${dayPlays.length}판</span></div>
      ${dayPlays.length ? `<div>${dayPlays.map((p) => playRow(p)).join('')}</div>` : '<p class="empty">아직 기록한 판이 없어요</p>'}</section>` : ''}
    ${m.canceled || before ? '' : `<section class="card"><h2>내 참석</h2>
      <div class="grid2">
        <button class="btn ${mine === 'going' ? 'ink' : ''}" data-act="rsvp" data-id="${m.id}" data-status="going" aria-pressed="${mine === 'going'}">참석할게요</button>
        <button class="btn ${mine === 'not_going' ? 'ink' : ''}" data-act="rsvp" data-id="${m.id}" data-status="not_going" aria-pressed="${mine === 'not_going'}">이번엔 불참</button>
      </div>
      ${attSet.has(S.me.id) ? `<div class="info row">${icon('check', 22)}<b>출석 완료!</b></div>`
        : today && gs?.has_gate ? '<span class="muted">입장퀴즈를 맞히면 자동으로 출석돼요</span>' : ''}
    </section>`}
    ${canManage ? `<section class="card"><h2>호스트 메뉴</h2>
      <div class="grid2"><a class="btn sm" href="#/edit/${m.id}">수정</a><a class="btn sm" href="#/gate/${m.id}">입장퀴즈 ${gs?.has_gate ? '관리' : '걸기'}</a><button class="btn sm" data-act="share" data-id="${m.id}">공유</button>
      ${m.canceled ?`<button class="btn sm" data-act="reopen" data-id="${m.id}">다시 열기</button>` : `<button class="btn sm danger" data-act="cancel-meetup" data-id="${m.id}">모임 취소</button>`}</div>
      <span class="muted">명단에서 출석을 대신 체크할 수 있어요</span></section>` : `<button class="btn" data-act="share" data-id="${m.id}">${icon('share', 18)}단톡방에 공유하기</button>`}
    <section class="card"><div class="row between"><h2>참석 예정 ${goingIds.length}명</h2><span class="small" style="color:var(--blue);font-weight:700">출석 ${attSet.size}명</span></div>
      <div>${people || '<p class="empty">아직 참석한다는 사람이 없어요</p>'}</div>
      ${canManage && others.length ? `<form id="attAddForm" class="row" data-id="${m.id}"><label for="attAdd" class="sr">출석 추가할 멤버</label>
        <select id="attAdd" name="member" class="input grow"><option value="">명단에 없는 사람 출석 추가…</option>${others.map((x) => `<option value="${x.id}">${esc(x.nickname)}</option>`).join('')}</select>
        <button class="btn sm ink" type="submit">추가</button></form>` : ''}
      <span class="muted">불참 ${notGoing}명 · 미응답 ${noAnswer}명</span></section>
    ${isPastOrToday(m.starts_at) && !m.canceled ? `<a class="card dark row" href="#/record?meetup=${m.id}" style="text-decoration:none;flex-direction:row">
      <span class="gtile" style="background:var(--accent)">${icon('record', 22)}</span>
      <div class="col grow"><b>${before ? '이날' : '오늘'} 한 게임 기록하기</b><span class="muted">출석한 ${attSet.size}명이 참가자로 미리 들어가 있어요</span></div>${icon('chevron', 20)}</a>` : ''}` });
}

// ======================= 지난 모임 =======================
async function viewPast() {
  const meetups = must(await sb.from('meetups').select('id, kind, starts_at, place_name, host_id, games, attendance(member_id)')
    .eq('canceled', false).lt('starts_at', startOfToday().toISOString()).order('starts_at', { ascending: false }).limit(60));
  const oldest = meetups.length ? ymd(new Date(meetups[meetups.length - 1].starts_at)) : null;
  const plays = oldest ? must(await sb.from('plays').select('meetup_id, played_on, game:games(name)').gte('played_on', oldest)) : [];
  // 판 → 모임: 연결된 모임 우선, 없으면 같은 날 모임
  const byDay = {};
  meetups.forEach((m) => { const d = ymd(new Date(m.starts_at)); (byDay[d] = byDay[d] || []).push(m.id); });
  const gamesOf = {};
  plays.forEach((p) => {
    const mid = p.meetup_id || (byDay[p.played_on] || [])[0];
    if (!mid || !p.game?.name) return;
    (gamesOf[mid] = gamesOf[mid] || []).push(p.game.name);
  });
  const row = (m) => {
    const d = new Date(m.starts_at);
    const names = [...new Set(gamesOf[m.id] || [])];
    const n = (gamesOf[m.id] || []).length;
    const games = names.length ? `${names.slice(0, 3).map(esc).join(', ')}${names.length > 3 ? ` 외 ${names.length - 3}` : ''} · ${n}판` : '기록 없음';
    const went = m.attendance.some((a) => a.member_id === S.me.id);
    return `<a class="list-row" href="#/meetup/${m.id}">
      <div class="datebox"><span class="muted small">${d.getMonth() + 1}월</span><b>${d.getDate()}</b></div>
      <div class="col grow"><span class="title">${esc(KINDS[m.kind])} · ${esc(m.place_name)}</span>
        <span class="muted">출석 ${m.attendance.length}명 · ${games}</span></div>
      ${went ? '<span class="badge ok">출석</span>' : ''}</a>`;
  };
  const years = {};
  meetups.forEach((m) => { const y = new Date(m.starts_at).getFullYear(); (years[y] = years[y] || []).push(m); });
  page({ title: '지난 모임', back: '#/', tab: 'home', body: meetups.length
    ? Object.keys(years).sort((a, b) => b - a).map((y) => `<section class="card"><h2>${y}년 · ${years[y].length}번</h2><div>${years[y].map(row).join('')}</div></section>`).join('')
    : '<section class="card"><p class="empty">아직 지난 모임이 없어요</p></section>' });
}

// ======================= 입장퀴즈 설정 (호스트) =======================
async function viewGateForm(id) {
  const m = must(await sb.from('meetups').select('id, kind, starts_at, host_id, games').eq('id', id).maybeSingle());
  if (!m) throw new Error('모임을 찾을 수 없어요');
  const [g, att] = await Promise.all([
    sb.rpc('gate_admin_get', { p_meetup: id }).then(must),
    sb.from('gate_attempts').select('member_id, wrong_count, first_seen_at, solved_at').eq('meetup_id', id).then(must),
  ]);
  const openMin = g?.open_minutes || 60;
  const opensAt = new Date(new Date(m.starts_at).getTime() - openMin * 60000).toISOString();
  att.sort((a, b) => (a.solved_at ? 0 : 1) - (b.solved_at ? 0 : 1) || String(a.solved_at).localeCompare(String(b.solved_at)));
  const stats = att.map((a, i) => {
    const mins = a.solved_at ? Math.max(0, Math.round((new Date(a.solved_at) - new Date(opensAt)) / 60000)) : null;
    return `<div class="list-row">${a.solved_at ? `<span class="display" style="width:20px;text-align:center">${i + 1}</span>` : '<span style="width:20px"></span>'}
      ${meeple(colorOf(a.member_id), 32)}<span class="grow title">${esc(nameOf(a.member_id))}</span>
      <span class="muted">${a.solved_at ? `${mins}분 만에` : '아직'} · 오답 ${a.wrong_count}회</span></div>`;
  }).join('');
  const opts = [[30, '30분 전'], [60, '1시간 전'], [120, '2시간 전'], [180, '3시간 전']];

  page({ title: '입장퀴즈', back: `#/meetup/${id}`, tab: false, body: `
    <section class="card dark"><span class="muted">${esc(KINDS[m.kind])}</span><b style="font-size:18px">${fmtDate(m.starts_at)} ${fmtTime(m.starts_at)}</b>
      <span class="muted">퀴즈가 열리기 전까지 멤버들 화면엔 카운트다운만 보여요. 맞힌 사람에게만 문 비밀번호가 보여요.</span></section>
    <form id="gateForm" data-id="${id}" class="stack" style="padding:0" novalidate>
      <section class="card">
        <div class="field"><label for="gQ">문제</label><textarea id="gQ" name="question" class="input" rows="3" maxlength="300" required placeholder="예: 우리가 처음 모인 날 마지막으로 한 게임은?">${esc(g?.question || '')}</textarea></div>
        <div class="field"><label for="gA">정답 <span class="muted">(여러 개 인정하려면 줄마다 하나씩)</span></label><textarea id="gA" name="answers" class="input" rows="2" required placeholder="아발론&#10;avalon">${esc((g?.answers || []).join('\n'))}</textarea>
          <span class="muted small">띄어쓰기와 대소문자는 무시하고 비교해요</span></div>
        <div class="field"><label for="gH">힌트 <span class="muted">(선택)</span></label><input id="gH" name="hint" class="input" maxlength="200" value="${esc(g?.hint || '')}"></div>
      </section>
      <section class="card">
        <div class="field"><label for="gD">문 비밀번호</label><input id="gD" name="door_code" class="input strong" maxlength="60" required autocomplete="off" value="${esc(g?.door_code || '')}" placeholder="예: 1234*"></div>
        <div class="field"><label for="gO">퀴즈 공개 시각</label><select id="gO" name="open_minutes" class="input">${opts.map(([v, l]) => `<option value="${v}" ${v === openMin ? 'selected' : ''}>모임 ${l}</option>`).join('')}</select></div>
      </section>
      <p class="form-error" role="alert"></p>
      <button class="btn primary big" type="submit">${g ? '입장퀴즈 저장' : '입장퀴즈 걸기'}</button>
    </form>
    ${g ? `<button class="btn danger" data-act="remove-gate" data-id="${id}">입장퀴즈 없애기</button>` : ''}
    ${att.length ? `<section class="card"><h2>입장 기록</h2><div>${stats}</div><span class="muted small">퀴즈 공개 후 몇 분 만에 맞혔는지 · 틀린 횟수</span></section>` : ''}` });
}

// ======================= 플레이 기록 =======================
async function viewRecord(q) {
  const meetupId = q.get('meetup');
  const [games, recent, meetup] = await Promise.all([
    sb.from('games').select('id,name').order('name').then(must),
    sb.from('plays').select('game:games(name)').order('created_at', { ascending: false }).limit(40).then(must),
    meetupId ? sb.from('meetups').select('id, kind, starts_at, rsvps(member_id,status), attendance(member_id)').eq('id', meetupId).maybeSingle().then(must) : Promise.resolve(null),
  ]);
  const recentNames = [...new Set(recent.map((r) => r.game?.name).filter(Boolean))].slice(0, 8);
  let picked = [S.me.id];
  if (meetup) {
    const att = meetup.attendance.map((a) => a.member_id);
    picked = att.length ? att : meetup.rsvps.filter((r) => r.status === 'going').map((r) => r.member_id);
  }
  S.form = {
    games, recentNames, meetupId: meetup?.id || null, firstIds: picked.slice(),
    game: q.get('game') || '', date: meetup ? ymd(new Date(meetup.starts_at)) : ymd(new Date()), kind: meetup?.kind || '',
    picked: new Set(picked), mode: 'score', scores: {}, wins: new Set(), memo: '',
  };
  renderRecord();
}

function renderRecord() {
  const F = S.form;
  const all = [...S.members.values()];
  const first = all.filter((x) => F.firstIds.includes(x.id));
  const rest = all.filter((x) => !F.firstIds.includes(x.id));
  const ordered = [...first, ...rest];
  const rows = ordered.filter((x) => F.picked.has(x.id));
  const top = rows.length ? Math.max(...rows.map((x) => (F.scores[x.id] === '' || F.scores[x.id] == null ? -Infinity : Number(F.scores[x.id])))) : null;

  page({ title: '플레이 기록하기', back: F.meetupId ? `#/meetup/${F.meetupId}` : '#/', tab: 'record', body: `
    <section class="card"><label for="rGame" class="label">어떤 게임?</label>
      <input id="rGame" class="input strong" list="gameList" data-bind="game" value="${esc(F.game)}" placeholder="게임 이름 (새 게임이면 그냥 쓰세요)" autocomplete="off">
      <datalist id="gameList">${F.games.map((g) => `<option value="${esc(g.name)}"></option>`).join('')}</datalist>
      ${F.recentNames.length ? `<span class="muted small">우리 모임에서 최근 한 게임</span><div class="chips">${F.recentNames.map((n) => `<button type="button" class="chip ${F.game === n ? 'on' : ''}" data-act="rec-game" data-name="${esc(n)}">${esc(n)}</button>`).join('')}</div>` : ''}
    </section>
    <section class="card grid2" style="display:grid">
      <div class="field"><label for="rDate" class="small">날짜</label><input id="rDate" type="date" class="input" data-bind="date" value="${F.date}"></div>
      <div class="field"><label for="rKind" class="small">모임</label><select id="rKind" class="input" data-bind="kind">
        <option value="">선택 안 함</option>${Object.entries(KINDS).map(([k, v]) => `<option value="${k}" ${F.kind === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
    </section>
    <section class="card"><div class="row between"><span class="label">누가 했나요?</span><span class="muted">${F.picked.size}명 선택</span></div>
      <div class="chips">${ordered.map((x) => `<button type="button" class="chip ${F.picked.has(x.id) ? 'on' : ''}" data-act="rec-pick" data-id="${x.id}" aria-pressed="${F.picked.has(x.id)}">${esc(x.nickname)}</button>`).join('')}</div>
      ${F.meetupId ? '<span class="muted small">출석한 사람이 미리 선택돼 있어요</span>' : ''}
    </section>
    <section class="card"><span class="label">결과</span>
      <div class="seg"><button type="button" class="${F.mode === 'score' ? 'on' : ''}" data-act="rec-mode" data-mode="score">점수 입력</button><button type="button" class="${F.mode === 'win' ? 'on' : ''}" data-act="rec-mode" data-mode="win">승자만 체크</button></div>
      ${!rows.length ? '<p class="empty">참가자를 먼저 골라 주세요</p>' : F.mode === 'score'
        ? `<div>${rows.map((x) => `<div class="list-row">${meeple(x.color, 32)}<label class="grow title" for="sc-${x.id}">${esc(x.nickname)}</label>
            ${top !== null && top !== -Infinity && Number(F.scores[x.id]) === top && F.scores[x.id] !== '' ? '<span class="badge warn">1등</span>' : ''}
            <input id="sc-${x.id}" type="number" inputmode="decimal" class="input" style="width:88px;text-align:right" data-score="${x.id}" value="${esc(F.scores[x.id] ?? '')}" placeholder="점수"></div>`).join('')}</div>`
        : `<span class="muted">이긴 사람을 눌러 주세요 · 팀 게임은 여러 명 선택</span><div class="col" style="gap:8px">${rows.map((x) => `<button type="button" class="btn ${F.wins.has(x.id) ? 'primary' : ''}" style="justify-content:flex-start" data-act="rec-win" data-id="${x.id}" aria-pressed="${F.wins.has(x.id)}">${meeple(x.color, 30)}<span class="grow" style="text-align:left">${esc(x.nickname)}</span>${F.wins.has(x.id) ? '승리' : ''}</button>`).join('')}</div>`}
    </section>
    <section class="card"><label for="rMemo" class="label">한줄평 <span class="muted">(선택)</span></label>
      <textarea id="rMemo" class="input" rows="2" maxlength="200" data-bind="memo" placeholder="예: 마지막 라운드 역전극">${esc(F.memo)}</textarea></section>
    <button class="btn primary big" data-act="rec-save">기록 저장</button>` });
}

async function saveRecord() {
  const F = S.form;
  const name = F.game.trim();
  if (!name) return toast('게임 이름을 넣어 주세요');
  const ids = [...F.picked];
  if (!ids.length) return toast('참가자를 골라 주세요');
  let players;
  if (F.mode === 'score') {
    const vals = ids.map((id) => ({ id, s: F.scores[id] === '' || F.scores[id] == null ? null : Number(F.scores[id]) }));
    if (vals.some((v) => v.s === null || Number.isNaN(v.s))) return toast('모든 참가자의 점수를 넣어 주세요');
    const top = Math.max(...vals.map((v) => v.s));
    players = vals.map((v) => ({ member_id: v.id, score: v.s, is_winner: v.s === top }));
  } else {
    if (!F.wins.size) return toast('이긴 사람을 골라 주세요');
    players = ids.map((id) => ({ member_id: id, score: null, is_winner: F.wins.has(id) }));
  }
  if (S.saving) return;
  S.saving = true;
  try {
    const norm = (s) => s.replace(/\s+/g, '').toLowerCase();
    let game = F.games.find((g) => norm(g.name) === norm(name));
    if (!game) {
      const res = await sb.from('games').insert({ name, created_by: S.me.id }).select('id,name').single();
      if (res.error && res.error.code === '23505') game = must(await sb.from('games').select('id,name').eq('name', name).single());
      else game = must(res);
    }
    const play = must(await sb.from('plays').insert({
      game_id: game.id, meetup_id: F.meetupId, played_on: F.date, kind: F.kind || null,
      result_mode: F.mode, memo: F.memo.trim() || null, recorded_by: S.me.id,
    }).select('id').single());
    const res = await sb.from('play_players').insert(players.map((p) => ({ ...p, play_id: play.id })));
    if (res.error) { await sb.from('plays').delete().eq('id', play.id); throw res.error; }
    toast(`기록했어요. ${ids.length}명의 전적에 반영됐어요`);
    navigate(F.meetupId ? `#/meetup/${F.meetupId}` : '#/');
  } finally { S.saving = false; }
}

// ======================= 멤버 · 내 정보 =======================
async function viewMember(id) {
  const mem = memberOf(id);
  if (!mem) throw new Error('멤버를 찾을 수 없어요');
  const self = id === S.me.id;
  const [pp, attCount, secret] = await Promise.all([
    sb.from('play_players').select('play_id, is_winner, play:plays(id, played_on, game:games(id,name,genres))').eq('member_id', id).then(must),
    sb.from('attendance').select('meetup_id', { count: 'exact', head: true }).eq('member_id', id).then((r) => { if (r.error) throw r.error; return r.count || 0; }),
    (self || S.me.is_admin) ? sb.from('member_secrets').select('recovery_code').eq('member_id', id).maybeSingle().then(must) : Promise.resolve(null),
  ]);
  pp.sort((a, b) => String(b.play?.played_on).localeCompare(String(a.play?.played_on)));
  const recentIds = pp.slice(0, 150).map((x) => x.play_id);
  const others = recentIds.length ? must(await sb.from('play_players').select('play_id, member_id, is_winner').in('play_id', recentIds).neq('member_id', id)) : [];

  const plays = pp.length, wins = pp.filter((x) => x.is_winner).length;
  const rate = plays ? Math.round((wins / plays) * 100) : 0;
  const byGame = {};
  pp.forEach((x) => { const g = x.play?.game; if (!g) return; byGame[g.id] = byGame[g.id] || { id: g.id, name: g.name, n: 0, w: 0 }; byGame[g.id].n++; if (x.is_winner) byGame[g.id].w++; });
  const topGames = Object.values(byGame).sort((a, b) => b.n - a.n).slice(0, 5);
  const maxN = topGames[0]?.n || 1;
  const myWin = new Map(pp.map((x) => [x.play_id, x.is_winner]));
  const together = {};
  others.forEach((o) => { const t = together[o.member_id] = together[o.member_id] || { n: 0, me: 0, them: 0 }; t.n++; if (myWin.get(o.play_id) && !o.is_winner) t.me++; if (o.is_winner && !myWin.get(o.play_id)) t.them++; });
  const pals = Object.entries(together).filter(([mid]) => S.members.has(mid)).sort((a, b) => b[1].n - a[1].n).slice(0, 3);

  page({ title: self ? '내 정보' : `${mem.nickname}님 전적`, back: self ? null : '#/me', tab: self ? 'me' : 'me', body: `
    <section class="card"><div class="row" style="gap:16px">${meeple(mem.color, 76)}<div class="col grow">
      <span class="display" style="font-size:28px;line-height:1.1">${esc(mem.nickname)}</span>
      <span class="muted">${esc(groupLabel(mem.groups) || '소속 없음')}${mem.is_admin ? ' · 관리자' : ''}</span>
      <span class="muted small">${new Date(mem.created_at).getFullYear()}년 ${new Date(mem.created_at).getMonth() + 1}월부터</span></div></div>
      ${self ? `
      <form id="nickForm" class="row"><label for="nNick" class="sr">새 닉네임</label><input id="nNick" name="nickname" class="input grow" maxlength="10" value="${esc(mem.nickname)}"><button class="btn sm ink" type="submit" style="min-height:48px">닉네임 저장</button></form>
      <fieldset style="border:none;padding:0;margin:0"><legend class="small" style="font-weight:600;margin-bottom:8px">미플 색 바꾸기</legend>
        <div class="chips">${COLORS.map(([c, n]) => `<label class="colorpick"><input class="sr" type="radio" name="mycolor" value="${c}" ${c === mem.color ? 'checked' : ''}><span class="sr">${n}</span>${meeple(c, 36)}</label>`).join('')}</div></fieldset>
      <details><summary>복구 코드 보기</summary><div class="card dark" style="margin-top:6px"><span class="code">${esc(secret?.recovery_code || '-')}</span><span class="muted">새 폰에서 이 코드를 넣으면 기록이 그대로 돌아와요</span></div></details>
      <span class="muted small">닉네임을 바꿔도 지난 기록은 그대로 이어져요</span>
      ${(mem.groups || []).filter((g) => g !== 'guest').length < 3 ? `<details><summary>${(mem.groups || []).includes('guest') ? '모임 멤버가 되었어요' : '다른 모임에도 속해 있어요'}</summary>
        <form id="joinGroupForm" class="col" style="gap:8px;margin-top:6px"><label for="gInv" class="small">그 모임의 입장 암호</label>
        <div class="row"><input id="gInv" name="invite" class="input grow" autocomplete="off"><button class="btn sm ink" type="submit" style="min-height:48px">추가</button></div>
        <p class="form-error" role="alert"></p></form></details>` : ''}` : ''}
      ${!self && S.me.is_admin ? `<details><summary>복구 코드 보기 (관리자)</summary><div class="card dark" style="margin-top:6px"><span class="code">${esc(secret?.recovery_code || '-')}</span><span class="muted">${esc(mem.nickname)}님이 코드를 잃어버렸을 때 알려 주세요</span></div></details>` : ''}
    </section>
    <section class="grid3"><div class="stat"><span class="muted">출석</span><b>${attCount}회</b></div><div class="stat"><span class="muted">플레이</span><b>${plays}판</b></div><div class="stat"><span class="muted">승률</span><b>${rate}%</b></div></section>
    <section class="card"><h2>자주 한 게임</h2>
      ${topGames.length ? topGames.map((g) => `<a href="#/game/${g.id}" class="col" style="gap:6px;text-decoration:none;color:inherit">
        <div class="row between" style="font-size:14px"><b style="font-weight:600">${esc(g.name)}</b><span style="color:var(--ink-2)">${g.n}판 · ${g.w}승</span></div>
        <div class="bar"><span style="width:${Math.round((g.n / maxN) * 100)}%"></span></div></a>`).join('') : '<p class="empty">아직 기록이 없어요</p>'}</section>
    ${pals.length ? `<section class="card"><h2>자주 같이 한 사람</h2>${pals.map(([mid, t]) => `<a class="list-row" href="#/member/${mid}">${meeple(colorOf(mid), 36)}<span class="grow title">${esc(nameOf(mid))}</span><span class="muted">${t.n}판 · ${self ? '내가' : esc(mem.nickname) + '님이'} ${t.me}승 ${t.them}패</span></a>`).join('')}</section>` : ''}
    ${pp.length ? `<section class="card"><h2>최근 기록</h2>${pp.slice(0, 5).map((x) => `<a class="list-row" href="#/game/${x.play?.game?.id}">${gameTile(x.play?.game?.name || '', x.play?.game?.genres)}<span class="grow title">${esc(x.play?.game?.name || '')}</span><span class="muted">${fmtPlayed(x.play?.played_on)} ${x.is_winner ? '<span class="badge warn">승</span>' : ''}</span></a>`).join('')}</section>` : ''}
    ${self ? `<section class="card"><h2>멤버 ${S.members.size}명</h2><div class="chips">${[...S.members.values()].filter((x) => x.id !== S.me.id).map((x) => `<a class="chip" href="#/member/${x.id}" style="text-decoration:none;gap:6px;padding-left:6px">${meeple(x.color, 28)}${esc(x.nickname)}</a>`).join('')}</div></section>` : ''}` });
}

// ======================= 게임별 전적 =======================
async function viewGame(id) {
  const g = must(await sb.from('games').select('*').eq('id', id).maybeSingle());
  if (!g) throw new Error('게임을 찾을 수 없어요');
  const plays = must(await sb.from('plays').select('id, played_on, result_mode, recorded_by, game_id, kind, memo, play_players(member_id,score,is_winner)').eq('game_id', id).order('played_on', { ascending: false }).order('created_at', { ascending: false }));
  const stat = {};
  plays.forEach((p) => p.play_players.forEach((x) => { const s = stat[x.member_id] = stat[x.member_id] || { n: 0, w: 0 }; s.n++; if (x.is_winner) s.w++; }));
  const key = S.gameSort;
  const rows = Object.entries(stat).filter(([mid]) => S.members.has(mid)).map(([mid, s]) => ({ mid, ...s, r: Math.round((s.w / s.n) * 100) }));
  rows.sort((a, b) => (key === 'plays' ? b.n - a.n : key === 'rate' ? b.r - a.r || b.n - a.n : b.w - a.w || b.r - a.r));
  const champ = [...rows].sort((a, b) => b.w - a.w || b.r - a.r)[0];
  const maxV = Math.max(1, ...rows.map((r) => (key === 'plays' ? r.n : key === 'rate' ? r.r : r.w)));
  const avg = plays.length ? (plays.reduce((s, p) => s + p.play_players.length, 0) / plays.length).toFixed(1) : '-';
  const likes = must(await sb.from('game_likes').select('member_id').eq('game_id', id));
  const liked = likes.some((l) => l.member_id === S.me.id);
  const comments = must(await sb.from('game_comments').select('id, member_id, body, created_at').eq('game_id', id).order('created_at', { ascending: false }));
  const md = (t) => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}`; };

  page({ title: '게임 전적', back: '#/games', tab: 'games', body: `
    <section class="card dark"><div class="row">${gameTile(g.name, g.genres).replace('class="gtile"', 'class="gtile" style="width:60px;height:60px;font-size:28px;background:#fffdf8;color:#16181D"')}
      <span class="display grow" style="font-size:28px;line-height:1.1">${esc(g.name)}</span>${heartBtn(g.id, liked, likes.length)}</div>
      ${(() => { const pp = g.min_players && g.max_players ? (g.min_players === g.max_players ? `${g.min_players}명` : `${g.min_players}~${g.max_players}명`) : g.min_players ? `${g.min_players}명~` : g.max_players ? `~${g.max_players}명` : ''; const t = gameInfo(g, pp); return t ? `<span style="color:#E4E6EB;font-weight:600">${esc(t)}</span>` : ''; })()}
      ${g.en_name ? `<span class="muted small">${esc(g.en_name)}</span>` : ''}
      ${genreChips(g)}
      ${g.intro ? `<span style="color:#E4E6EB;line-height:1.5">${esc(g.intro)}</span>` : ''}
      ${g.needs_check ? '<span class="muted small">※ 정보가 정확하지 않을 수 있어요. 틀린 곳은 아래 게임 정보에서 고쳐 주세요</span>' : ''}
      ${likes.length ? `<div class="row" style="gap:6px"><div class="ava-stack">${likes.slice(0, 6).map((l) => meeple(colorOf(l.member_id), 24)).join('')}</div><span class="muted small">${likes.length}명이 좋아해요</span></div>` : ''}
      <div class="grid3"><div class="col"><span class="muted small">우리 모임에서</span><b class="display" style="font-size:22px">${plays.length}판</b></div>
      <div class="col"><span class="muted small">평균 인원</span><b class="display" style="font-size:22px">${avg}명</b></div>
      <div class="col"><span class="muted small">마지막</span><b class="display" style="font-size:22px">${plays[0] ? fmtPlayed(plays[0].played_on) : '-'}</b></div></div></section>
    ${champ && champ.w > 0 ? `<a class="card row" href="#/member/${champ.mid}" style="flex-direction:row;text-decoration:none;color:inherit">${meeple(colorOf(champ.mid), 56)}<div class="col grow">
      <span class="small" style="color:var(--accent-ink);font-weight:700">${esc(g.name)} 챔피언</span><b style="font-size:18px">${esc(nameOf(champ.mid))}</b><span class="muted">${champ.n}판 ${champ.w}승</span></div></a>` : ''}
    <section class="card"><h2>멤버 랭킹</h2>
      <div class="seg">${[['wins', '승수'], ['rate', '승률'], ['plays', '판수']].map(([k, l]) => `<button type="button" class="${key === k ? 'on' : ''}" data-act="game-sort" data-key="${k}">${l}</button>`).join('')}</div>
      ${rows.length ? rows.map((r, i) => { const v = key === 'plays' ? r.n : key === 'rate' ? r.r : r.w; return `<a class="list-row" href="#/member/${r.mid}">
        <span class="display" style="width:20px;text-align:center;font-size:18px">${i + 1}</span>${meeple(colorOf(r.mid), 34)}<span class="grow title">${esc(nameOf(r.mid))}</span>
        <div class="col" style="width:104px;align-items:flex-end;gap:4px"><b style="font-size:13px">${key === 'rate' ? `승률 ${r.r}%` : key === 'plays' ? `${r.n}판` : `${r.w}승 / ${r.n}판`}</b><div class="bar" style="width:100%;height:5px"><span style="width:${Math.round((v / maxV) * 100)}%"></span></div></div></a>`; }).join('') : '<p class="empty">아직 기록이 없어요</p>'}</section>
    <section class="card"><h2>최근 판</h2>${plays.length ? plays.slice(0, 10).map((p) => `<div class="list-row"><div class="col grow"><span class="title">${esc(playResult(p))}</span>
      <span class="muted">${fmtPlayed(p.played_on)} · ${p.play_players.length}명${p.kind ? ` · ${esc(KINDS[p.kind])}` : ''}${p.memo ? ` · "${esc(p.memo)}"` : ''}</span></div><span class="muted small">기록 ${esc(nameOf(p.recorded_by))}</span></div>`).join('') : '<p class="empty">아직 기록이 없어요</p>'}</section>
    <section class="card"><h2>멤버 코멘트 ${comments.length ? comments.length : ''}</h2>
      <form id="commentForm" data-id="${g.id}" class="col" style="gap:8px">
        <label for="cBody" class="sr">코멘트</label>
        <textarea id="cBody" name="body" class="input" rows="2" maxlength="300" placeholder="이 게임 어땠어요? 팁, 추천 인원, 한줄평 무엇이든"></textarea>
        <button class="btn sm ink" type="submit" style="min-height:44px">남기기</button>
        <p class="form-error" role="alert"></p></form>
      ${comments.length ? comments.map((c) => `<div class="list-row" style="align-items:flex-start">${meeple(colorOf(c.member_id), 30)}<div class="col grow" style="gap:2px;min-width:0">
        <span class="small"><b>${esc(nameOf(c.member_id))}</b> <span class="muted">${md(c.created_at)}</span></span>
        <span style="white-space:pre-line;line-height:1.5">${esc(c.body)}</span></div>
        ${c.member_id === S.me.id || S.me.is_admin ? `<button type="button" class="btn sm link" data-act="del-comment" data-id="${c.id}" aria-label="코멘트 삭제">삭제</button>` : ''}</div>`).join('') : '<p class="empty">첫 코멘트를 남겨 주세요</p>'}
    </section>
    <section class="card"><h2>게임 정보</h2>
      ${infoLinks(g)}
      ${S.me.is_admin ? `<form id="gameInfoForm" data-id="${g.id}" class="col" style="gap:10px">
        <div class="grid3"><div class="field"><label for="gMin" class="small">최소 인원</label><input id="gMin" name="min_players" type="number" min="1" max="30" class="input" value="${g.min_players ?? ''}"></div>
        <div class="field"><label for="gMax" class="small">최대 인원</label><input id="gMax" name="max_players" type="number" min="1" max="30" class="input" value="${g.max_players ?? ''}"></div>
        <div class="field"><label for="gMin2" class="small">시간(분)</label><input id="gMin2" name="minutes" type="number" min="1" max="600" class="input" value="${g.minutes ?? ''}"></div></div>
        <fieldset class="field" style="border:0;padding:0;margin:0"><legend class="small">난이도</legend>
          <div class="chips">${[['', '모름'], ['1', '쉬움'], ['2', '보통'], ['3', '어려움']].map(([v, l]) => `<label class="chip"><input class="sr" type="radio" name="difficulty" value="${v}" ${String(g.difficulty ?? '') === v ? 'checked' : ''}>${l}</label>`).join('')}</div></fieldset>
        <fieldset class="field" style="border:0;padding:0;margin:0"><legend class="small">장르 (여러 개 가능)</legend>
          <div class="chips">${GENRES.map((x) => `<label class="chip"><input class="sr" type="checkbox" name="genres" value="${esc(x)}" ${(g.genres || []).includes(x) ? 'checked' : ''}>${esc(x)}</label>`).join('')}</div></fieldset>
        <div class="field"><label for="gIntro" class="small">한줄 소개</label><input id="gIntro" name="intro" class="input" maxlength="200" value="${esc(g.intro || '')}" placeholder="예: 서로 속이는 마피아류, 10분이면 한 판"></div>
        <div class="field"><label for="gUrl" class="small">소개 페이지 주소 (지식백과·BGG·유튜브 등)</label><input id="gUrl" name="info_url" type="url" class="input" value="${esc(g.info_url || '')}" placeholder="https://"></div>
        <button class="btn sm" type="submit" style="min-height:44px">게임 정보 저장</button></form>
      <span class="muted small">관리자만 보이는 메뉴예요. 노션 백과도 같이 고쳐 주세요</span>`
      : '<span class="muted small">게임 정보는 관리자가 관리해요. 틀린 곳이 있으면 코멘트로 알려 주세요</span>'}</section>
    <a class="btn primary big" href="#/record?game=${encodeURIComponent(g.name)}">${esc(g.name)} 한 판 기록하기</a>` });
}

// ======================= 게임 모아보기 =======================
const DIFF = { 1: '쉬움', 2: '보통', 3: '어려움' };
const GENRES = ['파티', '전략', '마피아·추리', '협력', '카드', '주사위', '경매·거래', '타일·퍼즐', '순발력', '말빨·블러핑', '2인 전용', '레거시·캠페인'];
const gameInfo = (g, ppl) => [ppl, g.minutes ? `${g.minutes}분` : '', g.difficulty ? `난이도 ${DIFF[g.difficulty]}` : ''].filter(Boolean).join(' · ');
const genreChips = (g) => (g.genres || []).length ? `<div class="chips" style="gap:4px">${g.genres.map((x) => `<span class="badge line">${esc(x)}</span>`).join('')}</div>` : '';
const infoLinks = (g) => {
  const q = encodeURIComponent(g.name);
  return `<div class="chips">${g.info_url ? `<a class="chip on" href="${esc(g.info_url)}" target="_blank" rel="noopener">멤버가 붙인 소개 페이지</a>` : ''}
    <a class="chip" href="https://terms.naver.com/search.naver?query=${q}" target="_blank" rel="noopener">네이버 지식백과에서 찾기</a>
    <a class="chip" href="https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=${q}" target="_blank" rel="noopener">BGG에서 찾기</a></div>`;
};
const heartBtn = (gid, liked, n) => `<button type="button" class="btn sm link" data-act="like" data-id="${gid}" data-on="${liked ? 1 : 0}" aria-pressed="${liked}" aria-label="좋아하는 게임 ${liked ? '해제' : '표시'}" style="min-width:52px;color:${liked ? '#E0475B' : 'var(--muted)'};font-weight:700">${liked ? '♥' : '♡'}${n ? ` ${n}` : ''}</button>`;
async function viewGames() {
  const [games, plays] = await Promise.all([
    sb.from('games').select('id,name,en_name,min_players,max_players,minutes,intro,difficulty,genres,needs_check').then(must),
    sb.from('plays').select('game_id, played_on, play_players(member_id,is_winner)').then(must),
  ]);
  const likes = must(await sb.from('game_likes').select('game_id,member_id'));
  const st = {};
  plays.forEach((p) => {
    const g = st[p.game_id] = st[p.game_id] || { n: 0, last: '', wins: {}, mine: 0 };
    g.n++; if (p.played_on > g.last) g.last = p.played_on;
    p.play_players.forEach((x) => { if (x.is_winner) g.wins[x.member_id] = (g.wins[x.member_id] || 0) + 1; if (x.member_id === S.me.id) g.mine++; });
  });
  const rows = games.map((g) => {
    const s = st[g.id] || { n: 0, last: '', wins: {}, mine: 0 };
    const top = Object.entries(s.wins).filter(([mid]) => S.members.has(mid)).sort((a, b) => b[1] - a[1])[0];
    const lk = likes.filter((l) => l.game_id === g.id);
    return { ...g, n: s.n, last: s.last, mine: s.mine, champ: top ? top[0] : null, likes: lk.length, liked: lk.some((l) => l.member_id === S.me.id) };
  });
  const played = rows.filter((g) => g.n > 0).length;
  const key = S.gamesSort;
  rows.sort((a, b) => key === 'name' ? a.name.localeCompare(b.name, 'ko')
    : key === 'recent' ? (b.last || '').localeCompare(a.last || '') || b.n - a.n
    : b.n - a.n || b.likes - a.likes || a.name.localeCompare(b.name, 'ko'));
  if (key !== 'plays') rows.sort((a, b) => (b.n > 0) - (a.n > 0));
  const genreF = S.gamesGenre || '';
  const normQ = (t) => String(t || '').toLowerCase().replace(/\s/g, '');
  const base = rows.filter((g) => (!S.gamesMine || g.liked || g.mine > 0) && (!genreF || (g.genres || []).includes(genreF)));
  const usedGenres = GENRES.filter((x) => rows.some((g) => (g.genres || []).includes(x)));
  const ppl = (g) => g.min_players && g.max_players ? (g.min_players === g.max_players ? `${g.min_players}명` : `${g.min_players}~${g.max_players}명`)
    : g.min_players ? `${g.min_players}명~` : g.max_players ? `~${g.max_players}명` : '';
  const total = rows.reduce((t, g) => t + g.n, 0);
  S._renderGames = () => {
    const q = normQ(S.gamesQ);
    const shown = q ? base.filter((g) => normQ([g.name, g.en_name, g.intro, ...(g.genres || [])].join(' ')).includes(q)) : base;
    return shown.length ? shown.map((g) => { const info = gameInfo(g, ppl(g));
        return `<div class="list-row" style="${g.n ? '' : 'opacity:.6'}"><a href="#/game/${g.id}" class="row grow" style="text-decoration:none;color:inherit;gap:12px;min-width:0">${gameTile(g.name, g.genres)}<div class="col grow" style="gap:2px;min-width:0">
          <span class="title">${esc(g.name)}${g.n ? '' : ' <span class="badge line">아직 안 해봤어요</span>'}</span>
          ${genreChips(g)}
          ${g.intro ? `<span class="small" style="color:var(--ink-2)">${esc(g.intro)}</span>` : ''}
          <span class="muted small">${info ? `${esc(info)} · ` : ''}${g.n ? `${g.n}판${g.last ? ` · 최근 ${fmtPlayed(g.last)}` : ''}` : '기록 없음'}${g.mine ? ` · <b style="color:var(--blue)">나 ${g.mine}판</b>` : ''}</span>
          ${g.champ ? `<span class="small row" style="gap:4px;color:var(--accent-ink);font-weight:700">${meeple(colorOf(g.champ), 16)}최다승 ${esc(nameOf(g.champ))}</span>` : ''}</div></a>
          ${heartBtn(g.id, g.liked, g.likes)}</div>`; }).join('') : `<p class="empty">${S.gamesQ ? (S.me.is_admin ? '백과에 없는 게임이에요. 아래에서 등록해 주세요' : '백과에 없는 게임이에요. 기록하기에서 이름을 쓰면 그대로 기록돼요') : S.gamesMine ? '조건에 맞는 게임이 없어요' : genreF ? '이 장르 게임이 없어요' : '아직 등록된 게임이 없어요'}</p>`;
  };

  page({ title: '우리 모임 게임', tab: 'games', body: `
    <section class="card dark"><div class="grid2"><div class="col"><span class="muted small">해 본 게임 / 백과</span><b class="display" style="font-size:26px">${played} / ${rows.length}개</b></div>
      <div class="col"><span class="muted small">전체 플레이</span><b class="display" style="font-size:26px">${total}판</b></div></div></section>
    <section class="card"><h2>미니게임 · 혼자 한 판</h2>
      <a class="list-row" href="#/sudoku"><span class="gtile" style="background:#3d5a80" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${BOARD_ICON}<path d="M4 8h16M4 16h16M8 4v16M16 4v16" stroke-width="1"/></svg></span>
        <div class="col grow"><span class="title">스도쿠</span><span class="muted">1~9를 빈칸에 채우기</span></div>${icon('chevron', 20)}</a>
      <a class="list-row" href="#/slither"><span class="gtile" style="background:#0F766E" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 5h9v5h5v9H9v-5H5z"/><circle cx="5" cy="5" r=".6" fill="currentColor"/><circle cx="19" cy="19" r=".6" fill="currentColor"/></svg></span>
        <div class="col grow"><span class="title">슬리더링크</span><span class="muted">점을 이어 고리 하나 만들기</span></div>${icon('chevron', 20)}</a>
    </section>
    <section class="card">
      <label class="sr" for="gSearch">게임 검색</label>
      <input id="gSearch" type="search" class="input strong" autocomplete="off" placeholder="게임 이름·영문명·장르로 검색" value="${esc(S.gamesQ || '')}">
      <div class="seg">${[['plays', '많이 한 순'], ['recent', '최근 순'], ['name', '가나다']].map(([k, l]) => `<button type="button" class="${key === k ? 'on' : ''}" data-act="games-sort" data-key="${k}">${l}</button>`).join('')}</div>
      <div class="chips"><button type="button" class="chip ${S.gamesMine ? 'on' : ''}" data-act="games-mine" aria-pressed="${!!S.gamesMine}">♥ 내 게임만 (좋아요 · 내가 한 게임)</button></div>
      ${usedGenres.length ? `<div class="chips">${['', ...usedGenres].map((x) => `<button type="button" class="chip ${genreF === x ? 'on' : ''}" data-act="games-genre" data-key="${esc(x)}" aria-pressed="${genreF === x}">${x ? esc(x) : '전체 장르'}</button>`).join('')}</div>` : ''}
      <div id="gameList" class="col" style="gap:0">${S._renderGames()}</div>
    </section>
    ${S.me.is_admin ? `<section class="card"><h2>게임 등록하기</h2>
      <form id="addGameForm" class="col" style="gap:8px"><label for="ngName" class="small">백과에 없는 게임은 여기서 등록해요</label>
        <div class="row"><input id="ngName" name="name" class="input grow" maxlength="40" autocomplete="off" placeholder="게임 이름" value="${esc(S.gamesQ || '')}"><button class="btn sm ink" type="submit" style="min-height:48px">등록</button></div>
        <p class="form-error" role="alert"></p></form>
    </section>` : ''}
    <a class="btn primary big" href="#/record">${icon('plus', 20)}새 판 기록하기</a>` });
}

// ======================= 클릭 · 입력 처리 =======================
const ACT = {
  reload: () => location.reload(),
  'go-home': () => navigate('#/'),
  'join-here': () => viewJoin('here'),
  copy: async (d) => { await navigator.clipboard.writeText(d.text); toast('복사했어요'); },
  rsvp: async (d) => {
    must(await sb.from('rsvps').upsert({ meetup_id: d.id, member_id: S.me.id, status: d.status, updated_at: new Date().toISOString() }, { onConflict: 'meetup_id,member_id' }));
    toast(d.status === 'going' ? '참석으로 표시했어요' : '불참으로 표시했어요');
    route(false);
  },
  'att-toggle': async (d) => {
    if (d.on === '1') must(await sb.from('attendance').delete().eq('meetup_id', d.id).eq('member_id', d.member));
    else { const r = await sb.from('attendance').insert({ meetup_id: d.id, member_id: d.member, checked_by: S.me.id }); if (r.error && r.error.code !== '23505') throw r.error; }
    route(false);
  },
  'cancel-meetup': async (d) => {
    if (!confirm('이 모임을 취소할까요? 멤버들 홈에서 사라져요.')) return;
    must(await sb.from('meetups').update({ canceled: true }).eq('id', d.id));
    toast('모임을 취소했어요'); route(false);
  },
  reopen: async (d) => { must(await sb.from('meetups').update({ canceled: false }).eq('id', d.id)); route(false); },
  share: async (d) => { const m = must(await sb.from('meetups').select('*').eq('id', d.id).single()); await shareMeetup(m); },
  'pick-place': (d) => { document.getElementById('mPlace').value = d.name; document.getElementById('mUrl').value = d.url || ''; },
  'rec-game': (d) => { S.form.game = d.name; renderRecord(); },
  'rec-pick': (d) => { const p = S.form.picked; if (p.has(d.id)) { p.delete(d.id); S.form.wins.delete(d.id); } else p.add(d.id); renderRecord(); },
  'rec-mode': (d) => { S.form.mode = d.mode; renderRecord(); },
  'rec-win': (d) => { const w = S.form.wins; if (w.has(d.id)) w.delete(d.id); else w.add(d.id); renderRecord(); },
  'rec-save': () => saveRecord(),
  'game-sort': (d) => { S.gameSort = d.key; route(false); },
  'games-sort': (d) => { S.gamesSort = d.key; route(false); },
  'games-mine': () => { S.gamesMine = !S.gamesMine; route(false); },
  'games-genre': (d) => { S.gamesGenre = d.key; route(false); },
  'del-comment': async (d) => {
    if (!confirm('이 코멘트를 지울까요?')) return;
    must(await sb.from('game_comments').delete().eq('id', d.id));
    route(false);
  },
  like: async (d) => {
    if (d.on === '1') must(await sb.from('game_likes').delete().eq('game_id', d.id).eq('member_id', S.me.id));
    else { const r = await sb.from('game_likes').insert({ game_id: d.id, member_id: S.me.id }); if (r.error && r.error.code !== '23505') throw r.error; }
    route(false);
  },
  'remove-gate': async (d) => {
    if (!confirm('입장퀴즈를 없앨까요? 지금까지의 입장 기록은 남아요.')) return;
    must(await sb.rpc('remove_gate', { p_meetup: d.id }));
    toast('입장퀴즈를 없앴어요'); navigate(`#/meetup/${d.id}`);
  },
};

const FORMS = {
  joinForm: async (f) => {
    const fd = new FormData(f);
    const nickname = String(fd.get('nickname') || '').trim();
    if (!String(fd.get('invite') || '').trim()) throw new Error('입장 암호를 넣어 주세요');
    if (!nickname) throw new Error('닉네임을 넣어 주세요');
    const code = must(await sb.rpc('create_member', { p_nickname: nickname, p_color: fd.get('color'), p_invite: String(fd.get('invite')).trim() }));
    await loadMe();
    viewJoin('code', code);
  },
  restoreForm: async (f) => {
    const code = String(new FormData(f).get('code') || '').trim();
    if (!code) throw new Error('복구 코드를 넣어 주세요');
    must(await sb.rpc('claim_member', { p_code: code }));
    await loadMe();
    toast(`${S.me.nickname}님, 다시 오셨네요!`);
    navigate('#/');
  },
  meetupForm: async (f) => {
    const fd = new FormData(f);
    const id = f.dataset.id || null;
    const starts = new Date(`${fd.get('date')}T${fd.get('time')}`);
    if (Number.isNaN(starts.getTime())) throw new Error('날짜와 시간을 확인해 주세요');
    const place = String(fd.get('place_name') || '').trim();
    if (!place) throw new Error('장소를 넣어 주세요');
    let url = String(fd.get('place_url') || '').trim();
    if (url) {
      if (url.startsWith('http://')) url = `https://${url.slice(7)}`;
      if (!/^https:\/\//.test(url)) url = `https://${url}`;
      if (!/^https:\/\/\S+$/.test(url)) throw new Error('네이버지도 링크를 확인해 주세요');
    }
    const games = [...new Set([...fd.getAll('games').map(String), ...String(fd.get('more_games') || '').split(',').map((s) => s.trim()).filter(Boolean)])];
    const capRaw = String(fd.get('capacity') || '').trim();
    const row = { kind: fd.get('kind'), starts_at: starts.toISOString(), place_name: place, place_url: url || null, games,
      capacity: capRaw ? parseInt(capRaw, 10) : null, note: String(fd.get('note') || '').trim() || null };
    if (id) {
      must(await sb.from('meetups').update(row).eq('id', id));
      toast('모임을 고쳤어요'); navigate(`#/meetup/${id}`);
    } else {
      const m = must(await sb.from('meetups').insert({ ...row, host_id: S.me.id }).select('*').single());
      await sb.from('rsvps').upsert({ meetup_id: m.id, member_id: S.me.id, status: 'going' }, { onConflict: 'meetup_id,member_id' });
      viewMeetupDone(m);
    }
  },
  attAddForm: async (f) => {
    const member = new FormData(f).get('member');
    if (!member) return;
    const r = await sb.from('attendance').insert({ meetup_id: f.dataset.id, member_id: member, checked_by: S.me.id });
    if (r.error && r.error.code !== '23505') throw r.error;
    route(false);
  },
  gateForm: async (f) => {
    const fd = new FormData(f);
    const question = String(fd.get('question') || '').trim();
    const answers = String(fd.get('answers') || '').split('\n').map((s) => s.trim()).filter(Boolean);
    const door = String(fd.get('door_code') || '').trim();
    if (!question) throw new Error('문제를 넣어 주세요');
    if (!answers.length) throw new Error('정답을 하나 이상 넣어 주세요');
    if (!door) throw new Error('문 비밀번호를 넣어 주세요');
    must(await sb.rpc('set_gate', { p_meetup: f.dataset.id, p_question: question, p_answers: answers, p_door_code: door,
      p_hint: String(fd.get('hint') || '').trim() || null, p_open_minutes: parseInt(fd.get('open_minutes'), 10) || 60 }));
    toast('입장퀴즈를 걸었어요'); navigate(`#/meetup/${f.dataset.id}`);
  },
  gateTryForm: async (f) => {
    const answer = String(new FormData(f).get('answer') || '').trim();
    if (!answer) throw new Error('정답을 넣어 주세요');
    const r = must(await sb.rpc('try_gate', { p_meetup: f.dataset.id, p_answer: answer }));
    if (!r.ok) { f.querySelector('input').select(); throw new Error(`틀렸어요. 다시 생각해 보세요 (${r.wrong_count}번째)`); }
    toast('정답! 문 비밀번호가 열렸고 출석도 됐어요'); route(false);
  },
  joinGroupForm: async (f) => {
    const invite = String(new FormData(f).get('invite') || '').trim();
    if (!invite) throw new Error('입장 암호를 넣어 주세요');
    const g = must(await sb.rpc('join_group', { p_invite: invite }));
    await loadMe(); toast(`${GROUP_NAMES[g] || g}${g === 'guest' ? '로 등록했어요' : ' 멤버로 등록했어요'}`); route(false);
  },
  nickForm: async (f) => {
    const nickname = String(new FormData(f).get('nickname') || '').trim();
    if (!nickname) throw new Error('닉네임을 넣어 주세요');
    must(await sb.from('members').update({ nickname }).eq('id', S.me.id));
    await loadMe(); toast('닉네임을 바꿨어요'); route(false);
  },
  gameInfoForm: async (f) => {
    const fd = new FormData(f);
    const num = (k) => { const v = String(fd.get(k) || '').trim(); return v ? parseInt(v, 10) : null; };
    const url = String(fd.get('info_url') || '').trim();
    if (url && !/^https?:\/\//i.test(url)) throw new Error('주소는 https:// 로 시작해야 해요');
    must(await sb.from('games').update({ min_players: num('min_players'), max_players: num('max_players'), minutes: num('minutes'),
      intro: String(fd.get('intro') || '').trim() || null, info_url: url || null,
      difficulty: num('difficulty'), genres: fd.getAll('genres').map(String) }).eq('id', f.dataset.id));
    toast('게임 정보를 저장했어요'); route(false);
  },
  commentForm: async (f) => {
    const body = String(new FormData(f).get('body') || '').trim();
    if (!body) throw new Error('코멘트를 적어 주세요');
    must(await sb.from('game_comments').insert({ game_id: f.dataset.id, member_id: S.me.id, body }));
    toast('코멘트를 남겼어요'); route(false);
  },
  addGameForm: async (f) => {
    const name = String(new FormData(f).get('name') || '').trim();
    if (!name) throw new Error('게임 이름을 넣어 주세요');
    const r = await sb.from('games').insert({ name, created_by: S.me.id }).select('id').single();
    if (r.error) { if (r.error.code === '23505') throw new Error('이미 등록된 게임이에요'); throw r.error; }
    S.gamesQ = ''; toast(`${name} 등록했어요`); navigate(`#/game/${r.data.id}`);
  },
};

app.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = ACT[el.dataset.act];
  if (!fn) return;
  e.preventDefault();
  try { if (el.tagName === 'BUTTON') el.disabled = true; await fn({ ...el.dataset }, el); }
  catch (err) { console.error(err); toast(errText(err)); }
  finally { if (el.isConnected) el.disabled = false; }
});

app.addEventListener('submit', async (e) => {
  const f = e.target;
  const fn = FORMS[f.id];
  if (!fn) return;
  e.preventDefault();
  const btn = f.querySelector('[type="submit"]');
  const errBox = f.querySelector('.form-error');
  if (errBox) errBox.textContent = '';
  try { if (btn) btn.disabled = true; await fn(f); }
  catch (err) { console.error(err); if (errBox) errBox.textContent = errText(err); else toast(errText(err)); }
  finally { if (btn && btn.isConnected) btn.disabled = false; }
});

app.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'gSearch') {
    S.gamesQ = t.value;
    const box = document.getElementById('gameList'); if (box && S._renderGames) box.innerHTML = S._renderGames();
    const ng = document.getElementById('ngName'); if (ng) ng.value = t.value;
    return;
  }
  if (!S.form) return;
  if (t.dataset.bind) S.form[t.dataset.bind] = t.value;
  if (t.dataset.score) S.form.scores[t.dataset.score] = t.value;
});

app.addEventListener('change', async (e) => {
  const t = e.target;
  try {
    if (t.id === 'mDate') await checkDup();
    if (t.dataset.score) renderRecord();
    if (t.name === 'mycolor') {
      must(await sb.from('members').update({ color: t.value }).eq('id', S.me.id));
      await loadMe(); toast('미플 색을 바꿨어요'); route(false);
    }
  } catch (err) { toast(errText(err)); }
});

window.addEventListener('hashchange', () => { window.scrollTo(0, 0); route(true); });

const viewSudoku = createSudoku({ app, page, sb, S, toast, must, esc });
const viewSlither = createSlither({ app, page, sb, S });

// ======================= 시작 =======================
async function boot() {
  try {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) {
      const { error } = await sb.auth.signInAnonymously();
      if (error) throw error;
    }
    const members = loadMembers().catch(() => {});   // 내 정보와 멤버 목록을 동시에 받기
    await loadMe();
    if (S.me) await members;
    if (S.me) sb.from('members').update({ last_seen_at: new Date().toISOString() }).eq('id', S.me.id).then(() => {});
    await route(true);
  } catch (err) {
    console.error(err);
    app.innerHTML = `<div class="wrap"><main class="stack" style="padding-top:30vh"><div class="card"><p>${esc(errText(err))}</p><button class="btn" data-act="reload">다시 시도</button></div></main></div>`;
  }
}
boot();

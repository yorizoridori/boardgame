// ======================= 미니게임: 슬리더링크 (혼자 하기) =======================
// 문제는 slither_bank.js 문제은행에서 골라요 (tools/gen_slither_bank.mjs 로 미리 만든 것, 답이 하나뿐).
// 선을 누를 때마다 빈칸 → 선 → X → 빈칸. 하던 판은 폰에 저장. 다 풀면 puzzle_plays 에 시간 저장.

const LEVELS = { easy: '쉬움', normal: '보통', hard: '어려움' };
const pad = (n) => String(n).padStart(2, '0');
const fmtSec = (s) => `${Math.floor(s / 60)}:${pad(s % 60)}`;
const CELL = 40, M = 14;

function geom(R, C) {
  const H = (R + 1) * C, E = H + R * (C + 1);
  const hId = (r, c) => r * C + c, vId = (r, c) => H + r * (C + 1) + c, vx = (r, c) => r * (C + 1) + c;
  const cellEdges = [], ends = [], vertEdges = Array.from({ length: (R + 1) * (C + 1) }, () => []);
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) cellEdges.push([hId(r, c), hId(r + 1, c), vId(r, c), vId(r, c + 1)]);
  for (let r = 0; r <= R; r++) for (let c = 0; c < C; c++) ends[hId(r, c)] = [vx(r, c), vx(r, c + 1)];
  for (let r = 0; r < R; r++) for (let c = 0; c <= C; c++) ends[vId(r, c)] = [vx(r, c), vx(r + 1, c)];
  ends.forEach(([a, b], e) => { vertEdges[a].push(e); vertEdges[b].push(e); });
  const xy = (v) => [M + (v % (C + 1)) * CELL, M + Math.floor(v / (C + 1)) * CELL];
  return { R, C, E, cellEdges, ends, vertEdges, xy };
}

export function createSlither({ app, page, sb, S }) {
  const key = () => `slither:${S.me?.id}`;
  const playedKey = (lv) => `slither-played:${S.me?.id}:${lv}`;
  let G = null, g = null, level = 'easy', BANK = null;

  const load = () => { try { return JSON.parse(localStorage.getItem(key()) || 'null'); } catch { return null; } };
  const save = () => { if (G) localStorage.setItem(key(), JSON.stringify(G)); };
  const clear = () => { localStorage.removeItem(key()); G = null; };
  const onScreen = () => !!document.getElementById('slither');
  const getBank = async () => (BANK ||= (await import('./slither_bank.js?v=1')).BANK);

  setInterval(() => {
    if (!G || G.done || !onScreen() || document.visibilityState !== 'visible') return;
    G.elapsed++; save();
    const t = document.getElementById('slTime'); if (t) t.textContent = fmtSec(G.elapsed);
  }, 1000);

  async function myRecords() {
    const r = await sb.from('puzzle_plays').select('level,seconds').eq('member_id', S.me.id).eq('game', 'slither');
    if (r.error) return null;
    const out = {};
    for (const lv of Object.keys(LEVELS)) { const rows = r.data.filter((x) => x.level === lv); out[lv] = { n: rows.length, best: rows.length ? Math.min(...rows.map((x) => x.seconds)) : null }; }
    return out;
  }

  // ----- 시작 화면 -----
  async function viewStart() {
    G = load();
    if (G && G.done) clear();
    const [rec, bank] = await Promise.all([myRecords(), getBank()]);
    const size = (lv) => `${bank[lv].R}×${bank[lv].C}`;
    page({ title: '슬리더링크', back: '#/games', tab: 'games', body: `
      <section class="card" id="slither">
        <div class="col"><span class="display" style="font-size:26px">혼자 하는 슬리더링크</span>
        <span class="muted">점과 점을 이어서 끊기지 않는 고리 하나를 만들어요. 숫자는 그 칸을 둘러싼 선의 개수예요. 숫자가 없는 칸은 몇 개든 괜찮아요.</span></div>
        ${G ? `<button class="btn primary big" data-sl="resume">하던 판 이어서 풀기 <span style="font-weight:500;opacity:.85">· ${LEVELS[G.level]} ${fmtSec(G.elapsed)}</span></button>` : ''}
        <div class="label">난이도</div>
        <div class="seg" role="group" aria-label="난이도">${Object.entries(LEVELS).map(([k, v]) => `<button type="button" data-sl="level" data-lv="${k}" class="${level === k ? 'on' : ''}" aria-pressed="${level === k}">${v} <span style="font-weight:500">${size(k)}</span></button>`).join('')}</div>
        <button class="btn ${G ? '' : 'primary big'}" data-sl="new">${G ? '새 판 시작하기' : '시작하기'}</button>
      </section>
      <section class="card"><h2>푸는 법</h2>
        <p class="muted" style="font-size:14px;line-height:1.6">선 자리를 누르면 <b style="color:var(--ink)">선</b>, 한 번 더 누르면 <b style="color:var(--ink)">✕</b>(여긴 선이 아님), 또 누르면 지워져요. 고리는 갈라지거나 겹치면 안 돼요. 다 이어지면 자동으로 끝나요.</p></section>
      <section class="card"><h2>내 기록</h2>
        ${rec ? `<div class="grid3">${Object.entries(LEVELS).map(([k, v]) => `<div class="stat"><span class="muted">${v}</span><b>${rec[k].best ? fmtSec(rec[k].best) : '-'}</b><span class="muted small">${rec[k].n}판</span></div>`).join('')}</div>
        <span class="muted small">가장 빨리 푼 시간이에요</span>`
        : '<p class="empty">기록 저장 준비 중이에요 (관리자: fix_06 실행 필요)</p>'}
      </section>` });
  }

  // ----- 판 그리기 -----
  function svg() {
    const { R, C, E, cellEdges, ends, vertEdges, xy } = g, st = G.edges;
    const W = C * CELL + M * 2, Hh = R * CELL + M * 2;
    let s = `<svg viewBox="0 0 ${W} ${Hh}" class="sl-svg" role="img" aria-label="슬리더링크 판">`;
    // 숫자
    for (let i = 0; i < R * C; i++) {
      const ch = G.clues[i]; if (ch === '.') continue;
      const k = Number(ch), on = cellEdges[i].filter((e) => st[e] === 1).length;
      const cls = on > k ? 'over' : on === k ? 'ok' : '';
      const x = M + (i % C) * CELL + CELL / 2, y = M + Math.floor(i / C) * CELL + CELL / 2;
      s += `<text x="${x}" y="${y}" class="sl-k ${cls}">${k}</text>`;
    }
    // 선·X
    for (let e = 0; e < E; e++) {
      const [a, b] = ends[e], [x1, y1] = xy(a), [x2, y2] = xy(b);
      if (st[e] === 1) s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="sl-on"/>`;
      else if (st[e] === 2) { const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, d = 4.5; s += `<path d="M${mx - d} ${my - d}L${mx + d} ${my + d}M${mx + d} ${my - d}L${mx - d} ${my + d}" class="sl-x"/>`; }
    }
    // 점 (선이 3개 이상 닿으면 빨강)
    vertEdges.forEach((es, v) => { const [x, y] = xy(v); const d = es.filter((e) => st[e] === 1).length; s += `<circle cx="${x}" cy="${y}" r="${d > 2 ? 5 : 3}" class="${d > 2 ? 'sl-bad' : 'sl-dot'}"/>`; });
    // 누르는 자리 (투명, 넓게)
    for (let e = 0; e < E; e++) {
      const [a, b] = ends[e], [x1, y1] = xy(a), [x2, y2] = xy(b);
      const sx = (x2 - x1) * 0.12, sy = (y2 - y1) * 0.12;
      s += `<line x1="${x1 + sx}" y1="${y1 + sy}" x2="${x2 - sx}" y2="${y2 - sy}" class="sl-hit" data-sl="edge" data-e="${e}"/>`;
    }
    return s + '</svg>';
  }
  function render() {
    document.getElementById('slBoard').innerHTML = svg();
    document.getElementById('slUndo').disabled = !G.hist.length;
  }
  function viewPlay() {
    g = geom(G.R, G.C);
    page({ title: `슬리더링크 · ${LEVELS[G.level]}`, back: '#/slither', tab: 'games', body: `
      <div id="slither" class="col" style="gap:12px">
        <div class="row between"><span class="muted">${G.R}×${G.C} · ${G.idx + 1}번 문제</span>
          <span class="display" id="slTime" style="font-size:22px" aria-label="걸린 시간">${fmtSec(G.elapsed)}</span></div>
        <div class="sl-board" id="slBoard"></div>
        <div class="grid3">
          <button class="btn" id="slUndo" data-sl="undo" type="button">되돌리기</button>
          <button class="btn" data-sl="reset" type="button">전부 지우기</button>
          <button class="btn" data-sl="quit" type="button">그만하기</button>
        </div>
        <span class="muted small center">한 번 누르면 선 · 두 번 ✕ · 세 번 지우기</span>
      </div>` });
    if (solved()) return finish();   // 다 풀어 둔 판을 다시 열었을 때
    render();
  }

  // 다 풀었나: 숫자 모두 맞고, 선이 끊김 없는 고리 하나
  function solved() {
    const { R, C, cellEdges, ends, vertEdges } = g, st = G.edges;
    for (let i = 0; i < R * C; i++) { const ch = G.clues[i]; if (ch !== '.' && cellEdges[i].filter((e) => st[e] === 1).length !== Number(ch)) return false; }
    let start = -1, total = 0;
    for (let v = 0; v < vertEdges.length; v++) { const d = vertEdges[v].filter((e) => st[e] === 1).length; if (d !== 0 && d !== 2) return false; if (d && start < 0) start = v; total += d; }
    if (start < 0) return false;
    const seen = new Set([start]), stack = [start]; let cnt = 0;
    while (stack.length) { const v = stack.pop(); for (const e of vertEdges[v]) if (st[e] === 1) { cnt++; const [a, b] = ends[e], w = a === v ? b : a; if (!seen.has(w)) { seen.add(w); stack.push(w); } } }
    return cnt === total;   // 한 덩어리에 모든 선이 들어 있음
  }

  async function finish() {
    G.done = true; save(); level = G.level;
    const r = await sb.from('puzzle_plays').insert({ member_id: S.me.id, game: 'slither', level: G.level, seconds: Math.max(1, G.elapsed), mistakes: 0 });
    const saved = !r.error; if (r.error) console.error(r.error);
    const rec = await myRecords();
    const best = rec?.[G.level]?.best;
    const isBest = saved && best === Math.max(1, G.elapsed);
    page({ title: '고리 완성!', back: '#/slither', tab: 'games', body: `
      <section class="card dark center" style="align-items:center;gap:6px">
        <span class="muted">${LEVELS[G.level]} · ${G.R}×${G.C}</span>
        <span class="display" style="font-size:44px">${fmtSec(G.elapsed)}</span>
        ${isBest ? '<span class="badge new" style="margin-top:6px">내 최고 기록</span>' : best ? `<span class="muted">내 최고 기록 ${fmtSec(best)}</span>` : ''}
      </section>
      <div class="sl-board done">${svg()}</div>
      ${saved ? '' : '<p class="notice">기록 저장은 안 됐어요. (관리자: fix_06 실행 필요)</p>'}
      <button class="btn primary big" data-sl="again">한 판 더</button>
      <a class="btn" href="#/games">게임 탭으로</a>` });
    clear();
  }

  async function newGame(lv) {
    const bank = await getBank(), b = bank[lv];
    let played = []; try { played = JSON.parse(localStorage.getItem(playedKey(lv)) || '[]'); } catch {}
    let pool = b.list.map((_, i) => i).filter((i) => !played.includes(i));
    if (!pool.length) { played = []; pool = b.list.map((_, i) => i); }   // 다 풀었으면 처음부터
    const idx = pool[Math.floor(Math.random() * pool.length)];
    played.push(idx); localStorage.setItem(playedKey(lv), JSON.stringify(played));
    const gg = geom(b.R, b.C);
    G = { level: lv, idx, R: b.R, C: b.C, clues: b.list[idx], edges: Array(gg.E).fill(0), hist: [], elapsed: 0, done: false };
    save();
  }

  app.addEventListener('click', async (e) => {
    const el = e.target.closest('[data-sl]');
    if (!el || el.disabled) return;
    const a = el.dataset.sl;
    if (a === 'edge') {
      if (!G || G.done) return;
      const i = Number(el.dataset.e), prev = G.edges[i];
      G.edges[i] = (prev + 1) % 3;
      G.hist.push([i, prev]); if (G.hist.length > 300) G.hist.shift();
      save();
      if (solved()) return finish();   // 선을 긋든 ✕·지우기를 하든 매번 확인
      return render();
    }
    if (a === 'level') { level = el.dataset.lv; document.querySelectorAll('[data-sl="level"]').forEach((b) => { const on = b.dataset.lv === level; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); return; }
    if (a === 'new' || a === 'again') {
      if (a === 'new' && G && !G.done && !confirm('하던 판은 사라져요. 새로 시작할까요?')) return;
      await newGame(level);
      if (location.hash !== '#/slither/play') location.hash = '#/slither/play'; else viewPlay();
      return;
    }
    if (a === 'resume') { location.hash = '#/slither/play'; return; }
    if (a === 'undo') { const h = G?.hist.pop(); if (h) { G.edges[h[0]] = h[1]; save(); if (solved()) return finish(); render(); } return; }
    if (a === 'reset') { if (!confirm('그린 선을 전부 지울까요? (시간은 계속 흘러요)')) return; G.edges.fill(0); G.hist = []; save(); render(); return; }
    if (a === 'quit') { save(); location.hash = '#/slither'; }
  });

  return async function view(sub) {
    if (sub === 'play') {
      G = G || load();
      if (!G || G.done) { location.hash = '#/slither'; return; }
      return viewPlay();
    }
    return viewStart();
  };
}

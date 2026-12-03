// ======================= 미니게임: 스도쿠 (혼자 하기) =======================
// 문제는 폰에서 바로 만들어요 (답이 하나뿐인 문제만). 하던 판은 폰에 저장돼서 나갔다 와도 이어서 풀 수 있어요.
// 다 풀면 puzzle_plays 에 난이도·시간·틀린 횟수를 남겨요 (fix_06_minigames.sql).

const LEVELS = {
  easy:   { name: '쉬움',   clues: 40 },
  normal: { name: '보통',   clues: 32 },
  hard:   { name: '어려움', clues: 26 },
};
const pad = (n) => String(n).padStart(2, '0');
const fmtSec = (s) => `${Math.floor(s / 60)}:${pad(s % 60)}`;
const rowOf = (i) => Math.floor(i / 9), colOf = (i) => i % 9;
const boxOf = (i) => Math.floor(rowOf(i) / 3) * 3 + Math.floor(colOf(i) / 3);
const PEERS = Array.from({ length: 81 }, (_, i) => {
  const s = new Set();
  for (let j = 0; j < 81; j++) if (j !== i && (rowOf(j) === rowOf(i) || colOf(j) === colOf(i) || boxOf(j) === boxOf(i))) s.add(j);
  return [...s];
});

// ---------- 문제 만들기 ----------
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function canPlace(g, i, v) { return PEERS[i].every((j) => g[j] !== v); }
function fillGrid(g) {
  const i = g.indexOf(0);
  if (i < 0) return true;
  for (const v of shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9])) {
    if (canPlace(g, i, v)) { g[i] = v; if (fillGrid(g)) return true; g[i] = 0; }
  }
  return false;
}
// 해답 개수 (limit 개까지만 셈) — 후보가 가장 적은 칸부터 채워서 빠르게
function countSolutions(g, limit = 2) {
  let best = -1, bestCands = null;
  for (let i = 0; i < 81; i++) {
    if (g[i]) continue;
    const c = [];
    for (let v = 1; v <= 9; v++) if (canPlace(g, i, v)) c.push(v);
    if (!c.length) return 0;
    if (!bestCands || c.length < bestCands.length) { best = i; bestCands = c; if (c.length === 1) break; }
  }
  if (best < 0) return 1;
  let n = 0;
  for (const v of bestCands) { g[best] = v; n += countSolutions(g, limit - n); g[best] = 0; if (n >= limit) break; }
  return n;
}
function makePuzzle(level) {
  const sol = Array(81).fill(0); fillGrid(sol);
  const puz = sol.slice();
  let clues = 81;
  for (const i of shuffle([...Array(81).keys()])) {
    if (clues <= LEVELS[level].clues) break;
    const keep = puz[i]; puz[i] = 0;
    if (countSolutions(puz.slice()) !== 1) puz[i] = keep; else clues--;
  }
  return { puzzle: puz, solution: sol };
}

// ---------- 화면 ----------
export function createSudoku({ app, page, sb, S, toast, must, esc }) {
  const key = () => `sudoku:${S.me?.id}`;
  let G = null;        // 지금 푸는 판
  let sel = -1;        // 고른 칸
  let memo = false;    // 메모 모드
  let level = 'normal';

  const load = () => { try { return JSON.parse(localStorage.getItem(key()) || 'null'); } catch { return null; } };
  const save = () => { if (G) localStorage.setItem(key(), JSON.stringify(G)); };
  const clear = () => { localStorage.removeItem(key()); G = null; };
  const onScreen = () => !!document.getElementById('sudoku');

  // 1초마다 시간 흐름 (화면을 보고 있을 때만)
  setInterval(() => {
    if (!G || G.done || !onScreen() || document.visibilityState !== 'visible') return;
    G.elapsed++; save();
    const t = document.getElementById('sdTime'); if (t) t.textContent = fmtSec(G.elapsed);
  }, 1000);

  async function myRecords() {
    const r = await sb.from('puzzle_plays').select('level,seconds,mistakes').eq('member_id', S.me.id).eq('game', 'sudoku');
    if (r.error) return null;   // fix_06 실행 전
    const out = {};
    for (const lv of Object.keys(LEVELS)) {
      const rows = r.data.filter((x) => x.level === lv);
      out[lv] = { n: rows.length, best: rows.length ? Math.min(...rows.map((x) => x.seconds)) : null, clean: rows.filter((x) => !x.mistakes).length };
    }
    return out;
  }

  // ----- 시작 화면 -----
  async function viewStart() {
    G = load();
    if (G && G.done) clear();
    const rec = await myRecords();
    page({ title: '스도쿠', back: '#/games', tab: 'games', body: `
      <section class="card" id="sudoku">
        <div class="col"><span class="display" style="font-size:26px">혼자 하는 스도쿠</span>
        <span class="muted">가로·세로·3×3 칸마다 1~9가 한 번씩 들어가게 채워요. 틀린 숫자는 빨갛게 표시되고 틀린 횟수가 기록돼요.</span></div>
        ${G ? `<button class="btn primary big" data-sd="resume">하던 판 이어서 풀기 <span style="font-weight:500;opacity:.85">· ${LEVELS[G.level].name} ${fmtSec(G.elapsed)}</span></button>` : ''}
        <div class="label">난이도</div>
        <div class="seg" role="group" aria-label="난이도">${Object.entries(LEVELS).map(([k, v]) => `<button type="button" data-sd="level" data-lv="${k}" class="${level === k ? 'on' : ''}" aria-pressed="${level === k}">${v.name}</button>`).join('')}</div>
        <button class="btn ${G ? '' : 'primary big'}" data-sd="new">${G ? '새 판 시작하기' : '시작하기'}</button>
      </section>
      <section class="card"><h2>내 기록</h2>
        ${rec ? `<div class="grid3">${Object.entries(LEVELS).map(([k, v]) => `<div class="stat"><span class="muted">${v.name}</span><b>${rec[k].best ? fmtSec(rec[k].best) : '-'}</b><span class="muted small">${rec[k].n}판${rec[k].clean ? ` · 무실수 ${rec[k].clean}` : ''}</span></div>`).join('')}</div>
        <span class="muted small">가장 빨리 푼 시간이에요</span>`
        : '<p class="empty">기록 저장 준비 중이에요 (관리자: fix_06 실행 필요)</p>'}
      </section>` });
  }

  // ----- 푸는 화면 -----
  function boardHtml() {
    const val = G.cells, selV = sel >= 0 ? val[sel] : 0;
    const peers = sel >= 0 ? new Set(PEERS[sel]) : new Set();
    let h = '';
    for (let i = 0; i < 81; i++) {
      const v = val[i], given = G.puzzle[i] !== 0, wrong = v && v !== G.solution[i];
      const cls = ['sd-c',
        given ? 'given' : v ? 'mine' : '',
        wrong ? 'wrong' : '',
        i === sel ? 'sel' : peers.has(i) ? 'peer' : '',
        selV && v === selV && i !== sel ? 'same' : '',
        colOf(i) % 3 === 2 && colOf(i) < 8 ? 'br' : '',
        rowOf(i) % 3 === 2 && rowOf(i) < 8 ? 'bb' : ''].filter(Boolean).join(' ');
      const label = `${rowOf(i) + 1}행 ${colOf(i) + 1}열 ${v || '빈칸'}${given ? ' 고정' : ''}${wrong ? ' 틀림' : ''}`;
      const inner = v ? v : G.notes[i] ? `<span class="sd-notes">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<i>${G.notes[i] & (1 << n) ? n : ''}</i>`).join('')}</span>` : '';
      h += `<button type="button" class="${cls}" data-sd="cell" data-i="${i}" aria-label="${label}">${inner}</button>`;
    }
    return h;
  }
  function padHtml() {
    const left = (n) => 9 - G.cells.filter((v, i) => v === n && v === G.solution[i]).length;
    return [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => { const l = left(n); return `<button type="button" class="sd-n" data-sd="num" data-n="${n}" ${l ? '' : 'disabled'}><b>${n}</b><span>${l || ''}</span></button>`; }).join('');
  }
  function render() {
    document.getElementById('sdBoard').innerHTML = boardHtml();
    document.getElementById('sdPad').innerHTML = padHtml();
    document.getElementById('sdMiss').textContent = G.mistakes;
    const m = document.getElementById('sdMemo'); m.classList.toggle('on', memo); m.setAttribute('aria-pressed', memo);
  }
  function viewPlay() {
    page({ title: `스도쿠 · ${LEVELS[G.level].name}`, back: '#/sudoku', tab: 'games', body: `
      <div id="sudoku" class="col" style="gap:12px">
        <div class="row between"><span class="muted">틀린 횟수 <b id="sdMiss" style="color:var(--ink)">${G.mistakes}</b></span>
          <span class="display" id="sdTime" style="font-size:22px" aria-label="걸린 시간">${fmtSec(G.elapsed)}</span></div>
        <div class="sd-board" id="sdBoard" role="grid" aria-label="스도쿠 판"></div>
        <div class="sd-pad" id="sdPad"></div>
        <div class="grid3">
          <button class="btn" data-sd="erase" type="button">지우기</button>
          <button class="btn" id="sdMemo" data-sd="memo" type="button" aria-pressed="false">메모</button>
          <button class="btn" data-sd="quit" type="button">그만하기</button>
        </div>
        <span class="muted small center">메모를 켜면 작은 숫자로 후보를 적을 수 있어요</span>
      </div>` });
    render();
  }

  async function finish() {
    G.done = true; save(); level = G.level;
    let saved = true;
    const r = await sb.from('puzzle_plays').insert({ member_id: S.me.id, game: 'sudoku', level: G.level, seconds: Math.max(1, G.elapsed), mistakes: G.mistakes });
    if (r.error) { console.error(r.error); saved = false; }
    const rec = await myRecords();
    const best = rec?.[G.level]?.best;
    const isBest = saved && best === Math.max(1, G.elapsed);
    page({ title: '다 풀었어요!', back: '#/sudoku', tab: 'games', body: `
      <section class="card dark center" style="align-items:center;gap:6px">
        <span class="muted">${LEVELS[G.level].name}</span>
        <span class="display" style="font-size:44px">${fmtSec(G.elapsed)}</span>
        <span>${G.mistakes ? `틀린 횟수 ${G.mistakes}번` : '한 번도 안 틀렸어요!'}</span>
        ${isBest ? '<span class="badge new" style="margin-top:6px">내 최고 기록</span>' : best ? `<span class="muted">내 최고 기록 ${fmtSec(best)}</span>` : ''}
      </section>
      ${saved ? '' : '<p class="notice">기록 저장은 안 됐어요. (관리자: fix_06 실행 필요)</p>'}
      <button class="btn primary big" data-sd="again">한 판 더</button>
      <a class="btn" href="#/games">게임 탭으로</a>` });
    clear();
  }

  function input(n) {
    if (!G || G.done || sel < 0 || G.puzzle[sel]) return;
    const i = sel;
    if (memo && n) {
      if (G.cells[i]) return;
      G.notes[i] ^= (1 << n);
    } else if (!n) {
      if (G.cells[i]) G.cells[i] = 0; else G.notes[i] = 0;
    } else {
      if (G.cells[i] === n) return;
      G.cells[i] = n; G.notes[i] = 0;
      if (n !== G.solution[i]) { G.mistakes++; if (navigator.vibrate) navigator.vibrate(60); }
      else PEERS[i].forEach((j) => { G.notes[j] &= ~(1 << n); });   // 맞으면 같은 줄 메모에서 지움
    }
    save();
    if (G.cells.every((v, j) => v === G.solution[j])) return finish();
    render();
  }

  // ----- 클릭 -----
  app.addEventListener('click', async (e) => {
    const el = e.target.closest('[data-sd]');
    if (!el || el.disabled) return;
    const a = el.dataset.sd;
    if (a === 'level') { level = el.dataset.lv; document.querySelectorAll('[data-sd="level"]').forEach((b) => { const on = b.dataset.lv === level; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); return; }
    if (a === 'new' || a === 'again') {
      if (a === 'new' && G && !G.done && !confirm('하던 판은 사라져요. 새로 시작할까요?')) return;
      el.disabled = true; el.textContent = '문제 만드는 중…';
      await new Promise((r) => setTimeout(r, 30));   // 글자 먼저 바꾸고
      const { puzzle, solution } = makePuzzle(level);
      G = { level, puzzle, solution, cells: puzzle.slice(), notes: Array(81).fill(0), mistakes: 0, elapsed: 0, done: false };
      sel = -1; memo = false; save();
      if (location.hash !== '#/sudoku/play') location.hash = '#/sudoku/play'; else viewPlay();
      return;
    }
    if (a === 'resume') { location.hash = '#/sudoku/play'; return; }
    if (a === 'cell') { sel = Number(el.dataset.i); render(); return; }
    if (a === 'num') return input(Number(el.dataset.n));
    if (a === 'erase') return input(0);
    if (a === 'memo') { memo = !memo; render(); return; }
    if (a === 'quit') { save(); location.hash = '#/sudoku'; }
  });

  // ----- PC 키보드 -----
  document.addEventListener('keydown', (e) => {
    if (!G || G.done || !document.getElementById('sdBoard')) return;
    if (/^[1-9]$/.test(e.key)) { input(Number(e.key)); e.preventDefault(); return; }
    if (['Backspace', 'Delete', '0'].includes(e.key)) { input(0); e.preventDefault(); return; }
    if (e.key === 'n' || e.key === 'm') { memo = !memo; render(); return; }
    const mv = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (mv) { e.preventDefault(); sel = sel < 0 ? 0 : Math.min(80, Math.max(0, sel + mv)); render(); }
  });

  return async function view(sub) {
    if (sub === 'play') {
      G = G || load();
      if (!G || G.done) { location.hash = '#/sudoku'; return; }
      return viewPlay();
    }
    return viewStart();
  };
}

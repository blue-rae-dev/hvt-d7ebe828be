'use strict';
// 하윤 보카 시험 — 능률VOCA 어원편 고등(2025 개정) 표제어로 시험만 보는 앱
// 시험 기록은 이 기기의 localStorage에만 저장된다.

const DAYS = window.VOCA;                       // [{d,t,p,w:[[word,meanings[],example,exampleKo],...]}]
const KEY = 'hayun-voca-test-v1';
const PARTS = ['접두사', '어근', '접미사'];
const COUNTS = [10, 20, 30, 50, 0];              // 0 = 범위 안의 단어 전부
const MODES = { oral: '말로 묻기', mc: '객관식', spell: '철자 쓰기' };
const DIRS = { en2ko: '영어 → 뜻', ko2en: '뜻 → 영어' };
const KEEP_TESTS = 200;

// ---------- 단어 ----------
// 'dialogue(dialog)'처럼 괄호 안은 다른 철자: 둘 다 정답
function forms(en) { const m = en.match(/^(.+?)\((.+)\)$/); return m ? [m[1].trim(), m[2].trim()] : [en]; }
function showEn(en) { const f = forms(en); return f.length > 1 ? `${f[0]} (${f[1]})` : en; }
const tagOf = m => (m.match(/^\[[^\]]+\]/) || [''])[0];     // '[명] 1. 진보' → '[명]'

const ALL = [], BY = {};
DAYS.forEach(D => D.w.forEach((w, i) => {
  const f = forms(w[0]);
  const c = {
    cid: `${D.d}:${i}`, day: D.d, raw: w[0], en: f[0], disp: showEn(w[0]), alts: f.map(x => x.toLowerCase()),
    mean: w[1], ex: w[2], exKo: w[3], sig: w[1].map(tagOf).join(''), tag: tagOf(w[1][0]),
  };
  ALL.push(c); BY[c.cid] = c;
}));

// ---------- 상태 ----------
function blank() { return { v: 1, w: {}, tests: [], setup: { src: 'days', days: [], mode: 'oral', dir: 'en2ko', count: 20, hide: false } }; }
let S = load();
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.v === 1) {
      const d = blank().setup, u = s.setup || {};
      s.setup = {
        src: u.src === 'wrong' ? 'wrong' : 'days',
        days: Array.isArray(u.days) ? u.days.filter(n => DAYS.some(D => D.d === n)) : [],
        mode: MODES[u.mode] ? u.mode : d.mode, dir: DIRS[u.dir] ? u.dir : d.dir,
        count: COUNTS.includes(u.count) ? u.count : d.count, hide: !!u.hide,
      };
      s.w = s.w || {}; s.tests = Array.isArray(s.tests) ? s.tests : [];
      return s;
    }
  } catch (e) {}
  return blank();
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }

// 가장 최근에 틀린 채로 남아 있는 단어 (많이 틀린 것부터)
function wrongCids() { return Object.keys(S.w).filter(k => BY[k] && S.w[k].last === 0).sort((a, b) => S.w[b].no - S.w[a].no); }
function pool(st) {
  let list;
  if (st.src === 'wrong') list = wrongCids().map(k => BY[k]);
  else { const set = new Set(st.days); list = ALL.filter(c => set.has(c.day)); }
  const seen = new Set();                        // 같은 단어가 두 Day에 실려 있으면 한 번만 낸다
  return list.filter(c => !seen.has(c.raw) && seen.add(c.raw));
}
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// ---------- 표시용 글 ----------
function dayRanges(ds) {                        // [1,2,3,7] → '1–3, 7'
  const out = []; let a = null, b = null;
  ds.slice().sort((x, y) => x - y).forEach(d => {
    if (b !== null && d === b + 1) { b = d; return; }
    if (a !== null) out.push(a === b ? `${a}` : `${a}–${b}`);
    a = b = d;
  });
  if (a !== null) out.push(a === b ? `${a}` : `${a}–${b}`);
  return out.length > 4 ? out.slice(0, 3).join(', ') + ' 외' : out.join(', ');
}
function rangeLabel(T) { return T.src === 'wrong' ? '틀린 단어' : T.src === 'retry' ? '틀린 단어 다시' : `Day ${dayRanges(T.days || [])}`; }
function modeLabel(T) { return T.mode === 'spell' ? MODES.spell : `${MODES[T.mode]} (${DIRS[T.dir]})`; }
function whenLabel(t) {
  const d = new Date(t), p = n => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}/${d.getDate()} (${'일월화수목금토'[d.getDay()]}) ${p(d.getHours())}:${p(d.getMinutes())}`;
}

// ---------- 발음 ----------
let voice = null;
function pickVoice() {
  const vs = speechSynthesis.getVoices().filter(v => /^en[-_]US/i.test(v.lang));
  voice = vs.find(v => /Samantha|Ava|Allison|Google US/i.test(v.name)) || vs[0] || null;
}
if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
function speak(text) {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text); u.lang = 'en-US'; u.rate = 0.9; if (voice) u.voice = voice;
  speechSynthesis.speak(u);
}
function wireSpeak(root) { root.querySelectorAll('.speak').forEach(b => b.onclick = e => { e.stopPropagation(); speak(b.dataset.s); }); }

// ---------- 화면 공통 ----------
const $app = document.getElementById('app');
const $ = sel => document.getElementById(sel);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function setNav(name) {
  $('nav').style.display = name ? '' : 'none';
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.go === name));
}
document.querySelectorAll('#nav button').forEach(b => b.onclick = () => go(b.dataset.go));
let runToken = 0;                                // 시험 화면을 떠난 뒤에 늦게 도는 타이머를 막는다
function go(name) { runToken++; window.scrollTo(0, 0); ({ home, hist })[name](); }

function stemRegex(en) {
  // 예문 속 단어(변화형 포함)를 찾는 정규식: 끝의 e/y를 떼고 뒤에 글자가 붙는 것을 허용
  const stems = forms(en).map(f => {
    const base = f.toLowerCase().replace(/[^a-z\- ]/g, '');
    return (base.length > 4 ? base.replace(/e$/, '') : base).replace(/(.{3})y$/, '$1').replace(/-/g, '\\-');
  }).filter(Boolean);
  return stems.length ? new RegExp(`\\b(?:${stems.join('|')})[a-z]*`, 'i') : null;
}
function bestMatch(ex, en) {
  // 여러 개가 걸리면 표제어와 길이가 가장 비슷한 것 (progressive보다 progress)
  const re = stemRegex(en); if (!re) return null;
  const g = new RegExp(re.source, 'gi'); let best = null, m;
  while ((m = g.exec(ex))) if (!best || Math.abs(m[0].length - forms(en)[0].length) < Math.abs(best[0].length - forms(en)[0].length)) best = m;
  return best;
}
function wrapMatch(ex, en, f) {
  const m = bestMatch(ex, en); if (!m) return null;
  return esc(ex.slice(0, m.index)) + f(m[0]) + esc(ex.slice(m.index + m[0].length));
}
function markWord(ex, en) { return wrapMatch(ex, en, w => `<mark>${esc(w)}</mark>`) || esc(ex); }
function blankWord(ex, en) {                    // 예문에 표제어가 두 번 나오기도 해서, 나오는 곳을 모두 가린다
  const re = stemRegex(en); if (!re) return null;
  const parts = ex.split(new RegExp(re.source, 'gi'));
  return parts.length > 1 ? parts.map(esc).join('_____') : null;
}
function meaningsHtml(m) { return m.map(x => `<span>${esc(x)}</span>`).join(''); }
function wordRow(cid, extra) {
  const c = BY[cid];
  return `<div class="w"><div class="row"><div class="en grow">${esc(c.disp)}</div>${extra || ''}<span class="tag">Day ${c.day}</span>
    <button class="speak" data-s="${esc(c.en)}" aria-label="발음 듣기">🔊</button></div><div class="ko">${c.mean.map(esc).join('<br>')}</div></div>`;
}

// ---------- 시험 만들기 ----------
function home() {
  setNav('home');
  const st = S.setup, wrongN = wrongCids().length;
  if (st.src === 'wrong' && !wrongN) st.src = 'days';
  const sel = new Set(st.days);
  const picker = st.src === 'days'
    ? `<div class="card">${PARTS.map(p => {
        const ds = DAYS.filter(D => D.p === p);
        return `<div class="parthead"><b>${p}</b><span class="sub">Day ${ds[0].d}–${ds[ds.length - 1].d}</span><span class="grow"></span><button class="link" data-part="${p}"></button></div>
          <div class="daygrid">${ds.map(D => `<button class="dcell${sel.has(D.d) ? ' on' : ''}" data-d="${D.d}" aria-pressed="${sel.has(D.d)}" aria-label="Day ${D.d}">${D.d}</button>`).join('')}</div>`;
      }).join('')}<div class="selsum" id="selsum"></div></div>`
    : `<div class="card"><div class="selsum" id="selsum" style="margin:0;padding:0;border:0"></div>
        <div class="small" style="margin-top:4px">지난 시험에서 틀린 채로 남아 있는 단어예요. 다시 맞히면 여기서 빠져요.</div></div>`;
  $app.innerHTML = `
    <h1>하윤이 단어 시험</h1>
    <div class="sub">능률VOCA 어원편 고등 · Day ${DAYS.length}개 · 표제어 ${ALL.length.toLocaleString('ko-KR')}개</div>
    <h2>① 시험 범위</h2>
    <div class="seg" id="src">
      <button data-v="days" class="${st.src === 'days' ? 'on' : ''}">Day 고르기</button>
      <button data-v="wrong" class="${st.src === 'wrong' ? 'on' : ''}" ${wrongN ? '' : 'disabled'}>틀린 단어 ${wrongN}개</button>
    </div>
    ${picker}
    <h2>② 시험 방식</h2>
    <div class="opts" id="mode">
      <button class="opt${st.mode === 'oral' ? ' on' : ''}" data-v="oral"><b>말로 묻기</b><span>내가 묻고 하윤이가 말로 답하면, O·X로 채점해요</span></button>
      <button class="opt${st.mode === 'mc' ? ' on' : ''}" data-v="mc"><b>객관식</b><span>하윤이가 폰을 들고 4개 중에서 골라요</span></button>
      <button class="opt${st.mode === 'spell' ? ' on' : ''}" data-v="spell"><b>철자 쓰기</b><span>하윤이가 뜻을 보고 영어 단어를 직접 써요</span></button>
    </div>
    ${st.mode !== 'spell' ? `<div class="seg" id="dir" style="margin-top:10px">${Object.keys(DIRS).map(v => `<button data-v="${v}" class="${st.dir === v ? 'on' : ''}">${DIRS[v]}</button>`).join('')}</div>` : ''}
    ${st.mode === 'oral' ? `<div class="card"><label class="toggle"><span>정답 가려 두기<div class="small">하윤이에게 화면을 보여 주며 물을 때 켜세요. 누르면 정답이 나와요.</div></span><input type="checkbox" id="hide" ${st.hide ? 'checked' : ''}></label></div>` : ''}
    <h2>③ 문제 수</h2>
    <div class="seg" id="count">${COUNTS.map(n => `<button data-v="${n}" class="${st.count === n ? 'on' : ''}">${n || '전체'}</button>`).join('')}</div>
    <div class="startbar"><button class="btn" id="start"></button></div>`;

  const refresh = () => {                        // 고른 범위에 따라 바뀌는 글자만 다시 쓴다
    const p = pool(st), n = st.count ? Math.min(st.count, p.length) : p.length;
    $app.querySelectorAll('[data-part]').forEach(b => {
      const ds = DAYS.filter(D => D.p === b.dataset.part);
      b.textContent = ds.every(D => st.days.includes(D.d)) ? '모두 해제' : '모두 선택';
    });
    $('selsum').textContent = st.src === 'wrong' ? `틀린 단어 ${p.length}개에서 출제`
      : st.days.length ? `Day ${dayRanges(st.days)} · 단어 ${p.length}개` : '시험 볼 Day를 눌러 고르세요';
    $('start').disabled = !n;
    $('start').textContent = n ? `시험 시작 · ${n}문제` : 'Day를 먼저 고르세요';
  };
  const setDay = (d, on) => {
    const i = st.days.indexOf(d);
    if (on && i < 0) st.days.push(d); else if (!on && i >= 0) st.days.splice(i, 1);
    const el = $app.querySelector(`.dcell[data-d="${d}"]`);
    if (el) { el.classList.toggle('on', on); el.setAttribute('aria-pressed', on); }
  };
  $app.querySelectorAll('.dcell').forEach(el => el.onclick = () => { setDay(+el.dataset.d, !st.days.includes(+el.dataset.d)); save(); refresh(); });
  $app.querySelectorAll('[data-part]').forEach(b => b.onclick = () => {
    const ds = DAYS.filter(D => D.p === b.dataset.part), all = ds.every(D => st.days.includes(D.d));
    ds.forEach(D => setDay(D.d, !all)); save(); refresh();
  });
  const pick = (boxId, key, conv) => { const box = $(boxId); if (box) box.querySelectorAll('button').forEach(b => b.onclick = () => { st[key] = conv(b.dataset.v); save(); home(); }); };
  pick('src', 'src', String); pick('mode', 'mode', String); pick('dir', 'dir', String); pick('count', 'count', Number);
  const hide = $('hide'); if (hide) hide.onchange = () => { st.hide = hide.checked; save(); };
  $('start').onclick = () => {
    const p = pool(st); if (!p.length) return;
    const n = st.count ? Math.min(st.count, p.length) : p.length;
    runTest({ mode: st.mode, dir: st.mode === 'spell' ? 'ko2en' : st.dir, hide: st.hide, src: st.src,
      days: st.src === 'days' ? st.days.slice().sort((a, b) => a - b) : null, pool: p }, shuffle(p).slice(0, n));
  };
  refresh();
}

// ---------- 객관식 보기 ----------
// 헷갈릴 만한 것부터 고른다: 뜻→영어는 같은 Day(같은 어원)의 단어, 그다음은 시험 범위 안에서 품사가 같은 단어
function distractors(c, cfg) {
  const used = new Set([c.raw]), out = [];
  const take = list => { for (const x of shuffle(list)) { if (out.length >= 3) return; if (!used.has(x.raw)) { used.add(x.raw); out.push(x); } } };
  if (cfg.dir === 'ko2en') take(ALL.filter(x => x.day === c.day && x.tag === c.tag));
  take(cfg.pool.filter(x => x.sig === c.sig));
  take(cfg.pool.filter(x => x.tag === c.tag));
  take(ALL.filter(x => x.sig === c.sig));
  take(ALL.filter(x => x.tag === c.tag));
  take(ALL);
  return out;
}

// ---------- 시험 ----------
function runTest(cfg, cards) {
  setNav(null); window.scrollTo(0, 0);
  const token = ++runToken;
  const qs = cards.map(c => ({ c })), res = [];  // res[k] = k번째 문제를 맞혔는지
  let k = 0;
  const okN = () => res.filter(Boolean).length;
  const en2ko = cfg.dir === 'en2ko';

  function head() {
    return `<div class="top"><button class="back" id="x">✕ 그만</button>
      <span class="progress-txt"><span class="okc">○ ${okN()}</span> · <span class="noc">✕ ${res.length - okN()}</span> · <b>${k + 1} / ${qs.length}</b></span></div>
      <div class="bar"><i style="width:${100 * k / qs.length}%"></i></div>`;
  }
  function quit() {
    if (!res.length) return go('home');
    if (confirm(`여기서 끝낼까요?\n지금까지 푼 ${res.length}문제로 결과를 봅니다.`)) finish();
  }
  function advance() { k++; window.scrollTo(0, 0); if (k >= qs.length) finish(); else draw(); }
  function answer(ok) { res[k] = ok; advance(); }
  function draw() {
    ({ oral: drawOral, mc: drawMc, spell: drawSpell })[cfg.mode]();
    $('x').onclick = quit; wireSpeak($app);
  }

  function drawOral() {
    const c = qs[k].c, sp = `<button class="speak" data-s="${esc(c.en)}" aria-label="발음 듣기">🔊</button>`;
    $app.innerHTML = head() + `<div class="card">
        ${cfg.hide ? '' : `<div class="qlabel">Day ${c.day}</div>`}
        ${en2ko ? `<div class="row"><div class="word grow">${esc(c.disp)}</div>${sp}</div>`
          : `<div class="meanings big">${meaningsHtml(c.mean)}</div>`}
        <div class="ansbox" id="ans" ${cfg.hide ? 'hidden' : ''}>
          <div class="anslabel">정답</div>
          ${en2ko ? `<div class="meanings">${meaningsHtml(c.mean)}</div>` : `<div class="row"><div class="word sm grow">${esc(c.disp)}</div>${sp}</div>`}
          <div class="ex">${markWord(c.ex, c.raw)}<div class="ko">${esc(c.exKo)}</div></div>
        </div>
        ${cfg.hide ? `<button class="btn ghost" id="rev" style="margin-top:16px">정답 보기</button>` : ''}
      </div>
      <div class="dockpad"></div>
      <div class="dock"><div class="dockin">
        <button class="link block" id="undo" ${k ? '' : 'style="visibility:hidden"'}>↩ 앞 문제 다시 채점</button>
        <div class="answer-row"><button class="btn bad" id="no">✕ 틀림</button><button class="btn good" id="ok">○ 맞음</button></div>
      </div></div>`;                             // 채점 버튼은 늘 같은 자리에 두어, 보지 않고도 누를 수 있게 한다
    $('no').onclick = () => answer(false);
    $('ok').onclick = () => answer(true);
    const rev = $('rev'); if (rev) rev.onclick = () => { $('ans').hidden = false; rev.remove(); };
    $('undo').onclick = () => { if (!k) return; k--; res.length = k; draw(); };
  }

  function drawMc() {
    const q = qs[k], c = q.c;
    if (!q.choices) q.choices = shuffle([c, ...distractors(c, cfg)]);
    $app.innerHTML = head() + `<div class="card">${en2ko
        ? `<div class="row" style="justify-content:center;gap:12px;padding:18px 0"><div class="word">${esc(c.disp)}</div><button class="speak" data-s="${esc(c.en)}" aria-label="발음 듣기">🔊</button></div>`
        : `<div class="qlabel">이 뜻을 가진 영어 단어는?</div><div class="meanings big">${meaningsHtml(c.mean)}</div>`}</div>
      <div class="choices">${q.choices.map((x, i) => `<button class="choice" data-i="${i}">${en2ko ? meaningsHtml(x.mean) : `<span class="cen">${esc(x.disp)}</span>`}</button>`).join('')}</div>
      <div id="act"><button class="btn ghost" id="skip">모르겠어요</button></div>`;
    let picked = false, moved = false;
    const pick = i => {
      if (picked) return; picked = true;
      const ok = i >= 0 && q.choices[i] === c;
      res[k] = ok;                              // 고른 순간 채점해 둔다 (바로 그만둬도 결과에 들어가게)
      $app.querySelectorAll('.choice').forEach((b, j) => { b.disabled = true; if (q.choices[j] === c) b.classList.add('right'); else if (j === i) b.classList.add('wrong'); });
      const next = () => { if (moved || token !== runToken) return; moved = true; advance(); };
      $('act').innerHTML = `<button class="btn" id="nx">다음</button>`;
      $('nx').onclick = next;
      if (ok) setTimeout(next, 700);            // 맞히면 잠깐 보여 주고 넘어간다. 틀리면 정답을 볼 수 있게 멈춘다
    };
    $app.querySelectorAll('.choice').forEach(b => b.onclick = () => pick(+b.dataset.i));
    $('skip').onclick = () => pick(-1);
  }

  function drawSpell() {
    const c = qs[k].c, blanked = blankWord(c.ex, c.raw);
    $app.innerHTML = head() + `<div class="card">
        <div class="qlabel">뜻을 보고 영어로 쓰세요 · 첫 글자 <b>${esc(c.en[0])}</b> · ${c.en.length}글자</div>
        <div class="meanings big">${meaningsHtml(c.mean)}</div>
        ${blanked ? `<div class="ex">${blanked}<div class="ko">${esc(c.exKo)}</div></div>` : ''}
        <input class="spell" id="inp" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" placeholder="영어 단어" aria-label="영어 단어">
        <div id="res"></div>
      </div>
      <div id="act"><button class="btn" id="chk">확인</button>
      <button class="btn ghost" id="skip" style="margin-top:10px">모르겠어요</button></div>`;
    const inp = $('inp'); inp.focus();
    const check = giveUp => {
      const ans = inp.value.trim().toLowerCase().replace(/\s+/g, ' ');
      const ok = !giveUp && c.alts.includes(ans);
      inp.disabled = true; res[k] = ok;
      $('res').innerHTML = ok ? `<div class="result ok">정답! ${esc(c.disp)}</div>`
        : `<div class="result no">정답: ${esc(c.disp)}</div>${ans && !giveUp ? `<div class="small">쓴 답: ${esc(ans)}</div>` : ''}`;
      $('act').innerHTML = `<button class="btn" id="nx">다음</button>`;
      $('nx').onclick = advance;
      $('nx').focus();
    };
    $('chk').onclick = () => { if (inp.value.trim()) check(false); else inp.focus(); };
    $('skip').onclick = () => check(true);
    inp.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing && inp.value.trim()) { e.preventDefault(); check(false); } };
  }

  function finish() {
    runToken++;
    const n = res.length, wrong = [];
    for (let i = 0; i < n; i++) {
      const cid = qs[i].c.cid, r = S.w[cid] || (S.w[cid] = { ok: 0, no: 0, last: 1 });
      if (res[i]) { r.ok++; r.last = 1; } else { r.no++; r.last = 0; wrong.push(cid); }
    }
    const T = { t: Date.now(), mode: cfg.mode, dir: cfg.dir, src: cfg.src, days: cfg.days, total: n, ok: okN(), wrong, of: qs.length };
    S.tests.unshift(T); if (S.tests.length > KEEP_TESTS) S.tests.length = KEEP_TESTS;
    save(); showResult(T, cfg);
  }
  draw();
}

function showResult(T, cfg) {
  setNav(null); window.scrollTo(0, 0);
  const bad = T.total - T.ok;
  $app.innerHTML = `<div class="center" style="padding-top:20px">
      <div class="sub">${esc(rangeLabel(T))} · ${esc(modeLabel(T))}</div>
      <div class="score">${Math.round(100 * T.ok / T.total)}<small>점</small></div>
      <div class="scoreline">${T.total}문제 중 <b class="okc">${T.ok}개 맞음</b>${bad ? ` · <b class="noc">${bad}개 틀림</b>` : ''}</div>
      ${T.of > T.total ? `<div class="small">${T.of}문제 중 ${T.total}문제까지 풀고 끝냈어요</div>` : ''}
    </div>
    ${bad ? `<h2>틀린 단어</h2><div class="card wl">${T.wrong.map(k => wordRow(k)).join('')}</div>
        <button class="btn" id="retry">틀린 ${bad}개만 다시 시험</button>`
      : `<div class="card center" style="margin-top:20px;font-weight:700">하나도 안 틀렸어요 🎉</div>`}
    <button class="btn ghost" id="new" style="margin-top:10px">새 시험 만들기</button>`;
  wireSpeak($app);
  const retry = $('retry');
  if (retry) retry.onclick = () => runTest(Object.assign({}, cfg, { src: 'retry', days: null }), shuffle(T.wrong.map(k => BY[k])));
  $('new').onclick = () => go('home');
}

// ---------- 기록 ----------
function hist() {
  setNav('hist');
  const T = S.tests, wrong = wrongCids(), recent = T.slice(0, 5);
  const avg = recent.length ? Math.round(recent.reduce((s, x) => s + 100 * x.ok / x.total, 0) / recent.length) : null;
  const SHOW = 30;
  $app.innerHTML = `<h1>기록</h1>
    <div class="stats">
      <div class="stat"><b>${T.length}</b><span>본 시험</span></div>
      <div class="stat"><b>${avg === null ? '–' : avg + '점'}</b><span>최근 5회 평균</span></div>
      <div class="stat"><b>${wrong.length}</b><span>아직 틀린 단어</span></div>
    </div>
    <h2>아직 틀린 단어</h2>
    ${wrong.length ? `<div class="card wl">${wrong.slice(0, SHOW).map(k => wordRow(k, S.w[k].no > 1 ? `<span class="tag r">${S.w[k].no}번 틀림</span>` : '')).join('')}
        ${wrong.length > SHOW ? `<div class="small" style="padding-top:10px">외 ${wrong.length - SHOW}개</div>` : ''}</div>
        <button class="btn" id="drill">틀린 단어로 시험 만들기</button>`
      : `<div class="card small">${T.length ? '틀린 채로 남아 있는 단어가 없어요.' : '아직 본 시험이 없어요. 시험을 보면 틀린 단어가 여기에 모여요.'}</div>`}
    <h2>지난 시험</h2>
    ${T.length ? `<div class="card tlist">${T.map(x => {
        const body = `<div class="row"><div class="grow"><b>${whenLabel(x.t)}</b><div class="small">${esc(rangeLabel(x))} · ${esc(modeLabel(x))}</div></div>
          <div class="tscore">${x.ok} / ${x.total}<small>${Math.round(100 * x.ok / x.total)}점${x.wrong.length ? ' ▾' : ''}</small></div></div>`;
        const names = x.wrong.filter(k => BY[k]).map(k => `<b>${esc(BY[k].disp)}</b>`).join(', ');
        return names ? `<details><summary>${body}</summary><div class="twrong">틀린 단어: ${names}</div></details>` : `<div>${body}</div>`;
      }).join('')}</div>
      <button class="link block" id="reset">기록 모두 지우기</button>` : `<div class="card small">시험을 끝낼 때마다 점수와 틀린 단어가 여기에 쌓여요.</div>`}
    <div class="small center" style="margin-top:20px">기록은 이 폰 안에만 저장돼요 · 단어 자료: 능률VOCA 어원편 고등(2025 개정) 표제어 · 가족 학습용</div>`;
  wireSpeak($app);
  const drill = $('drill'); if (drill) drill.onclick = () => { S.setup.src = 'wrong'; save(); go('home'); };
  const reset = $('reset'); if (reset) reset.onclick = () => {
    if (!confirm(`시험 기록 ${T.length}개와 틀린 단어 목록을 모두 지울까요?\n지운 기록은 되돌릴 수 없어요.`)) return;
    S.w = {}; S.tests = []; S.setup.src = 'days'; save(); hist();
  };
}

// ---------- 시작 ----------
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
go('home');

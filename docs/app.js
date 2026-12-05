import { schedule, DAY } from './sm2.js';

const KEY = 'recall.cards.v1';
const TRACKS = [['swe', 'Software engineering'], ['security', 'Security'], ['devops', 'DevOps']];
const app = document.getElementById('app');
const statusEl = document.getElementById('status');

let concepts = [];
let state = {};
let session = null;
let memoryOnly = null; // fallback when localStorage is unavailable

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ---- storage -------------------------------------------------------------
function loadState() {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return validState(parsed) ? parsed : {};
  } catch { return memoryOnly || {}; }
}
function saveState() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); memoryOnly = null; }
  catch { memoryOnly = state; say('Storage is unavailable. Progress will be lost when you close this tab. Use Export to keep it.'); }
}
function validState(o) {
  const num = (v, min) => typeof v === 'number' && Number.isFinite(v) && v >= min;
  return !!o && typeof o === 'object' && !Array.isArray(o) && Object.entries(o).every(([k, s]) =>
    /^[^/]+\/[^/]+$/.test(k) && s && typeof s === 'object' &&
    Number.isInteger(s.reps) && s.reps >= 0 && num(s.interval, 0) && num(s.ease, 1.3) && Number.isInteger(s.lapses) && s.lapses >= 0 && num(s.due, 0));
}
function say(msg) { statusEl.textContent = msg; }

// ---- helpers -------------------------------------------------------------
const keyOf = (c, card) => `${c.id}/${card.id}`;
const byId = (id) => concepts.find((c) => c.id === id);
function dueItems(now = Date.now()) {
  return concepts.flatMap((c) => c.cards.map((card) => ({ c, card })))
    .filter(({ c, card }) => state[keyOf(c, card)] && state[keyOf(c, card)].due <= now);
}
function nextDue(list = Object.values(state)) {
  const t = list.map((s) => s.due).filter((d) => d > Date.now());
  return t.length ? Math.min(...t) : null;
}
function dateLabel(ms) {
  const today = new Date().setHours(0, 0, 0, 0);
  const days = Math.round((new Date(ms).setHours(0, 0, 0, 0) - today) / DAY);
  if (days <= 0) return 'today';
  if (days === 1) return 'tomorrow';
  return new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}
function conceptState(c) {
  const states = c.cards.map((card) => state[keyOf(c, card)]).filter(Boolean);
  if (!states.length) return { text: 'New', due: false };
  const min = Math.min(...states.map((s) => s.due));
  if (min <= Date.now()) return { text: 'Due now', due: true };
  return { text: `Next ${dateLabel(min)}`, due: false };
}
function hint(s, grade) {
  const d = Math.round((schedule(s, grade, 0).due) / DAY);
  return d >= 60 ? `${Math.round(d / 30)} mo` : `${d} d`;
}
function title(text) { document.title = text ? `${text} - Recall` : 'Recall'; }

// ---- views ---------------------------------------------------------------
function home() {
  title('');
  const due = dueItems().length;
  const nd = nextDue();
  app.className = 'wrap';
  app.innerHTML = `
    <section class="hero">
      <button type="button" class="btn primary big" id="review" ${due ? '' : 'disabled'}>${due ? `Review ${due} due` : 'Nothing due'}</button>
      ${due || !nd ? '' : `<p class="muted">Next review ${esc(dateLabel(nd))}.</p>`}
    </section>
    ${TRACKS.map(([id, name]) => {
      const list = concepts.filter((c) => c.track === id);
      return `<section class="track"><h2>${esc(name)}</h2>${list.length ? `<ul class="list">${list.map((c) => {
        const st = conceptState(c);
        return `<li><a class="item" href="#/learn/${esc(c.id)}"><span class="name">${esc(c.title)}</span><span class="state${st.due ? ' due' : ''}">${esc(st.text)}</span></a></li>`;
      }).join('')}</ul>` : '<p class="muted">No concepts yet.</p>'}</section>`;
    }).join('')}`;
  const b = document.getElementById('review');
  b.addEventListener('click', () => { location.hash = '#/review'; });
}

function learn(id) {
  const c = byId(id);
  if (!c) return notFound();
  title(c.title);
  app.className = 'wrap wide';
  document.body.classList.add('wide');
  const src = (c.sources || []).length
    ? `<section class="sources"><h2>Sources</h2><ul>${c.sources.map((u) => `<li><a href="${esc(u)}" target="_blank" rel="noopener">${esc(u)}</a></li>`).join('')}</ul></section>` : '';
  app.innerHTML = `
    <div class="head">
      <a class="back muted" href="#/">Back to all concepts</a>
      <h1 id="h">${esc(c.title)}</h1>
      <p>${esc(c.why)}</p>
      <p class="muted">${c.steps} steps, ${c.cards.length} cards</p>
    </div>
    <iframe class="lesson-frame" title="Lesson: ${esc(c.title)}" src="lessons/${encodeURIComponent(c.id)}.html"></iframe>
    <p class="muted"><a href="lessons/${encodeURIComponent(c.id)}.html">Open the lesson as a full page</a></p>
    ${src}
    <div class="actions"><button type="button" class="btn primary" id="quiz">Quiz me</button></div>`;
  document.getElementById('quiz').addEventListener('click', () => { location.hash = `#/review/${encodeURIComponent(c.id)}`; });
}

function notFound() {
  title('Not found');
  app.className = 'wrap';
  app.innerHTML = '<div class="head"><h1 id="h">Not found</h1><p>This concept does not exist.</p><a href="#/">Back to all concepts</a></div>';
}

function startSession(conceptId) {
  const c = conceptId ? byId(conceptId) : null;
  const items = conceptId
    ? (c ? c.cards.map((card) => ({ c, card })) : [])
    : dueItems();
  return { route: location.hash, queue: items, total: items.length, seen: new Set(), shown: false };
}

function review() {
  const sid = decodeURIComponent((location.hash.split('/')[2] || ''));
  if (sid && !byId(sid)) return notFound();
  if (!session || session.route !== location.hash) session = startSession(sid);
  title('Review');
  app.className = 'wrap';
  const item = session.queue[0];
  if (!item) return finished();
  session.shown = false;
  const { c, card } = item;
  const pct = Math.round((session.seen.size / session.total) * 100);
  app.innerHTML = `
    <div class="progress" role="progressbar" aria-label="Session progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span style="width:${pct}%"></span></div>
    <section class="card">
      <p class="muted">Card ${Math.min(session.seen.size + 1, session.total)} of ${session.total}. ${esc(c.title)}</p>
      <h1 class="q" id="h" tabindex="-1">${esc(card.q)}</h1>
      <div>
        <label class="say" for="say">Say it in your own words</label>
        <textarea id="say" rows="4"></textarea>
      </div>
      <div><button type="button" class="btn primary" id="reveal">Reveal<kbd>Space</kbd></button></div>
      <div class="reveal-area" id="after" hidden>
        <div class="answer" id="answer" tabindex="-1"><h2>Answer</h2><p>${esc(card.a)}</p></div>
        <div class="grades" role="group" aria-label="How well did you recall it">
          ${[['Again', 1], ['Hard', 2], ['Good', 3], ['Easy', 4]].map(([n, g]) =>
            `<button type="button" class="grade" data-grade="${g}"><b>${n}</b><small>${hint(state[keyOf(c, card)], g)}</small></button>`).join('')}
        </div>
        <div class="after">
          <button type="button" class="link" id="replay" aria-expanded="false" aria-controls="replaybox">Replay this step</button>
          <div id="replaybox" hidden></div>
        </div>
      </div>
    </section>`;
  document.getElementById('reveal').addEventListener('click', reveal);
  document.querySelectorAll('.grade').forEach((b) => b.addEventListener('click', () => grade(Number(b.dataset.grade))));
  document.getElementById('replay').addEventListener('click', toggleReplay);
  document.getElementById('h').focus({ preventScroll: true });
}

function reveal() {
  if (!session || session.shown || !session.queue[0]) return;
  session.shown = true;
  document.getElementById('reveal').parentElement.hidden = true;
  document.getElementById('after').hidden = false;
  document.getElementById('answer').focus();
}

function toggleReplay() {
  const box = document.getElementById('replaybox');
  const btn = document.getElementById('replay');
  const open = box.hidden;
  if (open && !box.firstChild) {
    const { c, card } = session.queue[0];
    // The engine counts steps from 1, so card.step is passed as is.
    box.innerHTML = `<iframe class="replay-frame" title="Replay: step ${card.step} of ${esc(c.title)}" src="lessons/${encodeURIComponent(c.id)}.html?step=${card.step}&autoplay=0"></iframe>`;
  }
  box.hidden = !open;
  box.style.alignSelf = 'stretch';
  btn.textContent = open ? 'Hide replay' : 'Replay this step';
  btn.setAttribute('aria-expanded', String(open));
}

function grade(g) {
  if (!session || !session.shown) return;
  const item = session.queue.shift();
  const k = keyOf(item.c, item.card);
  state[k] = schedule(state[k], g, Date.now());
  saveState();
  if (g === 1) session.queue.splice(Math.min(3, session.queue.length), 0, item);
  else session.seen.add(k);
  if (g === 1) session.seen.delete(k);
  review();
}

function finished() {
  const n = session.seen.size;
  const nd = nextDue();
  app.innerHTML = `
    <section class="done">
      <h1 id="h" tabindex="-1">${n ? 'Session complete' : 'Nothing due'}</h1>
      ${n ? `<p>You reviewed ${n} ${n === 1 ? 'card' : 'cards'}.</p>` : ''}
      <p>${nd ? `Next review ${esc(dateLabel(nd))}.` : 'No cards are scheduled yet.'}</p>
      <div><button type="button" class="btn primary" id="home">Back to all concepts</button></div>
    </section>`;
  document.getElementById('home').addEventListener('click', () => { location.hash = '#/'; });
  document.getElementById('h').focus({ preventScroll: true });
}

// ---- routing -------------------------------------------------------------
function route() {
  document.body.classList.remove('wide');
  const parts = location.hash.replace(/^#\/?/, '').split('/');
  if (parts[0] !== 'review') session = null;
  if (parts[0] === 'learn' && parts[1]) learn(decodeURIComponent(parts[1]));
  else if (parts[0] === 'review') review();
  else home();
  if (parts[0] !== 'review') window.scrollTo(0, 0);
}

// ---- keyboard ------------------------------------------------------------
document.addEventListener('keydown', (e) => {
  if (!session || e.metaKey || e.altKey) return;
  const t = e.target;
  const typing = t instanceof HTMLTextAreaElement || t instanceof HTMLInputElement;
  if (typing) {
    if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); reveal(); }
    return;
  }
  if (e.ctrlKey) return;
  if (e.key === ' ' && !(t instanceof HTMLButtonElement) && !session.shown) { e.preventDefault(); reveal(); }
  else if (session.shown && '1234'.includes(e.key) && e.key.length === 1) { e.preventDefault(); grade(Number(e.key)); }
});

// ---- export and import ---------------------------------------------------
document.getElementById('export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `recall-progress-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  say(`Exported ${Object.keys(state).length} cards.`);
});
const file = document.getElementById('importfile');
document.getElementById('import').addEventListener('click', () => file.click());
file.addEventListener('change', async () => {
  const f = file.files[0];
  file.value = '';
  if (!f) return;
  try {
    const parsed = JSON.parse(await f.text());
    if (!validState(parsed)) throw new Error('shape');
    state = parsed;
    saveState();
    say(`Imported ${Object.keys(state).length} cards.`);
    route();
  } catch { say('Import failed. The file is not a Recall progress export. Nothing changed.'); }
});

// ---- start ---------------------------------------------------------------
window.addEventListener('hashchange', route);
(async () => {
  try {
    const res = await fetch('concepts.json');
    if (!res.ok) throw new Error(res.status);
    concepts = await res.json();
  } catch {
    app.innerHTML = '<h1>Could not load concepts</h1><p>Serve the docs folder over HTTP and reload.</p>';
    return;
  }
  state = loadState();
  route();
})();

/* ===== GALACTIC GO LIVE — LOBBY (GGL-MP 1.0) =====
   Pick a Guardian name (preset words only) and suit, pick a mode, then:
     QUICK JOIN      — public matchmaking (only when the age rules allow it)
     PRIVATE ROOM    — make a room and share its 6-character invite code
     JOIN WITH CODE  — enter a code from family or friends
     PRACTICE        — solo and offline; nothing is sent anywhere
   Test switches in the address bar: ?net=local (two tabs on one device, no
   backend) · ?room=ABC123 (pre-fills an invite code). Nothing is stored. */
import { startGame, VERSION, current } from './ggl-game.js';
import { randomName, nameOf, randomId, randomCode, cleanCode, showCode, readSignals, policy, SUITS } from './ggl-safety.js';
import { connect, listenForRooms } from './ggl-net.js';
import { CONFIG } from './ggl-config.js';

const $ = id => document.getElementById(id);
const qs = new URLSearchParams(location.search);
const NET = qs.get('net') === 'local' ? 'local' : 'supabase';
const reduced = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const state = { name: randomName(), suit: 0, mode: 'squad', kidsSafe: null, busy: false, id: randomId() };
{ const r = new Uint8Array(1); crypto.getRandomValues(r); state.suit = r[0] % SUITS.length; }

function sig() { return readSignals(); }
/* SPACE CAMP GATE (Trevor, Dec 10, 2026): Quick Join and Private Room stay
   closed until this device's Space Camp record shows graduation — the Space
   Tag is earned in training, never bought. Practice (Space Camp's warm-up)
   and Join-with-code are not gated here, and Space Camp itself is a plain
   page link above, always reachable. */
function campDone() {
  try { const r = JSON.parse(localStorage.getItem('galaSpaceCampV1') || 'null'); return !!(r && r.done); } catch (e) { return false; }
}
function pol() {
  const s = sig(), p0 = policy(s, false);
  if (state.kidsSafe === null) state.kidsSafe = p0.kidsLocked || p0.defaultKids;
  const p = policy(s, state.kidsSafe || p0.kidsLocked);
  p.campOk = campDone();
  return p;
}

/* the way back to Galactic Go: /galacticgo on the main site, / on the galacticgo subdomain */
function homeHref() { return /^galacticgo\./i.test(location.hostname) ? '/' : '/galacticgo'; }

function render() {
  const p = pol();
  $('gglName').textContent = nameOf(state.name);
  $('gglSuits').querySelectorAll('button').forEach((b, i) => { b.setAttribute('aria-pressed', i === state.suit ? 'true' : 'false'); });
  document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === state.mode ? 'true' : 'false'));
  $('gglQuick').hidden = !p.publicOk || !p.online;
  $('gglQuick').disabled = !p.campOk;
  $('gglCreate').disabled = !p.online || !p.campOk; $('gglJoin').disabled = !p.online; $('gglCode').disabled = !p.online;
  const ks = $('gglKids');
  const locked = sig() && policy(sig(), false).kidsLocked;
  ks.textContent = 'KIDS SAFE MODE: ' + ((state.kidsSafe || locked) ? 'ON' : 'OFF') + (locked ? ' (locked)' : '');
  ks.setAttribute('aria-pressed', (state.kidsSafe || locked) ? 'true' : 'false'); ks.disabled = !!locked;
  $('gglPolicy').textContent = p.online && !p.campOk ? 'Earn your Space Tag first — Space Camp takes a few minutes. The 🎓 ENTER SPACE CAMP door is right above.' : (p.reason || 'Public rooms are open. Private rooms with an invite code are open too.');
  $('gglNetNote').textContent = NET === 'local' ? 'LOCAL TEST MODE: rooms work between tabs of this browser on this device only.' : '';
  $('gglHome').setAttribute('href', homeHref());
  $('gglVer').textContent = VERSION;
}
function note(t) { $('gglNote').textContent = t || ''; }

async function play(kind, code) {
  if (state.busy) return;
  /* TREVOR RULING, Dec 9, 2026: Squad rooms only (4 players, Supabase Free plan).
     Alliance stays off until the Pro upgrade; force Squad whatever the lobby state says. */
  if (state.mode === 'alliance') state.mode = 'squad';
  state.busy = true; note('');
  const p = pol();
  if ((kind === 'quick' || kind === 'create') && !p.campOk) { note('Earn your Space Tag first — Space Camp takes a few minutes.'); return; }
  let net = kind === 'practice' ? 'off' : NET, room;
  try {
    if (kind === 'quick') {
      if (!p.publicOk) { note('Public rooms are not open for this player.'); return; }
      note('Looking for a room…');
      const conn = await connect(net);
      const found = await listenForRooms(conn, state.mode, 3500); try { conn.close(); } catch (e) {}
      room = { code: found || randomId().slice(0, 10), priv: false };
    } else if (kind === 'create') room = { code: randomCode(), priv: true };
    else if (kind === 'join') { const c = cleanCode(code); if (!c) { note('Invite codes are 6 letters and numbers, like ABC-234.'); return; } room = { code: c, priv: true }; }
    else room = { code: 'PRACTICE', priv: true };
    if (!p.online && net !== 'off') { note('Online rooms are closed in child mode. Practice is open.'); return; }
    document.body.classList.add('ggl-playing');
    $('gglLobby').hidden = true; $('gglStage').hidden = false;
    await startGame($('gglStage'), {
      mode: state.mode, net, room, me: { id: state.id, name: state.name, suit: state.suit }, kidLocked: !p.publicOk,
      reducedMotion: reduced, sound: true, eventBudget: CONFIG.eventBudget,
      onEnd(why) {
        document.body.classList.remove('ggl-playing');
        $('gglStage').hidden = true; $('gglLobby').hidden = false; state.id = randomId();
        note(why === 'full' ? 'That room is full. Try another code, or make a new room.' : why === 'kids' ? 'That room is public, and Kids Safe Mode keeps you in private rooms.' :
             why === 'offline' ? 'The online rooms could not be reached. Practice is open.' : '');
        render(); try { $('gglCreate').focus(); } catch (e) {}
      }
    });
    try { document.querySelector('.ggl-canvas').focus(); } catch (e) {}
  } catch (e) {
    console.warn(e); note('Something went wrong starting the room. Please try again.');
    document.body.classList.remove('ggl-playing'); $('gglStage').hidden = true; $('gglLobby').hidden = false;
  } finally { state.busy = false; }
}

/* the grown-up check to turn Kids Safe Mode off (kept in memory for this visit only) */
function grownUpCheck() {
  const a = 3 + Math.floor(Math.random() * 7), b = 3 + Math.floor(Math.random() * 7), c = 1 + Math.floor(Math.random() * 9);
  const dlg = $('gglGate'); dlg.hidden = false;
  $('gglGateQ').textContent = 'Grown-ups: what is ' + a + ' × ' + b + ' + ' + c + '?';
  const inp = $('gglGateIn'); inp.value = ''; inp.focus();
  $('gglGateOk').onclick = () => { if (Number(inp.value) === a * b + c) { state.kidsSafe = false; dlg.hidden = true; render(); $('gglKids').focus(); } else { $('gglGateMsg').textContent = 'Not quite. Ask a grown-up.'; } };
  $('gglGateNo').onclick = () => { dlg.hidden = true; $('gglKids').focus(); };
}

function init() {
  const sw = $('gglSuits');
  SUITS.forEach((s, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'ggl-swatch'; b.style.setProperty('--c', '#' + ('00000' + s.hex.toString(16)).slice(-6)); b.setAttribute('aria-label', s.name + ' suit'); b.onclick = () => { state.suit = i; render(); }; sw.appendChild(b); });
  $('gglReroll').onclick = () => { state.name = randomName(); render(); };
  document.querySelectorAll('[data-mode]').forEach(b => { b.onclick = () => { state.mode = b.dataset.mode; render(); }; });
  $('gglQuick').onclick = () => play('quick');
  $('gglCreate').onclick = () => play('create');
  $('gglJoin').onclick = () => play('join', $('gglCode').value);
  $('gglCode').addEventListener('keydown', e => { if (e.key === 'Enter') play('join', $('gglCode').value); });
  $('gglCode').addEventListener('input', e => { const v = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6); e.target.value = v.length > 3 ? v.slice(0, 3) + '-' + v.slice(3) : v; });
  $('gglPractice').onclick = () => play('practice');
  $('gglKids').onclick = () => { if (state.kidsSafe) { const p = policy(sig(), false); if (p.kidsLocked) return; grownUpCheck(); } else { state.kidsSafe = true; render(); } };
  const pre = cleanCode(qs.get('room')); if (pre) $('gglCode').value = showCode(pre);
  render();
}
init();
window.GGL = { version: VERSION, play, game: () => current(), state: () => ({ name: nameOf(state.name), suit: state.suit, mode: state.mode, policy: pol(), net: NET }) };

/* ===== GALACTIC GO LIVE — THE SHARED BATTLE (GGL-MP 1.0) =====
   Pure game logic: no three.js, no DOM, no network, no storage. One client in
   each room (the host) runs it for real and sends snapshots; every other
   client keeps a mirror that only moves things forward between snapshots.
   If the host leaves, the next host rebuilds the battle from the last
   snapshot (fromSnapshot) and carries on, so the room never resets.

   SAWS rules are the GGXR 2.2 rules (Alien Invasion · SAWS Capture):
     PROTON BLASTER tags and stuns. Creatures need 1 tag, craft 2, the
     Command Ship 6 (+2 for each extra Guardian, up to 20).
     THE HOLD: the last tag closes a gold cage; the creature is pulled into
     the capturing Guardian's pod. Capture and hold, never destroy.
     AIR BLAST pushes creatures near you back toward their portal. No tag,
     no score, no harm. Recharges in 5 seconds.
     GUARDIAN SHIELD: a creature that reaches a shield breaks a piece of it
     and is sent back to a portal to come again.
   Team SAWS rank (this match only, nothing saved):
     2 QUICK COIL   — Proton Blaster recharges faster.
     3 HOLD CHAIN   — a capture also stuns creatures close to it.
     4 SHIELD MENDER— an Air Blast next to a shield repairs it a little. */

export const KIND_IDS = ['invader', 'squid', 'octo', 'saucer', 'rocket', 'satellite', 'command'];
export const KIND = {
  invader:   { hp: 1, size: 1.0, points: 100, name: 'Invader' },
  squid:     { hp: 1, size: 1.0, points: 100, name: 'Squid' },
  octo:      { hp: 1, size: 1.0, points: 100, name: 'Octo' },
  saucer:    { hp: 2, size: 1.2, points: 150, name: 'Saucer' },
  rocket:    { hp: 2, size: 1.0, points: 150, name: 'Rocket' },
  satellite: { hp: 2, size: 1.1, points: 150, name: 'Satellite' },
  command:   { hp: 6, size: 3.0, points: 600, name: 'Command Ship', boss: true }
};
export const UNIT = 1.5;            /* a creature is about 1.5 m across */
export const STATES = ['fly', 'stun', 'hold', 'pull', 'regroup'];
export const PHASES = ['lobby', 'brief', 'wave', 'between', 'won', 'lost'];
export const AIR_RECHARGE = 5, AIR_RANGE = 16, TAG_RANGE = 60;
export const COOLDOWN = [0, 0.24, 0.17, 0.17, 0.17]; /* Proton Blaster recharge by team rank */

const C = ['invader', 'squid', 'octo'], CR = ['invader', 'squid', 'octo', 'saucer', 'satellite'], ALL = ['invader', 'squid', 'octo', 'saucer', 'rocket', 'satellite'];
export const MODES = {
  squad: {
    id: 'squad', name: 'Squad Defense', cap: 4, shieldR: 7, ranks: [0, 6, 14, 22],
    beacons: [[0, 0]],
    portals: [[0, 12, -40], [-34, 10, -14], [34, 10, -14], [-22, 9, 30], [22, 9, 30]],
    waves: [
      { title: 'WAVE 1 · THE SCOUTS', kinds: C, n: 6, gap: 2.2, alive: 3, dur: 12, portals: 1 },
      { title: 'WAVE 2 · THE FLEET', kinds: CR, n: 9, gap: 1.8, alive: 4, dur: 11, portals: 3 },
      { title: 'WAVE 3 · THE COMMAND SHIP', kinds: ALL, n: 10, gap: 1.5, alive: 5, dur: 10, portals: 5, boss: true }
    ]
  },
  alliance: {
    id: 'alliance', name: 'Alliance Defense', cap: 8, shieldR: 6, ranks: [0, 10, 24, 40],
    beacons: [[0, -18], [-12, 12], [12, 12]],
    portals: [[0, 12, -46], [-38, 10, -24], [38, 10, -24], [-36, 10, 26], [36, 10, 26], [0, 12, 46]],
    waves: [
      { title: 'WAVE 1 · THE SCOUTS', kinds: C, n: 9, gap: 1.8, alive: 4, dur: 13, portals: 3 },
      { title: 'WAVE 2 · THE FLEET', kinds: CR, n: 12, gap: 1.5, alive: 5, dur: 12, portals: 5 },
      { title: 'WAVE 3 · THE SWARM', kinds: ALL, n: 14, gap: 1.3, alive: 6, dur: 11, portals: 6 },
      { title: 'WAVE 4 · THE COMMAND SHIP', kinds: ALL, n: 12, gap: 1.3, alive: 6, dur: 10, portals: 6, boss: true }
    ]
  }
};

/* deterministic random with a readable state, so a new host continues the same battle */
function makeRng(state) {
  const o = { s: state >>> 0 };
  o.next = function () { let a = (o.s = (o.s + 0x6D2B79F5) | 0); let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return o;
}
const r2 = v => Math.round(v * 100) / 100;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* where a creature is: the same formula on every client (render bob/spin is added on top, locally) */
export function alienPos(a, out) {
  const t = clamp(a.t, 0, 1), dx = a.tx - a.fx, dz = a.tz - a.fz, L = Math.hypot(dx, dz) || 1;
  const sx = -dz / L, sz = dx / L; /* side vector (horizontal) */
  const amp = UNIT * (KIND[a.k].boss ? 1.4 : 2.0) * (1 - t);
  const w = Math.sin(t * 9 + a.ph) * amp;
  out.x = a.fx + dx * t + sx * w;
  out.z = a.fz + dz * t + sz * w;
  out.y = a.fy + (a.ty - a.fy) * t + Math.sin(Math.PI * t) * (KIND[a.k].boss ? 2 : 3.5);
  return out;
}

export function createSim(modeId, seed) {
  const M = MODES[modeId] || MODES.squad;
  const S = {
    v: 1, mode: M.id, phase: 'lobby', phaseT: 0, wave: 0, queue: [], spawnT: 0, bossSpawned: false,
    beacons: M.beacons.map(() => 100), aliens: [], nextId: 1, captured: 0, total: 0, score: 0, charge: 0, rank: 1,
    pc: 1, calm: 0, stats: {}, rs: (seed >>> 0) || 20261209, endT: 0
  };
  let rng = makeRng(S.rs);
  const events = [];
  const ev = e => { events.push(e); if (events.length > 60) events.shift(); };
  const P = {};
  const tmp = { x: 0, y: 0, z: 0 };

  function stat(pid) { if (!pid) return null; return S.stats[pid] || (S.stats[pid] = [0, 0, 0]); } /* [tags, captures, air pushes] */
  function waveCfg(i) {
    const w = M.waves[i], k = Math.max(1, S.pc);
    return Object.assign({}, w, { n: Math.round(w.n * (1 + 0.3 * (k - 1))), alive: w.alive + Math.floor((k - 1) * 0.7) });
  }
  function bossHp() { return Math.min(20, KIND.command.hp + 2 * (Math.max(1, S.pc) - 1)); }
  function computeTotal() { let t = 0; for (let i = 0; i < M.waves.length; i++) { const w = waveCfg(i); t += w.n + (w.boss ? 1 : 0); } return t; }
  function aliveBeacons() { const out = []; S.beacons.forEach((s, i) => { if (s > 0) out.push(i); }); return out; }
  function route(a) {
    const w = M.waves[Math.min(S.wave, M.waves.length - 1)];
    const np = Math.min(w.portals, M.portals.length);
    const pi = KIND[a.k].boss ? 0 : Math.floor(rng.next() * np);
    const p = M.portals[pi];
    const alive = aliveBeacons(); if (!alive.length) return;
    /* creatures go for the nearest standing shield (alliance: a random one of the two nearest) */
    const order = alive.slice().sort((i, j) => Math.hypot(M.beacons[i][0] - p[0], M.beacons[i][1] - p[2]) - Math.hypot(M.beacons[j][0] - p[0], M.beacons[j][1] - p[2]));
    const bi = order.length > 1 && rng.next() < 0.35 ? order[1] : order[0];
    const b = M.beacons[bi];
    let fx = p[0] + (rng.next() - 0.5) * UNIT * 3, fy = p[1] + (rng.next() - 0.5) * UNIT * 1.6, fz = p[2] + (rng.next() - 0.5) * UNIT * 3;
    const dx = fx - b[0], dz = fz - b[1], L = Math.hypot(dx, dz) || 1;
    const R = M.shieldR * 0.92;
    const tx = b[0] + dx / L * R, tz = b[1] + dz / L * R, ty = 1.2 + rng.next() * 2.2;
    const e = KIND[a.k].boss ? 5 : 3; /* emerge in front of the portal */
    const ex = tx - fx, ey = ty - fy, ez = tz - fz, EL = Math.hypot(ex, ey, ez) || 1;
    fx += ex / EL * e; fy += ey / EL * e; fz += ez / EL * e;
    Object.assign(a, { fx: r2(fx), fy: r2(fy), fz: r2(fz), tx: r2(tx), ty: r2(ty), tz: r2(tz), t: 0, bi, pi });
  }
  function spawn(k) {
    const w = waveCfg(S.wave), K = KIND[k];
    const a = { id: S.nextId++, k, hp: K.boss ? bossHp() : K.hp, mhp: K.boss ? bossHp() : K.hp, st: 'fly', t: 0,
                dur: r2((K.boss ? 30 : w.dur) * (S.calm ? 1.4 : 1) * (0.85 + rng.next() * 0.3)), sm: 1, ph: r2(rng.next() * 6.28), tm: 0, by: '',
                fx: 0, fy: 0, fz: 0, tx: 0, ty: 0, tz: 0, bi: 0, pi: 0 };
    route(a); S.aliens.push(a); ev({ k: 'spawn', a: a.id });
    return a;
  }
  function startWave(i) {
    S.wave = i; S.phase = 'wave'; S.phaseT = 0;
    const w = waveCfg(i); S.queue = [];
    for (let n = 0; n < w.n; n++) S.queue.push(w.kinds[Math.floor(rng.next() * w.kinds.length)]);
    if (i === 0) S.queue[0] = 'invader';
    S.spawnT = 0.8; S.bossSpawned = false; ev({ k: 'wave', w: i });
  }
  function end(won) {
    S.phase = won ? 'won' : 'lost'; S.phaseT = 0; S.aliens = []; S.queue = [];
    ev({ k: won ? 'win' : 'lose' });
  }
  function addCharge() {
    S.charge++;
    let r = 1; for (let i = 0; i < M.ranks.length; i++) if (S.charge >= M.ranks[i]) r = i + 1;
    r = Math.min(4, r);
    if (r > S.rank) { S.rank = r; ev({ k: 'rank', r }); }
  }
  function breach(a) {
    const dmg = KIND[a.k].boss ? 35 : 12;
    S.beacons[a.bi] = Math.max(0, S.beacons[a.bi] - dmg);
    ev({ k: 'breach', b: a.bi, a: a.id });
    if (S.beacons[a.bi] <= 0) {
      ev({ k: 'fall', b: a.bi });
      if (!aliveBeacons().length) { end(false); return; }
      S.aliens.forEach(o => { if (o !== a && o.bi === a.bi && (o.st === 'fly' || o.st === 'stun')) { const t = o.t; route(o); o.t = Math.min(t, 0.2); } });
    }
    a.st = 'regroup'; a.tm = 0.8;
  }

  /* host: the real thing. players: { pid: {x, z} } (for nothing but stats/sanity today) */
  function update(dt) {
    dt = Math.min(Math.max(dt, 0), 0.1);
    if (S.phase === 'lobby') return;
    S.phaseT += dt;
    if (S.phase === 'brief' && S.phaseT > 4) startWave(0);
    else if (S.phase === 'between' && S.phaseT > 4) startWave(S.wave + 1);
    else if ((S.phase === 'won' || S.phase === 'lost')) return;
    if (S.phase === 'wave') {
      const w = waveCfg(S.wave);
      S.spawnT -= dt;
      const flying = S.aliens.filter(a => a.st !== 'pull').length;
      if (S.queue.length && S.spawnT <= 0 && flying < w.alive) { spawn(S.queue.shift()); S.spawnT = w.gap * (S.calm ? 1.4 : 1); }
      if (!S.queue.length && w.boss && !S.bossSpawned && S.aliens.length <= 2) { S.bossSpawned = true; spawn('command'); ev({ k: 'boss' }); }
      if (!S.queue.length && !S.aliens.length && (!w.boss || S.bossSpawned)) {
        if (S.wave + 1 < M.waves.length) { S.phase = 'between'; S.phaseT = 0; S.beacons = S.beacons.map(s => s > 0 ? Math.min(100, s + 15) : 0); ev({ k: 'clear', w: S.wave }); }
        else { end(true); return; }
      }
    }
    for (let i = S.aliens.length - 1; i >= 0; i--) {
      const a = S.aliens[i]; if (!a) continue;
      if (a.st === 'fly') { a.t += dt / a.dur * a.sm; if (a.t >= 1) { breach(a); if (S.phase === 'lost') return; } }
      else if (a.st === 'stun') { a.tm -= dt; if (a.tm <= 0) { a.st = 'fly'; a.tm = 0; } }
      else if (a.st === 'hold') { a.tm -= dt; if (a.tm <= 0) { a.st = 'pull'; a.tm = 0.5; } }
      else if (a.st === 'pull') {
        a.tm -= dt;
        if (a.tm <= 0) {
          S.aliens.splice(i, 1); S.captured++; S.score += KIND[a.k].points; const s = stat(a.by); if (s) s[1]++;
          addCharge(); ev({ k: 'cap', a: a.id, by: a.by, kind: a.k });
        }
      } else if (a.st === 'regroup') { a.tm -= dt; if (a.tm <= 0) { route(a); a.st = 'fly'; a.sm = 1; } }
    }
  }
  /* client mirror: only moves time forward; the host decides every outcome */
  function advance(dt) {
    dt = Math.min(Math.max(dt, 0), 0.25);
    S.phaseT += dt;
    S.aliens.forEach(a => {
      if (a.st === 'fly') a.t = Math.min(1, a.t + dt / a.dur * a.sm);
      else a.tm = Math.max(0, a.tm - dt);
    });
  }
  function tag(aid, pid) {
    if (S.phase !== 'wave') return null;
    const a = S.aliens.find(x => x.id === aid);
    if (!a || (a.st !== 'fly' && a.st !== 'stun')) return null;
    const s = stat(pid); if (s) s[0]++;
    a.hp--;
    if (a.hp > 0) { a.st = 'stun'; a.tm = 0.9; a.sm = 0.75; ev({ k: 'tag', a: a.id, by: pid }); return { held: false, hp: a.hp }; }
    a.st = 'hold'; a.tm = 0.7; a.by = pid || ''; ev({ k: 'held', a: a.id, by: pid, kind: a.k });
    if (S.rank >= 3) { /* HOLD CHAIN */
      alienPos(a, tmp); const hx = tmp.x, hy = tmp.y, hz = tmp.z;
      S.aliens.forEach(o => { if (o === a || o.st !== 'fly') return; alienPos(o, tmp); if (Math.hypot(tmp.x - hx, tmp.y - hy, tmp.z - hz) < 6) { o.st = 'stun'; o.tm = 0.9; o.sm = 0.75; } });
    }
    return { held: true };
  }
  function air(pid, x, z) {
    if (S.phase !== 'wave' && S.phase !== 'between' && S.phase !== 'brief') return 0;
    let n = 0;
    S.aliens.forEach(a => {
      if (a.st !== 'fly' && a.st !== 'stun') return; alienPos(a, tmp);
      if (Math.hypot(tmp.x - x, tmp.z - z) < AIR_RANGE && a.t > 0.04) { a.t = Math.max(0, a.t - 0.35); n++; }
    });
    let mended = -1;
    if (S.rank >= 4) M.beacons.forEach((b, i) => { if (S.beacons[i] > 0 && S.beacons[i] < 100 && Math.hypot(b[0] - x, b[1] - z) < M.shieldR + 7) { S.beacons[i] = Math.min(100, S.beacons[i] + 6); mended = i; } });
    const s = stat(pid); if (s) s[2] += n;
    ev({ k: 'air', by: pid, n, m: mended });
    return n;
  }
  function start(playerCount, calm) {
    S.pc = clamp(playerCount | 0, 1, M.cap); S.calm = calm ? 1 : 0;
    Object.assign(S, { phase: 'brief', phaseT: 0, wave: 0, queue: [], spawnT: 0, bossSpawned: false, beacons: M.beacons.map(() => 100),
                       aliens: [], captured: 0, score: 0, charge: 0, rank: 1, stats: {} });
    S.total = computeTotal(); ev({ k: 'brief' });
  }
  function toLobby() { Object.assign(S, { phase: 'lobby', phaseT: 0, aliens: [], queue: [] }); ev({ k: 'lobby' }); }
  function snapshot() {
    S.rs = rng.s >>> 0;
    return {
      v: 1, m: S.mode, ph: PHASES.indexOf(S.phase), pt: r2(S.phaseT), w: S.wave, q: S.queue.map(k => KIND_IDS.indexOf(k)), sp: r2(S.spawnT), bs: S.bossSpawned ? 1 : 0,
      b: S.beacons.map(r2), ni: S.nextId, c: S.captured, tt: S.total, sc: S.score, ch: S.charge, rk: S.rank, pc: S.pc, cm: S.calm, rs: S.rs,
      st: Object.keys(S.stats).slice(0, 16).reduce((o, k) => { o[k] = S.stats[k].slice(); return o; }, {}),
      a: S.aliens.slice(0, 40).map(a => [a.id, KIND_IDS.indexOf(a.k), a.hp, a.mhp, STATES.indexOf(a.st), a.fx, a.fy, a.fz, a.tx, a.ty, a.tz, Math.round(a.t * 1000) / 1000, a.dur, r2(a.sm), a.ph, r2(a.tm), a.bi, a.pi, a.by || ''])
    };
  }
  function load(w) {
    const n = sanitizeSnapshot(w, M); if (!n) return false;
    Object.assign(S, n); rng = makeRng(S.rs); return true;
  }
  function drainEvents() { return events.splice(0, events.length); }
  return { S, M, update, advance, tag, air, start, toLobby, snapshot, load, drainEvents, cooldown: () => COOLDOWN[S.rank] || COOLDOWN[1] };
}

const ID_RE = /^[a-z0-9]{6,12}$/;
const num = (v, a, b, d) => { v = Number(v); return Number.isFinite(v) ? clamp(v, a, b) : d; };
/* every snapshot from the network is rebuilt field by field: numbers are clamped, only known kinds,
   states and ids survive, nothing else is copied */
export function sanitizeSnapshot(w, M) {
  if (!w || typeof w !== 'object' || w.v !== 1) return null;
  const ph = PHASES[num(w.ph, 0, PHASES.length - 1, 0) | 0];
  const out = {
    v: 1, mode: M.id, phase: ph, phaseT: num(w.pt, 0, 1e4, 0), wave: num(w.w, 0, M.waves.length - 1, 0) | 0,
    queue: Array.isArray(w.q) ? w.q.slice(0, 80).map(i => KIND_IDS[num(i, 0, 5, 0) | 0]) : [],
    spawnT: num(w.sp, -10, 60, 0), bossSpawned: !!w.bs,
    beacons: M.beacons.map((_, i) => num(Array.isArray(w.b) ? w.b[i] : 100, 0, 100, 100)),
    nextId: num(w.ni, 1, 1e7, 1) | 0, captured: num(w.c, 0, 1e5, 0) | 0, total: num(w.tt, 0, 1e5, 0) | 0, score: num(w.sc, 0, 1e8, 0) | 0,
    charge: num(w.ch, 0, 1e5, 0) | 0, rank: num(w.rk, 1, 4, 1) | 0, pc: num(w.pc, 1, M.cap, 1) | 0, calm: w.cm ? 1 : 0, rs: num(w.rs, 0, 4294967295, 1) >>> 0,
    stats: {}, aliens: []
  };
  if (w.st && typeof w.st === 'object') Object.keys(w.st).slice(0, 16).forEach(k => { if (ID_RE.test(k) && Array.isArray(w.st[k])) out.stats[k] = [0, 1, 2].map(i => num(w.st[k][i], 0, 1e5, 0) | 0); });
  if (Array.isArray(w.a)) w.a.slice(0, 40).forEach(r => {
    if (!Array.isArray(r) || r.length < 19) return;
    const k = KIND_IDS[num(r[1], 0, 6, -1) | 0]; if (!k) return;
    const P = 200;
    out.aliens.push({ id: num(r[0], 1, 1e7, 1) | 0, k, hp: num(r[2], 0, 40, 1) | 0, mhp: num(r[3], 1, 40, 1) | 0, st: STATES[num(r[4], 0, 4, 0) | 0],
      fx: num(r[5], -P, P, 0), fy: num(r[6], -20, 80, 5), fz: num(r[7], -P, P, 0), tx: num(r[8], -P, P, 0), ty: num(r[9], -20, 80, 2), tz: num(r[10], -P, P, 0),
      t: num(r[11], 0, 1, 0), dur: num(r[12], 1, 120, 10), sm: num(r[13], 0.1, 2, 1), ph: num(r[14], 0, 7, 0), tm: num(r[15], 0, 5, 0),
      bi: num(r[16], 0, M.beacons.length - 1, 0) | 0, pi: num(r[17], 0, M.portals.length - 1, 0) | 0, by: ID_RE.test(String(r[18])) ? String(r[18]) : '' });
  });
  return out;
}

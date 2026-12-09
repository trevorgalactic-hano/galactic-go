/* ===== GALACTIC GO LIVE — THE GAME CLIENT (GGL-MP 1.0) =====
   Online co-op: Guardians team up on the home field to hold back the alien
   invasion with SAWS. Capture, never destroy. Players never fight players.

   HOW A ROOM WORKS
   · Everyone in the room is on one Realtime channel (or one BroadcastChannel
     in local test mode). Presence says who is here; each player sends a small
     packet a few times a second: position, facing, and SAWS requests.
   · ONE player is the host: the first to join who is still active. The host
     runs the battle (ggl-sim.js) and puts a full snapshot in every packet.
     Everyone else draws from the latest snapshot and moves it forward
     smoothly in between.
   · If the host leaves, goes quiet for 5 s, or puts the tab in the
     background, the next player in join order becomes host and continues
     from the last snapshot: same wave, same shields, same creatures.
   · Packet rate adapts to the room size so the whole room stays inside an
     events-per-second budget (opts.eventBudget, see ggl-config.js).

   GRAPHICS BUDGET (measured numbers are in HANDOFF.md)
   · Target: at most 200 draw calls and 700k triangles per frame on desktop
     with 8 Guardians and a full wave; phones get the same scene at a lower
     pixel ratio (governor steps 1.5 → 1.25 → 1.0 → 0.85 by frame time).
   · Static world (sky, forest, terrain, mountains, mist, mothership,
     portals, shields) ≈ 60–75 calls; forest and grass are instanced.
   · Each creature is ONE draw call (+1 health pip for craft, +2 for The Hold
     cage while held). Each Guardian is 6 calls (body, 2 legs, blaster, name,
     shadow) +1 while a signal bubble shows. Each live beam is 4 calls.
   · No post-processing, no shadow maps, no extra lights: the GGXR 2.2
     three-light night rig with ACES tone mapping and additive glow sprites.

   PRIVACY: no camera, no microphone, no location, no storage, no analytics.
   Only the room channel and the public-lobby advert are sent. */
import {
  THREE, FX, ADD, ACES, tracker, disposeScene, labelTexture, hqMat, setTint, energyMat, lathe, tube, sph, mergeHQ, glowTexture, halo,
  kindGeo, creatureMat, holdParts, makeCage, portalParts, portalMesh, makeAudio, buildSky, buildField, buildMothership, lightsNight,
  blasterGeometry, groundY, KINDS
} from './ggl-art.js';
import { createSim, alienPos, MODES, KIND, UNIT, AIR_RECHARGE, AIR_RANGE, TAG_RANGE, PHASES } from './ggl-sim.js';
import { SIGNALS, SUITS, nameOf, cleanName } from './ggl-safety.js';
import { connect, advertiser } from './ggl-net.js';

export const VERSION = 'GGL-MP 1.0.0';
let active = null;
export function current() { return active; }

const ID_RE = /^[a-z0-9]{6,12}$/;
const fin = (v, a, b, d) => { v = Number(v); return Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d; };
const RANK_NAMES = ['', 'SAWS RANK 1', 'SAWS RANK 2 · QUICK COIL', 'SAWS RANK 3 · HOLD CHAIN', 'SAWS RANK 4 · SHIELD MENDER'];
const RANK_TIPS = ['', '', 'The Proton Blaster recharges faster.', 'A capture also stuns creatures close to it.', 'An Air Blast next to a shield repairs it a little.'];
const BEACON_NAMES = ['A', 'B', 'C'];
const css = hex => '#' + ('000000' + hex.toString(16)).slice(-6);

/* ---------- the SAWS Guardian: helmet, armour, capture pod backpack, Proton Blaster (faces -Z) ---------- */
function avatarParts(T, suitHex) {
  const P = Math.PI, dark = new THREE.Color(suitHex).multiplyScalar(0.45).getHex();
  const body = T.add(mergeHQ([
    [lathe([[0, 1.6], [0.17, 1.585], [0.25, 1.5], [0.27, 1.38], [0.23, 1.2], [0.19, 1.04], [0.2, 0.95], [0.16, 0.9], [0, 0.89]], 32), [0xf2f5fa, 0x8d97ab], 0],
    [new THREE.TorusGeometry(0.205, 0.035, 10, 40), 0xC9A227, 0.25, [0, 0.99, 0], [P / 2, 0, 0]],
    [sph(0.09, 20, 14), suitHex, 1.0, [0, 1.38, -0.215], null, [1, 1, 0.45]],
    [new THREE.TorusGeometry(0.11, 0.018, 8, 32), suitHex, 0.6, [0, 1.38, -0.2]],
    [sph(0.215, 32, 24), [0xffffff, 0xc8d0de], 0, [0, 1.79, 0]],
    [sph(0.175, 28, 18), 0x14203a, 0.12, [0, 1.79, -0.085], null, [1.05, 0.62, 0.82]],
    [new THREE.TorusGeometry(0.168, 0.012, 8, 40), suitHex, 1.2, [0, 1.79, -0.1], null, [1.05, 0.62, 1]],
    [new THREE.CylinderGeometry(0.06, 0.08, 0.12, 16), 0xb8c2d0, 0, [0, 1.6, 0]],
    [sph(0.11, 20, 14), suitHex, 0.15, [0.29, 1.5, 0]], [sph(0.11, 20, 14), suitHex, 0.15, [-0.29, 1.5, 0]],
    [tube([[0.3, 1.48, 0], [0.33, 1.27, -0.12], [0.13, 1.22, -0.36]], t => 0.065 - t * 0.015, 10), [0xe8edf5, 0x9aa4b8], 0],
    [tube([[-0.3, 1.48, 0], [-0.27, 1.27, -0.16], [-0.04, 1.24, -0.48]], t => 0.065 - t * 0.015, 10), [0xe8edf5, 0x9aa4b8], 0],
    [sph(0.06, 14, 10), dark, 0, [0.13, 1.22, -0.36]], [sph(0.06, 14, 10), dark, 0, [-0.04, 1.24, -0.48]],
    [new THREE.CylinderGeometry(0.15, 0.15, 0.44, 24), [0xc8d2e0, 0x5a6478], 0, [0, 1.3, 0.25]],
    [new THREE.TorusGeometry(0.152, 0.02, 8, 32), suitHex, 1.2, [0, 1.42, 0.25], [P / 2, 0, 0]],
    [new THREE.TorusGeometry(0.152, 0.02, 8, 32), suitHex, 1.2, [0, 1.18, 0.25], [P / 2, 0, 0]],
    [sph(0.12, 20, 14), 0xffd36a, 1.1, [0, 1.56, 0.25], null, [1, 0.7, 1]],
    [new THREE.CylinderGeometry(0.05, 0.035, 0.12, 12), 0x3a4258, 0, [0.09, 1.04, 0.27]], [new THREE.CylinderGeometry(0.05, 0.035, 0.12, 12), 0x3a4258, 0, [-0.09, 1.04, 0.27]],
    [sph(0.035, 10, 8), 0x7ff6ff, 1.5, [0.09, 0.97, 0.27]], [sph(0.035, 10, 8), 0x7ff6ff, 1.5, [-0.09, 0.97, 0.27]]
  ]));
  const leg = T.add(mergeHQ([
    [tube([[0, 0, 0], [0, -0.42, -0.03], [0, -0.82, 0]], t => 0.1 - t * 0.03, 10), [0xe8edf5, 0x8d97ab], 0],
    [sph(0.085, 16, 12), suitHex, 0.2, [0, -0.42, -0.06]],
    [sph(0.1, 18, 12), [0x5a6478, 0x2a3044], 0, [0, -0.86, -0.05], null, [0.9, 0.55, 1.5]],
    [new THREE.TorusGeometry(0.075, 0.012, 6, 20), suitHex, 1.0, [0, -0.83, -0.02], [P / 2, 0, 0]]
  ]));
  const gun = T.add(blasterGeometry());
  return { body, leg, gun };
}
function shadowTexture(T) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = T.add(new THREE.CanvasTexture(c)); return t;
}
function makeAvatar(T, shared, suitIdx, name, isMe) {
  const suit = SUITS[suitIdx] || SUITS[0];
  const parts = shared.parts[suitIdx] || (shared.parts[suitIdx] = avatarParts(T, suit.hex));
  const g = new THREE.Group();
  const body = new THREE.Mesh(parts.body, shared.mat); g.add(body);
  const legs = [-1, 1].map(s => { const m = new THREE.Mesh(parts.leg, shared.mat); m.position.set(s * 0.11, 0.92, 0); g.add(m); return m; });
  const gun = new THREE.Mesh(parts.gun, shared.gunMat); gun.scale.setScalar(2.3); gun.position.set(0.07, 1.27, -0.5); g.add(gun);
  const sh = new THREE.Mesh(shared.shadowGeo, shared.shadowMat); sh.rotation.x = -Math.PI / 2; sh.renderOrder = 1; g.add(sh);
  let tag = null, tagSprite = null;
  if (!isMe) {
    tag = labelTexture([{ text: name, size: 30, bold: true, color: css(suit.hex) }], 320, 56, 'rgba(8,10,24,.72)'); T.add(tag.tex);
    tagSprite = new THREE.Sprite(T.add(new THREE.SpriteMaterial({ map: tag.tex, transparent: true, depthWrite: false, toneMapped: false, fog: false })));
    tagSprite.scale.set(1.7, 0.3, 1); tagSprite.position.y = 2.3; tagSprite.renderOrder = 8; g.add(tagSprite);
  }
  const bub = labelTexture([{ text: '', size: 34, bold: true }], 512, 72, 'rgba(8,10,24,.85)'); T.add(bub.tex);
  const bubSprite = new THREE.Sprite(T.add(new THREE.SpriteMaterial({ map: bub.tex, transparent: true, depthWrite: false, toneMapped: false, fog: false })));
  bubSprite.scale.set(2.6, 0.37, 1); bubSprite.position.y = isMe ? 2.35 : 2.72; bubSprite.visible = false; bubSprite.renderOrder = 9; g.add(bubSprite);
  return { g, body, legs, gun, sh, tag, tagSprite, bub, bubSprite, bubT: 0, walk: 0, suit: suit.hex };
}

/* ---------- a SAWS shield beacon: pylon, glowing core, hex dome ---------- */
function buildBeacon(T, tex, R, label) {
  const g = new THREE.Group(), P = Math.PI;
  const metal = T.add(hqMat({ panel: 0.55, panelN: 24, spec: 0.9, shine: 50, rim: 0x39D5E8, rimAmt: 0.35 }));
  g.add(new THREE.Mesh(T.add(mergeHQ([
    [lathe([[0, 0.45], [1.3, 0.45], [1.6, 0.32], [1.75, 0.08], [1.8, -0.3], [0, -0.3]], 48), [0x3a4258, 0x1c2030], 0],
    [lathe([[0, 4.3], [0.2, 4.3], [0.3, 3.8], [0.42, 1.2], [0.62, 0.6], [0.7, 0.45], [0, 0.45]], 32), [0xc8d2e0, 0x4a5468], 0],
    [new THREE.TorusGeometry(1.52, 0.04, 8, 96), 0x39D5E8, 1, [0, 0.4, 0], [P / 2, 0, 0]],
    [new THREE.TorusGeometry(0.98, 0.03, 8, 72), 0xC9A227, 1, [0, 0.47, 0], [P / 2, 0, 0]],
    ...[1.4, 2.3, 3.2].map(y => [new THREE.TorusGeometry(0.42 - (y - 1.2) * 0.04, 0.035, 8, 40), 0x39D5E8, 1, [0, y, 0], [P / 2, 0, 0]]),
    ...[0, 1, 2, 3].map(k => [new THREE.CylinderGeometry(0.05, 0.1, 0.9, 10), [0xb8c2d0, 0x5a6478], 0, [Math.sin(k * P / 2 + 0.78) * 1.1, 0.85, Math.cos(k * P / 2 + 0.78) * 1.1]]),
    ...[0, 1, 2, 3].map(k => [sph(0.07, 10, 8), 0x7ff6ff, 2, [Math.sin(k * P / 2 + 0.78) * 1.1, 1.33, Math.cos(k * P / 2 + 0.78) * 1.1]]),
    [sph(0.5, 32, 20), 0xffe9a8, 1.6, [0, 4.75, 0]]
  ])), metal));
  const coreGlow = halo(T, tex, 0x6ff0ff, 4.2, 0.85); coreGlow.position.y = 4.75; g.add(coreGlow);
  const dome = new THREE.Mesh(T.add(new THREE.SphereGeometry(R, 64, 24, 0, P * 2, 0, P / 2)), T.add(energyMat({ color: 0x39D5E8, kind: 1, pow: 2.2, minA: 0.03, hexU: 34, hexV: 10, opacity: 0.6 })));
  dome.renderOrder = 4; g.add(dome);
  const rg = T.add(new THREE.RingGeometry(R * 0.97, R * 1.04, 128, 1)); rg.rotateX(-P / 2);
  const ring = new THREE.Mesh(rg, T.add(new THREE.MeshBasicMaterial({ color: 0x39D5E8, transparent: true, opacity: 0.9, blending: ADD, depthWrite: false, toneMapped: false, side: THREE.DoubleSide })));
  ring.position.y = 0.06; g.add(ring);
  const lt = labelTexture([{ text: 'SHIELD ' + label, size: 34, bold: true, color: '#C9A227' }, { bar: 1, color: '#39D5E8' }], 256, 96, 'rgba(8,10,24,.75)'); T.add(lt.tex);
  const ls = new THREE.Sprite(T.add(new THREE.SpriteMaterial({ map: lt.tex, transparent: true, depthWrite: false, toneMapped: false, fog: false })));
  ls.scale.set(2.4, 0.9, 1); ls.position.y = 6.0; ls.renderOrder = 8; g.add(ls);
  return { g, dome, ring, coreGlow, label: lt, labelText: 'SHIELD ' + label, last: -1 };
}

/* ---------- a Proton Blaster beam (core, sheath, muzzle, impact) ---------- */
function makeBeam(T, tex, parent, reduced) {
  const beamGeo = makeBeam.geo || (makeBeam.geo = T.add((() => { const g = new THREE.CylinderGeometry(1, 1, 1, 12, 1, true); g.translate(0, 0.5, 0); return g; })()));
  const axis = new THREE.Group(), grp = new THREE.Group(); grp.add(axis);
  const core = new THREE.Mesh(beamGeo, T.add(new THREE.MeshBasicMaterial({ color: 0xfff8e0, transparent: true, blending: ADD, depthWrite: false, fog: false, toneMapped: false })));
  const sheath = new THREE.Mesh(beamGeo, T.add(energyMat({ color: 0xffb52e, kind: 0, pow: 0.6, minA: 0.0 })));
  sheath.scale.set(3.4, 1, 3.4); axis.add(core); axis.add(sheath);
  [core, sheath].forEach(m => { m.frustumCulled = false; m.renderOrder = 6; });
  const W = 0.035, muzzle = halo(T, tex, 0xffd36a, W * 14, 1), impact = halo(T, tex, 0xffd36a, W * 34, 1);
  muzzle.renderOrder = impact.renderOrder = 7; grp.add(muzzle); grp.add(impact); grp.visible = false; parent.add(grp);
  let t = 0; const LIFE = 0.16, up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3();
  function fade(k) { core.material.opacity = k; sheath.material.opacity = k; muzzle.material.opacity = k; impact.material.opacity = k; impact.scale.setScalar(W * 34 * (reduced ? 1 : (1.4 - 0.4 * k))); }
  return {
    draw(a, b, hit) {
      d.copy(b).sub(a); const len = d.length() || 1e-4;
      axis.position.copy(a); axis.quaternion.setFromUnitVectors(up, d.multiplyScalar(1 / len)); axis.scale.set(W, len, W);
      muzzle.position.copy(a); impact.position.copy(b); impact.visible = !!hit;
      sheath.material.color.setHex(hit ? 0xffb52e : 0x6ff6e8); muzzle.material.color.setHex(hit ? 0xffd36a : 0x9ff7ee);
      grp.visible = true; t = LIFE; fade(1);
    },
    update(dt) { if (t > 0) { t -= dt; if (t <= 0) grp.visible = false; else fade(t / LIFE); } },
    dispose() { parent.remove(grp); }
  };
}

export async function startGame(container, opts) {
  opts = opts || {};
  if (active) { try { active.leave(); } catch (e) {} }
  const reduced = !!opts.reducedMotion, T = tracker(), M = MODES[opts.mode] || MODES.squad;
  const me = { id: opts.me.id, name: cleanName(opts.me.name) || [0, 0, 10], suit: (opts.me.suit | 0) % SUITS.length, j: Date.now(), kid: !!opts.kidLocked };
  const room = { code: opts.room.code, priv: !!opts.room.priv, kidsRoom: !!opts.kidLocked, mode: M.id, cap: M.cap };
  const netKind = opts.net || 'off';
  const budget = opts.eventBudget || 60;

  /* ---------------- renderer + world ---------------- */
  const canvas = document.createElement('canvas');
  canvas.className = 'ggl-canvas'; canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', 'Galactic Go Live battlefield. Move with W A S D or the arrow keys, fire the Proton Blaster with Enter or the mouse.');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;outline:none';
  container.appendChild(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const GOV = [1.5, 1.25, 1.0, 0.85]; let gov = (window.innerWidth < 700 ? 1 : 0), govAvg = 0, govT = 0;
  const ratio = () => Math.min(GOV[gov], window.devicePixelRatio || 1);
  renderer.setPixelRatio(ratio()); renderer.toneMapping = ACES; renderer.toneMappingExposure = 1.2;
  renderer.info.autoReset = true;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x05060f); scene.fog = new THREE.Fog(0x16223f, 45, 200);
  const camera = new THREE.PerspectiveCamera(68, 1, 0.1, 420); scene.add(camera);
  const world = new THREE.Group(); scene.add(world);
  lightsNight(T, world);
  const tex = glowTexture(T);
  const portalV = M.portals.map(p => new THREE.Vector3(p[0], p[1], p[2]));
  const sky = buildSky(T, world, { glowTex: tex });
  const field = buildField(T, world, 0, { glowPos: portalV, shieldR: M.beacons.length === 1 ? 1.9 : 0.01, a2c: false, reduced });
  const trees = (field.userData.trees || []).filter(t => Math.hypot(t[0], t[1]) < 70);
  const ship = buildMothership(T, world, new THREE.Vector3(0, 46, -84), 20, tex);
  const PP = portalParts(T);
  const beacons = M.beacons.map((b, i) => { const B = buildBeacon(T, tex, M.shieldR, BEACON_NAMES[i]); B.g.position.set(b[0], groundY(b[0], b[1]), b[1]); world.add(B.g); return B; });
  const portals = portalV.map((p, i) => { const g = portalMesh(T, 2.8, PP, tex); g.position.copy(p); const b = M.beacons[0]; g.lookAt(b[0], 2, b[1]); world.add(g); return g; });
  const geos = {}; Object.keys(KINDS).forEach(k => { geos[k] = T.add(kindGeo(k)); });
  const H = holdParts(T);
  const shared = { parts: {}, mat: T.add(hqMat({ spec: 0.7, shine: 46, rim: 0x9fe8ff, rimAmt: 0.45 })), gunMat: T.add(hqMat({ spec: 0.9, shine: 60, rimAmt: 0.3 })),
                   shadowGeo: T.add(new THREE.PlaneGeometry(1.3, 1.3)), shadowMat: T.add(new THREE.MeshBasicMaterial({ map: shadowTexture(T), transparent: true, depthWrite: false, toneMapped: false })) };
  const flares = []; for (let i = 0; i < 12; i++) { const s = halo(T, tex, 0xffffff, 1, 0); s.visible = false; s.renderOrder = 7; world.add(s); flares.push({ s, t: 0, life: 1, size: 1 }); }
  function flare(pos, color, size, life) { if (reduced) return; const f = flares.find(x => x.t <= 0) || flares[0]; f.s.position.copy(pos); f.s.material.color.setHex(color); f.size = size; f.life = f.t = life; f.s.visible = true; }
  const airGeo = T.add(new THREE.RingGeometry(0.55, 1, 96, 2)), airRings = [];
  for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(airGeo, T.add(new THREE.MeshBasicMaterial({ color: 0xbff4ff, transparent: true, opacity: 0, blending: ADD, side: THREE.DoubleSide, depthWrite: false, toneMapped: false, fog: false }))); m.rotation.x = -Math.PI / 2; m.visible = false; world.add(m); airRings.push({ m, t: 0 }); }
  function airRing(x, y, z) { const a = airRings.find(r => r.t <= 0) || airRings[0]; a.m.position.set(x, y + 0.3, z); a.t = 0.45; a.m.visible = true; a.m.scale.setScalar(reduced ? AIR_RANGE : 1.5); }
  const audio = makeAudio(opts.sound !== false);

  /* ---------------- the battle ---------------- */
  const sim = createSim(M.id, (Math.random() * 4294967295) >>> 0);
  let isHost = netKind === 'off', hostId = isHost ? me.id : null, lastSnap = null, lastHostPkt = 0;
  const aliens = new Map(); /* id -> render record */
  const players = new Map(); /* remote id -> record */
  const meAv = makeAvatar(T, shared, me.suit, nameOf(me.name), true); world.add(meAv.g);
  const beamOf = new Map(); function beamFor(id) { let b = beamOf.get(id); if (!b) { b = makeBeam(T, tex, scene, reduced); beamOf.set(id, b); } return b; }

  /* ---------------- local Guardian ---------------- */
  const start0 = M.beacons[0];
  const P = { x: start0[0] + (Math.random() - 0.5) * 6, z: start0[1] + M.shieldR + 4 + Math.random() * 3, y: 0, vy: 0, yaw: 0, pitch: 0.22, vx: 0, vz: 0, ground: true, moving: 0 };
  P.y = groundY(P.x, P.z);
  let fireCd = 0, airT = AIR_RECHARGE, fireHeld = false, lastSig = 0;

  /* ---------------- HUD (DOM, inside the container) ---------------- */
  const hud = document.createElement('div'); hud.className = 'ggl-hud';
  hud.innerHTML = `
  <div class="ggl-top" aria-live="polite">
    <div class="ggl-wave" id="gglWave">LOBBY</div>
    <div class="ggl-shields" id="gglShields"></div>
    <div class="ggl-count" id="gglCount"></div>
    <div class="ggl-rank" id="gglRank"></div>
    <div class="ggl-boss" id="gglBoss" hidden><span>COMMAND SHIP</span><i><b></b></i></div>
  </div>
  <div class="ggl-room" id="gglRoom"></div>
  <ol class="ggl-squad" id="gglSquad" aria-label="Guardians in this room"></ol>
  <div class="ggl-feed" id="gglFeed" aria-live="polite"></div>
  <div class="ggl-msg" id="gglMsg" role="status"></div>
  <div class="ggl-cross" aria-hidden="true"><i></i></div>
  <div class="ggl-air" id="gglAirMeter" aria-hidden="true"><b></b><span>AIR BLAST</span></div>
  <div class="ggl-center" id="gglCenter" hidden></div>
  <div class="ggl-stick" id="gglStick" aria-hidden="true"><i></i></div>
  <div class="ggl-btns" id="gglBtns">
    <button type="button" class="ggl-b ggl-fire" id="gglFire" aria-label="Fire the Proton Blaster">FIRE</button>
    <button type="button" class="ggl-b ggl-airb" id="gglAir" aria-label="Air Blast">AIR</button>
    <button type="button" class="ggl-b ggl-jump" id="gglJump" aria-label="Jump">JUMP</button>
  </div>
  <div class="ggl-bar">
    <button type="button" class="ggl-b" id="gglSigBtn" aria-expanded="false" aria-controls="gglSigs">SIGNALS</button>
    <button type="button" class="ggl-b" id="gglSound" aria-pressed="true">SOUND ON</button>
    <button type="button" class="ggl-b" id="gglLeave">LEAVE</button>
  </div>
  <div class="ggl-sigs" id="gglSigs" hidden role="group" aria-label="Quick signals"></div>
  <div class="ggl-keys" id="gglKeys">W A S D move · mouse or arrow keys look · click or Enter fire · E Air Blast · Space jump · 1–8 signals</div>`;
  container.appendChild(hud);
  const $ = id => hud.querySelector('#' + id);
  const centerEl = $('gglCenter'); centerEl.innerHTML = '<h2></h2><div></div><button type="button" class="ggl-b ggl-go" id="gglStart">START THE DEFENSE</button>';
  const centerH = centerEl.querySelector('h2'), centerBody = centerEl.querySelector('div'), centerBtn = centerEl.querySelector('#gglStart');
  centerBtn.addEventListener('click', () => { requestStart(); canvas.focus(); });
  const sigWrap = $('gglSigs');
  SIGNALS.forEach((s, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'ggl-b'; b.textContent = s.e + ' ' + s.t + '  (' + (i + 1) + ')'; b.addEventListener('click', () => { signal(i); toggleSigs(false); canvas.focus(); }); sigWrap.appendChild(b); });
  function toggleSigs(v) { sigWrap.hidden = !v; $('gglSigBtn').setAttribute('aria-expanded', v ? 'true' : 'false'); }
  $('gglSigBtn').addEventListener('click', () => toggleSigs(sigWrap.hidden));
  $('gglSound').addEventListener('click', () => { audio.setOn(!audio.on); $('gglSound').textContent = audio.on ? 'SOUND ON' : 'SOUND OFF'; $('gglSound').setAttribute('aria-pressed', audio.on ? 'true' : 'false'); });
  $('gglLeave').addEventListener('click', () => leave('left'));
  const feedEl = $('gglFeed'), msgEl = $('gglMsg');
  function feed(text, cls) {
    const d = document.createElement('div'); d.textContent = text; if (cls) d.className = cls; feedEl.appendChild(d);
    while (feedEl.children.length > 5) feedEl.removeChild(feedEl.firstChild);
    setTimeout(() => { try { d.remove(); } catch (e) {} }, 7000);
  }
  let msgT = 0; function say(t) { msgEl.textContent = t; msgT = 4; }
  const touch = opts.touch || (window.matchMedia && matchMedia('(pointer: coarse)').matches);
  hud.classList.toggle('ggl-touch', !!touch);

  /* ---------------- net ---------------- */
  let conn = null, ch = null, ad = null, seq = 0, outEv = [], hostOutEv = [], presence = [], sendT = 0, lastSent = { x: 1e9, z: 0, yaw: 0, t: 0 };
  let ended = false, endedWhy = '', away = document.hidden, autoStart = -1, endT = 0;
  const lastPkt = new Map(); /* id -> time of last packet */
  function nameFor(id) { if (id === me.id) return nameOf(me.name); const p = players.get(id); return p ? nameOf(p.name) : 'A Guardian'; }
  function playerCount() { return Math.max(1, presence.length || 1); }
  function sendInterval() { const n = playerCount(); return 1000 / Math.max(2, Math.min(12, budget / (n * n))); }

  function elect() {
    if (netKind === 'off') return;
    const now = Date.now();
    const cand = presence.filter(p => {
      if (p.id === me.id) return !away;
      const pl = players.get(p.id); if (pl && pl.away) return false;
      const lp = lastPkt.get(p.id) || 0; const j = fin(p.meta && p.meta.j, 0, 9e15, now);
      return (now - lp < 5000) || (now - j < 6000);
    }).sort((a, b) => (fin(a.meta.j, 0, 9e15, 0) - fin(b.meta.j, 0, 9e15, 0)) || (a.id < b.id ? -1 : 1));
    const nh = cand.length ? cand[0].id : me.id;
    if (nh !== hostId) {
      const was = hostId; hostId = nh; const wasHost = isHost; isHost = nh === me.id;
      if (isHost && !wasHost) {
        if (lastSnap) { sim.load(lastSnap); }
        if (was) feed('You are now the room host. The battle carries on.', 'sys');
      } else if (was && !isHost) feed(nameFor(nh) + ' is now the room host.', 'sys');
    }
  }
  function onPresence(list) {
    const clean = [];
    list.forEach(p => {
      if (!p || !ID_RE.test(String(p.id))) return;
      const m = p.meta || {}; const n = cleanName(m.n) || [0, 0, 10];
      clean.push({ id: p.id, meta: { j: fin(m.j, 0, 9e15, Date.now()), n, c: fin(m.c, 0, SUITS.length - 1, 0) | 0 } });
    });
    presence = clean;
    /* room full: the latest joiners step out */
    const order = clean.slice().sort((a, b) => (a.meta.j - b.meta.j) || (a.id < b.id ? -1 : 1));
    const idx = order.findIndex(p => p.id === me.id);
    if (idx >= room.cap) { leave('full'); return; }
    const ids = new Set(clean.map(p => p.id));
    clean.forEach(p => { if (p.id !== me.id && !players.has(p.id)) addPlayer(p.id, p.meta.n, p.meta.c); });
    players.forEach((pl, id) => { if (!ids.has(id)) removePlayer(id, true); });
    elect();
  }
  function addPlayer(id, n, c) {
    const av = makeAvatar(T, shared, c, nameOf(n), false); world.add(av.g); av.g.visible = false;
    players.set(id, { id, name: n, suit: c, av, buf: [], gap: 250, lastRecv: 0, away: false, sigT: 0 });
    feed(nameOf(n) + ' joined the defense.', 'sys'); audio.play('wave');
  }
  function removePlayer(id, announce) {
    const pl = players.get(id); if (!pl) return;
    world.remove(pl.av.g); players.delete(id); const b = beamOf.get(id); if (b) { b.dispose(); beamOf.delete(id); }
    if (announce) feed(nameOf(pl.name) + ' left the room.', 'sys');
  }
  function onPacket(p) {
    if (!p || typeof p !== 'object' || p.v !== 1 || !ID_RE.test(String(p.i)) || p.i === me.id) return;
    const now = performance.now(); lastPkt.set(p.i, Date.now());
    let pl = players.get(p.i);
    if (!pl) { const n = cleanName(p.n); if (!n) return; addPlayer(p.i, n, fin(p.c, 0, SUITS.length - 1, 0) | 0); pl = players.get(p.i); }
    pl.away = !!p.aw; pl.rm = !!p.rm;
    if (Array.isArray(p.p) && p.p.length >= 6) {
      const s = { t: now, x: fin(p.p[0], -300, 300, 0), y: fin(p.p[1], -50, 200, 0), z: fin(p.p[2], -300, 300, 0), yaw: fin(p.p[3], -1e4, 1e4, 0), pitch: fin(p.p[4], -2, 2, 0), mv: fin(p.p[5], 0, 2, 0) | 0 };
      if (pl.lastRecv) pl.gap = pl.gap * 0.8 + Math.min(1500, now - pl.lastRecv) * 0.2;
      pl.lastRecv = now; pl.buf.push(s); if (pl.buf.length > 8) pl.buf.shift();
    }
    if (Array.isArray(p.e)) p.e.slice(0, 16).forEach(e => handleRemoteEvent(pl, e));
    if (p.w && p.i === hostId) {
      if (!isHost) { if (sim.load(p.w)) { lastSnap = p.w; lastHostPkt = Date.now(); } }
      if (p.r && typeof p.r === 'object') {
        if (p.r.pv === 0 && me.kid) { leave('kids'); return; }
        autoStart = fin(p.r.as, -1, 60, -1);
      }
      if (Array.isArray(p.x) && !isHost) p.x.slice(0, 40).forEach(e => hostEvent(e));
    } else if (p.w && !isHost && Date.now() - lastHostPkt > 2500) {
      /* our view of the room may be a beat behind; take the battle from whoever is running it */
      if (sim.load(p.w)) { lastSnap = p.w; }
    }
  }
  function handleRemoteEvent(pl, e) {
    if (!Array.isArray(e)) return;
    const k = e[0] | 0;
    if (k === 1 && isHost) { /* tag request */
      const aid = fin(e[1], 1, 1e7, 0) | 0; const a = sim.S.aliens.find(x => x.id === aid); if (!a) return;
      const last = pl.buf[pl.buf.length - 1]; const ap = alienPos(a, {});
      if (last && Math.hypot(ap.x - last.x, ap.y - last.y, ap.z - last.z) > TAG_RANGE + 12) return;
      const now = performance.now(); if (now - (pl.lastTag || 0) < 120) return; pl.lastTag = now;
      sim.tag(aid, pl.id);
    } else if (k === 2) { /* air blast */
      const x = fin(e[1], -300, 300, 0), z = fin(e[2], -300, 300, 0);
      airRing(x, groundY(x, z), z); audio.play('air');
      if (isHost) { const now = performance.now(); if (now - (pl.lastAir || 0) > (AIR_RECHARGE - 1) * 1000) { pl.lastAir = now; sim.air(pl.id, x, z); } }
    } else if (k === 3) { /* signal */
      const i = e[1] | 0; if (i < 0 || i >= SIGNALS.length) return;
      const now = performance.now(); if (now - pl.sigT < 1200) return; pl.sigT = now;
      showSignal(pl.av, i); feed(nameOf(pl.name) + ': ' + SIGNALS[i].e + ' ' + SIGNALS[i].t, 'sig'); audio.play('stun');
    } else if (k === 4) { /* beam visual */
      const a = new THREE.Vector3(fin(e[1], -300, 300, 0), fin(e[2], -50, 200, 0), fin(e[3], -300, 300, 0));
      const b = new THREE.Vector3(fin(e[4], -300, 300, 0), fin(e[5], -50, 200, 0), fin(e[6], -300, 300, 0));
      if (a.distanceTo(b) < 90) beamFor(pl.id).draw(a, b, !!e[7]);
    } else if (k === 5 && isHost) { requestStart(); }
  }
  function showSignal(av, i) { av.bub.draw([{ text: SIGNALS[i].e + ' ' + SIGNALS[i].t, size: 34, bold: true }]); av.bubSprite.visible = true; av.bubT = 3; }

  /* host-side events -> compact codes for the wire + local feed */
  const EV = { spawn: 1, wave: 2, clear: 3, boss: 4, win: 5, lose: 6, rank: 7, breach: 8, fall: 9, tag: 10, held: 11, cap: 12, air: 13, brief: 14, lobby: 15 };
  const EVN = Object.keys(EV).reduce((o, k) => { o[EV[k]] = k; return o; }, {});
  function hostEvent(e) {
    if (!Array.isArray(e)) return;
    const k = EVN[e[0] | 0]; if (!k) return;
    const by = ID_RE.test(String(e[2])) ? String(e[2]) : '';
    showEvent({ k, a: e[1] | 0, by, n: e[1] | 0, w: e[1] | 0, b: e[1] | 0, r: e[1] | 0, kind: ['invader', 'squid', 'octo', 'saucer', 'rocket', 'satellite', 'command'][e[3] | 0] || 'invader' });
  }
  function toWire(ev) {
    const KI = ['invader', 'squid', 'octo', 'saucer', 'rocket', 'satellite', 'command'];
    const first = ev.k === 'wave' || ev.k === 'clear' ? ev.w : ev.k === 'rank' ? ev.r : ev.k === 'breach' || ev.k === 'fall' ? ev.b : ev.k === 'air' ? ev.n : (ev.a || 0);
    return [EV[ev.k] || 0, first | 0, ev.by || '', Math.max(0, KI.indexOf(ev.kind))];
  }
  function showEvent(ev) {
    const S = sim.S;
    switch (ev.k) {
      case 'brief': say('THE INVASION IS COMING — SAWS ready: Proton Blaster, The Hold, Air Blast, Guardian Shield.'); audio.play('wave'); break;
      case 'wave': { const w = M.waves[ev.w] || M.waves[0]; say(w.title + (ev.w === 0 ? ' — capture every creature before it reaches a shield.' : w.boss ? ' — the Command Ship comes last.' : ' — craft need two tags.')); audio.play('wave'); break; }
      case 'clear': say('WAVE CLEARED — shields +15. The next wave is coming.'); audio.play('wave'); break;
      case 'boss': say('THE COMMAND SHIP — tag it together to hold it. Air Blast buys time.'); audio.play('wave'); break;
      case 'rank': say(RANK_NAMES[ev.r] + ' — ' + RANK_TIPS[ev.r]); audio.play('hold'); break;
      case 'breach': audio.play('breach'); flashBeacon(ev.b); break;
      case 'fall': say('SHIELD ' + BEACON_NAMES[ev.b] + ' FELL — protect the others!'); break;
      case 'held': audio.play('hold'); break;
      case 'cap': if (ev.by) feed(nameFor(ev.by) + ' captured ' + (KIND[ev.kind] ? (/^[AEIOU]/.test(KIND[ev.kind].name) ? 'an ' : 'a ') + KIND[ev.kind].name : 'a creature') + '.', ev.by === me.id ? 'mine' : ''); audio.play('capture'); break;
      case 'air': if (ev.by && ev.by !== me.id && ev.n > 0) feed(nameFor(ev.by) + ' Air Blast pushed ' + ev.n + ' back.', ''); break;
      case 'win': audio.play('win'); endT = performance.now(); break;
      case 'lose': audio.play('lose'); endT = performance.now(); break;
      case 'lobby': break;
    }
  }
  let beaconFlash = M.beacons.map(() => 0);
  function flashBeacon(i) { if (beaconFlash[i] !== undefined) beaconFlash[i] = 1; }

  function requestStart() {
    if (!isHost) { outEv.push([5]); return; }
    if (sim.S.phase === 'lobby' || sim.S.phase === 'won' || sim.S.phase === 'lost') {
      const calm = reduced || Array.from(players.values()).some(p => p.rm);
      sim.start(playerCount(), calm); autoStart = -1;
    }
  }

  async function joinNet() {
    if (netKind === 'off') { isHost = true; hostId = me.id; return; }
    say('Connecting to the room…');
    try { conn = await connect(netKind); } catch (e) { leave('offline'); return; }
    if (ended) { try { conn.close(); } catch (e) {} return; }
    const name = (room.priv ? 'p-' : 'q-') + room.code.toLowerCase();
    ch = conn.channel(name, { id: me.id, j: me.j, n: me.name, c: me.suit }, {
      onPacket, onPresence,
      onStatus(s) { if (s === 'SUBSCRIBED') { say(room.priv ? 'You are in. Share the invite code with your squad.' : 'You are in. More Guardians can join any time.'); }
                    else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') say('The room connection dropped. Trying again…'); }
    });
    if (!room.priv) ad = advertiser(conn);
  }

  function sendTick(now) {
    if (!ch || ended) return;
    const iv = sendInterval();
    if (now - sendT < iv) return;
    const moved = Math.hypot(P.x - lastSent.x, P.z - lastSent.z) > 0.03 || Math.abs(P.yaw - lastSent.yaw) > 0.01 || Math.abs(P.y - lastSent.y) > 0.05;
    if (!isHost && !outEv.length && !moved && now - lastSent.t < 1000) return;
    sendT = now;
    const pkt = { v: 1, i: me.id, s: ++seq, n: me.name, c: me.suit, j: me.j, rm: reduced ? 1 : 0, aw: away ? 1 : 0,
      p: [+P.x.toFixed(2), +P.y.toFixed(2), +P.z.toFixed(2), +P.yaw.toFixed(3), +P.pitch.toFixed(3), P.moving] };
    if (outEv.length) pkt.e = outEv.splice(0, 16);
    if (isHost) { pkt.w = sim.snapshot(); pkt.r = { m: M.id, pv: room.priv ? 1 : 0, kd: room.kidsRoom ? 1 : 0, cap: room.cap, as: autoStart >= 0 ? Math.ceil(autoStart) : -1 }; if (hostOutEv.length) pkt.x = hostOutEv.splice(0, 40); lastSnap = pkt.w; }
    ch.send(pkt);
    lastSent = { x: P.x, z: P.z, y: P.y, yaw: P.yaw, t: now };
  }
  let adT = 0;
  /* the battle clock runs on a timer, not the frame loop, so a host in a slow tab still keeps time */
  let simLast = performance.now();
  const simTimer = setInterval(() => {
    const now = performance.now(), dt = Math.min(0.25, (now - simLast) / 1000); simLast = now;
    if (ended) return;
    if (isHost) {
      let left = dt; while (left > 1e-4) { const s = Math.min(0.05, left); sim.update(s); left -= s; }
      sim.drainEvents().forEach(e => { showEvent(e); if (netKind !== 'off') hostOutEv.push(toWire(e)); });
      if (hostOutEv.length > 40) hostOutEv.splice(0, hostOutEv.length - 40);
      /* public rooms start on their own once two Guardians are in; every room returns to the lobby after a match */
      if (!room.priv && netKind !== 'off' && sim.S.phase === 'lobby') {
        if (playerCount() >= 2) { if (autoStart < 0) autoStart = 20; autoStart -= dt; if (autoStart <= 0) requestStart(); } else autoStart = -1;
      }
      if ((sim.S.phase === 'won' || sim.S.phase === 'lost') && sim.S.phaseT > 14 && netKind !== 'off') { sim.toLobby(); sim.drainEvents(); }
      if (ad && now - adT > 3000) { adT = now; if (playerCount() < room.cap) ad.send({ c: room.code.toLowerCase(), m: M.id, n: playerCount(), cap: room.cap, ph: PHASES.indexOf(sim.S.phase) }); }
    } else {
      sim.advance(dt);
      if (netKind !== 'off' && hostId && hostId !== me.id && Date.now() - (lastPkt.get(hostId) || 0) > 5000) elect();
    }
    if (netKind !== 'off') { elect(); sendTick(now); }
  }, 50);
  function onVis() { away = document.hidden; if (!away) elect(); else if (isHost) { sendT = 0; sendTick(performance.now()); } }
  document.addEventListener('visibilitychange', onVis);

  /* ---------------- input ---------------- */
  const keys = {}; let lookDX = 0, lookDY = 0, locked = false;
  function onKey(e) {
    const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    const onControl = t && (t.tagName === 'BUTTON' || t.tagName === 'A' || t.tagName === 'SELECT');
    const down = e.type === 'keydown', k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (down && !onControl && k === 'Enter') { e.preventDefault(); fireHeld = true; tryFire(); return; }
    if (!down && k === 'Enter') { fireHeld = false; return; }
    if (down && k === 'e') { airBlast(); return; }
    if (down && /^[1-8]$/.test(k)) { signal(+k - 1); return; }
    if (k === ' ' && !onControl) { e.preventDefault(); if (down) jump(); return; }
    if (down && k === 'Escape') { toggleSigs(false); return; }
    if (['w', 'a', 's', 'd', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Shift'].indexOf(k) >= 0) { keys[k] = down; if (k.indexOf('Arrow') === 0 && !onControl) e.preventDefault(); }
  }
  window.addEventListener('keydown', onKey); window.addEventListener('keyup', onKey);
  const drag = { id: null, x: 0, y: 0, moved: 0, t: 0 };
  function onDown(e) {
    canvas.focus();
    if (e.pointerType === 'mouse') {
      if (!locked && canvas.requestPointerLock && !opts.noPointerLock) { try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (x) {} }
      if (e.button === 2) { airBlast(); return; }
      if (locked) { fireHeld = true; tryFire(); return; }
    }
    drag.id = e.pointerId; drag.x = e.clientX; drag.y = e.clientY; drag.moved = 0; drag.t = performance.now();
    try { canvas.setPointerCapture(e.pointerId); } catch (x) {}
  }
  function onMove(e) {
    if (locked && e.pointerType === 'mouse') { lookDX += e.movementX * 0.0024; lookDY += e.movementY * 0.0024; return; }
    if (drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
    lookDX += dx * 0.0055; lookDY += dy * 0.0055;
  }
  function onUp(e) {
    if (e.pointerType === 'mouse') fireHeld = false;
    if (drag.id !== e.pointerId) return; drag.id = null;
    if (drag.moved < 10 && performance.now() - drag.t < 450) { fireAt(e.clientX, e.clientY); }
  }
  canvas.addEventListener('pointerdown', onDown); canvas.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp); canvas.addEventListener('pointercancel', () => { drag.id = null; });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  function onLock() { locked = document.pointerLockElement === canvas; hud.classList.toggle('ggl-locked', locked); }
  document.addEventListener('pointerlockchange', onLock);
  /* touch: left stick moves, the rest of the screen looks; FIRE (hold), AIR, JUMP */
  const stickEl = $('gglStick'), knob = stickEl.querySelector('i'); const stick = { id: null, cx: 0, cy: 0, x: 0, y: 0 };
  stickEl.addEventListener('pointerdown', e => { e.preventDefault(); const r = stickEl.getBoundingClientRect(); stick.id = e.pointerId; stick.cx = r.left + r.width / 2; stick.cy = r.top + r.height / 2; try { stickEl.setPointerCapture(e.pointerId); } catch (x) {} stickMove(e); });
  function stickMove(e) { if (stick.id !== e.pointerId) return; const R = 52; let dx = e.clientX - stick.cx, dy = e.clientY - stick.cy; const L = Math.hypot(dx, dy); if (L > R) { dx *= R / L; dy *= R / L; } stick.x = dx / R; stick.y = dy / R; knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; }
  stickEl.addEventListener('pointermove', stickMove);
  const stickEnd = e => { if (stick.id !== e.pointerId) return; stick.id = null; stick.x = stick.y = 0; knob.style.transform = ''; };
  stickEl.addEventListener('pointerup', stickEnd); stickEl.addEventListener('pointercancel', stickEnd);
  const fireBtn = $('gglFire');
  fireBtn.addEventListener('pointerdown', e => { e.preventDefault(); fireHeld = true; tryFire(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => fireBtn.addEventListener(t, () => { fireHeld = false; }));
  fireBtn.addEventListener('click', e => { if (e.detail === 0) tryFire(); });
  $('gglAir').addEventListener('click', () => airBlast());
  $('gglJump').addEventListener('click', () => jump());
  /* gamepad (standard mapping) */
  let padPrev = [];
  function pollPad() {
    let gp = null; try { const l = navigator.getGamepads ? navigator.getGamepads() : []; for (const g of l) if (g && g.connected) { gp = g; break; } } catch (e) {}
    if (!gp) return null;
    const b = i => !!(gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.5)), was = i => !!padPrev[i];
    const dz = v => Math.abs(v) < 0.15 ? 0 : v;
    const out = { mx: dz(gp.axes[0] || 0), my: dz(gp.axes[1] || 0), lx: dz(gp.axes[2] || 0), ly: dz(gp.axes[3] || 0), fire: b(7) || b(5) };
    if (b(0) && !was(0)) jump();
    if ((b(4) || b(6) || b(1)) && !(was(4) || was(6) || was(1))) airBlast();
    [[12, 3], [15, 1], [13, 2], [14, 5], [3, 7]].forEach(([bi, si]) => { if (b(bi) && !was(bi)) signal(si); });
    if (b(9) && !was(9)) requestStart();
    padPrev = gp.buttons.map(x => x.pressed); return out;
  }

  /* ---------------- SAWS actions ---------------- */
  const rc = new THREE.Raycaster(), ndc = { x: 0, y: 0 }, tmpV = new THREE.Vector3(), tmpW = new THREE.Vector3();
  function muzzle(out) { return meAv.gun.localToWorld(out.set(0, 0, -0.2)); }
  function canFight() { return sim.S.phase === 'wave' || sim.S.phase === 'between' || sim.S.phase === 'brief'; }
  function tryFire() { if (fireCd > 0) return null; return fireRay(camera.getWorldPosition(new THREE.Vector3()), camera.getWorldDirection(new THREE.Vector3())); }
  function fireAt(x, y) {
    if (fireCd > 0) return null;
    const r = canvas.getBoundingClientRect(); ndc.x = ((x - r.left) / r.width) * 2 - 1; ndc.y = -((y - r.top) / r.height) * 2 + 1;
    rc.setFromCamera(ndc, camera); return fireRay(rc.ray.origin.clone(), rc.ray.direction.clone());
  }
  function fireRay(origin, dir) {
    if (!canFight()) { say(sim.S.phase === 'lobby' ? 'The defense has not started yet.' : 'The battle is over.'); return null; }
    fireCd = sim.cooldown(); audio.play('blast');
    const assist = touch ? 1.8 : 1.4;
    let best = null, bestT = Infinity;
    aliens.forEach((r, id) => {
      const a = r.a; if (!a || (a.st !== 'fly' && a.st !== 'stun')) return;
      tmpV.copy(r.mesh.position).sub(origin); const t = tmpV.dot(dir); if (t <= 0 || t > TAG_RANGE + 6) return;
      const d = tmpV.addScaledVector(dir, -t).length(); const wr = r.mesh.scale.x * 0.62 * assist;
      if (d < wr && t < bestT) { bestT = t; best = r; }
    });
    const from = muzzle(new THREE.Vector3());
    const to = best ? best.mesh.position.clone() : origin.clone().addScaledVector(dir, 48);
    beamFor(me.id).draw(from, to, !!best);
    outEv.push([4, +from.x.toFixed(2), +from.y.toFixed(2), +from.z.toFixed(2), +to.x.toFixed(2), +to.y.toFixed(2), +to.z.toFixed(2), best ? 1 : 0]);
    if (!best) return { hit: false };
    setTint(best.mesh.material, 0.6, 0xffd36a); best.tintT = 0.25; flare(best.mesh.position, 0xffd36a, UNIT * 2.2, 0.3); audio.play('stun');
    try { if (navigator.vibrate && touch && !reduced) navigator.vibrate(10); } catch (e) {}
    if (isHost) sim.tag(best.a.id, me.id); else { outEv.push([1, best.a.id]); if (best.a.st === 'fly') { best.a.st = 'stun'; best.a.tm = 0.9; } }
    return { hit: true, id: best.a.id };
  }
  function airBlast() {
    if (!canFight()) return 0;
    if (airT < AIR_RECHARGE) { say('AIR BLAST is recharging.'); return 0; }
    airT = 0; airRing(P.x, P.y, P.z); audio.play('air');
    outEv.push([2, +P.x.toFixed(2), +P.z.toFixed(2)]);
    if (isHost) { const n = sim.air(me.id, P.x, P.z); say('AIR BLAST — ' + n + ' pushed back. No tag, no score, no harm.'); return n; }
    say('AIR BLAST — creatures near you pushed back.'); return 1;
  }
  function jump() { if (P.ground) { P.vy = 8.2; P.ground = false; } }
  function signal(i) {
    if (i < 0 || i >= SIGNALS.length) return;
    const now = performance.now(); if (now - lastSig < 1200) return; lastSig = now;
    showSignal(meAv, i); feed('You: ' + SIGNALS[i].e + ' ' + SIGNALS[i].t, 'sig mine'); outEv.push([3, i]);
  }

  /* ---------------- frame loop ---------------- */
  function resize() { const w = container.clientWidth || innerWidth, h = container.clientHeight || innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  resize(); let ro = null; try { ro = new ResizeObserver(resize); ro.observe(container); } catch (e) { window.addEventListener('resize', resize); }
  let last = performance.now(), frames = 0, maxCalls = 0, maxTris = 0, hudT = 0, calls = 0, tris = 0;
  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), camT = new THREE.Vector3(), pos = { x: 0, y: 0, z: 0 };
  const beaconV = M.beacons.map(b => new THREE.Vector3(b[0], 2, b[1]));
  function syncAliens(dt, now) {
    const seen = new Set();
    sim.S.aliens.forEach(a => {
      seen.add(a.id);
      let r = aliens.get(a.id);
      if (!r) {
        const mesh = new THREE.Mesh(geos[a.k], creatureMat(a.k, a.ph)); mesh.scale.setScalar(UNIT * KIND[a.k].size * (KIND[a.k].boss ? 1.6 : 1));
        alienPos(a, pos); mesh.position.set(pos.x, pos.y, pos.z); world.add(mesh);
        r = { mesh, cage: null, pip: null, pipS: null, a, st: '', tintT: 0, shown: 0, pull0: null, s0: mesh.scale.x };
        if (a.mhp >= 2) { r.pip = labelTexture([{ bar: 1, color: '#39D5E8' }], 128, 32); T.add(r.pip.tex); r.pipS = new THREE.Sprite(new THREE.SpriteMaterial({ map: r.pip.tex, transparent: true, toneMapped: false, depthWrite: false })); r.pipS.scale.set(1, 0.25, 1); r.pipS.position.y = 0.85; r.pipS.renderOrder = 5; mesh.add(r.pipS); r.hp = a.mhp; }
        aliens.set(a.id, r); if (a.st === 'fly') flare(mesh.position, 0xb48aff, UNIT * (KIND[a.k].boss ? 8 : 3.5), 0.6);
      }
      r.a = a;
      if (r.pip && r.hp !== a.hp) { r.hp = a.hp; r.pip.draw([{ bar: a.hp / a.mhp, color: '#39D5E8' }]); }
      const m = r.mesh;
      if (a.st !== r.st) {
        if ((a.st === 'hold' || a.st === 'pull') && !r.cage) { r.cage = makeCage(H); m.add(r.cage); setTint(m.material, 0.75, 0xffd36a); flare(m.position, 0xffe9a8, UNIT * (KIND[a.k].boss ? 6 : 2.6), 0.35); }
        if (a.st === 'stun') { setTint(m.material, 0.55, 0xffd36a); }
        if (a.st === 'fly') { setTint(m.material, 0); if (r.cage) { m.remove(r.cage); r.cage = null; } }
        if (a.st === 'pull') { r.pull0 = m.position.clone(); }
        if (a.st === 'regroup') m.visible = false; else m.visible = true;
        r.st = a.st;
      }
      if (a.st === 'fly' || a.st === 'stun') {
        alienPos(a, pos);
        if (!reduced) pos.y += Math.sin(now / 420 + a.ph) * 0.3;
        const k = 1 - Math.exp(-dt * 14); m.position.x += (pos.x - m.position.x) * k; m.position.y += (pos.y - m.position.y) * k; m.position.z += (pos.z - m.position.z) * k;
        if (r.shown < 1) { m.position.set(pos.x, pos.y, pos.z); r.shown = 1; }
        m.lookAt(beaconV[a.bi] || beaconV[0]);
        if (!reduced && !KIND[a.k].boss && a.k !== 'invader') m.rotateZ(Math.sin(now / 600 + a.ph) * 0.25);
      } else if (a.st === 'hold') {
        if (r.cage && !reduced) { r.cage.rotation.y += dt * 3; r.cage.rotation.x += dt * 1.3; }
      } else if (a.st === 'pull') {
        const captor = a.by === me.id ? meAv.g : (players.get(a.by) || {}).av && players.get(a.by).av.g;
        const tgt = captor ? tmpW.copy(captor.position).add(new THREE.Vector3(0, 1.6, 0)) : tmpW.set(0, 2, 0);
        const k = 1 - Math.max(0, a.tm) / 0.5;
        if (!reduced) { if (!r.pull0) r.pull0 = m.position.clone(); m.position.lerpVectors(r.pull0, tgt, k * k); m.scale.setScalar(r.s0 * (1 - 0.85 * k)); }
        else { m.material.transparent = true; m.material.opacity = 1 - k; }
      }
      if (r.tintT > 0) { r.tintT -= dt; if (r.tintT <= 0 && a.st === 'fly') setTint(m.material, 0); }
    });
    aliens.forEach((r, id) => {
      if (seen.has(id)) return;
      if (r.st === 'pull' || r.st === 'hold') flare(r.mesh.position, 0xffd36a, UNIT * 2.5, 0.45);
      if (r.pip) { try { r.pip.tex.dispose(); r.pipS.material.dispose(); } catch (e) {} }
      world.remove(r.mesh); try { r.mesh.material.dispose(); } catch (e) {} aliens.delete(id);
    });
  }
  function moveMe(dt, pad) {
    let mx = 0, mz = 0;
    if (keys.w) mz -= 1; if (keys.s) mz += 1; if (keys.a) mx -= 1; if (keys.d) mx += 1;
    if (stick.id !== null) { mx += stick.x; mz += stick.y; }
    if (pad) { mx += pad.mx; mz += pad.my; }
    const turn = 1.9 * dt;
    if (keys.ArrowLeft) P.yaw += turn; if (keys.ArrowRight) P.yaw -= turn;
    if (keys.ArrowUp) P.pitch += turn * 0.7; if (keys.ArrowDown) P.pitch -= turn * 0.7;
    if (pad) { P.yaw -= pad.lx * 2.6 * dt; P.pitch -= pad.ly * 1.8 * dt; }
    P.yaw -= lookDX; P.pitch -= lookDY; lookDX = lookDY = 0;
    P.pitch = Math.max(-0.55, Math.min(1.2, P.pitch));
    const L = Math.hypot(mx, mz); if (L > 1) { mx /= L; mz /= L; }
    const sprint = keys.Shift || L > 0.95 && stick.id !== null ? 1 : 0;
    const sp = (sprint ? 9.5 : 6.5);
    const sy = Math.sin(P.yaw), cy = Math.cos(P.yaw);
    const wx = (mx * cy + mz * sy) * sp, wz = (-mx * sy + mz * cy) * sp;
    const k = 1 - Math.exp(-dt * 12); P.vx += (wx - P.vx) * k; P.vz += (wz - P.vz) * k;
    P.x += P.vx * dt; P.z += P.vz * dt;
    const d = Math.hypot(P.x, P.z), RMAX = 52; if (d > RMAX) { P.x *= RMAX / d; P.z *= RMAX / d; }
    for (let i = 0; i < trees.length; i++) { const t = trees[i], dx = P.x - t[0], dz = P.z - t[1], rr = 0.35 * t[2] + 0.35, dd = Math.hypot(dx, dz); if (dd < rr && dd > 1e-4) { P.x = t[0] + dx / dd * rr; P.z = t[1] + dz / dd * rr; } }
    M.beacons.forEach(b => { const dx = P.x - b[0], dz = P.z - b[1], dd = Math.hypot(dx, dz); if (dd < 1.9 && dd > 1e-4) { P.x = b[0] + dx / dd * 1.9; P.z = b[1] + dz / dd * 1.9; } });
    const gy = groundY(P.x, P.z);
    P.vy -= 22 * dt; P.y += P.vy * dt; if (P.y <= gy) { P.y = gy; P.vy = 0; P.ground = true; }
    P.moving = Math.hypot(P.vx, P.vz) > 0.6 ? (sprint ? 2 : 1) : 0;
  }
  function poseAvatar(av, x, y, z, yaw, speed, dt) {
    av.g.position.set(x, y, z); av.g.rotation.y = yaw;
    av.walk += dt * speed * 1.9;
    const sw = reduced ? Math.sin(av.walk) * 0.25 : Math.sin(av.walk) * 0.6;
    const amt = Math.min(1, speed / 6);
    av.legs[0].rotation.x = sw * amt; av.legs[1].rotation.x = -sw * amt;
    av.body.position.y = reduced ? 0 : Math.abs(Math.sin(av.walk)) * 0.05 * amt;
    av.sh.position.set(0, groundY(x, z) - y + 0.04, 0);
    if (av.bubT > 0) { av.bubT -= dt; if (av.bubT <= 0) av.bubSprite.visible = false; }
  }
  function drawRemotes(now, dt) {
    players.forEach(pl => {
      const b = pl.buf; if (!b.length) return;
      pl.av.g.visible = true;
      const delay = Math.max(100, Math.min(700, pl.gap * 1.5)), rt = now - delay;
      let s0 = b[0], s1 = b[b.length - 1];
      for (let i = 0; i < b.length - 1; i++) if (b[i].t <= rt && b[i + 1].t >= rt) { s0 = b[i]; s1 = b[i + 1]; break; }
      let k = s1.t > s0.t ? (rt - s0.t) / (s1.t - s0.t) : 1; k = Math.max(0, Math.min(1, k));
      if (rt > b[b.length - 1].t) { s0 = s1 = b[b.length - 1]; k = 1; }
      let dy = s1.yaw - s0.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
      const x = s0.x + (s1.x - s0.x) * k, y = s0.y + (s1.y - s0.y) * k, z = s0.z + (s1.z - s0.z) * k, yaw = s0.yaw + dy * k;
      const speed = s1.mv ? (s1.mv === 2 ? 9.5 : 6.5) : 0;
      poseAvatar(pl.av, x, y, z, yaw, speed, dt);
    });
  }
  function updateCamera() {
    const cp = Math.cos(P.pitch);
    fwd.set(-Math.sin(P.yaw) * cp, Math.sin(P.pitch), -Math.cos(P.yaw) * cp);
    right.set(Math.cos(P.yaw), 0, -Math.sin(P.yaw));
    camT.set(P.x, P.y + 1.6, P.z);
    const dist = camera.aspect < 1 ? 5.8 : 4.4;
    camera.position.copy(camT).addScaledVector(fwd, -dist).addScaledVector(right, 1.05); camera.position.y += 0.55;
    const gy = groundY(camera.position.x, camera.position.z) + 0.35; if (camera.position.y < gy) camera.position.y = gy;
    camera.rotation.set(P.pitch, P.yaw, 0, 'YXZ');
  }
  function updateWorld(now, dt) {
    if (!reduced) {
      FX.time.value = now / 1000;
      portals.forEach((p, i) => { p.userData.ring.rotation.z = now / (2600 + i * 300); });
      ship.rotation.y = now / 9000;
      if (sky.userData.clouds) sky.userData.clouds.rotation.y = now / 240000;
    }
    beacons.forEach((B, i) => {
      const s = sim.S.beacons[i] !== undefined ? sim.S.beacons[i] : 100;
      const f = beaconFlash[i] = Math.max(0, beaconFlash[i] - dt * (reduced ? 1.5 : 3));
      const c = new THREE.Color(0x39D5E8).lerp(new THREE.Color(0xff5a6a), Math.min(1, (1 - s / 100) * 0.8 + f * (reduced ? 0.4 : 1)));
      B.dome.material.color.copy(c); B.ring.material.color.copy(c); B.dome.visible = s > 0; B.coreGlow.visible = s > 0;
      B.ring.material.opacity = s > 0 ? 0.9 : 0.25;
      const rs = Math.round(s); if (rs !== B.last) { B.last = rs; B.label.draw([{ text: B.labelText + (s > 0 ? ' · ' + rs : ' · DOWN'), size: 30, bold: true, color: s > 0 ? '#C9A227' : '#ff7a8a' }, { bar: s / 100, color: s > 35 ? '#39D5E8' : '#ff7a8a' }]); }
    });
    flares.forEach(f => { if (f.t <= 0) return; f.t -= dt; const k = Math.max(0, f.t / f.life); f.s.material.opacity = k; f.s.scale.setScalar(f.size * (1.6 - k * 0.6)); if (f.t <= 0) f.s.visible = false; });
    airRings.forEach(a => { if (a.t <= 0) return; a.t -= dt; const k = Math.max(0, a.t / 0.45); a.m.material.opacity = (reduced ? 0.5 : 0.95) * k; if (!reduced) a.m.scale.setScalar(1.5 + (1 - k) * (AIR_RANGE - 1.5)); if (a.t <= 0) a.m.visible = false; });
    beamOf.forEach(b => b.update(dt));
  }
  function updateHud() {
    const S = sim.S, ph = S.phase;
    const w = M.waves[Math.min(S.wave, M.waves.length - 1)];
    $('gglWave').textContent = ph === 'lobby' ? 'LOBBY · ' + M.name.toUpperCase() : ph === 'brief' ? 'THE INVASION IS COMING' : ph === 'between' ? 'WAVE CLEARED' : ph === 'won' ? 'INVASION REPELLED' : ph === 'lost' ? 'THE SHIELD FELL' : w.title;
    $('gglShields').innerHTML = S.beacons.map((s, i) => `<span class="${s <= 0 ? 'down' : s < 35 ? 'low' : ''}" aria-label="Shield ${BEACON_NAMES[i]} ${Math.round(s)} percent"><em>${BEACON_NAMES[i]}</em><i><b style="width:${Math.max(0, s)}%"></b></i></span>`).join('');
    $('gglCount').textContent = 'CAPTURED ' + S.captured + (S.total ? ' / ' + S.total : '');
    $('gglRank').textContent = RANK_NAMES[S.rank] || '';
    const boss = S.aliens.find(a => a.k === 'command' && a.st !== 'regroup');
    const bEl = $('gglBoss'); bEl.hidden = !boss; if (boss) bEl.querySelector('b').style.width = (boss.hp / boss.mhp * 100) + '%';
    $('gglRoom').innerHTML = (netKind === 'off' ? 'PRACTICE · offline' : (room.priv ? 'PRIVATE ROOM · <strong>' + room.code.slice(0, 3) + '-' + room.code.slice(3) + '</strong>' : 'PUBLIC ROOM')) + ' · ' + playerCount() + '/' + room.cap + (netKind === 'local' ? ' · LOCAL TEST' : '');
    const list = [{ id: me.id, n: me.name, c: me.suit }].concat(Array.from(players.values()).map(p => ({ id: p.id, n: p.name, c: p.suit })));
    $('gglSquad').innerHTML = list.map(p => { const st = S.stats[p.id] || [0, 0, 0]; return `<li style="--c:${css(SUITS[p.c].hex)}"><i></i>${nameOf(p.n)}${p.id === me.id ? ' (you)' : ''}${p.id === hostId && netKind !== 'off' ? ' · host' : ''}<span>${st[1]}</span></li>`; }).join('');
    const am = $('gglAirMeter'); am.querySelector('b').style.width = Math.min(100, airT / AIR_RECHARGE * 100) + '%'; am.classList.toggle('ready', airT >= AIR_RECHARGE);
    const c = $('gglCenter');
    if (ph === 'lobby' || ph === 'won' || ph === 'lost') {
      c.hidden = false;
      let h, body;
      if (ph === 'lobby') {
        h = M.name;
        body = '<p>' + (netKind === 'off' ? 'Practice on your own. Nothing is sent anywhere.' : room.priv ? 'Share the invite code <strong>' + room.code.slice(0, 3) + '-' + room.code.slice(3) + '</strong> with your squad. Start when everyone is in.' : (autoStart >= 0 ? 'Starting in ' + Math.ceil(autoStart) + ' s. More Guardians can join any time.' : 'Waiting for another Guardian. You can start now too.')) + '</p>';
      } else {
        h = ph === 'won' ? 'INVASION REPELLED' : 'THE SHIELD FELL';
        body = '<p>' + (ph === 'won' ? 'The whole fleet is held safe in your capture pods. Every creature captured, none harmed.' : 'The invasion broke through. Regroup and try again together.') + '</p><p>Team captures: <strong>' + S.captured + '</strong> of ' + S.total + '</p>' + medalLines();
      }
      const key = h + body;
      if (c.dataset.key !== key) { c.dataset.key = key; centerH.textContent = h; centerBody.innerHTML = body; centerBtn.textContent = ph === 'lobby' ? 'START THE DEFENSE' : 'PLAY AGAIN'; }
    } else { c.hidden = true; c.dataset.key = ''; }
    if (msgT > 0) { msgT -= 0.12; if (msgT <= 0) msgEl.textContent = ''; }
    hud.dataset.phase = ph;
  }
  function medalLines() {
    const S = sim.S, ids = Object.keys(S.stats); if (!ids.length) return '';
    const top = (i) => ids.slice().sort((a, b) => S.stats[b][i] - S.stats[a][i])[0];
    const out = [];
    const c = top(1); if (S.stats[c][1] > 0) out.push('🏅 Top Capturer: ' + nameFor(c) + ' (' + S.stats[c][1] + ')');
    const a = top(2); if (S.stats[a][2] > 0) out.push('🌬️ Shield Keeper: ' + nameFor(a) + ' (' + S.stats[a][2] + ' pushed back)');
    const t = top(0); if (S.stats[t][0] > 0) out.push('🎯 Sharp Eye: ' + nameFor(t) + ' (' + S.stats[t][0] + ' tags)');
    return out.length ? '<ul class="ggl-medals">' + out.map(x => '<li>' + x + '</li>').join('') + '</ul>' : '';
  }
  function loop() {
    if (ended) return;
    frames++;
    const now = performance.now(); let dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (document.hidden) dt = 0;
    if (dt > 0) { const ms = dt * 1000; govAvg = govAvg ? govAvg + (ms - govAvg) * 0.03 : ms; }
    govT += dt; if (govT > 4) { govT = 0; if (govAvg > 24 && gov < GOV.length - 1) { gov++; renderer.setPixelRatio(ratio()); resize(); } else if (govAvg > 0 && govAvg < 13 && gov > 0 && sim.S.phase !== 'wave') { gov--; renderer.setPixelRatio(ratio()); resize(); } }
    const pad = pollPad();
    moveMe(dt, pad);
    fireCd = Math.max(0, fireCd - dt); airT = Math.min(AIR_RECHARGE, airT + dt);
    if ((fireHeld || (pad && pad.fire)) && fireCd <= 0 && canFight()) tryFire();
    poseAvatar(meAv, P.x, P.y, P.z, P.yaw, Math.hypot(P.vx, P.vz), dt);
    updateCamera();
    syncAliens(dt, now);
    drawRemotes(now, dt);
    updateWorld(now, dt);
    hudT += dt; if (hudT > 0.12) { hudT = 0; updateHud(); }
    renderer.render(scene, camera);
    calls = renderer.info.render.calls; tris = renderer.info.render.triangles;
    if (calls > maxCalls) maxCalls = calls; if (tris > maxTris) maxTris = tris;
  }
  renderer.setAnimationLoop(loop);

  function leave(why) {
    if (ended) return; ended = true; endedWhy = why || 'left';
    renderer.setAnimationLoop(null); clearInterval(simTimer);
    try { if (ch) ch.leave(); } catch (e) {} try { if (ad) ad.leave(); } catch (e) {} try { if (conn) conn.close(); } catch (e) {}
    window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKey); window.removeEventListener('pointerup', onUp);
    document.removeEventListener('pointerlockchange', onLock); document.removeEventListener('visibilitychange', onVis);
    try { if (document.pointerLockElement === canvas) document.exitPointerLock(); } catch (e) {}
    try { ro && ro.disconnect(); } catch (e) {} window.removeEventListener('resize', resize);
    disposeScene(scene, T); renderer.dispose(); try { renderer.forceContextLoss(); } catch (e) {}
    canvas.remove(); hud.remove(); audio.close(); active = null;
    try { opts.onEnd && opts.onEnd(endedWhy); } catch (e) {}
  }
  function onPageHide() { leave('left'); }
  window.addEventListener('pagehide', onPageHide, { once: true });

  active = {
    version: VERSION, leave, signal, airBlast, jump, requestStart, fire: tryFire, fireAt,
    look(yaw, pitch) { P.yaw = yaw; if (pitch !== undefined) P.pitch = pitch; },
    moveTo(x, z) { P.x = x; P.z = z; P.y = groundY(x, z); },
    aimAt(id) { const r = aliens.get(id); if (!r) return false; updateCamera(); const d = r.mesh.position.clone().sub(camera.position); P.yaw = Math.atan2(-d.x, -d.z); P.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); updateCamera(); return true; },
    state() {
      const S = sim.S;
      return { version: VERSION, me: me.id, name: nameOf(me.name), isHost, hostId, net: netKind, room: { code: room.code, priv: room.priv, mode: M.id, cap: room.cap },
        players: presence.map(p => p.id), remotes: Array.from(players.values()).map(p => ({ id: p.id, name: nameOf(p.name), visible: p.av.g.visible, x: +p.av.g.position.x.toFixed(2), z: +p.av.g.position.z.toFixed(2), bubble: p.av.bubSprite.visible })),
        pos: { x: P.x, y: P.y, z: P.z }, phase: S.phase, wave: S.wave, beacons: S.beacons.slice(), captured: S.captured, total: S.total, rank: S.rank, stats: JSON.parse(JSON.stringify(S.stats)),
        aliens: S.aliens.map(a => ({ id: a.id, k: a.k, st: a.st, hp: a.hp, t: +a.t.toFixed(3) })), boss: (S.aliens.find(a => a.k === 'command') || null) && { hp: S.aliens.find(a => a.k === 'command').hp },
        frames, calls, tris, maxCalls, maxTris, dpr: ratio(), govAvgMs: Math.round(govAvg * 10) / 10, reduced, touch: !!touch, ended, endedWhy, autoStart, sendHz: +(1000 / sendInterval()).toFixed(2), airReady: airT >= AIR_RECHARGE };
    },
    _sim: sim
  };
  await joinNet();
  if (netKind === 'off') say('Practice: press START THE DEFENSE when you are ready.');
  return active;
}

/* ===== GALACTIC GO LIVE — ART (GGL-MP 1.0) =====
   GALA♾️ Galactic Media Company · Totally New Technologies.
   The look of Galactic Go Live is the GGXR 2.2 "Alien Invasion · SAWS Capture"
   look. This file is a verbatim copy of the art helpers from
   /galacticgo-xr/galacticgo-xr-invasion.js (main, Dec 9, 2026: materials,
   the GG395 creature models, The Hold cage, portals, sky, forest terrain,
   mothership, Guardian Shield, Proton Blaster model, tiny synth), so the
   multiplayer game never changes or depends on the single-player module.
   Only three small additions are marked "GGL-MP": buildField also returns its
   ground-height function and tree spots (for walking), and the export list.

   It needs the self-hosted three.js that already ships with the site
   (a byte-identical copy of /galacticgo-xr/three.galacticgo.min.js, r187, MIT, in ./vendor/three/ so this folder works on the main site and on its own subdomain). It makes NO network
   requests, writes NO storage, opens no camera and records nothing.
   All textures are painted on canvases at start; no image files. */
import * as THREE from './vendor/three/three.galacticgo.min.js';

function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function tracker() {
  const list = new Set();
  return { add(x) { if (x) list.add(x); return x; }, disposeAll() { list.forEach(x => { try { x.dispose(); } catch (e) {} }); list.clear(); } };
}
function disposeScene(scene, T) {
  scene.traverse(o => {
    if (o.geometry) T.add(o.geometry);
    const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
    mats.forEach(m => { T.add(m); if (m.map) T.add(m.map); });
  });
  T.disposeAll();
  scene.clear();
}
function labelTexture(lines, w, h, bg) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  function draw(ls) {
    g.clearRect(0, 0, w, h);
    if (bg) {
      g.fillStyle = bg; g.beginPath(); if (g.roundRect) g.roundRect(4, 4, w - 8, h - 8, 24); else g.rect(4, 4, w - 8, h - 8); g.fill();
      g.strokeStyle = 'rgba(201,162,39,.9)'; g.lineWidth = 4; g.stroke();
    }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const n = ls.length;
    ls.forEach((L, i) => {
      if (L.bar !== undefined) {
        const bw = w * 0.7, bh = h / (n + 1) * 0.42, bx = (w - bw) / 2, by = h * (i + 1) / (n + 1) - bh / 2;
        g.fillStyle = 'rgba(255,255,255,.15)'; g.fillRect(bx, by, bw, bh);
        g.fillStyle = L.color || '#39D5E8'; g.fillRect(bx, by, bw * Math.max(0, Math.min(1, L.bar)), bh);
        return;
      }
      g.font = (L.bold ? '700 ' : '400 ') + L.size + 'px system-ui, -apple-system, Segoe UI, sans-serif';
      g.fillStyle = L.color || '#fff';
      g.fillText(L.text, w / 2, h * (i + 1) / (n + 1));
    });
    tex.needsUpdate = true;
  }
  draw(lines);
  return { tex, draw };
}

/* ---------- geometry: square prisms and a tiny merger (kept for small flat parts) ---------- */
function boxGeo(w, h, d) {
  const g = new THREE.CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2, 1, 4, 1);
  g.rotateY(Math.PI / 4); g.scale(w, h, d); return g;
}
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();

/* ================= HIGH QUALITY GRAPHICS CORE (GGXR 2.1) =================
   Everything is procedural: geometry is built here, surface detail is drawn by
   small shader additions on three's own Lambert / Basic materials, and the few
   textures (sky, Moon, Earth, clouds, grass, field) are painted on canvases at
   start. No image files, no downloads. Constants used by number because the
   vendored three.js subset does not export them: RepeatWrapping 1000,
   AdditiveBlending 2, ACESFilmicToneMapping 4. */
const REPEAT = 1000, ADD = 2, ACES = 4;
const FX = { time: { value: 0 }, ambHi: { value: new THREE.Color(0x34446e) }, ambLo: { value: new THREE.Color(0x0c101c) } };
const GLSL_NOISE = `
float gg_h(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float gg_n(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(gg_h(i), gg_h(i + vec3(1,0,0)), f.x), mix(gg_h(i + vec3(0,1,0)), gg_h(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(gg_h(i + vec3(0,0,1)), gg_h(i + vec3(1,0,1)), f.x), mix(gg_h(i + vec3(0,1,1)), gg_h(i + vec3(1,1,1)), f.x), f.y), f.z); }
float gg_fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * gg_n(p); p *= 2.03; a *= 0.5; } return s; }
float gg_hex(vec2 p){ p.x *= 1.1547; p.y += mod(floor(p.x), 2.0) * 0.5; p = abs(fract(p) - 0.5); return abs(max(p.x * 1.5 + p.y, p.y * 2.0) - 1.0); }
`;
/* Lit surface: Lambert + hemisphere ambient, fake environment reflection and a
   key-light highlight (metal and glass read as metal and glass), fresnel rim,
   procedural bump (skin, foil) or hull panel lines, per-vertex glow (eyes,
   engines, lights; glow 2 = slow blink, 3 = fast flicker), swimming tentacles,
   and a capture tint. One shader program serves every lit object. */
function hqMat(o) {
  o = o || {};
  const m = new THREE.MeshLambertMaterial({ vertexColors: o.vertexColors !== false, color: o.color !== undefined ? o.color : 0xffffff, map: o.map || null, transparent: !!o.transparent, fog: o.fog !== false });
  const u = {
    uTime: FX.time, uAmbHi: FX.ambHi, uAmbLo: FX.ambLo,
    uGlow: { value: o.glow !== undefined ? o.glow : 2.4 }, uTint: { value: new THREE.Color(0xffd36a) }, uTintAmt: { value: 0 },
    uRim: { value: new THREE.Color(o.rim !== undefined ? o.rim : 0x6fd8ff) }, uRimAmt: { value: o.rimAmt !== undefined ? o.rimAmt : 0.5 },
    uSpec: { value: o.spec !== undefined ? o.spec : 0.3 }, uShine: { value: o.shine || 40 },
    uBump: { value: o.bump || 0 }, uBumpF: { value: o.bumpF || 6 }, uPanel: { value: o.panel || 0 }, uPanelN: { value: o.panelN || 16 },
    uWave: { value: o.wave || 0 }, uPhase: { value: o.phase || 0 }, uWater: { value: o.water || 0 }, uAmb: { value: o.amb !== undefined ? o.amb : 1 }
  };
  m.userData.u = u;
  m.customProgramCacheKey = () => 'ggxr21-hq';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float glow;\nvarying float vGlow;\nvarying vec3 vObj;\nuniform float uTime;\nuniform float uWave;\nuniform float uPhase;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vGlow = glow; vObj = position;
        if (uWave > 0.0 && position.y < -0.1) { float dd = -position.y - 0.1; float aa = atan(position.z, position.x);
          transformed.x += sin(uTime * 3.1 + uPhase + dd * 7.0 + aa * 2.0) * uWave * dd * 1.5;
          transformed.z += cos(uTime * 2.7 + uPhase + dd * 6.0 + aa * 2.0) * uWave * dd * 1.5; }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGlow;\nvarying vec3 vObj;\nuniform float uTime, uGlow, uTintAmt, uRimAmt, uSpec, uShine, uBump, uBumpF, uPanel, uPanelN, uWater, uAmb;\nuniform vec3 uTint, uRim, uAmbHi, uAmbLo;\n' + GLSL_NOISE)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float ggLine = 0.0;
        if (uPanel > 0.0) {
          float ang = (atan(vObj.z, vObj.x) / 6.2831853 + 0.5) * uPanelN; float rr = length(vObj.xz) * uPanelN * 0.28 + vObj.y * uPanelN * 0.45;
          float wa = max(fwidth(ang), 1e-4), wr = max(fwidth(rr), 1e-4);
          float la = 1.0 - smoothstep(0.0, wa * 0.9, 0.5 - abs(fract(ang) - 0.5));
          float lr = 1.0 - smoothstep(0.0, wr * 0.9, 0.5 - abs(fract(rr) - 0.5));
          ggLine = max(la, lr) * uPanel;
          float plate = gg_h(floor(vec3(ang, rr, 3.0)));
          diffuseColor.rgb *= mix(0.88 + 0.22 * plate, 0.62, ggLine);
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, uTint, uTintAmt * 0.65);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (uBump > 0.0) {
          float hh = gg_fbm(vObj * uBumpF);
          vec3 sp0 = -vViewPosition;
          float objPerView = length(dFdx(vObj)) / max(length(dFdx(sp0)), 1e-7);
          float bfade = 1.0 - smoothstep(0.12, 0.45, length(fwidth(vObj)) * uBumpF);
          vec2 dh = vec2(dFdx(hh), dFdy(hh)) * uBump * bfade / max(objPerView, 1e-6);
          vec3 sp = -vViewPosition; vec3 sx = dFdx(sp), sy = dFdy(sp);
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1) * faceDirection;
          vec3 gr = sign(det) * (dh.x * r1 + dh.y * r2);
          normal = normalize(abs(det) * normal - gr);
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float ggBl = vGlow > 2.5 ? (0.75 + 0.25 * sin(uTime * 31.0 + vObj.x * 40.0)) : (vGlow > 1.5 ? (0.35 + 0.65 * step(0.0, sin(uTime * 3.2 + vObj.x * 9.0 + vObj.z * 7.0))) : 1.0);
        totalEmissiveRadiance += diffuseColor.rgb * min(vGlow, 1.0) * uGlow * ggBl + uTint * uTintAmt * 0.55;`)
      .replace('#include <opaque_fragment>', `
        vec3 ggV = normalize(vViewPosition);
        vec3 ggUp = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
        float ggUpN = dot(normal, ggUp);
        outgoingLight += diffuseColor.rgb * mix(uAmbLo, uAmbHi, ggUpN * 0.5 + 0.5) * uAmb;
        float ggFr = pow(1.0 - clamp(dot(normal, ggV), 0.0, 1.0), 3.0);
        float ggSpec = uSpec;
        if (uWater > 0.0) { float w = smoothstep(0.05, 0.2, diffuseColor.b - diffuseColor.g); ggSpec = mix(uSpec * 0.15, uWater, w); }
        vec3 ggR = reflect(-ggV, normal); float ry = dot(ggR, ggUp);
        vec3 ggEnv = mix(vec3(0.03, 0.04, 0.07), mix(vec3(0.32, 0.38, 0.55), vec3(0.08, 0.1, 0.2), smoothstep(0.1, 0.9, ry)), smoothstep(-0.25, 0.05, ry));
        outgoingLight += ggEnv * ggSpec * (0.35 + 0.65 * ggFr) * (1.0 - ggLine * 0.7);
        #if NUM_DIR_LIGHTS > 0
          vec3 ggH = normalize(directionalLights[0].direction + ggV);
          outgoingLight += directionalLights[0].color * pow(max(dot(normal, ggH), 0.0), uShine) * ggSpec * 0.9;
        #endif
        #if NUM_DIR_LIGHTS > 1
          vec3 ggH2 = normalize(directionalLights[1].direction + ggV);
          outgoingLight += directionalLights[1].color * pow(max(dot(normal, ggH2), 0.0), uShine * 0.6) * ggSpec * 0.55;
          outgoingLight += diffuseColor.rgb * directionalLights[1].color * pow(clamp(1.0 - dot(normal, ggV), 0.0, 1.0), 2.0) * max(dot(-ggV, directionalLights[1].direction) * 0.5 + 0.5, 0.0) * 0.35 * uRimAmt;
        #endif
        outgoingLight += uRim * ggFr * uRimAmt * (1.0 - uTintAmt) + uTint * ggFr * uTintAmt * 1.2;
        #include <opaque_fragment>`);
  };
  return m;
}
function setTint(mat, amt, hex) { const u = mat && mat.userData.u; if (!u) return; u.uTintAmt.value = amt; if (hex !== undefined) u.uTint.value.setHex(hex); }

/* Energy surface (unlit, usually additive): fresnel edge, optional hex grid
   (shields), scan bands and fade. Uses the material colour, so a flash is just
   material.color.setHex(). kind: 0 fresnel, 1 hex shield, 2 vertical fade wall. */
function energyMat(o) {
  o = o || {};
  const m = new THREE.MeshBasicMaterial({ color: o.color !== undefined ? o.color : 0x39D5E8, transparent: true, opacity: o.opacity !== undefined ? o.opacity : 1,
    blending: o.additive === false ? 1 : ADD, depthWrite: false, side: o.side !== undefined ? o.side : THREE.DoubleSide, fog: false, toneMapped: false });
  const u = { uTime: FX.time, uKind: { value: o.kind || 0 }, uPow: { value: o.pow || 2.2 }, uMinA: { value: o.minA !== undefined ? o.minA : 0.05 },
              uHexS: { value: new THREE.Vector3(o.hexU || 24, o.hexV || 6, 0) }, uScan: { value: o.scan !== undefined ? o.scan : 1 } };
  m.userData.u = u;
  m.customProgramCacheKey = () => 'ggxr21-energy';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObjE;\nvarying vec3 vNE;\nvarying vec3 vVE;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvObjE = position; vNE = normalize(normalMatrix * normal); vVE = -mvPosition.xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObjE;\nvarying vec3 vNE;\nvarying vec3 vVE;\nuniform float uTime, uKind, uPow, uMinA, uScan;\nuniform vec3 uHexS;\n' + GLSL_NOISE)
      .replace('#include <opaque_fragment>', `
        float fr = pow(1.0 - abs(dot(normalize(vNE), normalize(vVE))), uPow);
        float a = mix(uMinA, 1.0, fr);
        if (uKind > 0.5 && uKind < 1.5) {
          vec3 q = normalize(vObjE); vec2 hp = vec2(atan(q.z, q.x) / 6.2831853 * uHexS.x, acos(clamp(q.y, -1.0, 1.0)) / 3.14159 * uHexS.y);
          float e = gg_hex(hp); float l = 1.0 - smoothstep(0.0, 0.09, e);
          a = a * 0.55 + l * (0.1 + 0.9 * fr);
          a *= 0.8 + 0.2 * sin(uTime * 2.0 + hp.y * 2.5) * uScan;
        } else if (uKind > 1.5) {
          vec2 hp = vec2((atan(vObjE.z, vObjE.x) / 6.2831853 + 0.5) * uHexS.x, vObjE.y * uHexS.y);
          float e = gg_hex(hp); float l = 1.0 - smoothstep(0.0, 0.1, e);
          float h = clamp(vObjE.y + 0.5, 0.0, 1.0);
          a = (0.18 + l * 0.8) * pow(1.0 - h, 1.6) + 0.5 * smoothstep(0.92, 1.0, 1.0 - h);
          a *= 0.75 + 0.25 * sin(uTime * 3.0 - h * 12.0) * uScan;
        }
        diffuseColor.a *= clamp(a, 0.0, 1.0);
        outgoingLight = diffuseColor.rgb;
        #include <opaque_fragment>`);
  };
  return m;
}
/* Portal vortex: a swirling energy tunnel that falls away into a dark core. */
function vortexMat() {
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, side: THREE.DoubleSide, fog: false, depthWrite: false, toneMapped: false });
  m.customProgramCacheKey = () => 'ggxr21-vortex';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = FX.time;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObjV;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjV = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObjV;\nuniform float uTime;\n' + GLSL_NOISE)
      .replace('#include <opaque_fragment>', `
        vec2 p = vObjV.xy / 0.94; float r = length(p); float an = atan(p.y, p.x); float t = uTime;
        float lr = log(r + 0.03);
        float spiral = sin(an * 4.0 - lr * 7.0 + t * 2.6);
        float n = gg_fbm(vec3(cos(an + lr * 1.5 + t * 0.35) * 2.5, sin(an + lr * 1.5 + t * 0.35) * 2.5, lr * 1.6 - t * 0.7));
        float rings = 0.5 + 0.5 * sin(lr * 16.0 + t * 5.0);
        float edge = smoothstep(0.12, 1.0, r);
        vec3 deep = vec3(0.01, 0.0, 0.04);
        vec3 cV = vec3(0.55, 0.18, 1.0), cG = vec3(0.35, 1.0, 0.5);
        vec3 col = mix(cV, cG, smoothstep(0.55, 0.95, n + spiral * 0.18)) * 0.85;
        col *= (0.15 + 0.85 * edge) * (0.45 + 0.4 * rings * edge + 0.45 * n);
        col = mix(deep, col, smoothstep(0.08, 0.55, r));
        col += mix(cV, cG, 0.5) * pow(edge, 10.0) * 0.45 + vec3(0.9, 0.85, 1.0) * pow(edge, 40.0) * 0.35;
        diffuseColor.a = smoothstep(1.0, 0.95, r);
        outgoingLight = col;
        #include <opaque_fragment>`);
  };
  return m;
}

/* ---------- geometry builders ---------- */
function smooth(g) {
  g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, map = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = Math.round(p.getX(i) * 1e4) + ',' + Math.round(p.getY(i) * 1e4) + ',' + Math.round(p.getZ(i) * 1e4);
    let e = map.get(k); if (!e) { e = [0, 0, 0, []]; map.set(k, e); }
    e[0] += n.getX(i); e[1] += n.getY(i); e[2] += n.getZ(i); e[3].push(i);
  }
  map.forEach(e => { if (e[3].length < 2) return; const l = Math.hypot(e[0], e[1], e[2]) || 1; e[3].forEach(i => n.setXYZ(i, e[0] / l, e[1] / l, e[2] / l)); });
  n.needsUpdate = true; return g;
}
/* revolve a profile [[r, y], ...] listed top to bottom around the Y axis */
function lathe(profile, segs) {
  segs = segs || 24; const pos = [], idx = [], n = profile.length;
  for (let i = 0; i <= segs; i++) { const a = i / segs * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a); for (let j = 0; j < n; j++) { const [r, y] = profile[j]; pos.push(r * sa, y, r * ca); } }
  for (let i = 0; i < segs; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j, b = (i + 1) * n + j; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  return smooth(g);
}
/* a tapered tube along points [[x,y,z], ...]; rad(t) gives the radius from 0 (start) to 1 (end) */
function tube(pts, rad, radial) {
  radial = radial || 7; const P = pts.map(p => new THREE.Vector3(p[0], p[1], p[2])), n = P.length, pos = [], idx = [];
  let prevN = null;
  for (let i = 0; i < n; i++) {
    const T = (i < n - 1 ? P[i + 1].clone().sub(P[i]) : P[i].clone().sub(P[i - 1])).normalize();
    if (i > 0 && i < n - 1) T.add(P[i].clone().sub(P[i - 1]).normalize()).normalize();
    let N = prevN ? prevN.clone() : (Math.abs(T.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0));
    N.sub(T.clone().multiplyScalar(N.dot(T))).normalize(); prevN = N;
    const B = new THREE.Vector3().crossVectors(T, N), r = rad(i / (n - 1));
    for (let k = 0; k <= radial; k++) { const a = k / radial * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a); pos.push(P[i].x + r * (ca * N.x + sa * B.x), P[i].y + r * (ca * N.y + sa * B.y), P[i].z + r * (ca * N.z + sa * B.z)); }
  }
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < radial; k++) { const a = i * (radial + 1) + k, b = a + radial + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  return smooth(g);
}
/* a curve sampled from a function f(t) -> [x,y,z] */
function curve(f, n) { const out = []; for (let i = 0; i <= n; i++) out.push(f(i / n)); return out; }
/* a flat slab from a convex polygon [[x,y], ...] (counter-clockwise), thickness along Z */
function slab(poly, th) {
  const pos = [], h = th / 2, n = poly.length;
  for (let i = 1; i < n - 1; i++) { pos.push(poly[0][0], poly[0][1], h, poly[i][0], poly[i][1], h, poly[i + 1][0], poly[i + 1][1], h); pos.push(poly[0][0], poly[0][1], -h, poly[i + 1][0], poly[i + 1][1], -h, poly[i][0], poly[i][1], -h); }
  for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n]; pos.push(a[0], a[1], h, a[0], a[1], -h, b[0], b[1], -h, a[0], a[1], h, b[0], b[1], -h, b[0], b[1], h); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
}
function sph(r, w, h) { return new THREE.SphereGeometry(r, w || 16, h || 12); }
/* displace every vertex along its normal by f(x,y,z) and re-smooth */
function displace(g, f) {
  if (!g.attributes.normal) g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), d = f(x, y, z); p.setXYZ(i, x + n.getX(i) * d, y + n.getY(i) * d, z + n.getZ(i) * d); }
  return smooth(g);
}
/* JS value noise (terrain, textures) */
function vnoise(seed) {
  const r = rng(seed), P = new Float32Array(512); for (let i = 0; i < 512; i++) P[i] = r();
  const h = (x, y) => P[((Math.imul(x, 374761393) ^ Math.imul(y, 668265263)) >>> 0) % 509];
  const n2 = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
  return (x, y, oct) => { let s = 0, a = 0.5, f = 1; for (let i = 0; i < (oct || 4); i++) { s += a * n2(x * f, y * f); f *= 2.03; a *= 0.5; } return s; };
}
/* merge parts into ONE geometry with smooth normals, vertex colours and a glow channel.
   part = [geometry, colour | [top, bottom], glow, position, rotation, scale] */
function mergeHQ(parts) {
  const pos = [], nor = [], col = [], glw = [], idx = []; let off = 0; const c = new THREE.Color(), c2 = new THREE.Color();
  parts.forEach(([g, hex, glow, p, r, s]) => {
    if (!g.attributes.normal) g.computeVertexNormals();
    const gp = g.attributes.position, cnt = gp.count, ts = new Float32Array(cnt);
    if (Array.isArray(hex)) { let lo = Infinity, hi = -Infinity; for (let i = 0; i < cnt; i++) { const y = gp.getY(i); lo = Math.min(lo, y); hi = Math.max(hi, y); } for (let i = 0; i < cnt; i++) ts[i] = hi > lo ? (gp.getY(i) - lo) / (hi - lo) : 1; }
    _m4.compose(_p.fromArray(p || [0, 0, 0]), _q.setFromEuler(_e.set(...(r || [0, 0, 0]))), _s.fromArray(s || [1, 1, 1]));
    g.applyMatrix4(_m4);
    const pa = g.attributes.position.array, na = g.attributes.normal.array;
    for (let i = 0; i < cnt; i++) {
      pos.push(pa[i * 3], pa[i * 3 + 1], pa[i * 3 + 2]); nor.push(na[i * 3], na[i * 3 + 1], na[i * 3 + 2]);
      if (Array.isArray(hex)) { c.set(hex[1]).lerp(c2.set(hex[0]), ts[i]); } else c.set(hex);
      col.push(c.r, c.g, c.b); glw.push(glow || 0);
    }
    if (g.index) { const ia = g.index.array; for (let i = 0; i < ia.length; i++) idx.push(ia[i] + off); } else for (let i = 0; i < cnt; i++) idx.push(i + off);
    off += cnt; g.dispose();
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); out.setAttribute('glow', new THREE.Float32BufferAttribute(glw, 1));
  out.setIndex(idx); out.computeBoundingSphere(); return out;
}
/* old flat merger kept for the preview line helper and tiny decals */
function merge(parts) { return mergeHQ(parts.map(([g, hex, p, r, s]) => [g, hex, 0, p, r, s])); }

/* soft round glow texture for halos and flares (one per scene) */
function glowTexture(T, inner, outer) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, inner || 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,.55)'); gr.addColorStop(0.45, outer || 'rgba(255,255,255,.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = T.add(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function halo(T, tex, color, size, opacity) {
  const s = new THREE.Sprite(T.add(new THREE.SpriteMaterial({ map: tex, color, transparent: true, opacity: opacity !== undefined ? opacity : 1, blending: ADD, depthWrite: false, fog: false, toneMapped: false })));
  s.scale.set(size, size, 1); return s;
}

/* ---------- THE FLEET: the GG395 cast, modelled in 3D (about 1 unit across, facing +Z) ---------- */
export const KINDS = {
  invader:   { glyph: '\uD83D\uDC7E', name: 'Invader',   family: 'creature', hp: 1, size: 1.0, points: 100 },
  squid:     { glyph: '\uD83E\uDD91', name: 'Squid',     family: 'creature', hp: 1, size: 1.0, points: 100 },
  octo:      { glyph: '\uD83D\uDC19', name: 'Octo',      family: 'creature', hp: 1, size: 1.0, points: 100 },
  saucer:    { glyph: '\uD83D\uDEF8', name: 'Saucer',    family: 'craft',    hp: 2, size: 1.2, points: 150 },
  rocket:    { glyph: '\uD83D\uDE80', name: 'Rocket',    family: 'craft',    hp: 2, size: 1.0, points: 150 },
  satellite: { glyph: '\uD83D\uDEF0\uFE0F', name: 'Satellite', family: 'craft', hp: 2, size: 1.1, points: 150 },
  command:   { glyph: '\uD83D\uDEF8', name: 'Command Ship', family: 'craft', hp: 6, size: 3.0, points: 600, boss: true }
};
/* surface look per kind */
const LOOK = {
  invader:   { bump: 0.05, bumpF: 9, spec: 0.35, shine: 28, rim: 0xa8ff7a, rimAmt: 0.55 },
  squid:     { bump: 0.025, bumpF: 7, spec: 0.6, shine: 34, rim: 0xd9a8ff, rimAmt: 0.6, wave: 0.07 },
  octo:      { bump: 0.045, bumpF: 11, spec: 0.5, shine: 30, rim: 0xffa6d2, rimAmt: 0.55, wave: 0.08 },
  saucer:    { panel: 1, panelN: 18, spec: 1.0, shine: 70, rim: 0x9fe8ff, rimAmt: 0.35 },
  rocket:    { panel: 0.55, panelN: 12, spec: 0.85, shine: 60, rim: 0xffd0b0, rimAmt: 0.3 },
  satellite: { bump: 0.025, bumpF: 9, spec: 1.0, shine: 22, rim: 0xffe2a0, rimAmt: 0.3 },
  command:   { panel: 1, panelN: 30, spec: 0.85, shine: 60, rim: 0xff8a9a, rimAmt: 0.22 }
};
function eyes(parts, x, y, z, r, iris, look) {
  [-1, 1].forEach(sx => {
    const ex = sx * x;
    parts.push([sph(r, 18, 14), 0xf6fff0, 0.08, [ex, y, z], null, [1, 1.1, 0.8]]);
    parts.push([sph(r * 0.62, 16, 12), iris, 0.9, [ex + sx * (look || 0), y - r * 0.05, z + r * 0.45], null, [1, 1.15, 0.6]]);
    parts.push([sph(r * 0.34, 12, 10), 0x050608, 0, [ex + sx * (look || 0), y - r * 0.05, z + r * 0.66], null, [1, 1.25, 0.5]]);
    parts.push([sph(r * 0.13, 8, 6), 0xffffff, 1, [ex - r * 0.25, y + r * 0.3, z + r * 0.78]]);
  });
}
function kindGeo(id) {
  const P = Math.PI, parts = [];
  switch (id) {
    case 'invader': {
      const G = [0x9cff6e, 0x2c8a34];
      parts.push([displace(sph(0.4, 40, 30), (x, y, z) => 0.025 * Math.sin(x * 14) * Math.sin(z * 12) + 0.03 * Math.max(0, y)), G, 0, [0, 0.05, 0], null, [1.18, 0.86, 0.98]]);
      parts.push([sph(0.3, 32, 20, 0), [0x7af05a, 0x2a7a30], 0, [0, -0.2, 0.02], null, [1.05, 0.7, 0.95]]);
      // brow plates and armoured shoulders
      [-1, 1].forEach(s => {
        parts.push([sph(0.16, 18, 12), [0x5bd04a, 0x1e5a22], 0, [s * 0.17, 0.25, 0.25], [0, 0, s * -0.35], [1.2, 0.42, 0.7]]);
        parts.push([sph(0.17, 18, 12), [0x6ee058, 0x226a2a], 0, [s * 0.42, 0.04, 0], null, [0.9, 0.75, 0.9]]);
        // arms with pincer claws
        const arm = curve(t => [s * (0.45 + 0.32 * t), 0.02 + 0.28 * Math.sin(t * 2.2), 0.08 + 0.12 * t], 10);
        parts.push([tube(arm, t => 0.075 - 0.035 * t, 10), [0x6ee058, 0x2c8a34], 0]);
        const tip = arm[arm.length - 1];
        parts.push([new THREE.ConeGeometry(0.05, 0.2, 10), 0xd8ffb8, 0, [tip[0] + s * 0.02, tip[1] + 0.08, tip[2]], [0.3, 0, -s * 0.4]]);
        parts.push([new THREE.ConeGeometry(0.045, 0.17, 10), 0xd8ffb8, 0, [tip[0] + s * 0.06, tip[1] - 0.02, tip[2] + 0.04], [1.3, 0, -s * 1.3]]);
        // antennae with blinking bulbs
        const ant = curve(t => [s * (0.12 + 0.2 * t), 0.36 + 0.36 * t - 0.08 * t * t, -0.02 + 0.06 * t], 8);
        parts.push([tube(ant, t => 0.03 - 0.018 * t, 8), 0x4fbf42, 0]);
        const at = ant[ant.length - 1]; parts.push([sph(0.055, 14, 10), 0xd8ff5a, 2, at]);
        // three legs a side
        for (let k = 0; k < 3; k++) {
          const z0 = -0.12 + k * 0.14, leg = curve(t => [s * (0.22 + 0.18 * t), -0.32 - 0.26 * t + 0.08 * Math.sin(t * 3), z0 + 0.04 * t], 7);
          parts.push([tube(leg, t => 0.045 - 0.022 * t, 8), [0x56c846, 0x1d5c22], 0]);
          parts.push([sph(0.035, 10, 8), 0x173f1a, 0, leg[leg.length - 1]]);
        }
      });
      eyes(parts, 0.15, 0.13, 0.3, 0.115, 0x00ffae, 0.01);
      parts.push([sph(0.12, 20, 12), 0x0b1a08, 0, [0, -0.07, 0.36], null, [1.25, 0.28, 0.4]]);
      for (let k = 0; k < 5; k++) parts.push([sph(0.03, 10, 8), 0xb8ff5a, 1, [(k - 2) * 0.11, -0.18 + Math.abs(k - 2) * 0.03, 0.31 - Math.abs(k - 2) * 0.04]]);
      return mergeHQ(parts);
    }
    case 'squid': {
      const C = [0xd8a0ff, 0x5a22b0];
      parts.push([lathe([[0, 0.8], [0.07, 0.74], [0.17, 0.58], [0.25, 0.36], [0.27, 0.18], [0.25, 0.04], [0.2, -0.04]], 32), C, 0]);
      [-1, 1].forEach(s => parts.push([displace(sph(0.24, 20, 12), (x, y) => 0.01 * Math.sin(y * 30)), [0xc58aff, 0x7a3cd0], 0, [s * 0.2, 0.62, -0.02], [0, 0, s * 0.5], [1.1, 0.5, 0.14]]));
      parts.push([sph(0.23, 32, 24), [0xb47aff, 0x5a24a8], 0, [0, -0.1, 0], null, [1, 0.85, 1]]);
      eyes(parts, 0.16, -0.06, 0.15, 0.1, 0xffc42a, 0.02);
      for (let k = 0; k < 10; k++) { const a = k / 10 * P * 2 + 0.3, y = 0.2 + (k % 3) * 0.16; parts.push([sph(0.024, 8, 6), 0x7ff6ff, 2, [Math.sin(a) * (0.27 - (y - 0.2) * 0.35), y, Math.cos(a) * (0.27 - (y - 0.2) * 0.35)]]); }
      for (let k = 0; k < 8; k++) {
        const a = k / 8 * P * 2, ca = Math.cos(a), sa = Math.sin(a);
        const pts = curve(t => [sa * (0.12 + 0.18 * t) + 0.06 * Math.sin(t * 5 + k), -0.22 - 0.62 * t, ca * (0.12 + 0.18 * t) + 0.06 * Math.cos(t * 4 + k)], 12);
        parts.push([tube(pts, t => 0.055 * (1 - t) + 0.006, 8), [0xb06cff, 0xe0b8ff], 0]);
      }
      [-1, 1].forEach(s => {
        const pts = curve(t => [s * (0.06 + 0.12 * t), -0.22 - 0.95 * t, 0.12 + 0.12 * Math.sin(t * 3)], 14);
        parts.push([tube(pts, t => 0.03 + 0.03 * Math.max(0, t - 0.75) * 4 * (1 - t) * 4, 8), [0xa060f0, 0xf0c8ff], 0]);
        parts.push([sph(0.05, 12, 8), 0xf2d2ff, 0.4, pts[pts.length - 2], null, [1, 1.6, 1]]);
      });
      return mergeHQ(parts);
    }
    case 'octo': {
      const C = [0xff8ac0, 0xb8286a];
      parts.push([displace(lathe([[0, 0.66], [0.12, 0.64], [0.25, 0.56], [0.34, 0.4], [0.37, 0.22], [0.34, 0.06], [0.27, -0.06], [0.18, -0.12]], 36), (x, y, z) => 0.012 * Math.sin(x * 22 + y * 9) * Math.sin(z * 18)), C, 0]);
      [-1, 1].forEach(s => parts.push([sph(0.13, 20, 16), [0xff9ccc, 0xd84888], 0, [s * 0.19, 0.08, 0.22]]));
      eyes(parts, 0.19, 0.08, 0.27, 0.095, 0xffe14a, 0.01);
      for (let k = 0; k < 7; k++) { const a = (k - 3) * 0.32; parts.push([sph(0.03 + (k % 2) * 0.012, 10, 8), 0xa81e5a, 0, [Math.sin(a) * 0.33, 0.42 + (k % 3) * 0.05, Math.cos(a) * 0.2 - 0.02], null, [1, 1, 0.4]]); }
      for (let k = 0; k < 8; k++) {
        const a = k / 8 * P * 2 + P / 8, ca = Math.cos(a), sa = Math.sin(a);
        const pts = curve(t => { const r = 0.16 + 0.42 * t, y = -0.08 - 0.42 * t + 0.32 * t * t * t; const tw = 0.25 * Math.sin(t * 4 + k); return [Math.sin(a + tw) * r, y, Math.cos(a + tw) * r]; }, 14);
        parts.push([tube(pts, t => 0.085 * (1 - t) + 0.008, 9), [0xff7ab4, 0xffc0dc], 0]);
        for (let j = 2; j < 12; j += 2) { const q = pts[j], rr = 0.085 * (1 - j / 14) * 0.55; parts.push([sph(rr, 8, 6), 0xffd8e8, 0, [q[0] * 0.98, q[1] - rr * 0.9, q[2] * 0.98], null, [1, 0.6, 1]]); }
      }
      return mergeHQ(parts);
    }
    case 'saucer': {
      parts.push([lathe([[0, 0.17], [0.05, 0.168], [0.14, 0.14], [0.22, 0.1], [0.3, 0.085], [0.52, 0.05], [0.66, 0.008], [0.67, -0.012], [0.56, -0.05], [0.36, -0.1], [0.22, -0.13], [0, -0.14]], 48), [0xe2e9f3, 0x7a8698], 0]);
      parts.push([sph(0.25, 32, 16, 0), [0x9ff8ff, 0x1a7090], 0.55, [0, 0.12, 0], null, [1, 0.72, 1]]);
      parts.push([new THREE.TorusGeometry(0.665, 0.022, 10, 64), 0xf5c542, 0.15, [0, 0, 0], [P / 2, 0, 0]]);
      parts.push([new THREE.TorusGeometry(0.255, 0.018, 8, 40), 0xb8c2d0, 0, [0, 0.105, 0], [P / 2, 0, 0]]);
      for (let k = 0; k < 14; k++) { const a = k / 14 * P * 2; parts.push([sph(0.034, 10, 8), k % 2 ? 0x7dffb0 : 0xffd36a, 2, [Math.sin(a) * 0.6, 0.012, Math.cos(a) * 0.6]]); }
      parts.push([new THREE.TorusGeometry(0.17, 0.03, 10, 40), 0x5ff2ff, 1, [0, -0.13, 0], [P / 2, 0, 0]]);
      parts.push([sph(0.13, 24, 10), 0x9ff8ff, 1, [0, -0.13, 0], null, [1, 0.25, 1]]);
      for (let k = 0; k < 3; k++) { const a = k / 3 * P * 2; parts.push([new THREE.CylinderGeometry(0.035, 0.05, 0.08, 12), 0x5a6478, 0, [Math.sin(a) * 0.4, -0.09, Math.cos(a) * 0.4]]); parts.push([sph(0.03, 10, 6), 0xff9a3a, 3, [Math.sin(a) * 0.4, -0.135, Math.cos(a) * 0.4]]); }
      return mergeHQ(parts);
    }
    case 'command': {
      parts.push([lathe([[0, 0.3], [0.08, 0.29], [0.16, 0.25], [0.22, 0.2], [0.3, 0.17], [0.46, 0.14], [0.5, 0.1], [0.62, 0.07], [0.78, 0.03], [0.82, 0.0], [0.8, -0.03], [0.62, -0.08], [0.5, -0.11], [0.36, -0.16], [0.2, -0.2], [0, -0.22]], 64), [0x8f97b0, 0x3a4058], 0]);
      parts.push([sph(0.22, 32, 16, 0), [0xff7080, 0x8a0a1a], 0.8, [0, 0.24, 0], null, [1, 0.55, 1]]);
      parts.push([new THREE.TorusGeometry(0.81, 0.024, 10, 80), 0xf5c542, 0.2, [0, 0, 0], [P / 2, 0, 0]]);
      parts.push([new THREE.TorusGeometry(0.48, 0.02, 8, 64), 0xb8c2d0, 0, [0, 0.125, 0], [P / 2, 0, 0]]);
      for (let k = 0; k < 20; k++) { const a = k / 20 * P * 2; parts.push([sph(0.026, 10, 8), k % 4 === 0 ? 0xffffff : 0xff4a5a, 2, [Math.sin(a) * 0.8, 0.0, Math.cos(a) * 0.8]]); }
      for (let k = 0; k < 10; k++) { const a = k / 10 * P * 2 + 0.3; parts.push([boxGeo(0.06, 0.02, 0.022), 0x8afcff, 1, [Math.sin(a) * 0.5, 0.135, Math.cos(a) * 0.5], [0, a, 0]]); }
      for (let k = 0; k < 4; k++) {
        const a = k / 4 * P * 2 + P / 4, x = Math.sin(a) * 0.46, z = Math.cos(a) * 0.46;
        parts.push([lathe([[0.07, 0.0], [0.09, -0.04], [0.09, -0.12], [0.06, -0.16], [0, -0.16]], 20), [0x6a728a, 0x2a2e3e], 0, [x, -0.06, z]]);
        parts.push([new THREE.TorusGeometry(0.058, 0.016, 8, 24), 0xff8a3a, 3, [x, -0.225, z], [P / 2, 0, 0]]);
        parts.push([sph(0.055, 14, 8), 0xffb060, 3, [x, -0.225, z], null, [1, 0.35, 1]]);
      }
      for (let k = 0; k < 3; k++) { const a = k / 3 * P * 2; parts.push([slab([[0, 0], [0.34, 0.0], [0.08, 0.16]], 0.025), [0x9aa2ba, 0x50566e], 0, [Math.sin(a) * 0.2, 0.17, Math.cos(a) * 0.2], [0, a - P / 2, 0]]); }
      parts.push([new THREE.CylinderGeometry(0.01, 0.018, 0.3, 8), 0xc8d0dc, 0, [0, 0.46, 0]]);
      parts.push([sph(0.03, 10, 8), 0xff4a5a, 2, [0, 0.62, 0]]);
      parts.push([new THREE.TorusGeometry(0.2, 0.04, 10, 40), 0xff3a4a, 1, [0, -0.22, 0], [P / 2, 0, 0]]);
      parts.push([sph(0.16, 24, 10), 0xff6a7a, 1, [0, -0.22, 0], null, [1, 0.3, 1]]);
      return mergeHQ(parts);
    }
    case 'rocket': {
      parts.push([lathe([[0, 0.7], [0.03, 0.68], [0.08, 0.6], [0.13, 0.5], [0.165, 0.4], [0.17, 0.38]], 32), [0xff5a42, 0xc8261c], 0]);
      parts.push([lathe([[0.17, 0.38], [0.19, 0.2], [0.195, 0.0], [0.188, -0.2], [0.17, -0.34], [0.14, -0.4], [0, -0.4]], 32), [0xf6f8fb, 0xb8c0cc], 0]);
      parts.push([new THREE.TorusGeometry(0.19, 0.014, 8, 40), 0xc8261c, 0, [0, 0.06, 0], [P / 2, 0, 0]]);
      parts.push([new THREE.TorusGeometry(0.065, 0.016, 10, 28), 0xb8c2d0, 0, [0, 0.18, 0.18]]);
      parts.push([sph(0.058, 16, 12), 0x7ff6ff, 0.7, [0, 0.18, 0.17], null, [1, 1, 0.5]]);
      for (let k = 0; k < 3; k++) { const a = k / 3 * P * 2 + P; parts.push([slab([[0, 0.1], [0, -0.3], [0.24, -0.46], [0.22, -0.28]], 0.03), [0xff5a42, 0xa81c14], 0, [Math.sin(a) * 0.17, -0.04, Math.cos(a) * 0.17], [0, a - P / 2, 0]]); }
      parts.push([lathe([[0.09, -0.4], [0.1, -0.44], [0.13, -0.52], [0.145, -0.56], [0.12, -0.56], [0.08, -0.47], [0, -0.46]], 28), 0x4a4e5a, 0]);
      parts.push([lathe([[0.11, -0.55], [0.1, -0.62], [0.06, -0.78], [0, -0.9]], 20), [0xffe08a, 0xff5a1a], 3]);
      return mergeHQ(parts);
    }
    case 'satellite': default: {
      parts.push([lathe([[0, 0.2], [0.2, 0.2], [0.21, 0.18], [0.21, -0.18], [0.2, -0.2], [0, -0.2]], 8), [0xf0c860, 0xa87420], 0, [0, 0, 0], [0, P / 8, 0]]);
      [-1, 1].forEach(s => {
        parts.push([new THREE.CylinderGeometry(0.018, 0.018, 0.22, 8), 0xc8d0dc, 0, [s * 0.3, 0, 0], [0, 0, P / 2]]);
        parts.push([boxGeo(0.74, 0.36, 0.02), 0xc8d0dc, 0, [s * 0.78, 0, 0]]);
        for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) parts.push([boxGeo(0.165, 0.155, 0.026), (i + j) % 2 ? 0x1c3c9a : 0x15307e, 0.06, [s * (0.5 + i * 0.185), -0.08 + j * 0.165, 0]]);
      });
      parts.push([lathe([[0.2, 0.06], [0.17, 0.035], [0.1, 0.012], [0, 0]], 28), 0xf2f4f8, 0, [0, 0.0, 0.24], [P / 2, 0, 0]]);
      parts.push([new THREE.CylinderGeometry(0.008, 0.008, 0.18, 6), 0xc8d0dc, 0, [0, 0, 0.32], [P / 2, 0, 0]]);
      parts.push([sph(0.025, 10, 8), 0x7ff6ff, 1, [0, 0, 0.41]]);
      parts.push([new THREE.CylinderGeometry(0.01, 0.01, 0.34, 6), 0xd8dde6, 0, [0, 0.36, 0]]);
      parts.push([sph(0.035, 10, 8), 0xff4a5a, 2, [0, 0.54, 0]]);
      parts.push([boxGeo(0.14, 0.1, 0.04), 0x2a2e3a, 0, [0, -0.05, -0.22]]);
      return mergeHQ(parts);
    }
  }
}
function creatureMat(id, phase) { const L = LOOK[id] || {}; return hqMat(Object.assign({}, L, { phase: phase || 0 })); }

/* The Hold: a gold energy cage — a geodesic lattice of light, a shimmering shell and two locking rings. */
function holdParts(T) {
  const ico = new THREE.IcosahedronGeometry(0.84, 1), p = ico.attributes.position, seen = new Set(), pts = [], parts = [];
  const key = (i) => Math.round(p.getX(i) * 100) + ',' + Math.round(p.getY(i) * 100) + ',' + Math.round(p.getZ(i) * 100);
  for (let i = 0; i < p.count; i += 3) for (let e = 0; e < 3; e++) {
    const a = i + e, b = i + (e + 1) % 3, ka = key(a), kb = key(b), k = ka < kb ? ka + '|' + kb : kb + '|' + ka;
    if (seen.has(k)) continue; seen.add(k);
    const A = new THREE.Vector3(p.getX(a), p.getY(a), p.getZ(a)), B = new THREE.Vector3(p.getX(b), p.getY(b), p.getZ(b));
    parts.push([tube([[A.x, A.y, A.z], [B.x, B.y, B.z]], () => 0.016, 5), 0xffd36a, 1]);
    if (!pts.some(q => q.distanceTo(A) < 1e-3)) pts.push(A);
  }
  ico.dispose();
  pts.forEach(v => parts.push([sph(0.035, 8, 6), 0xfff2c0, 1, [v.x, v.y, v.z]]));
  parts.push([new THREE.TorusGeometry(0.98, 0.03, 8, 64), 0xffc94a, 1, [0, 0, 0], [Math.PI / 2, 0, 0]]);
  parts.push([new THREE.TorusGeometry(1.02, 0.022, 8, 64), 0xffe9a8, 1, [0, 0, 0], [0.4, 0, 0.5]]);
  const lattice = T.add(mergeHQ(parts));
  const latMat = T.add(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: ADD, depthWrite: false, fog: false, toneMapped: false }));
  const shellGeo = T.add(sph(0.86, 32, 20));
  const shellMat = T.add(energyMat({ color: 0xffc23a, kind: 1, pow: 1.6, minA: 0.08, hexU: 18, hexV: 9 }));
  return { lattice, latMat, shellGeo, shellMat };
}
function makeCage(H) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(H.lattice, H.latMat)); g.add(new THREE.Mesh(H.shellGeo, H.shellMat));
  g.children.forEach(m => { m.renderOrder = 3; });
  return g;
}
/* Portal: an alien ring gate with glowing runes, a swirling vortex and a halo. */
function portalParts(T) {
  const parts = [];
  parts.push([new THREE.TorusGeometry(1, 0.11, 16, 96), [0x8a92a8, 0x3a3f52], 0]);
  parts.push([new THREE.TorusGeometry(0.9, 0.04, 10, 96), 0x7dff6a, 1, [0, 0, 0.03]]);
  parts.push([new THREE.TorusGeometry(1.1, 0.025, 8, 96), 0xb06cff, 1, [0, 0, 0.02]]);
  for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; parts.push([boxGeo(0.12, 0.22, 0.16), [0x9aa2ba, 0x40465a], 0, [Math.cos(a) * 1.08, Math.sin(a) * 1.08, 0], [0, 0, a - Math.PI / 2]]); parts.push([sph(0.035, 8, 6), k % 2 ? 0x7dff6a : 0xd08aff, 2, [Math.cos(a) * 1.2, Math.sin(a) * 1.2, 0.06]]); }
  return { frame: T.add(mergeHQ(parts)), frameMat: T.add(hqMat({ panel: 0.6, panelN: 24, spec: 0.9, shine: 50, rim: 0xb06cff, rimAmt: 0.4 })), disc: T.add(new THREE.RingGeometry(0.0, 0.95, 72, 6)), discMat: T.add(vortexMat()) };
}
function portalSparks(T, tex, size) {
  const r = rng(61), P = [], A = []; for (let i = 0; i < 140; i++) { P.push(r() * 6.283, 0.25 + r() * 1.05, r()); A.push(r()); }
  const geo = T.add(new THREE.BufferGeometry()); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('seed', new THREE.Float32BufferAttribute(A, 1));
  const m = T.add(new THREE.PointsMaterial({ map: tex, color: 0xc89aff, size, sizeAttenuation: true, transparent: true, blending: ADD, depthWrite: false, fog: false, toneMapped: false }));
  m.customProgramCacheKey = () => 'ggxr22-sparks';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = FX.time;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;\nattribute float seed;\nvarying float vK;\nvarying vec3 vCol;')
      .replace('#include <begin_vertex>', `float ph = fract(position.z + uTime * (0.12 + 0.1 * seed));
        float an = position.x - uTime * (0.9 + seed * 0.8) / (0.4 + position.y) - ph * 2.5;
        float rr = position.y * (1.0 - ph * 0.55);
        vec3 transformed = vec3(cos(an) * rr, sin(an) * rr, ph * ph * 2.4);
        vK = sin(ph * 3.14159) * (0.5 + 0.5 * seed);
        vCol = mix(vec3(0.75, 0.45, 1.0), vec3(0.45, 1.0, 0.6), step(0.62, seed));`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vK;\nvarying vec3 vCol;')
      .replace('#include <opaque_fragment>', 'diffuseColor.rgb *= vCol * 2.6; diffuseColor.a *= min(1.0, vK * 1.6);\noutgoingLight = diffuseColor.rgb;\n#include <opaque_fragment>');
  };
  const pts = new THREE.Points(geo, m); pts.frustumCulled = false; pts.renderOrder = 2; return pts;
}
function portalMesh(T, r, PP, tex) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(PP.frame, PP.frameMat);
  const disc = new THREE.Mesh(PP.disc, PP.discMat); disc.renderOrder = 1;
  const glow = halo(T, tex, 0x9a5cff, 4.2, 0.55); glow.renderOrder = 0;
  const rim = halo(T, tex, 0xd8b0ff, 2.6, 0.32); rim.position.z = 0.05; rim.renderOrder = 1;
  g.add(glow); g.add(rim); g.add(disc); g.add(ring); g.add(portalSparks(T, tex, 0.2 * r)); g.scale.setScalar(r); g.userData.ring = ring;
  return g;
}

/* ---------- tiny synth: every sound is made here, no audio files ---------- */
function makeAudio(on, given) {
  let ctx = given || null, enabled = !!on, master = null;
  try { if (!ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) ctx = new AC(); } } catch (e) { ctx = null; }
  try { if (ctx) { master = ctx.createGain(); master.gain.value = 0.16; master.connect(ctx.destination); if (ctx.state === 'suspended') ctx.resume().catch(() => {}); } } catch (e) { ctx = null; }
  function tone(f0, f1, dur, type, vol, delay) {
    if (!ctx || !enabled || !master) return;
    try {
      const t0 = ctx.currentTime + (delay || 0), o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t0); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol || 0.5, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.02);
    } catch (e) {}
  }
  const S = {
    blast() { tone(1200, 320, 0.12, 'square', 0.25); },
    stun() { tone(520, 780, 0.14, 'triangle', 0.4); },
    hold() { tone(660, 0, 0.18, 'sine', 0.5); tone(990, 0, 0.22, 'sine', 0.35, 0.06); },
    capture() { [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0, 0.12, 'triangle', 0.4, i * 0.06)); },
    air() { tone(180, 60, 0.35, 'sawtooth', 0.25); },
    breach() { tone(140, 70, 0.4, 'sawtooth', 0.45); },
    wave() { tone(392, 0, 0.25, 'square', 0.25); tone(523, 0, 0.35, 'square', 0.25, 0.22); },
    win() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0, 0.2, 'triangle', 0.45, i * 0.13)); },
    lose() { [392, 330, 262].forEach((f, i) => tone(f, 0, 0.3, 'triangle', 0.4, i * 0.22)); }
  };
  return {
    play(n) { try { S[n] && S[n](); } catch (e) {} },
    setOn(v) { enabled = !!v; if (enabled && ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); },
    get on() { return enabled; },
    close() { try { if (ctx && !given) ctx.close(); } catch (e) {} }
  };
}


/* ================= SCENES (high quality) ================= */
function canvasTex(T, w, h, paint, opts) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); paint(g, w, h);
  const t = T.add(new THREE.CanvasTexture(c)); if (!(opts && opts.linear)) t.colorSpace = THREE.SRGBColorSpace;
  if (opts && opts.repeat) { t.wrapS = t.wrapT = REPEAT; t.repeat.set(opts.repeat, opts.repeat); }
  if (opts && opts.aniso) t.anisotropy = opts.aniso;
  return t;
}
/* the night sky: gradient, Milky Way, nebula colour, an aurora glow low in the north, and painted faint stars */
function skyTexture(T) {
  return canvasTex(T, 2048, 1024, (g, W, H) => {
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#020309'); gr.addColorStop(0.3, '#050a1c'); gr.addColorStop(0.44, '#0f1c3c'); gr.addColorStop(0.5, '#223660'); gr.addColorStop(0.53, '#141f3a'); gr.addColorStop(1, '#070b16');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const r = rng(11), band = x => H * (0.3 + 0.13 * Math.sin(x / W * Math.PI * 2 + 0.9));
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 2200; i++) {
      const x = r() * W, y = band(x) + (r() - 0.5) * H * 0.14 * (0.4 + r()), rad = 8 + r() * 45;
      const hue = r(); const col = hue < 0.55 ? '150,170,255' : hue < 0.8 ? '190,120,255' : hue < 0.92 ? '90,220,210' : '255,190,150';
      const al = (0.025 + r() * 0.045);
      for (const ox of [0, -W, W]) { const xx = x + ox; if (xx < -rad || xx > W + rad) continue; const gg = g.createRadialGradient(xx, y, 0, xx, y, rad); gg.addColorStop(0, 'rgba(' + col + ',' + al + ')'); gg.addColorStop(1, 'rgba(' + col + ',0)');
      g.fillStyle = gg; g.fillRect(xx - rad, y - rad, rad * 2, rad * 2); }
    }
    g.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 260; i++) {
      const x = r() * W, y = band(x) + (r() - 0.5) * H * 0.05, rad = 6 + r() * 26;
      const al = (0.08 + r() * 0.14);
      for (const ox of [0, -W, W]) { const xx = x + ox; if (xx < -rad || xx > W + rad) continue; const gg = g.createRadialGradient(xx, y, 0, xx, y, rad); gg.addColorStop(0, 'rgba(3,4,12,' + al + ')'); gg.addColorStop(1, 'rgba(3,4,12,0)');
      g.fillStyle = gg; g.fillRect(xx - rad, y - rad, rad * 2, rad * 2); }
    }
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 70; i++) {
      const x = W * 0.08 + r() * W * 0.34, y = H * (0.47 - r() * 0.07), w2 = 14 + r() * 40, h2 = H * (0.03 + r() * 0.08);
      const gg = g.createLinearGradient(0, y - h2, 0, y); gg.addColorStop(0, 'rgba(60,255,190,0)'); gg.addColorStop(0.7, 'rgba(70,255,180,' + (0.04 + r() * 0.05) + ')'); gg.addColorStop(1, 'rgba(120,120,255,0)');
      g.fillStyle = gg; g.fillRect(x, y - h2, w2, h2);
    }
    for (let i = 0; i < 9000; i++) {
      const x = r() * W, yy = r(), y = yy < 0.6 ? yy * H * 0.5 / 0.6 : band(x) + (r() - 0.5) * H * 0.2;
      if (y > H * 0.5) continue; const b = r(); g.fillStyle = 'rgba(' + (200 + (b * 55 | 0)) + ',' + (210 + (r() * 45 | 0)) + ',255,' + (0.15 + b * 0.5) + ')';
      g.fillRect(x, y, b > 0.93 ? 2 : 1, b > 0.93 ? 2 : 1);
    }
    g.globalCompositeOperation = 'source-over';
  });
}
function moonTexture(T) {
  return canvasTex(T, 512, 256, (g, W, H) => {
    g.fillStyle = '#d9d3c4'; g.fillRect(0, 0, W, H);
    const r = rng(5);
    for (let i = 0; i < 26; i++) { const x = r() * W, y = H * 0.2 + r() * H * 0.6, rx = 20 + r() * 60; g.fillStyle = 'rgba(110,108,112,' + (0.18 + r() * 0.25) + ')'; g.beginPath(); g.ellipse(x, y, rx, rx * (0.5 + r() * 0.5), r() * 3, 0, 6.3); g.fill(); }
    for (let i = 0; i < 420; i++) { const x = r() * W, y = r() * H, rr = 1 + Math.pow(r(), 3) * 14;
      g.fillStyle = 'rgba(80,78,80,.35)'; g.beginPath(); g.arc(x, y, rr, 0, 6.3); g.fill();
      g.strokeStyle = 'rgba(255,252,240,.35)'; g.lineWidth = Math.max(0.6, rr * 0.25); g.beginPath(); g.arc(x - rr * 0.15, y - rr * 0.15, rr, 3.4, 5.6); g.stroke(); }
  });
}
function buildSky(T, parent, opts) {
  opts = opts || {};
  const g = new THREE.Group(); parent.add(g);
  const sky = new THREE.Mesh(T.add(new THREE.SphereGeometry(180, 48, 24)), T.add(new THREE.MeshBasicMaterial({ map: skyTexture(T), side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false })));
  sky.renderOrder = -10; g.add(sky);
  const r = rng(7);
  [[600, 1.4, 0.7], [160, 2.4, 0.9], [36, 3.6, 1]].forEach(([n, size, op], li) => {
    const pos = [], col = [], c = new THREE.Color();
    for (let i = 0; i < n; i++) { const th = r() * Math.PI * 2, y = 0.08 + r() * 0.92, rad = Math.sqrt(1 - y * y); pos.push(Math.cos(th) * rad * 170, y * 170, Math.sin(th) * rad * 170);
      const t = r(); c.setHex(t < 0.6 ? 0xffffff : t < 0.8 ? 0xcfe0ff : t < 0.93 ? 0xffe6c0 : 0xffc0b0); col.push(c.r, c.g, c.b); }
    const sg = T.add(new THREE.BufferGeometry()); sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const pts = new THREE.Points(sg, T.add(new THREE.PointsMaterial({ vertexColors: true, size, sizeAttenuation: false, fog: false, transparent: true, opacity: op, depthWrite: false, toneMapped: false })));
    pts.renderOrder = -9; g.add(pts);
  });
  const tex = opts.glowTex || glowTexture(T);
  const moonPos = new THREE.Vector3(-60, 62, -120);
  const moon = new THREE.Mesh(T.add(new THREE.SphereGeometry(5.5, 48, 32)), T.add(new THREE.MeshBasicMaterial({ map: moonTexture(T), color: 0xfff8ea, fog: false, toneMapped: false })));
  moon.position.copy(moonPos); moon.rotation.y = 1.2; g.add(moon);
  const mh = halo(T, tex, 0xbcd0ff, 44, 0.5); mh.position.copy(moonPos).multiplyScalar(0.99); g.add(mh);
  const mh2 = halo(T, tex, 0xffffff, 16, 0.6); mh2.position.copy(moonPos).multiplyScalar(0.985); g.add(mh2);
  // a ringed planet low over the hills
  const pl = new THREE.Mesh(T.add(new THREE.SphereGeometry(9, 40, 24)), T.add(hqMat({ vertexColors: false, color: 0xc7a2ff, bump: 0, spec: 0.1, rim: 0x9ab8ff, rimAmt: 0.8, fog: false, amb: 0.6 })));
  pl.position.set(110, 34, 90); g.add(pl);
  // thin moonlit cloud wisps drifting across the lower sky
  const ct = canvasTex(T, 2048, 256, (cg, W, H) => { cg.clearRect(0, 0, W, H); const rc = rng(17);
    for (let i = 0; i < 700; i++) { const cx = rc() * W, x = cx, y = H * (0.25 + 0.6 * Math.pow(rc(), 0.8)) + Math.sin(cx / W * 18) * H * 0.08, rx = 40 + rc() * 160, ry = 8 + rc() * 26, a = (0.02 + rc() * 0.05) * (0.4 + 0.6 * Math.max(0, Math.sin(cx / W * 6.283 * 3 + 1)));
      for (const ox of [0, -W, W]) { if (x + ox < -rx || x + ox > W + rx) continue; const gr = cg.createRadialGradient(x + ox, y, 0, x + ox, y, rx); gr.addColorStop(0, 'rgba(200,214,255,' + a + ')'); gr.addColorStop(1, 'rgba(200,214,255,0)');
        cg.save(); cg.translate(x + ox, y); cg.scale(1, ry / rx); cg.translate(-(x + ox), -y); cg.fillStyle = gr; cg.fillRect(x + ox - rx, y - rx, rx * 2, rx * 2); cg.restore(); } }
    const fade = cg.createLinearGradient(0, 0, 0, H); fade.addColorStop(0, 'rgba(0,0,0,1)'); fade.addColorStop(0.2, 'rgba(0,0,0,0)'); fade.addColorStop(0.8, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,1)');
    cg.globalCompositeOperation = 'destination-out'; cg.fillStyle = fade; cg.fillRect(0, 0, W, H); cg.globalCompositeOperation = 'source-over'; });
  ct.wrapS = REPEAT;
  const cgeo = T.add(new THREE.CylinderGeometry(168, 168, 70, 96, 1, true)); cgeo.translate(0, 38, 0);
  const clouds = new THREE.Mesh(cgeo, T.add(new THREE.MeshBasicMaterial({ map: ct, transparent: true, depthWrite: false, side: THREE.BackSide, fog: false, toneMapped: false, opacity: 0.7 })));
  clouds.renderOrder = -8; g.add(clouds); g.userData.clouds = clouds;
  const ring = new THREE.Mesh(T.add(new THREE.RingGeometry(12, 19, 96, 1)), T.add(new THREE.MeshBasicMaterial({ color: 0xd8c8ff, transparent: true, opacity: 0.35, side: THREE.DoubleSide, fog: false, depthWrite: false })));
  ring.position.copy(pl.position); ring.rotation.set(1.2, 0.3, 0.2); g.add(ring);
  return g;
}
/* ================= GGXR 2.2 — THE LANDSCAPE =================
   A forest of real tree shapes (layered branch sprays on spruce and fir, leafy
   clumps on broadleaf, poplar and birch), terrain with grass variation, relief
   and detail near you, the home field painted into the same ground (mown
   stripes, lines and end zones, no hard edge), meadow grass tufts, shaded
   mountains with snow, a far tree line, valley mist and fireflies. Everything
   is drawn from one foliage atlas painted on a canvas at start. */
const FIELD_HX = 15, FIELD_HZ = 25;
function fieldDist(x, z) { const fx = Math.max(0, Math.abs(x) - FIELD_HX), fz = Math.max(0, Math.abs(z) - FIELD_HZ); return Math.hypot(fx, fz); }
function terrainHeight(N) {
  return (x, z) => {
    const fd = fieldDist(x, z), d = Math.hypot(x, z);
    const a = Math.min(1, Math.max(0, (fd - 1.5) / 7)), sa = a * a * (3 - 2 * a);
    const micro = (N(x * 0.16 + 5, z * 0.16 - 3, 2) - 0.45) * 0.8 * sa;
    const k = Math.min(1, Math.max(0, (fd - 5) / 22)), s = k * k * (3 - 2 * k);
    return micro + s * (N(x * 0.025, z * 0.025, 4) * 10 - 2.5 + Math.max(0, d - 40) * 0.07);
  };
}
/* tileable value noise, three independent channels (large patches, mid patches, fine) */
function noiseTexture(T) {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), img = g.createImageData(S, S);
  const chan = (cells, seed) => { const r = rng(seed), L = new Float32Array(cells * cells); for (let i = 0; i < L.length; i++) L[i] = r();
    const at = (i, j) => L[((j % cells) + cells) % cells * cells + ((i % cells) + cells) % cells];
    return (x, y) => { const fx = x / S * cells, fy = y / S * cells, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
      return at(i, j) * (1 - su) * (1 - sv) + at(i + 1, j) * su * (1 - sv) + at(i, j + 1) * (1 - su) * sv + at(i + 1, j + 1) * su * sv; }; };
  const A = [chan(4, 1), chan(8, 2), chan(16, 3)], B = [chan(8, 4), chan(16, 5), chan(32, 6)], C = [chan(16, 7), chan(32, 8), chan(64, 9)];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const o = (y * S + x) * 4;
    img.data[o] = 255 * (A[0](x, y) * 0.55 + A[1](x, y) * 0.3 + A[2](x, y) * 0.15);
    img.data[o + 1] = 255 * (B[0](x, y) * 0.55 + B[1](x, y) * 0.3 + B[2](x, y) * 0.15);
    img.data[o + 2] = 255 * (C[0](x, y) * 0.5 + C[1](x, y) * 0.3 + C[2](x, y) * 0.2); img.data[o + 3] = 255; }
  g.putImageData(img, 0, 0);
  const t = T.add(new THREE.CanvasTexture(c)); t.wrapS = t.wrapT = REPEAT; t.anisotropy = 4; return t;
}
/* close-up grass: thousands of short blades, drawn wrapped so the tile has no seams */
function grassDetailTexture(T) {
  return canvasTex(T, 512, 512, (g, W, H) => {
    g.fillStyle = '#80807c'; g.fillRect(0, 0, W, H); const r = rng(19);
    const wrap = (x, y, rad, f) => { for (const ox of [0, -W, W]) for (const oy of [0, -H, H]) { const xx = x + ox, yy = y + oy; if (xx < -rad || xx > W + rad || yy < -rad || yy > H + rad) continue; f(xx, yy); } };
    // clumps of thicker and thinner turf
    for (let i = 0; i < 1600; i++) { const x = r() * W, y = r() * H, rad = 6 + r() * 34, v = r() < 0.5 ? '20,20,20' : '255,255,250', a = 0.06 + r() * 0.16;
      wrap(x, y, rad, (xx, yy) => { const gr = g.createRadialGradient(xx, yy, 0, xx, yy, rad); gr.addColorStop(0, 'rgba(' + v + ',' + a + ')'); gr.addColorStop(1, 'rgba(' + v + ',0)'); g.fillStyle = gr; g.fillRect(xx - rad, yy - rad, rad * 2, rad * 2); }); }
    // blades
    g.lineCap = 'round';
    for (let i = 0; i < 9000; i++) {
      const x = r() * W, y = r() * H, l = 10 + r() * 26, a = -Math.PI / 2 + (r() - 0.5) * 1.3, v = 60 + r() * 195 | 0;
      g.strokeStyle = 'rgba(' + v + ',' + v + ',' + v + ',' + (0.25 + r() * 0.45) + ')'; g.lineWidth = 1.2 + r() * 2.2;
      wrap(x, y, 40, (xx, yy) => { g.beginPath(); g.moveTo(xx, yy); g.quadraticCurveTo(xx + Math.cos(a) * l * 0.5 + (r() - 0.5) * 4, yy + Math.sin(a) * l * 0.5, xx + Math.cos(a) * l, yy + Math.sin(a) * l); g.stroke(); });
    }
  }, { repeat: 1, linear: true, aniso: 8 });
}
/* the home field lines, numbers and end zones (transparent: the turf itself is drawn by the ground shader) */
function fieldMarkTexture(T) {
  return canvasTex(T, 512, 1024, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    g.fillStyle = 'rgba(6,26,12,.42)'; g.fillRect(24, 20, W - 48, H * 0.09 - 20); g.fillRect(24, H * 0.91, W - 48, H * 0.09 - 20);
    g.strokeStyle = 'rgba(244,250,238,.95)'; g.lineWidth = 6; g.strokeRect(24, 20, W - 48, H - 40);
    g.beginPath(); g.moveTo(24, H / 2); g.lineTo(W - 24, H / 2); g.stroke();
    g.beginPath(); g.arc(W / 2, H / 2, W * 0.12, 0, 6.3); g.stroke();
    g.lineWidth = 4; g.beginPath(); g.moveTo(24, H * 0.09); g.lineTo(W - 24, H * 0.09); g.moveTo(24, H * 0.91); g.lineTo(W - 24, H * 0.91); g.stroke();
    for (let i = 1; i < 10; i++) { const y = H * 0.09 + i * H * 0.082; g.beginPath(); g.moveTo(40, y); g.lineTo(70, y); g.moveTo(W - 70, y); g.lineTo(W - 40, y); g.stroke(); }
    g.fillStyle = 'rgba(201,162,39,.92)'; g.font = '700 46px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.save(); g.translate(W / 2, H * 0.05); g.fillText('GALACTIC GO', 0, 0); g.restore();
    g.save(); g.translate(W / 2, H * 0.95); g.rotate(Math.PI); g.fillText('GALACTIC GO', 0, 0); g.restore();
    g.strokeStyle = 'rgba(201,162,39,.85)'; g.lineWidth = 5; g.beginPath(); g.arc(W / 2, H / 2, W * 0.05, 0, 6.3); g.stroke();
  }, { aniso: 8 });
}
/* one foliage atlas: spruce spray, leaf clump, bark, grass tuft, birch bark, dense needle patch */
const ATL = { needle: [0, 0.5, 0.5, 1], leaf: [0.5, 0.5, 1, 1], bark: [0.07, 0, 0.5, 0.5], tuft: [0.5, 0.25, 1, 0.5], birch: [0.5, 0, 1, 0.25], dense: [0.005, 0.445, 0.055, 0.495] };
function foliageAtlas(T) {
  return canvasTex(T, 1024, 1024, (g) => {
    const r = rng(101);
    g.clearRect(0, 0, 1024, 1024);
    // --- spruce spray (0..512, 0..512): a twig with side shoots, needles everywhere, light new growth at the tips
    const needle = (x, y, a, l, col) => { g.strokeStyle = col; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); };
    const shade = (k, tip) => { const v = 0.55 + r() * 0.45; return tip ? 'rgb(' + (95 * v + 40 | 0) + ',' + (150 * v + 30 | 0) + ',' + (70 * v | 0) + ')' : 'rgb(' + (28 * v + 10 * k | 0) + ',' + (70 * v + 40 * k | 0) + ',' + (38 * v + 10 * k | 0) + ')'; };
    const twig = (x0, y0, a0, L, depth, w) => {
      let x = x0, y = y0, a = a0; const n = Math.max(4, L / 7 | 0);
      for (let i = 0; i < n; i++) {
        const t = i / n, nx = x + Math.cos(a) * L / n, ny = y + Math.sin(a) * L / n;
        g.strokeStyle = 'rgba(70,48,30,.9)'; g.lineWidth = Math.max(1, w * (1 - t)); g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
        const nl = (depth ? 15 : 18) * (1 - t * 0.45) * (0.8 + r() * 0.4); g.lineWidth = 2;
        for (let k = 0; k < 5; k++) { const s = r() < 0.5 ? -1 : 1; needle(x + (nx - x) * r(), y + (ny - y) * r(), a + s * (0.55 + r() * 0.7), nl * (0.7 + r() * 0.5), shade(t, t > 0.8 && r() < 0.7)); }
        if (!depth && i > 1 && i < n - 2 && i % 2 === 0) { const s = (i / 2) % 2 ? 1 : -1; twig(x, y, a + s * (0.55 + r() * 0.3), L * (0.42 - t * 0.28) * (0.8 + r() * 0.4), 1, w * 0.45); }
        x = nx; y = ny; a += (r() - 0.5) * 0.08;
      }
    };
    g.lineCap = 'round';
    twig(10, 256, 0, 480, 0, 7); twig(30, 250, -0.05, 420, 0, 5);
    // --- leaf clump (512..1024, 0..512)
    for (let i = 0; i < 1500; i++) {
      const ang = r() * Math.PI * 2, rad = Math.pow(r(), 0.6) * 225 * (0.82 + 0.18 * Math.sin(ang * 5 + 1) + 0.1 * Math.sin(ang * 11)), x = 768 + Math.cos(ang) * rad, y = 256 + Math.sin(ang) * rad * 0.92;
      const k = 1 - rad / 240, v = 0.5 + r() * 0.5, up = y < 256 ? 1.1 : 0.85;
      const ol = r(); g.fillStyle = 'rgb(' + ((30 + 34 * v + 22 * ol) * up | 0) + ',' + ((56 + 64 * v + 8 * ol) * up * (0.8 + 0.2 * k) | 0) + ',' + ((26 + 22 * v) * up | 0) + ')';
      g.save(); g.translate(x, y); g.rotate(r() * 6.28); const L = 9 + r() * 10; g.beginPath(); g.moveTo(-L, 0); g.quadraticCurveTo(0, -L * 0.55, L, 0); g.quadraticCurveTo(0, L * 0.55, -L, 0); g.fill(); g.restore();
    }
    // --- bark (0..512, 512..1024)
    g.fillStyle = '#4a3828'; g.fillRect(0, 512, 512, 512);
    for (let i = 0; i < 700; i++) { const x = r() * 512, y = 512 + r() * 512, l = 20 + r() * 90; g.strokeStyle = r() < 0.5 ? 'rgba(25,16,10,.55)' : 'rgba(120,98,76,.35)'; g.lineWidth = 1 + r() * 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 8, y + l); g.stroke(); }
    // --- dense needle patch (0..64, 512..576) for the inner crown
    g.fillStyle = '#16301c'; g.fillRect(0, 512, 72, 72);
    for (let i = 0; i < 400; i++) { g.strokeStyle = shade(0.3, false); g.lineWidth = 2; const x = r() * 72, y = 512 + r() * 72, a = r() * 6.3; needle(x, y, a, 8, g.strokeStyle); }
    // --- grass tuft (512..1024, 512..768)
    for (let i = 0; i < 90; i++) {
      const bx = 768 + (r() - 0.5) * 300, top = 520 + r() * 120, lean = (r() - 0.5) * 220, w = 3 + r() * 5, v = 0.5 + r() * 0.5, dry = r() < 0.25;
      g.fillStyle = dry ? 'rgb(' + (150 * v | 0) + ',' + (140 * v | 0) + ',' + (70 * v | 0) + ')' : 'rgb(' + (50 * v + 20 | 0) + ',' + (120 * v + 30 | 0) + ',' + (40 * v | 0) + ')';
      g.beginPath(); g.moveTo(bx - w, 768); g.quadraticCurveTo(bx + lean * 0.3, (top + 768) / 2, bx + lean, top); g.quadraticCurveTo(bx + lean * 0.3 + w * 0.6, (top + 768) / 2, bx + w, 768); g.fill();
    }
    for (let i = 0; i < 6; i++) { const x = 640 + r() * 256, y = 560 + r() * 60; g.fillStyle = r() < 0.5 ? 'rgba(235,235,255,.95)' : 'rgba(170,190,255,.95)'; g.beginPath(); g.arc(x, y, 3 + r() * 3, 0, 6.3); g.fill(); }
    // --- birch bark (512..1024, 768..1024)
    g.fillStyle = '#a8a69e'; g.fillRect(512, 768, 512, 256);
    for (let i = 0; i < 160; i++) { const x = 512 + r() * 512, y = 768 + r() * 256; g.fillStyle = 'rgba(30,28,26,' + (0.5 + r() * 0.4) + ')'; g.fillRect(x, y, 8 + r() * 40, 2 + r() * 5); }
  }, { aniso: 4 });
}
/* foliage surface: Lambert + alpha cut-out, crown-shaped normals, hemisphere light, moon-lit edges, a gentle sway */
function foliageMat(T, atlas, o) {
  o = o || {};
  const m = new THREE.MeshLambertMaterial({ map: atlas, vertexColors: true, alphaTest: 0.45, side: THREE.DoubleSide });
  if (o.a2c) m.alphaToCoverage = true;
  const u = { uTime: FX.time, uAmbHi: FX.ambHi, uAmbLo: FX.ambLo, uSway: { value: o.sway !== undefined ? o.sway : 1 }, uRimC: { value: new THREE.Color(o.rim !== undefined ? o.rim : 0x8fb0ff) } };
  m.customProgramCacheKey = () => 'ggxr22-foliage';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float sway;\nuniform float uTime, uSway;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 ggIP = vec3(0.0);
        #ifdef USE_INSTANCING
          ggIP = instanceMatrix[3].xyz;
        #endif
        float ggS = sway * uSway;
        transformed.x += sin(uTime * 1.3 + ggIP.x * 0.31 + ggIP.z * 0.17 + position.y) * ggS;
        transformed.z += cos(uTime * 1.07 + ggIP.z * 0.29 + position.y * 1.3) * ggS * 0.7;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uAmbHi, uAmbLo, uRimC;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(vNormal);')
      .replace('#include <opaque_fragment>', `
        vec3 ggV = normalize(vViewPosition);
        vec3 ggUp = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
        outgoingLight += diffuseColor.rgb * mix(uAmbLo, uAmbHi, dot(normal, ggUp) * 0.5 + 0.5) * 0.65;
        float ggFr = pow(1.0 - clamp(abs(dot(normal, ggV)), 0.0, 1.0), 2.5);
        outgoingLight += uRimC * diffuseColor.rgb * ggFr * 0.42;
        #include <opaque_fragment>`);
  };
  return T.add(m);
}
/* geometry writer for the foliage builders: position, normal, uv, colour, sway */
function geoWriter() {
  const P = [], N = [], U = [], C = [], S = [], I = [];
  return {
    v(p, n, uv, c, s) { P.push(p[0], p[1], p[2]); const l = Math.hypot(n[0], n[1], n[2]) || 1; N.push(n[0] / l, n[1] / l, n[2] / l); U.push(uv[0], uv[1]); C.push(c, c, c); S.push(s || 0); return P.length / 3 - 1; },
    tri(a, b, c) { I.push(a, b, c); },
    quad(a, b, c, d) { I.push(a, b, c, a, c, d); },
    build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('sway', new THREE.Float32BufferAttribute(S, 1)); g.setIndex(I); g.computeBoundingSphere(); return g; }
  };
}
const atU = (R, u, v) => [R[0] + (R[2] - R[0]) * u, R[1] + (R[3] - R[1]) * v];
function addTrunk(W, h, r0, r1, R, seg, lean) {
  const rows = 5, base = [];
  for (let j = 0; j <= rows; j++) { const t = j / rows, y = h * t, rr = r0 + (r1 - r0) * Math.pow(t, 0.8), ox = (lean || 0) * t * t * h; const row = [];
    for (let k = 0; k <= seg; k++) { const a = k / seg * Math.PI * 2, nx = Math.cos(a), nz = Math.sin(a); row.push(W.v([ox + nx * rr, y, nz * rr], [nx, 0.15, nz], atU(R, k / seg, t * 0.95), 0.55 + 0.45 * t, 0)); }
    base.push(row); }
  for (let j = 0; j < rows; j++) for (let k = 0; k < seg; k++) W.quad(base[j][k], base[j + 1][k], base[j + 1][k + 1], base[j][k + 1]);
}
/* spruce / fir: whorls of drooping, folded branch sprays around a dense dark core */
function coniferGeo(seed, o) {
  const r = rng(seed), W = geoWriter(), H = o.H, R = o.R, S = o.lod ? 2 : 3;
  addTrunk(W, H * 0.92, o.trunk || 0.16, 0.03, ATL.bark, o.lod ? 5 : 7);
  // dense inner core
  const coreSeg = o.lod ? 6 : 9, cy0 = H * 0.16, cy1 = H * 0.97, cR = R * 0.46, ring = [];
  for (let j = 0; j <= 4; j++) { const t = j / 4, y = cy0 + (cy1 - cy0) * t, rr = cR * (1 - t) * (0.85 + 0.3 * r()); const row = [];
    for (let k = 0; k <= coreSeg; k++) { const a = k / coreSeg * Math.PI * 2 + j * 0.4; row.push(W.v([Math.cos(a) * rr, y, Math.sin(a) * rr], [Math.cos(a), 0.6, Math.sin(a)], atU(ATL.dense, k / coreSeg, t), 0.42 + 0.3 * t, 0)); }
    ring.push(row); }
  for (let j = 0; j < 4; j++) for (let k = 0; k < coreSeg; k++) W.quad(ring[j][k], ring[j + 1][k], ring[j + 1][k + 1], ring[j][k + 1]);
  const yc = H * 0.5;
  const normalAt = (p) => [p[0], (p[1] - yc) * 0.45 + 0.35 * Math.hypot(p[0], p[2]) + 0.25, p[2]];
  for (let w = 0; w < o.whorls; w++) {
    const t = w / (o.whorls - 1), y = H * (0.2 + 0.76 * t) + (r() - 0.5) * H * 0.03;
    const L = (R * Math.pow(1 - t, o.shape || 0.9) * (0.82 + 0.36 * r()) + 0.22) * (o.lod ? 1.08 : 1);
    const n = Math.max(3, Math.round(o.per * (1 - t * 0.35))), az0 = r() * 6.28;
    for (let b = 0; b < n; b++) {
      const az = az0 + b / n * Math.PI * 2 + (r() - 0.5) * 0.6, dx = Math.cos(az), dz = Math.sin(az);
      const sx = -dz, sz = dx, roll = (r() - 0.5) * 1.5, cr = Math.cos(roll), sr = Math.sin(roll);
      const droop = L * (o.droop || 0.32) * (0.7 + 0.6 * r()), lift = L * 0.12, width = L * (0.62 + 0.25 * r());
      const ux = sx * cr, uy = sr, uz = sz * cr;            // across-the-spray axis after roll
      const ridge = [-sr * dx * 0, cr, 0];                    // ridge lifts along world up (approx)
      const rows = [];
      for (let i = 0; i <= S; i++) {
        const u = i / S, cx = dx * L * u, cz = dz * L * u, cyy = y + lift * u - droop * u * u;
        const hw = width * 0.5 * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, 0.25 + u * 0.9)));
        const C = [cx, cyy, cz];
        const left = [cx - ux * hw, cyy - uy * hw - hw * 0.18, cz - uz * hw], right = [cx + ux * hw, cyy + uy * hw - hw * 0.18, cz + uz * hw], mid = [cx, cyy + hw * 0.16 * ridge[1], cz];
        const ao = (0.42 + 0.58 * u) * (0.72 + 0.28 * t), sw = 0.05 * L * u * u;
        rows.push([W.v(left, normalAt(left), atU(ATL.needle, 0.02 + 0.96 * u, 0.06), ao, sw), W.v(mid, normalAt(mid), atU(ATL.needle, 0.02 + 0.96 * u, 0.5), ao * 1.05, sw), W.v(right, normalAt(right), atU(ATL.needle, 0.02 + 0.96 * u, 0.94), ao, sw)]);
      }
      for (let i = 0; i < S; i++) { W.quad(rows[i][0], rows[i + 1][0], rows[i + 1][1], rows[i][1]); W.quad(rows[i][1], rows[i + 1][1], rows[i + 1][2], rows[i][2]); }
    }
  }
  // the leader: two crossed upright sprays at the very top
  for (let k = 0; k < 2; k++) { const a = k * Math.PI / 2 + r(), cx = Math.cos(a), cz = Math.sin(a), y0 = H * 0.86, y1 = H * 1.06, hw = R * 0.16;
    const q = [[-cx * hw, y0, -cz * hw], [cx * hw, y0, cz * hw], [cx * hw * 0.2, y1, cz * hw * 0.2], [-cx * hw * 0.2, y1, -cz * hw * 0.2]];
    const ids = [W.v(q[0], [-cx, 0.6, -cz], atU(ATL.needle, 0.3, 0.1), 0.8, 0), W.v(q[1], [cx, 0.6, cz], atU(ATL.needle, 0.3, 0.9), 0.8, 0), W.v(q[2], [cx, 1, cz], atU(ATL.needle, 0.98, 0.6), 1, 0.03), W.v(q[3], [-cx, 1, -cz], atU(ATL.needle, 0.98, 0.4), 1, 0.03)];
    W.quad(ids[0], ids[1], ids[2], ids[3]); }
  return W.build();
}
/* broadleaf / poplar / birch: a trunk with limbs and a crown of leafy clumps (three crossed cards each) */
function broadleafGeo(seed, o) {
  const r = rng(seed), W = geoWriter();
  const barkR = o.birch ? ATL.birch : ATL.bark;
  addTrunk(W, o.trunkH, o.trunk, o.trunk * 0.45, barkR, 7, (r() - 0.5) * 0.1);
  const cy = o.trunkH + o.ry * 0.55, rx = o.rx, ry = o.ry;
  for (let k = 0; k < (o.limbs || 3); k++) { // limbs as thin tapered quads in two planes
    const a = k / (o.limbs || 3) * 6.28 + r(), ex = Math.cos(a) * rx * 0.55, ez = Math.sin(a) * rx * 0.55, y0 = o.trunkH * 0.85, y1 = cy + ry * 0.1, w0 = o.trunk * 0.5;
    for (const pl of [0, 1]) { const px = pl ? -Math.sin(a) : 0, py = pl ? 0 : 1, pz = pl ? Math.cos(a) : 0; void py;
      const ids = [W.v([-px * w0, y0, -pz * w0], [Math.cos(a), 0.3, Math.sin(a)], atU(barkR, 0.2, 0), 0.5, 0), W.v([px * w0, y0, pz * w0], [Math.cos(a), 0.3, Math.sin(a)], atU(barkR, 0.4, 0), 0.5, 0),
        W.v([ex + px * w0 * 0.3, y1, ez + pz * w0 * 0.3], [Math.cos(a), 0.3, Math.sin(a)], atU(barkR, 0.4, 0.9), 0.7, 0.02), W.v([ex - px * w0 * 0.3, y1, ez - pz * w0 * 0.3], [Math.cos(a), 0.3, Math.sin(a)], atU(barkR, 0.2, 0.9), 0.7, 0.02)];
      W.quad(ids[0], ids[1], ids[2], ids[3]); }
  }
  for (let c = 0; c < o.clumps; c++) {
    // points spread through an ellipsoid crown, a little denser at the shell
    let x, y, z; do { x = r() * 2 - 1; y = r() * 2 - 1; z = r() * 2 - 1; } while (x * x + y * y + z * z > 1 || x * x + y * y + z * z < 0.18);
    const px = x * rx, py = cy + y * ry, pz = z * rx, s = o.size * (0.75 + 0.5 * r()) * (1 - 0.25 * Math.max(0, y));
    const ao = 0.5 + 0.5 * (y * 0.5 + 0.5) * (0.6 + 0.4 * Math.hypot(x, z)), sw = 0.05 + 0.04 * (y * 0.5 + 0.5);
    for (let k = 0; k < 3; k++) {
      const e = new THREE.Euler(r() * 3, r() * 3, r() * 3), q = new THREE.Quaternion().setFromEuler(e), ax = new THREE.Vector3(1, 0, 0).applyQuaternion(q), ay = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [px + (ax.x * a + ay.x * b) * s * 0.5, py + (ax.y * a + ay.y * b) * s * 0.5, pz + (ax.z * a + ay.z * b) * s * 0.5]);
      const ids = corners.map((p, i) => W.v(p, [p[0] * 1, (p[1] - cy) * (rx / ry) + rx * 0.35, p[2] * 1], atU(ATL.leaf, i === 0 || i === 3 ? 0.02 : 0.98, i < 2 ? 0.02 : 0.98), ao * (0.85 + 0.15 * r()), sw));
      W.quad(ids[0], ids[1], ids[2], ids[3]);
    }
  }
  return W.build();
}
/* a meadow tuft: three crossed blade cards */
function tuftGeo() {
  const W = geoWriter();
  for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI, cx = Math.cos(a) * 0.5, cz = Math.sin(a) * 0.5;
    const ids = [W.v([-cx, 0, -cz], [0, 1, 0.2], atU(ATL.tuft, 0, 0.02), 0.45, 0), W.v([cx, 0, cz], [0, 1, 0.2], atU(ATL.tuft, 1, 0.02), 0.45, 0), W.v([cx, 1, cz], [0, 1, 0.2], atU(ATL.tuft, 1, 0.98), 1.05, 0.06), W.v([-cx, 1, -cz], [0, 1, 0.2], atU(ATL.tuft, 0, 0.98), 1.05, 0.06)];
    W.quad(ids[0], ids[1], ids[2], ids[3]); }
  return W.build();
}
/* the far tree line: a painted band of tree tops that follows the hills */
function treelineTexture(T) {
  return canvasTex(T, 2048, 256, (g, W, H) => {
    g.clearRect(0, 0, W, H); const r = rng(55);
    const draw = (x, h, w, kind, col) => {
      g.fillStyle = col;
      if (kind) { g.beginPath(); g.ellipse(x, H - h * 0.62, w * 0.6, h * 0.42, 0, 0, 6.3); g.fill(); g.fillRect(x - 3, H - h * 0.3, 6, h * 0.3); return; }
      g.beginPath(); g.moveTo(x, H - h); const steps = 7;
      for (let i = 1; i <= steps; i++) { const t = i / steps; g.lineTo(x + w * 0.5 * t + (r() - 0.5) * 4, H - h + h * t * 0.95 - h * 0.05 * (i % 2)); }
      g.lineTo(x + w * 0.5, H); g.lineTo(x - w * 0.5, H);
      for (let i = steps; i >= 1; i--) { const t = i / steps; g.lineTo(x - w * 0.5 * t + (r() - 0.5) * 4, H - h + h * t * 0.95 - h * 0.05 * (i % 2)); }
      g.closePath(); g.fill();
    };
    for (let pass = 0; pass < 2; pass++) for (let x = -20; x < W + 20; x += 7 + r() * 12) {
      const h = (pass ? 90 : 140) + r() * (pass ? 80 : 100), kind = r() < 0.22 ? 1 : 0, v = pass ? 0.75 + r() * 0.25 : 0.45 + r() * 0.3;
      draw(x, h, h * (kind ? 0.7 : 0.42), kind, 'rgb(' + (22 * v | 0) + ',' + (44 * v | 0) + ',' + (42 * v | 0) + ')');
    }
  }, { aniso: 4 });
}
/* ground surface: grass colour that varies in patches, close-up blades with relief, the home field painted in, portal and shield glow */
function terrainMat(T, o) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, color: 0xffffff });
  const u = { uGP: { value: o.glowPos || [] }, uGC: { value: new THREE.Color(o.glowColor || 0x8a5cff) }, uSC: { value: new THREE.Color(0x39D5E8) }, uSR: { value: o.shieldR || 1 },
    uAmbHi: FX.ambHi, uAmbLo: FX.ambLo, uDet: { value: o.detail }, uNz: { value: o.noise }, uMark: { value: o.mark }, uField: { value: new THREE.Vector3(FIELD_HX, FIELD_HZ, 0) } };
  while (u.uGP.value.length < 4) u.uGP.value.push(new THREE.Vector3(0, -999, 0));
  m.customProgramCacheKey = () => 'ggxr22-terrain';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGP = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGP;\nuniform vec3 uGP[4];\nuniform float uSR;\nuniform vec3 uGC, uSC, uAmbHi, uAmbLo, uField;\nuniform sampler2D uDet, uNz, uMark;\nfloat ggH = 0.0;\nfloat ggInF = 0.0;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 wp = vGP.xz; float vd = length(vViewPosition);
        vec3 nz = texture2D(uNz, wp * 0.011).rgb, nz3 = texture2D(uNz, wp * 0.31 + 0.71).rgb; vec3 nz2 = vec3(nz.b, nz.g * 0.6 + nz3.r * 0.4, nz3.b * 0.5 + nz.r * 0.5);
        float g1 = texture2D(uDet, wp * 1.4).g, g2 = texture2D(uDet, wp * 0.33 + 0.5).g, g3 = 0.35 + 0.5 * nz.r;
        float nearK = 1.0 - smoothstep(3.0, 14.0, vd);
        float grass = mix(mix(g2, g3, 0.4), mix(g2, g1, 0.6), nearK);
        vec3 lush = vec3(0.028, 0.092, 0.018), deep = vec3(0.012, 0.050, 0.013), dry = vec3(0.085, 0.075, 0.026), dirt = vec3(0.048, 0.033, 0.018);
        vec3 gc = mix(lush, deep, smoothstep(0.32, 0.72, nz.r));
        gc = mix(gc, dry, smoothstep(0.52, 0.8, nz2.g) * 0.55);
        gc = mix(gc, dirt, smoothstep(0.66, 0.86, nz.b * 0.55 + nz3.r * 0.45) * 0.6);
        gc *= (0.45 + 1.1 * grass) * (0.75 + 0.5 * nz3.g);
        vec2 fq = abs(wp) - uField.xy; ggInF = 1.0 - smoothstep(-0.6, 1.4, max(fq.x, fq.y) + (nz3.b - 0.5) * 1.2);
        float sv = wp.y / 10.0 + 0.5; float tri = abs(fract(sv) * 2.0 - 1.0); float fw = max(fwidth(sv) * 2.0, 1e-4);
        float stripe = smoothstep(0.5 - fw, 0.5 + fw, tri);
        vec3 turf = mix(vec3(0.022, 0.078, 0.02), vec3(0.036, 0.11, 0.029), stripe) * (0.42 + 1.15 * grass) * (0.85 + 0.3 * nz3.g) * (0.68 + 0.5 * nz2.r) * (0.85 + 0.3 * g3);
        turf = mix(turf, turf * vec3(1.25, 1.08, 0.72), smoothstep(0.55, 0.85, nz2.b) * 0.4);
        float wear = (1.0 - smoothstep(1.5, 6.0, length(wp))) * 0.55 + (1.0 - smoothstep(2.0, 7.0, abs(abs(wp.y) - uField.y + 3.0))) * (1.0 - smoothstep(3.0, 9.0, abs(wp.x))) * 0.6;
        turf = mix(turf, mix(dry, dirt, 0.4) * (0.7 + 0.6 * grass), clamp(wear * smoothstep(0.35, 0.75, nz3.r + grass * 0.3), 0.0, 0.85));
        vec2 fuv = vec2((wp.x + uField.x) / (2.0 * uField.x), 1.0 - (wp.y + uField.y) / (2.0 * uField.y));
        vec3 ggC = gc;
        if (ggInF > 0.0) { vec4 mk = texture2D(uMark, fuv); turf = mix(turf, mk.rgb * (0.3 + 0.16 * g1), mk.a * ggInF); ggC = mix(gc, turf, ggInF); }
        diffuseColor.rgb *= ggC;
        ggH = (g1 - 0.5) * 0.004 * nearK + (g2 - 0.5) * 0.012 + (nz3.g - 0.5) * 0.05 * (1.0 - ggInF) + (nz2.r - 0.5) * 0.12 * (1.0 - ggInF);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          float bf = 1.0 - smoothstep(4.0, 26.0, length(vViewPosition));
          vec2 dh = vec2(dFdx(ggH), dFdy(ggH)) * bf;
          vec3 sp = -vViewPosition; vec3 sx = dFdx(sp), sy = dFdy(sp);
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1) * faceDirection;
          normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2));
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        for (int i = 0; i < 4; i++) { vec2 d = vGP.xz - uGP[i].xz; float hh = max(uGP[i].y - vGP.y, 1.0); float q = dot(d, d) / (hh * hh * 1.2); if (q < 9.0) totalEmissiveRadiance += uGC * diffuseColor.rgb * 1.15 * exp(-q); }
        float sd = abs(length(vGP.xz) - uSR); totalEmissiveRadiance += uSC * 0.6 * exp(-sd * sd * 6.0 / (uSR * uSR));
        float pr = length(vGP.xz); totalEmissiveRadiance += diffuseColor.rgb * vec3(0.22, 0.28, 0.42) * exp(-pr * pr / 200.0);`)
      .replace('#include <opaque_fragment>', `outgoingLight += diffuseColor.rgb * mix(uAmbLo, uAmbHi, normal.y * 0.5 + 0.5) * 0.55;
        outgoingLight *= mix(1.0, 0.62, smoothstep(28.0, 110.0, length(vGP.xz)));
        #include <opaque_fragment>`);
  };
  return T.add(m);
}
function buildField(T, parent, y, opts) {
  opts = opts || {};
  const g = new THREE.Group(); g.position.y = y; parent.add(g);
  const N = vnoise(42), hgt = terrainHeight(N), RMAX = 165;
  const r = rng(77), atlas = foliageAtlas(T), fol = foliageMat(T, atlas, { a2c: !!opts.a2c, sway: opts.reduced ? 0 : 1 });
  // ---- where the trees stand: groves picked by noise, never on or next to the home field ----
  const spots = [];
  const place = (n, dMin, dMax, minField, grove) => { const out = []; let guard = 0;
    while (out.length < n && guard++ < n * 40) {
      const a = r() * Math.PI * 2, d = dMin + Math.pow(r(), 0.85) * (dMax - dMin), x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (fieldDist(x, z) < minField) continue;
      if (N(x * 0.045 + 11, z * 0.045 - 4, 2) < grove) continue;
      if (spots.some(s => (s[0] - x) * (s[0] - x) + (s[1] - z) * (s[1] - z) < s[2])) continue;
      out.push([x, z]); spots.push([x, z, 5]);
    } return out; };
  const kinds = [
    { geo: coniferGeo(3, { H: 9.5, R: 2.6, whorls: 12, per: 7, droop: 0.34 }), n: 40, d: [26, 70], f: 7, grove: 0.34, s: [0.75, 1.25] },
    { geo: coniferGeo(8, { H: 7.2, R: 2.9, whorls: 10, per: 7, droop: 0.4, shape: 0.75, trunk: 0.2 }), n: 34, d: [24, 70], f: 6.5, grove: 0.36, s: [0.7, 1.15] },
    { geo: coniferGeo(14, { H: 4.2, R: 1.5, whorls: 8, per: 6, droop: 0.28 }), n: 26, d: [21, 45], f: 5.5, grove: 0.3, s: [0.65, 1.2] },
    { geo: broadleafGeo(21, { trunkH: 3.0, trunk: 0.26, rx: 2.9, ry: 2.4, clumps: 30, size: 2.3, limbs: 4 }), n: 22, d: [24, 75], f: 7, grove: 0.25, s: [0.8, 1.25] },
    { geo: broadleafGeo(27, { trunkH: 2.2, trunk: 0.2, rx: 1.25, ry: 4.2, clumps: 24, size: 1.9, limbs: 3 }), n: 16, d: [26, 80], f: 7, grove: 0.3, s: [0.8, 1.2] },
    { geo: broadleafGeo(33, { trunkH: 3.0, trunk: 0.13, rx: 1.7, ry: 2.4, clumps: 24, size: 1.9, limbs: 3, birch: true }), n: 16, d: [22, 55], f: 6, grove: 0.4, s: [0.8, 1.2] },
    { geo: coniferGeo(41, { H: 9, R: 2.8, whorls: 6, per: 5, droop: 0.34, lod: true }), n: 150, d: [62, 118], f: 30, grove: 0.3, s: [0.8, 1.5] }
  ];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), pp = new THREE.Vector3(), tc = new THREE.Color(), up = new THREE.Vector3(0, 1, 0), trees = [];
  kinds.forEach((K) => {
    const pts = place(K.n, K.d[0], K.d[1], K.f, K.grove);
    const inst = new THREE.InstancedMesh(T.add(K.geo), fol, Math.max(1, pts.length));
    pts.forEach(([x, z], i) => {
      const k = K.s[0] + r() * (K.s[1] - K.s[0]) + Math.max(0, Math.hypot(x, z) - 60) / 140;
      pp.set(x, hgt(x, z) - 0.1, z); q.setFromAxisAngle(up, r() * 6.28); sv.set(k * (0.9 + r() * 0.2), k * (0.88 + r() * 0.28), k * (0.9 + r() * 0.2)); m4.compose(pp, q, sv); inst.setMatrixAt(i, m4);
      const l = 0.68 + r() * 0.4; tc.setRGB(l * (0.9 + r() * 0.2), l, l * (0.85 + r() * 0.22)); inst.setColorAt(i, tc); trees.push([x, z, k]);
    });
    inst.count = pts.length; g.add(inst);
  });
  // ---- terrain: a polar grid, fine under your feet and coarse at the horizon ----
  const NR = 92, NS = 176, pos = [], col = [], idx = [];
  const cR = new THREE.Color(0x8a8c90), cF = new THREE.Color(0x6a7c88), c = new THREE.Color();
  for (let i = 0; i <= NR; i++) { const rr = RMAX * Math.pow(i / NR, 1.75);
    for (let j = 0; j <= NS; j++) { const a = j / NS * Math.PI * 2, x = Math.cos(a) * rr, z = Math.sin(a) * rr, h = hgt(x, z);
      pos.push(x, h, z);
      c.setRGB(1, 1, 1); if (h > 6) c.lerp(cR, Math.min(0.55, (h - 6) * 0.1));
      let ao = 0; for (let t = 0; t < trees.length; t++) { const dx = trees[t][0] - x, dz = trees[t][1] - z, d2 = dx * dx + dz * dz, R2 = 9 * trees[t][2] * trees[t][2]; if (d2 < R2 * 2.2) ao += 0.5 * Math.exp(-d2 / R2); }
      c.multiplyScalar(1 - Math.min(0.55, ao)); c.lerp(cF, Math.min(0.2, Math.max(0, rr - 60) / 200));
      col.push(c.r, c.g, c.b); } }
  for (let i = 0; i < NR; i++) for (let j = 0; j < NS; j++) { const a = i * (NS + 1) + j, b = a + NS + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const geo = T.add(new THREE.BufferGeometry()); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const local = (opts.glowPos || []).map(v => v.clone().sub(new THREE.Vector3(0, y, 0)));
  const noise = noiseTexture(T), detail = grassDetailTexture(T), mark = fieldMarkTexture(T);
  g.add(new THREE.Mesh(geo, terrainMat(T, { glowPos: local, shieldR: opts.shieldR || 1, detail, noise, mark })));
  // ---- meadow grass tufts just off the field and among the trees ----
  const TN = 2600, tufts = new THREE.InstancedMesh(T.add(tuftGeo()), fol, TN); let tn = 0, guard = 0;
  while (tn < TN && guard++ < TN * 12) {
    const x = (r() - 0.5) * 110, z = (r() - 0.5) * 120, fd = fieldDist(x, z), d = Math.hypot(x, z);
    if (fd < 0.8 || d > 58) continue; if (fd < 4 && r() > 0.12 + fd * 0.2) continue; if (fd > 4 && r() > 1.15 - fd / 30) continue;
    if (N(x * 0.09 + 3, z * 0.09, 2) < 0.33 && fd > 1.5) continue;
    const k = 0.32 + r() * 0.42 + Math.min(0.35, fd / 40);
    pp.set(x, hgt(x, z) - 0.03, z); q.setFromAxisAngle(up, r() * 6.28); sv.set(k * (1.1 + r() * 0.8), k * (0.8 + r() * 0.6), k * (1.1 + r() * 0.8)); m4.compose(pp, q, sv); tufts.setMatrixAt(tn, m4);
    const l = 0.48 + r() * 0.34; tc.setRGB(l, l * (0.95 + r() * 0.1), l * 0.8); tufts.setColorAt(tn, tc); tn++;
  }
  tufts.count = tn; g.add(tufts);
  // ---- boulders, half sunk, with moss on top ----
  const rockGeo = T.add(displace(new THREE.IcosahedronGeometry(1, 3), (x, yy, z) => 0.22 * (N(x * 2 + 3, z * 2 + yy, 3) - 0.5)));
  const rp = rockGeo.attributes.position, rc = []; for (let i = 0; i < rp.count; i++) { const yy = rp.getY(i); const moss = Math.max(0, yy - 0.35) * 1.4; rc.push(0.45 - moss * 0.22, 0.45 + moss * 0.05, 0.47 - moss * 0.25); }
  rockGeo.setAttribute('color', new THREE.Float32BufferAttribute(rc, 3));
  const rocks = new THREE.InstancedMesh(rockGeo, T.add(hqMat({ bump: 0.06, bumpF: 5, spec: 0.08, rimAmt: 0.08 })), 46); let rn = 0;
  for (let i = 0; i < 200 && rn < 46; i++) { const a = r() * 6.28, d = 19 + r() * 70, x = Math.cos(a) * d, z = Math.sin(a) * d; if (fieldDist(x, z) < 3) continue;
    const k = 0.25 + Math.pow(r(), 2) * 1.4; pp.set(x, hgt(x, z) - k * 0.35, z); q.setFromEuler(_e.set(r() * 0.4, r() * 6, r() * 0.4)); sv.set(k * (1.1 + r() * 0.5), k * (0.55 + r() * 0.3), k * (0.9 + r() * 0.4)); m4.compose(pp, q, sv); rocks.setMatrixAt(rn, m4);
    tc.setHSL(0.58, 0.06, 0.32 + r() * 0.16); rocks.setColorAt(rn, tc); rn++; }
  rocks.count = rn; g.add(rocks);
  // ---- the far tree line, following the hills ----
  { const tlTex = treelineTexture(T), n = 180, R0 = 120, P2 = [], U2 = [], I2 = [];
    for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, x = Math.cos(a) * R0, z = Math.sin(a) * R0, h0 = hgt(x, z) - 1.5; P2.push(x, h0, z, x, h0 + 19, z); U2.push(i / n * 6, 0, i / n * 6, 1); }
    for (let i = 0; i < n; i++) { const a = i * 2; I2.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const tg = T.add(new THREE.BufferGeometry()); tg.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3)); tg.setAttribute('uv', new THREE.Float32BufferAttribute(U2, 2)); tg.setIndex(I2);
    tlTex.wrapS = REPEAT;
    g.add(new THREE.Mesh(tg, T.add(new THREE.MeshBasicMaterial({ map: tlTex, alphaTest: 0.4, side: THREE.DoubleSide, color: 0x9ab0c0 })))); }
  // ---- mountains: shaded slopes, ridges and snow, fading into the haze ----
  [[132, 26, 11, 0x26324e], [152, 40, 23, 0x1c2742]].forEach(([R0, Hm, sd, hex]) => {
    const M = vnoise(sd), n = 260, rows = 5, P3 = [], C3 = [], I3 = [], base = new THREE.Color(hex), snow = new THREE.Color(0xc8d4ec), rock = new THREE.Color(hex).lerp(new THREE.Color(0x56617e), 0.5), cc = new THREE.Color();
    for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, ridge = Hm * (0.3 + 0.7 * Math.pow(M(i / n * 22, sd, 4), 1.5)) + Hm * 0.22 * Math.abs(Math.sin(i * 0.37));
      for (let j = 0; j <= rows; j++) { const t = j / rows, rr = R0 + 12 * t, yy = -6 + (ridge + 6) * Math.pow(t, 0.8) + (j > 0 && j < rows ? (M(i / n * 60, j * 3 + sd, 3) - 0.5) * Hm * 0.18 : 0);
        P3.push(Math.cos(a) * rr, yy, Math.sin(a) * rr);
        cc.copy(base).lerp(rock, t * 0.8); if (yy > Hm * 0.62) cc.lerp(snow, Math.min(0.85, (yy - Hm * 0.62) / (Hm * 0.2))); C3.push(cc.r, cc.g, cc.b); } }
    for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) { const a = i * (rows + 1) + j, b = a + rows + 1; I3.push(a, b, a + 1, a + 1, b, b + 1); }
    const mg = T.add(new THREE.BufferGeometry()); mg.setAttribute('position', new THREE.Float32BufferAttribute(P3, 3)); mg.setAttribute('color', new THREE.Float32BufferAttribute(C3, 3)); mg.setIndex(I3); mg.computeVertexNormals();
    g.add(new THREE.Mesh(mg, T.add(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: hex, emissiveIntensity: 0.35, side: THREE.DoubleSide }))));
  });
  // ---- valley mist at the foot of the forest ----
  { const mt = canvasTex(T, 64, 128, (gg, Wm, Hm) => { const gr = gg.createLinearGradient(0, 0, 0, Hm); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.55, 'rgba(255,255,255,.55)'); gr.addColorStop(0.85, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,.4)'); gg.fillStyle = gr; gg.fillRect(0, 0, Wm, Hm); });
    [[44, 5, 0.22], [78, 9, 0.3], [108, 14, 0.36]].forEach(([R0, Hh, op]) => {
      const mm = new THREE.Mesh(T.add(new THREE.CylinderGeometry(R0, R0, Hh, 96, 1, true)), T.add(new THREE.MeshBasicMaterial({ map: mt, color: 0x5a6c9a, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, fog: false })));
      mm.position.y = Hh / 2 - 1.2 + (R0 > 60 ? 1.5 : 0); mm.renderOrder = 2; g.add(mm); }); }
  // ---- fireflies along the forest edge ----
  { const fp = [], n = 160; for (let i = 0; i < n; i++) { const a = r() * 6.28, d = 20 + r() * 26, x = Math.cos(a) * d, z = Math.sin(a) * d; if (fieldDist(x, z) < 2) { i--; continue; } fp.push(x, hgt(x, z) + 0.4 + r() * 2.4, z); }
    const fg = T.add(new THREE.BufferGeometry()); fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3));
    const fm = T.add(new THREE.PointsMaterial({ color: 0xd8ff8a, size: 3.2, sizeAttenuation: false, transparent: true, opacity: 0.85, blending: ADD, depthWrite: false, fog: false, toneMapped: false }));
    fm.onBeforeCompile = (sh) => { sh.uniforms.uTime = FX.time; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying float vTw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTw = 0.35 + 0.65 * max(0.0, sin(uTime * 1.7 + position.x * 3.1 + position.z * 1.7));');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTw;').replace('#include <opaque_fragment>', 'diffuseColor.a *= vTw * (1.0 - smoothstep(0.2, 0.5, length(gl_PointCoord - 0.5)));\noutgoingLight = diffuseColor.rgb;\n#include <opaque_fragment>'); };
    fm.customProgramCacheKey = () => 'ggxr22-fireflies';
    const pts = new THREE.Points(fg, fm); g.add(pts); }
  g.userData.hgt = hgt; g.userData.trees = trees; /* GGL-MP: for walking and tree collisions */
  return g;
}
/* the mothership hanging over the field: the Command Ship hull at scale, engine glow and a tractor cone */
function buildMothership(T, parent, pos, scale, tex) {
  const g = new THREE.Group(); g.position.copy(pos); parent.add(g);
  const hull = new THREE.Mesh(T.add(kindGeo('command')), T.add(hqMat(Object.assign({}, LOOK.command, { panel: 0.7, panelN: 40, glow: 3.0, fog: false, rim: 0x6a7aa8, rimAmt: 0.18 }))));
  hull.scale.setScalar(scale); g.add(hull);
  if (tex) {
    const hh = halo(T, tex, 0xff5a6a, scale * 0.55, 0.5); hh.position.y = -0.3 * scale; g.add(hh);
    const hb = halo(T, tex, 0x8a6cff, scale * 3.2, 0.16); hb.position.y = 0.1 * scale; g.add(hb);
  }
  // hull detail: lit window bands on the upper slope, an outer armour band, underside light rings, sensor blisters
  const P = Math.PI, det = [];
  for (let k = 0; k < 64; k++) { const a = k / 64 * P * 2; det.push([boxGeo(0.032, 0.012, 0.012), k % 7 === 0 ? 0xffd27a : 0x9ff0ff, 1, [Math.sin(a) * 0.63, 0.073, Math.cos(a) * 0.63], [0.32, a, 0]]); }
  for (let k = 0; k < 40; k++) { const a = k / 40 * P * 2 + 0.05; det.push([boxGeo(0.026, 0.01, 0.01), 0x9ff0ff, 1, [Math.sin(a) * 0.36, 0.165, Math.cos(a) * 0.36], [0.5, a, 0]]); }
  det.push([new THREE.TorusGeometry(0.71, 0.012, 8, 96), 0x2a3044, 0, [0, 0.045, 0], [P / 2, 0, 0]]);
  det.push([new THREE.TorusGeometry(0.66, 0.008, 6, 96), 0x7affff, 1, [0, -0.085, 0], [P / 2, 0, 0]]);
  det.push([new THREE.TorusGeometry(0.42, 0.007, 6, 80), 0xb48aff, 1, [0, -0.13, 0], [P / 2, 0, 0]]);
  for (let k = 0; k < 8; k++) { const a = k / 8 * P * 2 + 0.2; det.push([sph(0.035, 12, 8), [0xc8d0e0, 0x5a6278], 0, [Math.sin(a) * 0.56, -0.095, Math.cos(a) * 0.56], null, [1, 0.5, 1]]); det.push([sph(0.012, 8, 6), 0xff4a5a, 2, [Math.sin(a) * 0.56, -0.115, Math.cos(a) * 0.56]]); }
  const detail = new THREE.Mesh(T.add(mergeHQ(det)), T.add(hqMat({ panel: 0, spec: 0.7, shine: 60, glow: 2.6, fog: false, rim: 0x6a7aa8, rimAmt: 0.15 })));
  detail.scale.setScalar(scale); g.add(detail);
  if (tex) {
    const lp = [], ls = []; for (let k = 0; k < 32; k++) { const a = k / 32 * P * 2; lp.push(Math.sin(a) * 0.815 * scale, 0, Math.cos(a) * 0.815 * scale); ls.push(k / 32); }
    const lg = T.add(new THREE.BufferGeometry()); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); lg.setAttribute('seed', new THREE.Float32BufferAttribute(ls, 1));
    const lm = T.add(new THREE.PointsMaterial({ map: tex, color: 0xffd0a0, size: scale * 0.14, sizeAttenuation: true, transparent: true, blending: ADD, depthWrite: false, fog: false, toneMapped: false }));
    lm.customProgramCacheKey = () => 'ggxr22-chase';
    lm.onBeforeCompile = (sh) => { sh.uniforms.uTime = FX.time;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;\nattribute float seed;\nvarying float vK;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvK = 0.25 + 0.75 * pow(fract(seed * 4.0 - uTime * 0.6), 6.0);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vK;').replace('#include <opaque_fragment>', 'diffuseColor.a *= vK; diffuseColor.rgb *= 1.0 + vK;\noutgoingLight = diffuseColor.rgb;\n#include <opaque_fragment>'); };
    g.add(new THREE.Points(lg, lm));
    // motes rising through the tractor beam
    const mp = [], r = rng(91); for (let k = 0; k < 90; k++) mp.push(r() * 6.283, r(), r());
    const mg = T.add(new THREE.BufferGeometry()); mg.setAttribute('position', new THREE.Float32BufferAttribute(mp, 3));
    const mm = T.add(new THREE.PointsMaterial({ map: tex, color: 0xb89aff, size: scale * 0.05, sizeAttenuation: true, transparent: true, blending: ADD, depthWrite: false, fog: false, toneMapped: false }));
    mm.customProgramCacheKey = () => 'ggxr22-motes';
    mm.onBeforeCompile = (sh) => { sh.uniforms.uTime = FX.time; sh.uniforms.uS = { value: scale };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uS;\nvarying float vK;').replace('#include <begin_vertex>', `float h = fract(position.y - uTime * 0.05 * (0.6 + position.z));
        float rr = (0.12 + 0.48 * h) * uS * 0.85 * position.z;
        vec3 transformed = vec3(cos(position.x + uTime * 0.2) * rr, -0.2 * uS - h * uS * 1.4, sin(position.x + uTime * 0.2) * rr);
        vK = sin(h * 3.14159);`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vK;').replace('#include <opaque_fragment>', 'diffuseColor.a *= vK * 0.8;\noutgoingLight = diffuseColor.rgb;\n#include <opaque_fragment>'); };
    const motes = new THREE.Points(mg, mm); motes.frustumCulled = false; g.add(motes);
    [0, 1, 2, 3].forEach(k => { const a = k / 4 * P * 2 + P / 4; const e = halo(T, tex, 0xffa050, scale * 0.16, 0.55); e.position.set(Math.sin(a) * 0.46 * scale, -0.24 * scale, Math.cos(a) * 0.46 * scale); g.add(e); });
  }
  const cg = T.add(new THREE.CylinderGeometry(0.12, 0.6, 1, 32, 1, true)); cg.translate(0, -0.5, 0);
  const cone = new THREE.Mesh(cg, T.add(energyMat({ color: 0x9a7cff, kind: 0, pow: 2.6, minA: 0.02, opacity: 0.32 })));
  cone.scale.set(scale, scale * 1.4, scale); cone.position.y = -0.2 * scale; g.add(cone);
  g.userData.hull = hull; return g;
}

/* ---------- Planet Earth for Phone AR: continents, ice, clouds, atmosphere ---------- */
const LAND = [
  [[-168,66],[-162,70],[-156,71],[-140,70],[-128,70],[-115,68],[-95,72],[-85,69],[-80,63],[-94,59],[-90,57],[-82,55],[-79,51],[-79,58],[-73,61],[-64,60],[-60,55],[-56,52],[-66,45],[-70,43],[-70,41],[-75,38],[-76,35],[-81,31],[-80,26],[-82,25],[-83,29],[-90,30],[-94,29],[-97,26],[-97,22],[-95,19],[-91,18],[-87,21],[-88,16],[-84,15],[-83,10],[-80,8],[-78,9],[-82,8],[-86,12],[-92,15],[-98,16],[-105,20],[-110,23],[-112,29],[-110,31],[-115,30],[-117,33],[-121,35],[-124,40],[-124,46],[-123,49],[-128,51],[-133,56],[-137,59],[-145,60],[-152,59],[-158,57],[-165,55],[-160,58],[-165,62]],
  [[-73,78],[-60,82],[-35,83],[-20,80],[-20,72],[-30,68],[-42,60],[-50,62],[-54,67],[-60,75]],
  [[-80,9],[-75,11],[-72,12],[-62,10],[-55,6],[-50,1],[-44,-2],[-35,-5],[-35,-9],[-39,-15],[-41,-22],[-48,-26],[-53,-33],[-58,-38],[-62,-40],[-65,-45],[-68,-50],[-68,-55],[-72,-53],[-75,-48],[-73,-40],[-72,-30],[-70,-18],[-76,-14],[-80,-6],[-81,-2],[-80,1],[-78,4],[-77,8]],
  [[-9,37],[-9,43],[-2,43.5],[-1.5,46.5],[-4.5,48.5],[1.5,50.5],[4,52],[8,54],[8.5,57],[10.5,57.5],[11,59],[5.5,59],[5,62],[10,64],[14,67],[20,70],[26,71],[31,70],[41,67],[44,68],[54,69],[60,70],[68,72],[73,73],[80,73],[88,75],[100,77],[105,78],[113,75],[128,73],[140,72],[150,71],[160,70],[170,70],[180,69],[180,65],[172,61],[163,59],[156,51],[155,57],[143,59],[137,54],[141,52],[140,48],[135,43],[129,41],[129,35],[126,35],[126,38],[122,40],[121,37],[119,35],[122,31],[121,28],[117,23],[110,21],[108,21],[106,18],[109,12],[105,9],[103,10],[100,13],[100,8],[103,2],[104,1],[101,3],[98,8],[98,16],[94,18],[92,22],[88,22],[86,20],[80,15],[78,8],[76,10],[73,17],[72,21],[67,25],[61,25],[57,26],[56,24],[59,22],[52,16],[45,13],[43,15],[39,21],[35,28],[33,31],[35,36],[30,36],[26,38],[26,40],[29,41],[23,40],[23,37],[20,40],[19,42],[13,45],[12,44],[16,41],[16,38],[12,38],[15,40],[11,42],[8,44],[3,43],[0,40],[-1,37],[-5,36]],
  [[-17,21],[-17,15],[-17,12],[-13,8],[-8,4.5],[-2,5],[5,6],[9,4],[9,-1],[12,-5],[13,-12],[12,-17],[15,-27],[18,-34],[20,-35],[26,-34],[31,-29],[35,-24],[35,-19],[40,-15],[40,-10],[39,-5],[43,0],[51,11],[44,11],[43,13],[39,18],[35,25],[33,30],[30,31],[25,32],[20,31],[15,32],[11,34],[10,37],[3,37],[-2,35],[-6,36],[-10,30],[-13,27]],
  [[44,-25],[47,-25],[50,-15],[49,-12],[44,-16]],
  [[114,-22],[114,-26],[115,-34],[118,-35],[124,-34],[131,-31],[135,-35],[138,-34],[140,-38],[146,-39],[150,-37],[153,-32],[153,-25],[146,-19],[142,-11],[141,-17],[136,-12],[132,-11],[129,-15],[125,-14],[122,-18]],
  [[-5,50],[1,51],[2,53],[-2,56],[-2,58],[-5,58.5],[-6,56],[-3,54],[-4,53],[-5,52]], [[-10,52],[-6,52],[-6,55],[-8,55],[-10,54]],
  [[130,31],[132,34],[135,34],[140,35],[141,38],[142,41],[140,41],[139,38],[136,36],[132,35],[130,33]], [[140,42],[145,43],[143,45],[141,45]],
  [[95,5],[98,4],[104,-2],[106,-6],[101,-3],[96,3]], [[109,1],[110,-3],[116,-4],[119,1],[117,7],[113,3]], [[131,-1],[138,-2],[147,-6],[150,-10],[142,-9],[138,-8],[132,-4]], [[105,-6],[114,-7],[114,-8.5],[106,-7]],
  [[172,-34],[175,-37],[178,-38],[175,-41],[172,-41]], [[173,-41],[174,-42],[171,-45],[167,-46],[168,-44]], [[-24,64],[-22,66],[-15,66.5],[-13,65],[-18,63.5]],
  [[-85,22],[-80,23],[-74,20],[-78,20],[-82,22]], [[80,6],[82,7],[80,9.5]], [[120,18],[122,18],[126,7],[122,7]],
  [[-180,-90],[-180,-71],[-150,-76],[-120,-73],[-90,-72],[-60,-64],[-55,-66],[-30,-77],[0,-70],[30,-69],[60,-67],[90,-66],[120,-66],[150,-69],[180,-71],[180,-90]]
];
function earthTextures(T) {
  const W = 1024, H = 512, X = lon => (lon + 180) / 360 * W, Y = lat => (90 - lat) / 180 * H;
  const path = (g, poly) => { g.beginPath(); poly.forEach(([lo, la], i) => i ? g.lineTo(X(lo), Y(la)) : g.moveTo(X(lo), Y(la))); g.closePath(); };
  const day = canvasTex(T, W, H, (g) => {
    const oc = g.createLinearGradient(0, 0, 0, H); oc.addColorStop(0, '#0b2350'); oc.addColorStop(0.5, '#0d3f86'); oc.addColorStop(1, '#0b2350'); g.fillStyle = oc; g.fillRect(0, 0, W, H);
    g.save(); g.shadowColor = 'rgba(40,150,200,.9)'; g.shadowBlur = 14; g.fillStyle = '#1d6a9a'; LAND.forEach(pl => { path(g, pl); g.fill(); }); g.restore();
    const l = g; l.save();
    l.beginPath(); LAND.forEach(pl => { pl.forEach(([lo, la], i) => i ? l.lineTo(X(lo), Y(la)) : l.moveTo(X(lo), Y(la))); l.closePath(); });
    l.fillStyle = '#3d7a37'; l.fill(); l.clip();
    const r = rng(21);
    for (let i = 0; i < 3500; i++) { const x = r() * W, y = r() * H, lat = 90 - y / H * 180, a = Math.abs(lat);
      const dry = (a > 14 && a < 34) ? 0.75 : 0.15; const t = r();
      l.fillStyle = a > 62 ? 'rgba(150,140,120,.35)' : t < dry ? 'rgba(' + (190 + r() * 40 | 0) + ',' + (150 + r() * 40 | 0) + ',' + (90 + r() * 30 | 0) + ',.35)' : 'rgba(' + (30 + r() * 40 | 0) + ',' + (90 + r() * 50 | 0) + ',' + (30 + r() * 20 | 0) + ',.35)';
      l.beginPath(); l.ellipse(x, y, 4 + r() * 16, 3 + r() * 8, r() * 3, 0, 6.3); l.fill(); }
    [[[-20, 30, 35, 16], '#d9b47a'], [[45, 28, 20, 10], '#d8b070'], [[122, -25, 16, 8], '#c8834a'], [[-112, 35, 9, 5], '#b89060'], [[60, 45, 18, 6], '#b8a070'], [[100, 42, 20, 5], '#c0a878']].forEach(([[lo, la, rx, ry], cc]) => { const gg = l.createRadialGradient(X(lo), Y(la), 0, X(lo), Y(la), rx * W / 360); gg.addColorStop(0, cc); gg.addColorStop(1, 'rgba(0,0,0,0)'); l.fillStyle = gg; l.beginPath(); l.ellipse(X(lo), Y(la), rx * W / 360, ry * H / 180, 0, 0, 6.3); l.fill(); });
    l.strokeStyle = 'rgba(110,80,55,.6)'; l.lineWidth = 5; l.lineCap = 'round';
    [[[-120, 60], [-112, 45], [-106, 35], [-104, 25]], [[-75, 5], [-77, -10], [-70, -25], [-71, -45]], [[70, 36], [80, 32], [90, 29], [97, 28]], [[6, 46], [11, 46.5], [15, 47]]].forEach(m => { l.beginPath(); m.forEach(([lo, la], i) => i ? l.lineTo(X(lo), Y(la)) : l.moveTo(X(lo), Y(la))); l.stroke(); });
    l.fillStyle = 'rgba(240,246,255,.95)'; [LAND[1], LAND[LAND.length - 1]].forEach(pl => { path(l, pl); l.fill(); });
    l.restore();
    g.fillStyle = 'rgba(235,242,255,.9)'; g.fillRect(0, 0, W, H * 0.035);
  }, { aniso: 4 });
  const clouds = canvasTex(T, W, H, (g) => {
    const r = rng(33);
    for (let i = 0; i < 1400; i++) { const lat = (r() - 0.5) * 150, band = Math.abs(lat) < 8 || (Math.abs(lat) > 40 && Math.abs(lat) < 65) ? 1 : 0.45; if (r() > band) continue;
      const x = r() * W, y = Y(lat), rx = 6 + r() * 26; const gg = g.createRadialGradient(x, y, 0, x, y, rx); gg.addColorStop(0, 'rgba(255,255,255,' + (0.25 + r() * 0.35) + ')'); gg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gg; g.beginPath(); g.ellipse(x, y, rx * 1.8, rx * 0.7, (r() - 0.5) * 0.6, 0, 6.3); g.fill(); }
  });
  const night = canvasTex(T, W, H, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.save(); g.beginPath(); LAND.slice(0, LAND.length - 1).forEach(pl => { if (pl === LAND[1]) return; pl.forEach(([lo, la], i) => i ? g.lineTo(X(lo), Y(la)) : g.moveTo(X(lo), Y(la))); g.closePath(); }); g.clip();
    const r = rng(44);
    for (let i = 0; i < 260; i++) { const lat = (r() - 0.35) * 110, cx = r() * W, cy = Y(lat), n = 4 + r() * 22 | 0, sp = 3 + r() * 12; const w = Math.abs(lat) > 20 && Math.abs(lat) < 55 ? 1 : 0.5; if (r() > w) continue;
      for (let k = 0; k < n; k++) { const x = cx + (r() - 0.5) * sp * 2, y = cy + (r() - 0.5) * sp, rr = 0.6 + r() * 1.6; g.fillStyle = 'rgba(255,' + (190 + r() * 50 | 0) + ',120,' + (0.5 + r() * 0.5) + ')'; g.beginPath(); g.arc(x, y, rr, 0, 6.3); g.fill(); } }
    g.restore();
  });
  return { day, clouds, night };
}
function nightMat(map) {
  const m = new THREE.MeshBasicMaterial({ map, transparent: true, blending: ADD, depthWrite: false, toneMapped: false, color: 0xffc070 });
  m.customProgramCacheKey = () => 'ggxr22-night';
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWN = normalize(mat3(modelMatrix) * normal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWN;')
      .replace('#include <opaque_fragment>', 'float ggD = dot(normalize(vWN), normalize(vec3(0.6, 1.0, 0.5)));\noutgoingLight = diffuseColor.rgb * smoothstep(0.05, -0.3, ggD) * 1.8;\n#include <opaque_fragment>');
  };
  return m;
}
function buildEarth(T, radius, tex) {
  const g = new THREE.Group();
  const E = earthTextures(T);
  const earth = new THREE.Mesh(T.add(new THREE.SphereGeometry(radius, 96, 64)), T.add(hqMat({ vertexColors: false, map: E.day, spec: 0.5, water: 1.1, shine: 60, rim: 0x6ab8ff, rimAmt: 0.45, amb: 0.7 })));
  g.add(earth);
  const cl = new THREE.Mesh(T.add(new THREE.SphereGeometry(radius * 1.018, 72, 48)), T.add(new THREE.MeshLambertMaterial({ map: E.clouds, transparent: true, depthWrite: false, opacity: 0.95 })));
  g.add(cl);
  const atm = new THREE.Mesh(T.add(new THREE.SphereGeometry(radius * 1.1, 64, 40)), T.add(energyMat({ color: 0x5ab0ff, kind: 0, pow: 3.0, minA: 0.0, side: THREE.FrontSide })));
  g.add(atm);
  if (tex) { const h = halo(T, tex, 0x4a90ff, radius * 4.2, 0.35); g.add(h); }
  // city lights: only on the side of the planet turned away from the sun
  const nl = new THREE.Mesh(T.add(new THREE.SphereGeometry(radius * 1.003, 96, 64)), T.add(nightMat(E.night)));
  earth.add(nl);
  g.userData.surface = earth; g.userData.clouds = cl; g.rotation.z = 0.41;
  return g;
}

/* Guardian Shield: a hex-grid energy wall around the defender plus a glowing floor ring */
function buildShield(T, R, height) {
  const wall = new THREE.Mesh(T.add(new THREE.CylinderGeometry(R, R, 1, 72, 1, true)), T.add(energyMat({ color: 0x39D5E8, kind: 2, hexU: 36, hexV: 36 * height / (2 * Math.PI * R) * 1.6 })));
  wall.scale.y = height; wall.renderOrder = 4;
  const rg = T.add(new THREE.RingGeometry(R * 0.95, R * 1.02, 96, 1)); rg.rotateX(-Math.PI / 2);
  const ring = new THREE.Mesh(rg, T.add(new THREE.MeshBasicMaterial({ color: 0x39D5E8, transparent: true, opacity: 0.85, blending: ADD, depthWrite: false, toneMapped: false, side: THREE.DoubleSide })));
  ring.position.y = -0.5 + 0.004 / height; wall.add(ring);
  wall.userData.place = (y) => { wall.position.y = y + height / 2; };
  return wall;
}
function lightsNight(T, parent) {
  const key = new THREE.DirectionalLight(0xc8d6ff, 2.5); key.position.set(12, 40, 34); parent.add(key);
  const moonRim = new THREE.DirectionalLight(0xbcd0ff, 1.5); moonRim.position.set(-60, 62, -120).normalize().multiplyScalar(50); parent.add(moonRim);
  const fill = new THREE.DirectionalLight(0x8a6cff, 0.55); fill.position.set(0, 50, -30); parent.add(fill);

  FX.ambHi.value.setHex(0x33416a); FX.ambLo.value.setHex(0x0a0d18);
}
/* -------- HEADSET (VR) arena: you stand on the home field; the fleet comes over the trees -------- */
function buildVR(T, scene) {
  const world = new THREE.Group(); scene.add(world);
  scene.background = new THREE.Color(0x05060f);
  scene.fog = new THREE.Fog(0x16223f, 30, 175);
  lightsNight(T, world);
  const tex = glowTexture(T);
  const portalPos = [new THREE.Vector3(0, 9, -24), new THREE.Vector3(-11, 7.5, -19), new THREE.Vector3(11, 7.5, -19), new THREE.Vector3(0, 6, -16)];
  const sky = buildSky(T, world, { glowTex: tex }); buildField(T, world, 0, { glowPos: portalPos, shieldR: 0.9, a2c: true });
  const ship = buildMothership(T, world, new THREE.Vector3(0, 30, -55), 14, tex);
  const PP = portalParts(T);
  const portals = portalPos.map((p, i) => { const g = portalMesh(T, i === 3 ? 1.4 : 1.8, PP, tex); g.position.copy(p); g.lookAt(0, 1.5, 0); world.add(g); return g; });
  const shield = buildShield(T, 0.9, 0.32); shield.userData.place(0.01); world.add(shield);
  return { world, ship, portals, portalPos, shield, glowTex: tex, sky };
}
/* -------- PHONE AR arena: Planet Earth on your floor or table; the fleet dives out of a portal -------- */
function buildAR(T, scene) {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const light = new THREE.DirectionalLight(0xfff4e6, 3.0); light.position.set(0.6, 1, 0.5); scene.add(light);
  const fill = new THREE.DirectionalLight(0x8aa8ff, 0.8); fill.position.set(-0.6, 0.4, -0.5); scene.add(fill);
  FX.ambHi.value.setHex(0x4a5068); FX.ambLo.value.setHex(0x1a1c24);
  const tex = glowTexture(T);
  const eg = buildEarth(T, 0.06, tex); eg.position.set(0, 0.1, 0); root.add(eg);
  const earth = eg; // .position is what the battle aims at
  const moon = new THREE.Mesh(T.add(new THREE.SphereGeometry(0.016, 32, 20)), T.add(hqMat({ vertexColors: false, map: moonTexture(T), spec: 0.05, rimAmt: 0.15 })));
  moon.position.set(0.13, 0.17, 0.04); root.add(moon);
  const orbit = new THREE.Mesh(T.add(new THREE.TorusGeometry(0.137, 0.0007, 6, 128)), T.add(new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.45, toneMapped: false })));
  orbit.position.copy(eg.position); orbit.rotation.x = Math.PI / 2 - 0.25; root.add(orbit);
  const shield = new THREE.Mesh(T.add(new THREE.SphereGeometry(0.088, 64, 40)), T.add(energyMat({ color: 0x39D5E8, kind: 1, pow: 2.0, minA: 0.02, hexU: 30, hexV: 14, opacity: 0.6 })));
  shield.position.copy(eg.position); shield.renderOrder = 4; root.add(shield);
  // the SAWS defence projector the planet hovers over
  const base = new THREE.Mesh(T.add(mergeHQ([
    [lathe([[0, 0.016], [0.1, 0.016], [0.118, 0.012], [0.125, 0.004], [0.125, 0], [0, 0]], 64), [0x3a4258, 0x1c2030], 0],
    [new THREE.TorusGeometry(0.121, 0.0022, 8, 96), 0x39D5E8, 1, [0, 0.013, 0], [Math.PI / 2, 0, 0]],
    [new THREE.TorusGeometry(0.075, 0.0015, 8, 96), 0xC9A227, 1, [0, 0.0165, 0], [Math.PI / 2, 0, 0]],
    [new THREE.TorusGeometry(0.035, 0.004, 8, 48), 0x39D5E8, 1, [0, 0.017, 0], [Math.PI / 2, 0, 0]],
    ...[0, 1, 2, 3].map(k => [new THREE.CylinderGeometry(0.006, 0.009, 0.02, 12), 0xb8c2d0, 0, [Math.sin(k * Math.PI / 2 + 0.78) * 0.1, 0.022, Math.cos(k * Math.PI / 2 + 0.78) * 0.1]]),
    ...[0, 1, 2, 3].map(k => [sph(0.004, 10, 8), 0x7ff6ff, 2, [Math.sin(k * Math.PI / 2 + 0.78) * 0.1, 0.034, Math.cos(k * Math.PI / 2 + 0.78) * 0.1]])
  ])), T.add(hqMat({ panel: 0.5, panelN: 32, spec: 0.8, shine: 50, rimAmt: 0.2 })));
  root.add(base);
  const holo = new THREE.Mesh(T.add(new THREE.RingGeometry(0.085, 0.112, 128, 1)), T.add(new THREE.MeshBasicMaterial({ map: canvasTex(T, 1024, 64, (hg, W, H) => {
    hg.clearRect(0, 0, W, H); hg.fillStyle = 'rgba(120,240,255,.85)'; for (let i = 0; i < 180; i++) hg.fillRect(i / 180 * W, i % 5 ? H * 0.55 : H * 0.25, 2, i % 5 ? H * 0.3 : H * 0.6);
    hg.font = '700 26px system-ui, sans-serif'; hg.textBaseline = 'middle'; hg.fillStyle = 'rgba(201,162,39,.95)'; ['SAWS PLANETARY DEFENSE', 'GUARDIAN SHIELD ONLINE', 'SAWS PLANETARY DEFENSE'].forEach((t, i) => hg.fillText(t, 40 + i * W / 3, H * 0.4)); }),
    transparent: true, blending: ADD, depthWrite: false, toneMapped: false, side: THREE.DoubleSide })));
  holo.rotation.x = -Math.PI / 2; holo.position.y = 0.024; holo.scale.setScalar(1.05); root.add(holo);
  const beamUp = new THREE.Mesh(T.add(new THREE.CylinderGeometry(0.03, 0.035, 0.05, 40, 1, true)), T.add(energyMat({ color: 0x39D5E8, kind: 0, pow: 1.0, minA: 0.0, opacity: 0.5 })));
  beamUp.position.y = 0.04; root.add(beamUp);
  const portalPos = [new THREE.Vector3(0, 0.45, -0.32), new THREE.Vector3(-0.34, 0.38, -0.12), new THREE.Vector3(0.34, 0.38, -0.12), new THREE.Vector3(0, 0.5, 0.25)];
  const PP = portalParts(T);
  const portals = portalPos.map(p => { const g = portalMesh(T, 0.05, PP, tex); g.position.copy(p); g.lookAt(eg.position); root.add(g); return g; });
  const ship = buildMothership(T, root, new THREE.Vector3(0, 0.68, -0.4), 0.16, tex);
  const hudTex = labelTexture([{ text: 'ALIEN INVASION', size: 34, bold: true, color: '#C9A227' }], 512, 128, 'rgba(8,10,24,.8)'); T.add(hudTex.tex);
  const hudSprite = new THREE.Sprite(T.add(new THREE.SpriteMaterial({ map: hudTex.tex, toneMapped: false })));
  hudSprite.scale.set(0.24, 0.06, 1); hudSprite.position.set(0, 0.045, 0.2); root.add(hudSprite);
  const reticle = new THREE.Mesh(T.add(merge([[new THREE.RingGeometry(0.06, 0.075, 48), 0x39D5E8, [0, 0, 0], [-Math.PI / 2, 0, 0]], [new THREE.RingGeometry(0.02, 0.026, 32), 0xC9A227, [0, 0, 0], [-Math.PI / 2, 0, 0]]])), T.add(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide })));
  reticle.matrixAutoUpdate = false; reticle.visible = false; scene.add(reticle);
  return { root, earth, earthGroup: eg, shield, portals, portalPos, ship, reticle, hudTex, glowTex: tex, holo };
}
/* -------- PHONE DEFENSE arena: you stand in the middle; portals on every side -------- */
function buildWindow(T, scene) {
  const world = new THREE.Group(); scene.add(world);
  lightsNight(T, world);
  const tex = glowTexture(T);
  const portalPos = [0, Math.PI / 2, -Math.PI / 2, Math.PI].map(a => new THREE.Vector3(Math.sin(a) * 17, 5.5, -Math.cos(a) * 17));
  const scenery = new THREE.Group(); world.add(scenery);
  const sky = buildSky(T, scenery, { glowTex: tex }); buildField(T, scenery, -1.55, { glowPos: portalPos, shieldR: 1.3 });
  const ship = buildMothership(T, world, new THREE.Vector3(0, 26, -40), 12, tex);
  const PP = portalParts(T);
  const portals = portalPos.map(p => { const g = portalMesh(T, 1.7, PP, tex); g.position.copy(p); g.lookAt(0, 0, 0); world.add(g); return g; });
  const shield = buildShield(T, 1.3, 0.45); shield.userData.place(-1.53); world.add(shield);
  return { world, scenery, ship, portals, portalPos, shield, glowTex: tex, sky };
}
function spinDecor(view, now, reduced) {
  if (reduced) return;
  FX.time.value = now / 1000;
  view.portals.forEach((p, i) => { p.userData.ring.rotation.z = now / (2600 + i * 300); });
  if (view.ship) view.ship.rotation.y = now / 9000;
  if (view.earthGroup) { view.earthGroup.userData.surface.rotation.y = now / 14000; view.earthGroup.userData.clouds.rotation.y = now / 11000; }
  if (view.holo) view.holo.rotation.z = now / 16000;
  if (view.sky && view.sky.userData.clouds) view.sky.userData.clouds.rotation.y = now / 240000;
}
/* the SAWS Proton Blaster: shaped grip, receiver, capture coils, gold power cells, orange safe-play tip */
function blasterGeometry() {
  const P = Math.PI, toZ = [-P / 2, 0, 0];
  return mergeHQ([
    [lathe([[0, 0.105], [0.012, 0.104], [0.014, 0.075], [0.022, 0.064], [0.026, 0.03], [0.027, -0.03], [0.025, -0.062], [0.017, -0.08], [0, -0.084]], 32), [0x3a4c7a, 0x1e2a48], 0, [0, 0, 0.01], toZ],
    [sph(0.03, 32, 16), [0xf2f5fa, 0xaab4c4], 0, [0, 0.017, 0.0], null, [0.8, 0.5, 2.5]],
    [lathe([[0, 0.17], [0.0095, 0.17], [0.0095, 0.1], [0, 0.1]], 24), 0xc8d2e0, 0, [0, 0, 0.0], toZ],
    [new THREE.CylinderGeometry(0.0115, 0.0115, 0.016, 24), 0xff8a1c, 0.7, [0, 0, -0.176], [P / 2, 0, 0]],
    ...[0, 1, 2].map(k => [new THREE.TorusGeometry(0.0138, 0.0028, 10, 32), 0x5ff2ff, 1, [0, 0, -0.112 - k * 0.018]]),
    [new THREE.TorusGeometry(0.0268, 0.0026, 10, 40), 0xf5c542, 0.35, [0, 0, -0.035]],
    ...[-1, 1].map(s => [new THREE.CylinderGeometry(0.0075, 0.0075, 0.07, 16), 0xffc94a, 1, [s * 0.026, -0.004, 0.005], [P / 2, 0, 0]]),
    ...[-1, 1].map(s => [new THREE.CylinderGeometry(0.0095, 0.0095, 0.074, 16, 1, true), 0x9aa4b8, 0, [s * 0.026, -0.004, 0.005], [P / 2, 0, 0]]),
    [new THREE.CylinderGeometry(0.014, 0.017, 0.09, 16), [0x2a3248, 0x141824], 0, [0, -0.052, 0.05], [-0.32, 0, 0], [1, 1, 1.45]],
    [new THREE.TorusGeometry(0.017, 0.0028, 8, 24, P), 0x8a94a8, 0, [0, -0.026, 0.016], [0, P / 2, P]],
    [boxGeo(0.005, 0.016, 0.008), 0xff8a1c, 0, [0, -0.028, 0.012], [0.3, 0, 0]],
    [boxGeo(0.008, 0.012, 0.03), 0x1e2434, 0, [0, 0.038, -0.01]],
    [sph(0.0035, 10, 8), 0xff3a4a, 1, [0, 0.0465, -0.022]],
    ...[0, 1, 2].map(k => [boxGeo(0.002, 0.006, 0.012), 0x5ff2ff, 0.8, [0.0275, 0.008, -0.045 + k * 0.016]]),
    ...[0, 1, 2].map(k => [boxGeo(0.002, 0.006, 0.012), 0x5ff2ff, 0.8, [-0.0275, 0.008, -0.045 + k * 0.016]])
  ]);
}

/* GGL-MP: one ground-height function shared by every client (same seed as buildField) */
const GROUND = terrainHeight(vnoise(42));
export function groundY(x, z) { return GROUND(x, z); }
export {
  THREE, FX, ADD, ACES, REPEAT, rng, tracker, disposeScene, labelTexture, boxGeo, hqMat, setTint, energyMat, smooth, lathe, tube,
  curve, sph, displace, vnoise, mergeHQ, glowTexture, halo, LOOK, kindGeo, creatureMat, holdParts, makeCage, portalParts,
  portalMesh, makeAudio, canvasTex, buildSky, buildField, buildMothership, buildShield, lightsNight, blasterGeometry, fieldDist,
  FIELD_HX, FIELD_HZ
};

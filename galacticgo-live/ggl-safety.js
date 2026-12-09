/* ===== GALACTIC GO LIVE — FAMILY SAFETY (GGL-MP 1.0) =====
   Trevor's standing family-safety rules, applied to an online room:
     · No free-text chat and no voice. Players send preset SIGNALS only, and a
       signal travels as a number; every client turns the number back into
       its own preset words. No typed words ever cross the network.
     · No typed names. Guardian names come from the preset lists below and
       also travel as three numbers.
     · No camera, no microphone, no location, no analytics, no storage: this
       game reads the site's existing age and kids signals and writes nothing.
     · Kids 13 and under, anyone in Kids Safe Mode, and anyone we cannot tell
       is 14 or older play in PRIVATE rooms only (invite code). Public
       matchmaking is not offered to them at all.
     · In the site's child mode (the /signup under-13 answer), the site itself
       blocks Realtime connections, so online rooms are off and Practice
       (solo, offline) is offered instead. */

export const ADJ = ['Comet', 'Nova', 'Solar', 'Lunar', 'Stellar', 'Cosmic', 'Orbit', 'Quantum', 'Aurora', 'Galaxy', 'Meteor', 'Nebula',
  'Rocket', 'Star', 'Photon', 'Ion', 'Polar', 'Vega', 'Zenith', 'Astro', 'Sky', 'Bright', 'Swift', 'Brave'];
export const NOUN = ['Ranger', 'Guardian', 'Pilot', 'Scout', 'Captain', 'Explorer', 'Voyager', 'Sentinel', 'Keeper', 'Navigator', 'Defender', 'Cadet',
  'Falcon', 'Owl', 'Fox', 'Otter', 'Lynx', 'Hawk', 'Panda', 'Dolphin', 'Tiger', 'Eagle', 'Badger', 'Koala'];
export const SUITS = [
  { name: 'Cyan', hex: 0x39d5e8 }, { name: 'Gold', hex: 0xf5c542 }, { name: 'Violet', hex: 0xb07cff }, { name: 'Lime', hex: 0x8cf26a },
  { name: 'Coral', hex: 0xff8a6a }, { name: 'Sky', hex: 0x6aa8ff }, { name: 'Rose', hex: 0xff7ac8 }, { name: 'Silver', hex: 0xd8e0ee }
];
/* preset signals — the only things a player can "say" */
export const SIGNALS = [
  { e: '\uD83D\uDC4B', t: 'Hello, Guardians!' },
  { e: '\uD83D\uDCCD', t: 'Over here!' },
  { e: '\uD83C\uDD98', t: 'Need help here!' },
  { e: '\uD83D\uDEE1\uFE0F', t: 'Defend the shield!' },
  { e: '\uD83D\uDEF8', t: 'Command Ship!' },
  { e: '\uD83C\uDF89', t: 'Great capture!' },
  { e: '\uD83D\uDE4F', t: 'Thank you!' },
  { e: '\uD83D\uDC4D', t: 'Ready!' }
];
export function nameOf(n) {
  if (!Array.isArray(n)) return 'Guardian';
  const a = ADJ[(n[0] | 0) % ADJ.length] || ADJ[0], b = NOUN[(n[1] | 0) % NOUN.length] || NOUN[0], k = Math.max(10, Math.min(99, n[2] | 0));
  return a + ' ' + b + ' ' + k;
}
export function randomName() {
  const r = new Uint32Array(3); crypto.getRandomValues(r);
  return [r[0] % ADJ.length, r[1] % NOUN.length, 10 + (r[2] % 90)];
}
export function cleanName(n) {
  if (!Array.isArray(n) || n.length !== 3) return null;
  const a = n[0] | 0, b = n[1] | 0, k = n[2] | 0;
  if (a < 0 || a >= ADJ.length || b < 0 || b >= NOUN.length || k < 10 || k > 99) return null;
  return [a, b, k];
}
export function randomId() {
  const r = new Uint8Array(8); crypto.getRandomValues(r);
  return Array.from(r, x => 'abcdefghijklmnopqrstuvwxyz0123456789'[x % 36]).join('');
}
const CODE_ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function randomCode() {
  const r = new Uint8Array(6); crypto.getRandomValues(r);
  return Array.from(r, x => CODE_ABC[x % CODE_ABC.length]).join('');
}
export function cleanCode(s) {
  s = String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (s.length !== 6) return null;
  for (const ch of s) if (CODE_ABC.indexOf(ch) < 0) return null;
  return s;
}
export function showCode(c) { return c ? c.slice(0, 3) + '-' + c.slice(3) : ''; }

/* ---- the site's existing age / kids signals, read only (the same keys galacticgo.html reads) ---- */
function readJSON(store, k) { try { const r = store.getItem(k); return r ? JSON.parse(r) : null; } catch (e) { return null; } }
export function readSignals() {
  let gate = null, sess = null, gg = null;
  try { gate = readJSON(localStorage, 'tgAgeGateV1'); } catch (e) {}
  try { sess = sessionStorage.getItem('galaAgeBandV1'); } catch (e) {}
  try { gg = readJSON(localStorage, 'galacticGoKidsV1'); } catch (e) {}
  let child = false; try { child = !!window.GALA_CHILD_MODE; } catch (e) {}
  return {
    band: gate && typeof gate.band === 'string' ? gate.band : null,   /* 18plus | 13to17 | under13-approved | 13plus (legacy) */
    session: typeof sess === 'string' ? sess : null,                  /* u13 | 13to17 | 18plus */
    kidsStored: !!(gg && gg.kids === true),                          /* Galactic Go Kids Safe Mode record, if any */
    said14: !!(gg && gg.cam14 === true),                             /* answered "14 or older" on Galactic Go */
    child
  };
}
/* Policy. kidsSafe is this page's Kids Safe Mode switch (session only, kept in memory). */
export function policy(sig, kidsSafe) {
  const out = { online: true, publicOk: false, kidsLocked: false, defaultKids: true, reason: '' };
  if (sig.child || sig.session === 'u13') {
    out.online = false; out.kidsLocked = true;
    out.reason = 'Child mode is on, so the site keeps online rooms closed. Practice is open.';
    return out;
  }
  if (sig.band === 'under13-approved' || sig.kidsStored) {
    out.kidsLocked = true;
    out.reason = sig.band === 'under13-approved' ? 'Kids 13 and under play in private rooms with an invite code from family or friends.' : 'Kids Safe Mode is on in Galactic Go, so rooms are private with an invite code.';
    return out;
  }
  const adult = sig.band === '18plus' || sig.session === '18plus';
  const teen14 = (sig.band === '13to17' || sig.band === '13plus') && sig.said14;
  out.defaultKids = !adult;
  if (!adult && !teen14) { out.reason = 'Public rooms open once your age on file shows 14 or older. Private rooms with an invite code are open now.'; return out; }
  if (kidsSafe) { out.reason = 'Kids Safe Mode is on: private rooms with an invite code only.'; return out; }
  out.publicOk = true; return out;
}

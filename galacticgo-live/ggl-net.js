/* ===== GALACTIC GO LIVE — NETWORK (GGL-MP 1.0) =====
   Two ways to connect, one shape:
     conn = await connect('supabase' | 'local')
     ch   = conn.channel(name, presenceMeta | null, { onPacket(pkt), onPresence(list), onStatus(s) })
     ch.send(pkt) · ch.leave() · conn.close()

   'supabase' — Supabase Realtime BROADCAST + PRESENCE on the project the site
     already uses (same public URL and publishable key as /age-gate.js and
     /galacticgo). Nothing is written to the database: broadcast messages go
     player to player through the Realtime socket and are not stored, and
     presence only says who is in the room. The site's own vendored client
     (a byte-identical copy of /galacticgo/vendor/supabase/2.120.0/supabase.js, in ./vendor/) is loaded on demand,
     only when a player goes online. No session is kept (persistSession off),
     so this game writes no storage.
   'local' — TEST MODE, no backend: BroadcastChannel between tabs of the same
     browser on the same device (?net=local). Presence is a 1-second heartbeat.

   Payloads are plain numbers and short ids only (see ggl-game.js); the
   receiving side rebuilds every field and drops anything unexpected. */

export const SB_URL = 'https://ybfqhbbpntfsvzkixrmd.supabase.co';
export const SB_KEY = 'sb_publishable_eql-gimqJiKlIG7jFeb5ew_uw_QuQa1';
export const SB_LIB = new URL('./vendor/supabase/2.120.0/supabase.js', import.meta.url).href; /* byte-identical copy of the site's vendored client, relative so it works on either host */
export const CH_PREFIX = 'ggl1-';

function loadLib() {
  return new Promise((res, rej) => {
    if (window.supabase && window.supabase.createClient) return res(window.supabase);
    const s = document.createElement('script'); s.src = SB_LIB; s.async = true;
    s.onload = () => (window.supabase && window.supabase.createClient) ? res(window.supabase) : rej(new Error('lib'));
    s.onerror = () => rej(new Error('lib'));
    document.head.appendChild(s);
    setTimeout(() => rej(new Error('timeout')), 12000);
  });
}

async function connectSupabase() {
  const lib = await loadLib();
  const sb = lib.createClient(SB_URL, SB_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    realtime: { params: { eventsPerSecond: 40 } }
  });
  const chans = new Set();
  return {
    kind: 'supabase',
    channel(name, meta, h) {
      const key = meta && meta.id ? meta.id : 'x' + Math.random().toString(36).slice(2, 10);
      const ch = sb.channel(CH_PREFIX + name, { config: { broadcast: { self: false, ack: false }, presence: { key } } });
      let open = false, tracked = false;
      ch.on('broadcast', { event: 'g' }, (m) => { try { h.onPacket && h.onPacket(m && m.payload); } catch (e) { console.warn(e); } });
      if (meta) ch.on('presence', { event: 'sync' }, () => {
        const st = ch.presenceState(), list = [];
        Object.keys(st).forEach(k => { const m = st[k] && st[k][0]; if (m) list.push({ id: k, meta: m }); });
        try { h.onPresence && h.onPresence(list); } catch (e) { console.warn(e); }
      });
      ch.subscribe((status) => {
        open = status === 'SUBSCRIBED';
        try { h.onStatus && h.onStatus(status); } catch (e) {}
        if (open && meta && !tracked) { tracked = true; ch.track(meta).catch(() => {}); }
      });
      chans.add(ch);
      return {
        send(p) { if (!open) return false; ch.send({ type: 'broadcast', event: 'g', payload: p }).catch(() => {}); return true; },
        leave() { chans.delete(ch); try { ch.untrack(); } catch (e) {} try { sb.removeChannel(ch); } catch (e) {} },
        get open() { return open; }
      };
    },
    close() { chans.forEach(c => { try { sb.removeChannel(c); } catch (e) {} }); chans.clear(); try { sb.realtime.disconnect(); } catch (e) {} }
  };
}

function connectLocal() {
  const chans = new Set();
  return {
    kind: 'local',
    channel(name, meta, h) {
      const bc = new BroadcastChannel('ggl-local-' + CH_PREFIX + name);
      const peers = new Map(); let alive = true;
      const me = meta ? { id: meta.id, meta } : null;
      function emit() {
        if (!me) return;
        const now = Date.now(), list = [me];
        peers.forEach((p, id) => { if (now - p.seen < 3500) list.push({ id, meta: p.meta }); else peers.delete(id); });
        try { h.onPresence && h.onPresence(list); } catch (e) { console.warn(e); }
      }
      bc.onmessage = (ev) => {
        const d = ev.data; if (!d || typeof d !== 'object') return;
        if (d.__h && me) { const had = peers.has(d.id); peers.set(d.id, { meta: d.meta, seen: Date.now() }); if (!had) { emit(); beat(); } return; }
        if (d.__bye && me) { peers.delete(d.id); emit(); return; }
        if (d.__p !== undefined) { try { h.onPacket && h.onPacket(d.__p); } catch (e) { console.warn(e); } }
      };
      function beat() { if (alive && me) bc.postMessage({ __h: 1, id: me.id, meta: me.meta }); }
      const hb = setInterval(() => { beat(); emit(); }, 1000);
      setTimeout(() => { try { h.onStatus && h.onStatus('SUBSCRIBED'); } catch (e) {} beat(); emit(); }, 30);
      const c = {
        send(p) { if (!alive) return false; bc.postMessage({ __p: p }); return true; },
        leave() { if (!alive) return; alive = false; clearInterval(hb); if (me) try { bc.postMessage({ __bye: 1, id: me.id }); } catch (e) {} bc.close(); chans.delete(c); },
        get open() { return alive; }
      };
      chans.add(c); return c;
    },
    close() { chans.forEach(c => c.leave()); }
  };
}

export async function connect(kind) {
  if (kind === 'local') return connectLocal();
  return connectSupabase();
}

/* ---- public matchmaking (never used for private rooms or kids) ----
   Hosts of public rooms with space send a small advert every 3 s on the lobby
   channel. A player looking for a game listens for a few seconds and picks the
   fullest room with space for the chosen mode, or starts a new public room. */
export function listenForRooms(conn, mode, ms) {
  return new Promise((res) => {
    const ads = new Map();
    const ch = conn.channel('lobby', null, { onPacket(p) {
      if (!p || p.t !== 'ad' || typeof p.c !== 'string' || !/^[a-z0-9]{8,12}$/.test(p.c)) return;
      if (p.m !== mode) return;
      const n = Number(p.n), cap = Number(p.cap); if (!(n >= 1 && n < cap && cap <= 8)) return;
      ads.set(p.c, { c: p.c, n, cap, at: Date.now() });
    } });
    setTimeout(() => {
      ch.leave();
      const best = Array.from(ads.values()).sort((a, b) => b.n - a.n)[0];
      res(best ? best.c : null);
    }, ms || 3500);
  });
}
export function advertiser(conn) {
  const ch = conn.channel('lobby', null, {});
  return { send(ad) { ch.send(Object.assign({ t: 'ad' }, ad)); }, leave() { ch.leave(); } };
}

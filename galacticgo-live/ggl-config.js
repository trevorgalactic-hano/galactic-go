/* ===== GALACTIC GO LIVE — SETTINGS (GGL-MP 1.0) =====
   TREVOR RULING, Dec 9, 2026: Squad rooms only (4 players) on the Supabase
   Free plan. Alliance (8 players) stays off until the Pro upgrade — see the
   disabled Alliance button in galacticgo-live.html and the guard in ggl-app.js.
   eventBudget: how many Realtime events per second ONE room may use in total
   (Supabase counts every message sent and every message delivered). Each
   player sends budget / players² packets a second, between 2 and 12.
   Supabase's published limits (Dec 2026): Free 100 messages/s per project,
   Pro 500/s. The default 60 leaves room for the site's other Realtime use
   on the Free plan. With 4 players that is about 3.75 packets/s each; with 8
   players it is the floor of 2/s (8×8×2 = 128 events/s, above the Free limit,
   so Alliance rooms of 6–8 need the Pro plan or a raised project limit).
   On Pro, 200 is a sensible value. */
export const CONFIG = {
  eventBudget: 60
};

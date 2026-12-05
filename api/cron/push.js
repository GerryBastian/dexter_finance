// GET /api/cron/push?slot=pagi|siang|sore|petang|malam — dipanggil Vercel Cron sekali sehari per slot.
// Mengirim pantun atau motivasi unik ke setiap perangkat yang mengaktifkan slot itu.
import { getRedis } from "../../lib/server.js";
import { jakartaToday } from "../../lib/digest.js";
import { PUSH_SET, RECAP, SLOTS, buildMessage, buildRecap, isGone, pushConfigured, pushKey, sendPush, slotNow } from "../../lib/push.js";

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.authorization !== `Bearer ${secret}`) {
    return res.status(401).json({ error: "unauthorized" });
  }
  const redis = getRedis();
  if (!redis || !pushConfigured()) return res.status(503).json({ error: "not_configured" });

  const slot = req.query?.slot === RECAP ? RECAP : SLOTS[req.query?.slot] ? req.query.slot : slotNow();
  const today = jakartaToday();
  const ids = ((await redis.smembers(PUSH_SET)) || []).slice(0, 50);
  const report = [];
  for (const id of ids) {
    const key = pushKey(id), rec = await redis.get(key);
    if (!rec) { await redis.srem(PUSH_SET, id); continue; }
    // Recap mingguan aktif kecuali dimatikan (rec.recap === false); slot harian mengikuti pilihan jam.
    const wanted = slot === RECAP ? rec.recap !== false : (rec.slots || []).includes(slot);
    if (!wanted || rec.sent?.[slot] === today) { report.push({ id, skipped: true }); continue; }
    const msg = slot === RECAP ? { ...buildRecap(rec.ctx, today), slot } : { ...(await buildMessage(slot, rec.ctx?.date === today ? rec.ctx : { ...rec.ctx, date: null }, rec.recent || [])), slot };
    try {
      await sendPush(rec, msg);
      await redis.set(key, { ...rec, sent: { ...(rec.sent || {}), [slot]: today }, recent: [...(rec.recent || []), msg.raw].slice(-12) });
      report.push({ id, sent: true });
    } catch (e) {
      if (isGone(e)) { await redis.del(key); await redis.srem(PUSH_SET, id); report.push({ id, removed: true }); continue; }
      console.error("Gagal kirim push:", e.statusCode, e.body || e.message);
      report.push({ id, error: e.statusCode || e.message });
    }
  }
  return res.status(200).json({ slot, today, report });
}

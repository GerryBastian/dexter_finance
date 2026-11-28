// GET /api/cron/daily — dipanggil Vercel Cron tiap hari 00.00 UTC (07.00 WIB).
import { getRedis, emailConfigured, sendEmail, profileKey, PROFILES } from "../../lib/server.js";
import { buildDigest, renderEmail, jakartaToday } from "../../lib/digest.js";

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.authorization !== `Bearer ${secret}`) {
    return res.status(401).json({ error: "unauthorized" });
  }
  const redis = getRedis();
  if (!redis || !emailConfigured()) return res.status(503).json({ error: "not_configured" });

  const today = jakartaToday();
  const emails = (await redis.smembers(PROFILES)) || [];
  const report = [];
  for (const email of emails) {
    const p = await redis.get(profileKey(email));
    if (!p?.enabled || p.morning === false || p.lastSent === today) { report.push({ email, skipped: true }); continue; }
    const items = buildDigest(p, today);
    if (!items.length) { report.push({ email, items: 0 }); continue; }
    try {
      await sendEmail(email, renderEmail(p, items, today));
      await redis.set(profileKey(email), { ...p, lastSent: today });
      report.push({ email, items: items.length, sent: true });
    } catch (error) {
      console.error(`Gagal kirim ke ${email}:`, error.message);
      report.push({ email, error: error.message });
    }
  }
  return res.status(200).json({ today, report });
}

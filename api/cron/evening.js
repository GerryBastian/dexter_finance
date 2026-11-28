// GET /api/cron/evening — dipanggil Vercel Cron tiap hari 13.00 UTC (20.00 WIB).
// Mengirim pengingat bila hari ini belum ada catatan, atau belanja hari ini melewati jatah harian.
import { getRedis, emailConfigured, sendEmail, profileKey, PROFILES } from "../../lib/server.js";
import { renderEvening, jakartaToday } from "../../lib/digest.js";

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
    if (!p?.enabled || p.evening === false || p.lastEvening === today) { report.push({ email, skipped: true }); continue; }
    const over = p.today?.date === today && p.today.spent > p.today.allowance;
    if (p.lastTxDate === today && !over) { report.push({ email, logged: true }); continue; }
    try {
      await sendEmail(email, renderEvening(p, today));
      await redis.set(profileKey(email), { ...p, lastEvening: today });
      report.push({ email, sent: true });
    } catch (error) {
      console.error(`Gagal kirim ke ${email}:`, error.message);
      report.push({ email, error: error.message });
    }
  }
  return res.status(200).json({ today, report });
}

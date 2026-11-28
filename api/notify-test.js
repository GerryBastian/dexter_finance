// POST /api/notify-test — kirim email uji berisi pengingat yang berlaku hari ini.
import { checkAccess, emailConfigured, sendEmail, cleanProfile, EMAIL_RE } from "../lib/server.js";
import { buildDigest, renderEmail, renderEvening, jakartaToday } from "../lib/digest.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "method_not_allowed" });
  }
  if (!checkAccess(req, res)) return;
  if (!emailConfigured()) return res.status(503).json({ error: "email_not_configured" });

  const profile = cleanProfile(req.body || {});
  if (!EMAIL_RE.test(profile.email)) return res.status(400).json({ error: "invalid_email" });

  const today = jakartaToday();
  const items = buildDigest(profile, today);
  try {
    const evening = req.body?.kind === "evening";
    await sendEmail(profile.email, evening ? renderEvening(profile, today) : renderEmail(profile, items, today, { test: true }));
    return res.status(200).json({ ok: true, items: items.length });
  } catch (error) {
    console.error("Gagal kirim email uji:", error.message);
    return res.status(502).json({ error: "send_failed", message: error.message });
  }
}

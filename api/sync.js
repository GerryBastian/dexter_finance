// POST /api/sync — simpan ringkasan untuk pengingat email harian.
import { checkAccess, getRedis, cleanProfile, EMAIL_RE, profileKey, PROFILES } from "../lib/server.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "method_not_allowed" });
  }
  if (!checkAccess(req, res)) return;
  const redis = getRedis();
  if (!redis) return res.status(503).json({ error: "storage_not_configured" });

  const profile = cleanProfile(req.body || {});
  if (!EMAIL_RE.test(profile.email)) return res.status(400).json({ error: "invalid_email" });

  const prev = (await redis.get(profileKey(profile.email))) || {};
  await redis.set(profileKey(profile.email), { ...profile, lastSent: prev.lastSent || null, lastEvening: prev.lastEvening || null, updatedAt: new Date().toISOString() });
  if (profile.enabled) await redis.sadd(PROFILES, profile.email);
  else await redis.srem(PROFILES, profile.email);
  // Pengguna mengganti alamat email: alamat lama berhenti menerima pengingat (sebelumnya tetap dikirimi selamanya).
  const old = String(req.body?.previousEmail || "").trim().toLowerCase();
  if (old && old !== profile.email && EMAIL_RE.test(old)) {
    await redis.srem(PROFILES, old);
    const p = await redis.get(profileKey(old));
    if (p) await redis.set(profileKey(old), { ...p, enabled: false, updatedAt: new Date().toISOString() });
  }
  return res.status(200).json({ ok: true });
}

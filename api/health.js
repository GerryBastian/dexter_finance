import { redisCreds, resolveModel } from "../lib/server.js";

// GET /api/health — status koneksi untuk halaman Profil. Tidak pernah mengembalikan kunci rahasia (kunci publik VAPID memang publik).
export default function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  return res.status(200).json({
    provider: "anthropic",
    model: resolveModel(),
    modelEnvIgnored: Boolean(process.env.CLAUDE_MODEL) && resolveModel() !== process.env.CLAUDE_MODEL.trim(),
    configured: Boolean(process.env.ANTHROPIC_API_KEY),
    accessCodeRequired: Boolean(process.env.DEXTER_ACCESS_CODE),
    email: Boolean(process.env.RESEND_API_KEY),
    storage: Boolean(redisCreds()),
    push: Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY),
    pushKey: process.env.VAPID_PUBLIC_KEY || "",
    // Hanya nama variabel (bukan isinya), untuk membantu cek pemasangan Upstash.
    storageVars: Object.keys(process.env).filter((k) => /(^|_)(KV|REDIS|UPSTASH)(_|$)/.test(k)).sort(),
  });
}

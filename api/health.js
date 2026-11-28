// GET /api/health — status koneksi AI untuk halaman Profil. Tidak pernah mengembalikan kunci.
export default function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  return res.status(200).json({
    provider: "anthropic",
    model: process.env.CLAUDE_MODEL || "claude-sonnet-5-5",
    configured: Boolean(process.env.ANTHROPIC_API_KEY),
    accessCodeRequired: Boolean(process.env.DEXTER_ACCESS_CODE),
  });
}

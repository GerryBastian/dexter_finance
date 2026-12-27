// Utilitas bersama untuk Vercel Functions: kode akses, penyimpanan, dan email.
import { Redis } from "@upstash/redis";
import { Resend } from "resend";

export function checkAccess(req, res) {
  const code = process.env.DEXTER_ACCESS_CODE;
  if (code && req.headers["x-dexter-code"] !== code) {
    res.status(401).json({ error: "access_code_required" });
    return false;
  }
  return true;
}

// Kredensial Upstash dari env. Integrasi Vercel mengisi KV_REST_API_* (bisa berawalan custom, mis. STORAGE_KV_REST_API_URL),
// setup manual memakai UPSTASH_REDIS_REST_*. Cadangan terakhir: REDIS_URL/KV_URL (rediss://default:TOKEN@host:6379),
// karena pada Upstash password Redis sama dengan token REST.
export function redisCreds(env = process.env) {
  const keys = Object.keys(env).sort((a, b) => a.length - b.length);
  for (const [u, t] of [["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"], ["KV_REST_API_URL", "KV_REST_API_TOKEN"]]) {
    for (const k of keys.filter((k) => k.endsWith(u) && env[k])) {
      const tk = k.slice(0, -u.length) + t;
      if (env[tk]) return { url: env[k].trim(), token: env[tk].trim(), source: k };
    }
  }
  for (const k of keys.filter((k) => /(^|_)(REDIS|KV)_URL$/.test(k) && env[k])) {
    try {
      const x = new URL(env[k].trim());
      if (/^rediss?:$/.test(x.protocol) && x.password && /upstash\.io$/.test(x.hostname)) return { url: `https://${x.hostname}`, token: decodeURIComponent(x.password), source: k };
    } catch {}
  }
  return null;
}

export function getRedis() {
  const c = redisCreds();
  return c ? new Redis({ url: c.url, token: c.token }) : null;
}

export const emailConfigured = () => Boolean(process.env.RESEND_API_KEY);

// Alias resmi Google yang selalu menunjuk ke model Gemini Flash terbaru (cepat, murah, ada kuota gratis).
export const DEFAULT_MODEL = "gemini-flash-latest";
// GEMINI_MODEL yang salah ketik (mis. "gemini-2.5-") diabaikan supaya Dexter tetap jalan.
export const resolveModel = (v = process.env.GEMINI_MODEL) => {
  const m = String(v || "").trim().toLowerCase().replace(/^models\//, "");
  return /^gemini-[a-z0-9]+([.-][a-z0-9]+)*$/.test(m) ? m : DEFAULT_MODEL;
};

export async function sendEmail(to, { subject, html, text }) {
  const resend = new Resend(process.env.RESEND_API_KEY);
  const from = process.env.EMAIL_FROM || "Dexter Finance <onboarding@resend.dev>";
  const { data, error } = await resend.emails.send({ from, to: [to], subject, html, text });
  if (error) throw new Error(error.message || "Resend menolak email");
  return data;
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const profileKey = (email) => `dexter:profile:${email.toLowerCase()}`;
export const PROFILES = "dexter:profiles";

// Hanya field yang dibutuhkan pengingat yang disimpan; rincian transaksi tidak pernah dikirim.
export function cleanProfile(b) {
  const num = (v) => (Number.isFinite(+v) ? Math.round(+v) : 0);
  return {
    email: String(b.email || "").trim().toLowerCase(),
    enabled: Boolean(b.enabled),
    name: String(b.name || "").slice(0, 40),
    notifBills: b.notifBills !== false,
    notifBudget: b.notifBudget !== false,
    warnAt: num(b.warnAt) || 85,
    cycle: b.cycle && /^\d{4}-\d{2}-\d{2}$/.test(b.cycle.start) && /^\d{4}-\d{2}-\d{2}$/.test(b.cycle.end) ? { start: b.cycle.start, end: b.cycle.end } : null,
    bills: (Array.isArray(b.bills) ? b.bills : []).slice(0, 30).map((x) => ({ name: String(x.name || "").slice(0, 40), amount: num(x.amount), day: Math.min(31, Math.max(1, num(x.day))), paidDue: typeof x.paidDue === "string" ? x.paidDue : null })),
    // fixed ikut disimpan: kategori tetap (kos, keluarga) tidak memicu email "budget 100%" setelah dibayar pas budget.
    budgets: (Array.isArray(b.budgets) ? b.budgets : []).slice(0, 30).map((x) => ({ label: String(x.label || "").slice(0, 30), spent: num(x.spent), budget: num(x.budget), fixed: Boolean(x.fixed) })),
    safe: num(b.safe),
    daily: num(b.daily),
    morning: b.morning !== false,
    evening: b.evening !== false,
    nudge: b.nudge !== false,
    lastTxDate: /^\d{4}-\d{2}-\d{2}$/.test(b.lastTxDate) ? b.lastTxDate : null,
    appUrl: /^https:\/\/[^\s"<>]+$/.test(b.appUrl || "") ? b.appUrl.slice(0, 200) : "",
    today: b.today && /^\d{4}-\d{2}-\d{2}$/.test(b.today.date) ? { date: b.today.date, spent: num(b.today.spent), allowance: num(b.today.allowance) } : null,
    nudges: (Array.isArray(b.nudges) ? b.nudges : []).slice(0, 12).map((x) => String(x).slice(0, 300)),
  };
}

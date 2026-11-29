// /api/vault — cadangan otomatis & sinkron antar perangkat, terenkripsi end-to-end.
// Data dienkripsi di perangkat (AES-GCM, kunci dari "kode sinkron" pengguna) sebelum dikirim; server hanya menyimpan
// teks acak yang tidak bisa dibaca, ditambah nomor versi untuk mendeteksi bentrok antar perangkat.
// GET  ?id=<vaultId>                       → {exists, rev, updatedAt, device, size}
// POST {action: "get", id}                 → {blob, rev, updatedAt, device}
// POST {action: "put", id, blob, baseRev, device, force?} → {rev} | 409 {conflict, rev, updatedAt, device}
// POST {action: "delete", id}              → {ok}
import { checkAccess, getRedis } from "../lib/server.js";

export const MAX_BLOB = 900_000; // di bawah batas 1 MB per permintaan Upstash
const validId = (id) => typeof id === "string" && /^[a-f0-9]{48}$/.test(id);
const vaultKey = (id) => `dexter:vault:${id}`;
const meta = (v) => ({ exists: true, rev: v.rev, updatedAt: v.updatedAt, device: v.device || "", size: (v.blob || "").length });

// Dipisah dari handler supaya bisa diuji dengan penyimpanan tiruan.
export async function vaultRequest(redis, method, query = {}, body = {}) {
  if (method === "GET") {
    if (!validId(query.id)) return [400, { error: "invalid_id" }];
    const v = await redis.get(vaultKey(query.id));
    return [200, v ? meta(v) : { exists: false, rev: 0 }];
  }
  const b = body || {};
  if (!validId(b.id)) return [400, { error: "invalid_id" }];
  const key = vaultKey(b.id), v = await redis.get(key);
  if (b.action === "get") return v ? [200, { blob: v.blob, ...meta(v) }] : [404, { error: "not_found" }];
  if (b.action === "delete") { await redis.del(key); return [200, { ok: true }]; }
  if (b.action === "put") {
    if (typeof b.blob !== "string" || !/^v1:[gn]:[A-Za-z0-9+/=]+$/.test(b.blob)) return [400, { error: "invalid_blob" }];
    if (b.blob.length > MAX_BLOB) return [413, { error: "too_large", max: MAX_BLOB }];
    const cur = v?.rev || 0;
    if (!b.force && cur !== (Number(b.baseRev) || 0)) return [409, { conflict: true, ...(v ? meta(v) : { rev: 0 }) }];
    const next = { blob: b.blob, rev: cur + 1, updatedAt: new Date().toISOString(), device: String(b.device || "").slice(0, 40) };
    await redis.set(key, next);
    return [200, { ok: true, rev: next.rev, updatedAt: next.updatedAt }];
  }
  return [400, { error: "invalid_action" }];
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET" && req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "method_not_allowed" });
  }
  if (!checkAccess(req, res)) return;
  const redis = getRedis();
  if (!redis) return res.status(503).json({ error: "storage_not_configured" });
  try {
    const [status, json] = await vaultRequest(redis, req.method, req.query || {}, req.body || {});
    return res.status(status).json(json);
  } catch (e) {
    console.error("Vault error:", e.message);
    return res.status(502).json({ error: "storage_error" });
  }
}

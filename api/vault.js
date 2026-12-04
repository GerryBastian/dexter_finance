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

// Simpan atomik di Redis: baca rev, bandingkan dengan baseRev, lalu tulis, dalam satu skrip Lua. Tanpa ini dua
// perangkat yang menyimpan bersamaan dengan baseRev sama sama-sama "berhasil" dan salah satunya hilang diam-diam.
export const PUT_LUA = `
local cur = redis.call('GET', KEYS[1])
local rev, deleted = 0, false
if cur then
  local ok, v = pcall(cjson.decode, cur)
  if ok and type(v) == 'table' then rev = tonumber(v.rev) or 0; deleted = v.deleted == true end
end
if ARGV[1] ~= 'force' and (deleted or rev ~= tonumber(ARGV[2])) then return {0, rev} end
redis.call('SET', KEYS[1], cjson.encode({blob = ARGV[3], rev = rev + 1, updatedAt = ARGV[4], device = ARGV[5]}))
return {1, rev + 1}`;
const TOMBSTONE_TTL = 60 * 60 * 24 * 180; // tanda "dihapus" disimpan 180 hari

// Dipisah dari handler supaya bisa diuji dengan penyimpanan tiruan.
export async function vaultRequest(redis, method, query = {}, body = {}) {
  if (method === "GET") {
    if (!validId(query.id)) return [400, { error: "invalid_id" }];
    const v = await redis.get(vaultKey(query.id));
    if (v?.deleted) return [200, { exists: false, deleted: true, rev: v.rev || 0, updatedAt: v.updatedAt, device: v.device || "" }];
    return [200, v ? meta(v) : { exists: false, rev: 0 }];
  }
  const b = body || {};
  if (!validId(b.id)) return [400, { error: "invalid_id" }];
  const key = vaultKey(b.id);
  if (b.action === "get") {
    const v = await redis.get(key);
    return v && !v.deleted ? [200, { blob: v.blob, ...meta(v) }] : [404, { error: "not_found", ...(v?.deleted ? { deleted: true } : {}) }];
  }
  if (b.action === "delete") {
    // legacy: salinan di ID lama (sebelum migrasi ID) dibuang total. Selain itu simpan tanda "dihapus" supaya perangkat
    // lain yang masih menyambung tidak mengunggah ulang cadangan yang sengaja dihapus pengguna.
    if (b.legacy) await redis.del(key);
    else {
      const v = await redis.get(key);
      await redis.set(key, { deleted: true, rev: (v?.rev || 0) + 1, updatedAt: new Date().toISOString(), device: String(b.device || "").slice(0, 40) }, { ex: TOMBSTONE_TTL });
    }
    return [200, { ok: true }];
  }
  if (b.action === "put") {
    if (typeof b.blob !== "string" || !/^v1:[gn]:[A-Za-z0-9+/=]+$/.test(b.blob)) return [400, { error: "invalid_blob" }];
    if (b.blob.length > MAX_BLOB) return [413, { error: "too_large", max: MAX_BLOB }];
    const updatedAt = new Date().toISOString(), device = String(b.device || "").slice(0, 40);
    let ok, rev;
    if (typeof redis.eval === "function") {
      [ok, rev] = (await redis.eval(PUT_LUA, [key], [b.force ? "force" : "", String(Number(b.baseRev) || 0), b.blob, updatedAt, device])).map(Number);
    } else {
      // Penyimpanan tiruan (tes) tanpa Lua: logika sama, tidak atomik.
      const v = await redis.get(key), cur = v?.rev || 0;
      ok = b.force || (!v?.deleted && cur === (Number(b.baseRev) || 0)) ? 1 : 0; rev = ok ? cur + 1 : cur;
      if (ok) await redis.set(key, { blob: b.blob, rev, updatedAt, device });
    }
    if (!ok) {
      const v = await redis.get(key);
      return [409, { conflict: true, ...(v && !v.deleted ? meta(v) : { rev, exists: false, ...(v?.deleted ? { deleted: true, device: v.device || "" } : {}) }) }];
    }
    return [200, { ok: true, rev, updatedAt }];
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

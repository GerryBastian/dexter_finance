// /api/push — langganan push notification Dexter.
// POST {action: "subscribe" | "update" | "unsubscribe" | "test", subscription?, endpoint?, slots?, ctx?, appUrl?}
import { checkAccess, getRedis } from "../lib/server.js";
import { PUSH_SET, RECAP, SLOTS, buildMessage, buildRecap, cleanCtx, cleanSlots, cleanSubscription, isGone, pushConfigured, pushId, pushKey, sendPush, slotNow } from "../lib/push.js";

const cleanUrl = (u) => (/^https:\/\/[^\s"<>]+$/.test(u || "") ? u.slice(0, 200) : "");

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "GET") return res.status(200).json({ configured: pushConfigured(), publicKey: process.env.VAPID_PUBLIC_KEY || "", slots: SLOTS });
  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "method_not_allowed" });
  }
  if (!checkAccess(req, res)) return;
  if (!pushConfigured()) return res.status(503).json({ error: "push_not_configured" });
  const redis = getRedis();
  if (!redis) return res.status(503).json({ error: "storage_not_configured" });

  const b = req.body || {};
  const sub = cleanSubscription(b.subscription);
  const endpoint = sub?.endpoint || (typeof b.endpoint === "string" ? b.endpoint : "");
  if (!endpoint) return res.status(400).json({ error: "invalid_subscription" });
  const id = pushId(endpoint), key = pushKey(id);
  const old = (await redis.get(key)) || null;

  if (b.action === "unsubscribe") {
    await redis.del(key);
    await redis.srem(PUSH_SET, id);
    return res.status(200).json({ ok: true });
  }
  if (b.action === "subscribe" || b.action === "update") {
    if (!sub && !old) return res.status(404).json({ error: "not_subscribed" });
    const rec = {
      ...(old || { recent: [], sent: {} }),
      subscription: sub || old.subscription,
      slots: b.slots ? cleanSlots(b.slots) : old?.slots || cleanSlots(),
      ctx: b.ctx ? cleanCtx(b.ctx) : old?.ctx || cleanCtx(),
      appUrl: cleanUrl(b.appUrl) || old?.appUrl || "",
      recap: typeof b.recap === "boolean" ? b.recap : old?.recap !== false,
      updated: new Date().toISOString(),
    };
    await redis.set(key, rec);
    await redis.sadd(PUSH_SET, id);
    return res.status(200).json({ ok: true, slots: rec.slots });
  }
  if (b.action === "test") {
    const rec = old || (sub ? { subscription: sub, ctx: cleanCtx(b.ctx), appUrl: cleanUrl(b.appUrl), recent: [] } : null);
    if (!rec) return res.status(404).json({ error: "not_subscribed" });
    const slot = b.slot === RECAP ? RECAP : SLOTS[b.slot] ? b.slot : slotNow();
    const ctx = b.ctx ? cleanCtx(b.ctx) : rec.ctx;
    const msg = slot === RECAP ? { ...buildRecap(ctx), slot } : { ...(await buildMessage(slot, ctx, rec.recent || [])), slot };
    try {
      await sendPush(rec, msg);
      if (old) await redis.set(key, { ...old, recent: [...(old.recent || []), msg.raw].slice(-12) });
      return res.status(200).json({ ok: true, title: msg.title, body: msg.body });
    } catch (e) {
      if (isGone(e)) { await redis.del(key); await redis.srem(PUSH_SET, id); return res.status(410).json({ error: "subscription_gone" }); }
      console.error("Gagal kirim push uji:", e.statusCode, e.body || e.message);
      return res.status(502).json({ error: "send_failed", message: String(e.body || e.message || "").slice(0, 200) });
    }
  }
  return res.status(400).json({ error: "invalid_action" });
}

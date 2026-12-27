// Klien Google Gemini (REST generateContent) tanpa SDK tambahan. Kunci API hanya dibaca dari env server.
import { DEFAULT_MODEL, resolveModel } from "./server.js";

const BASE = "https://generativelanguage.googleapis.com/v1beta/models";

export const geminiKey = (env = process.env) => String(env.GEMINI_API_KEY || env.GOOGLE_API_KEY || "").trim();

export class GeminiError extends Error {
  constructor(status, message, reason = "") {
    super(message);
    this.status = status;
    this.reason = reason; // mis. API_KEY_INVALID dari error.details[].reason
  }
  get authFailed() { return this.status === 401 || this.status === 403 || this.reason === "API_KEY_INVALID" || /api key not valid/i.test(this.message); }
  get rateLimited() { return this.status === 429; }
  get modelNotFound() { return this.status === 404; }
}

// Satu panggilan generateContent. body = { contents, systemInstruction?, generationConfig?, tools? }.
export async function generate(model, body, { timeout = 55000 } = {}) {
  let r;
  try {
    r = await fetch(`${BASE}/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": geminiKey() },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeout),
    });
  } catch (e) {
    throw new GeminiError(0, e?.name === "TimeoutError" ? "timeout" : String(e?.message || e));
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const reason = (j?.error?.details || []).map((d) => d?.reason).find(Boolean) || "";
    throw new GeminiError(r.status, String(j?.error?.message || r.statusText || "error"), reason);
  }
  return j;
}

// Panggil model dari GEMINI_MODEL; bila nama modelnya tidak dikenal (404), pakai model bawaan daripada gagal.
export async function generateWithFallback(body, opts) {
  const model = resolveModel();
  try {
    return await generate(model, body, opts);
  } catch (e) {
    if (!(e instanceof GeminiError) || !e.modelNotFound || model === DEFAULT_MODEL) throw e;
    console.error(`Model "${model}" tidak ditemukan, beralih ke ${DEFAULT_MODEL}`);
    return generate(DEFAULT_MODEL, body, opts);
  }
}

const BLOCKED = ["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "RECITATION", "IMAGE_SAFETY"];
// Ringkas jawaban Gemini: teks (tanpa bagian "thought"), alasan berhenti, dan model yang menjawab.
export function readResponse(j) {
  const cand = j?.candidates?.[0];
  const parts = cand?.content?.parts || [];
  const text = parts.filter((p) => typeof p.text === "string" && !p.thought).map((p) => p.text).join("");
  const finish = cand?.finishReason || "";
  const refused = Boolean(j?.promptFeedback?.blockReason) || BLOCKED.includes(finish);
  return { text, finish, refused, truncated: finish === "MAX_TOKENS", model: j?.modelVersion || resolveModel(), candidate: cand };
}

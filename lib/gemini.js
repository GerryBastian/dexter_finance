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

// Model cadangan (stabil) bila model utama penuh, kena batas kuota, atau tidak dikenal.
// Yang lebih pintar dulu; flash-lite paling akhir.
const BACKUPS = ["gemini-3.8-flash", "gemini-3.5-flash-lite"];
const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));

// Panggil model dari GEMINI_MODEL. 404 (nama salah), 429, dan 5xx (mis. 503 "high demand") pindah ke model berikutnya.
// Semua percobaan berbagi satu batas waktu supaya tetap muat dalam batas 60 detik Vercel.
// thinking: "LOW" | "MEDIUM" | "HIGH". Tanpa ini flash-lite memakai "minimal" dan mudah melewatkan aturan di prompt panjang.
export async function generateWithFallback(body, { timeout = 55000, thinking = "" } = {}) {
  const end = Date.now() + timeout, main = resolveModel();
  const models = [...new Set([main, DEFAULT_MODEL, ...BACKUPS])];
  let first = null;
  for (const model of models) {
    const left = end - Date.now();
    if (first && left < 4000) break;
    try {
      const smart = thinking ? { ...body, generationConfig: { ...body.generationConfig, thinkingConfig: { thinkingLevel: thinking } } } : body;
      const j = await generate(model, smart, { timeout: left }).catch((e) => {
        // Model lama (mis. gemini-2.5) menolak thinkingLevel: ulangi tanpa pengaturan itu.
        if (thinking && e.status === 400 && /thinking/i.test(e.message)) return generate(model, body, { timeout: Math.max(1000, end - Date.now()) });
        throw e;
      });
      return model === main ? j : { ...j, usedFallback: true };
    } catch (e) {
      if (!(e instanceof GeminiError) || !(e.modelNotFound || e.rateLimited || e.status >= 500)) throw first || e;
      console.error(`Model "${model}" gagal (${e.status}), mencoba model berikutnya`);
      // Yang dilaporkan ke pengguna: penyebab sebenarnya (penuh/kuota), bukan 404 dari nama model.
      if (!first || first.modelNotFound) first = e;
      if (!e.modelNotFound) await pause(300 + Math.random() * 300);
    }
  }
  throw first;
}

const BLOCKED = ["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "RECITATION", "IMAGE_SAFETY"];
// Ringkas jawaban Gemini: teks (tanpa bagian "thought"), alasan berhenti, dan model yang menjawab.
export function readResponse(j) {
  const cand = j?.candidates?.[0];
  const parts = cand?.content?.parts || [];
  const text = parts.filter((p) => typeof p.text === "string" && !p.thought).map((p) => p.text).join("");
  const finish = cand?.finishReason || "";
  const refused = Boolean(j?.promptFeedback?.blockReason) || BLOCKED.includes(finish);
  return { text, finish, refused, truncated: finish === "MAX_TOKENS", fallback: Boolean(j?.usedFallback), model: j?.modelVersion || resolveModel(), candidate: cand };
}

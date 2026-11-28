// POST /api/chat — Dexter memahami pesan bebas ("Kopi 15rb", "sisa budget kopi?")
// lewat Claude. Kunci API hanya dibaca dari environment variable server.
import Anthropic from "@anthropic-ai/sdk";

const MODEL = process.env.CLAUDE_MODEL || "claude-sonnet-5-5";
const CATEGORIES = ["makanan", "kopi", "transportasi", "hunian", "utilitas", "belanja", "hiburan", "keluarga", "kesehatan", "lainnya", "gaji", "pemasukan", "tabungan"];

const SCHEMA = {
  type: "object",
  properties: {
    intent: { type: "string", enum: ["transaction", "question", "other"] },
    transaction: {
      type: "object",
      properties: {
        type: { type: "string", enum: ["expense", "income", "saving"] },
        amount: { type: "integer" },
        category: { type: "string", enum: CATEGORIES },
        description: { type: "string" },
        date_offset_days: { type: "integer" },
      },
      required: ["type", "amount", "category", "description", "date_offset_days"],
      additionalProperties: false,
    },
    reply: { type: "string" },
  },
  required: ["intent", "transaction", "reply"],
  additionalProperties: false,
};

const SYSTEM = `Kamu adalah Dexter, asisten keuangan pribadi di aplikasi Dexter Finance. Pengguna menulis dalam bahasa Indonesia santai, mata uang Rupiah.

Tugasmu untuk setiap pesan:
1. Jika pesan mencatat transaksi (contoh: "Beli makan siang 9000", "Kopi 15rb", "Gajian 6 juta", "Transfer mama 500 ribu", "Bayar kos 1,8 juta"), isi intent "transaction":
   - amount: bilangan bulat Rupiah. "rb"/"ribu"/"k" = ×1.000, "jt"/"juta" = ×1.000.000, koma atau titik sebelum satuan adalah desimal ("1,8 juta" = 1800000), titik di angka tanpa satuan adalah pemisah ribuan ("25.000" = 25000).
   - type: "income" untuk gaji, bonus, THR, hasil jual, uang masuk; "saving" untuk menabung/setor tabungan; selain itu "expense".
   - category: pilih yang paling sesuai. Gaji/gajian/THR → "gaji"; pemasukan lain → "pemasukan"; tabungan → "tabungan". Transfer ke orang tua/keluarga → "keluarga". Sewa kos → "hunian". Listrik, internet, pulsa → "utilitas". Nongkrong, nonton, langganan hiburan → "hiburan".
   - description: frasa singkat berhuruf kapital di awal tanpa nominal dan tanpa kata "beli" (contoh: "Makan siang", "Transfer mama", "Bayar kos").
   - date_offset_days: 0 untuk hari ini, -1 untuk "kemarin", dan seterusnya.
   - reply: satu kalimat pendek, misal "Pengeluaran makan siang berhasil dikenali."
2. Jika pesan adalah pertanyaan soal keuangan pengguna, isi intent "question" dan jawab di reply memakai data ringkasan yang diberikan. Jawab singkat (maksimal 3 kalimat), pakai angka Rupiah berformat "Rp1.234.567". Jangan mengarang angka yang tidak ada di data.
3. Selain itu, intent "other" dan reply menjelaskan dengan ramah bahwa kamu membantu mencatat transaksi dan menjawab pertanyaan budget, dengan satu contoh.

Jika intent bukan "transaction", tetap isi transaction dengan nilai netral: type "expense", amount 0, category "lainnya", description "", date_offset_days 0.`;

let client;

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "method_not_allowed" });
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    // Aplikasi akan memakai parser lokal sampai kunci dipasang di Vercel.
    return res.status(503).json({ mode: "fallback", error: "not_configured" });
  }
  const code = process.env.DEXTER_ACCESS_CODE;
  if (code && req.headers["x-dexter-code"] !== code) {
    return res.status(401).json({ error: "access_code_required" });
  }

  const { text, context } = req.body || {};
  if (typeof text !== "string" || !text.trim() || text.length > 500) {
    return res.status(400).json({ error: "invalid_text" });
  }
  const contextJson = JSON.stringify(context ?? {}).slice(0, 6000);

  try {
    client ??= new Anthropic(); // dibuat saat dipakai, setelah env tersedia
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 2048,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      system: SYSTEM,
      messages: [{ role: "user", content: `Ringkasan keuangan pengguna (JSON):\n${contextJson}\n\nPesan pengguna:\n${text.trim()}` }],
    });

    if (response.stop_reason === "refusal") {
      return res.status(200).json({ mode: "ai", intent: "other", transaction: null, reply: "Maaf, aku tidak bisa memproses pesan itu. Coba tulis transaksinya, misal “Kopi 15rb”." });
    }
    const textBlock = response.content.find((b) => b.type === "text");
    const out = JSON.parse(textBlock?.text ?? "{}");
    const tx = out.intent === "transaction" && out.transaction?.amount > 0 ? out.transaction : null;
    return res.status(200).json({ mode: "ai", model: response.model, intent: tx ? "transaction" : out.intent === "transaction" ? "other" : out.intent, transaction: tx, reply: out.reply || "" });
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) {
      console.error("Kunci API ditolak:", error.message);
      return res.status(502).json({ error: "invalid_api_key" });
    }
    if (error instanceof Anthropic.RateLimitError) {
      return res.status(429).json({ error: "rate_limited" });
    }
    if (error instanceof Anthropic.APIError) {
      console.error(`Claude API error ${error.status}:`, error.message);
      return res.status(502).json({ error: "upstream_error" });
    }
    console.error(error);
    return res.status(500).json({ error: "internal_error" });
  }
}

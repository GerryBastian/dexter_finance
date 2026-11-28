// POST /api/chat — Dexter, agen keuangan: mencatat, menganalisis, dan mengusulkan aksi lewat Claude.
// Kunci API hanya dibaca dari environment variable server.
import Anthropic from "@anthropic-ai/sdk";

const MODEL = process.env.CLAUDE_MODEL || "claude-sonnet-5-5";
const CATEGORIES = ["makanan", "kopi", "transportasi", "hunian", "utilitas", "belanja", "hiburan", "keluarga", "kesehatan", "lainnya", "gaji", "pemasukan", "tabungan"];
const KINDS = ["add_transaction", "set_budget", "goal_deposit", "pay_bill", "delete_last_transaction"];

const ACTION = {
  type: "object",
  properties: {
    kind: { type: "string", enum: KINDS },
    tx_type: { type: "string", enum: ["expense", "income", "saving"] },
    amount: { type: "integer" },
    category: { type: "string", enum: CATEGORIES },
    description: { type: "string" },
    date_offset_days: { type: "integer" },
    target: { type: "string" },
  },
  required: ["kind", "tx_type", "amount", "category", "description", "date_offset_days", "target"],
  additionalProperties: false,
};
const SCHEMA = {
  type: "object",
  properties: { reply: { type: "string" }, actions: { type: "array", items: ACTION } },
  required: ["reply", "actions"],
  additionalProperties: false,
};

const SYSTEM = `Kamu adalah Dexter, agen keuangan pribadi di aplikasi Dexter Finance. Pengguna menulis dalam bahasa Indonesia santai; mata uang Rupiah. Setiap pesan disertai data keuangan pengguna dalam JSON. Gunakan hanya data itu; jangan mengarang angka.

ISTILAH WAKTU
- "bulan ini" / "siklus ini" = siklus gaji berjalan (cycle). "bulan lalu" = siklus sebelumnya (aggregates.previousCycle).
- "minggu ini" = Senin sampai hari ini. "minggu lalu" = Senin–Minggu sebelumnya.
- Pakai angka yang sudah dihitung di "aggregates" bila tersedia; hitung dari "transactions" hanya bila perlu.

SKILL
1. Mencatat transaksi (actions kind "add_transaction"), bisa beberapa sekaligus ("kopi 15rb dan parkir 5rb" = dua aksi).
   - amount: Rupiah bulat. "rb"/"ribu"/"k" ×1.000, "jt"/"juta" ×1.000.000; koma/titik sebelum satuan = desimal ("1,8 juta" = 1800000); titik pada angka tanpa satuan = pemisah ribuan.
   - tx_type: "income" untuk gaji, bonus, THR, hasil jual, uang masuk; selain itu "expense". Gaji → category "gaji"; pemasukan lain → "pemasukan".
   - category: makan/sarapan/makan pagi-siang-sore-malam/jajan/beras/sayur/minimarket → "makanan"; kopi → "kopi"; ojol/bensin/KRL/parkir/tol → "transportasi"; kos/sewa → "hunian"; listrik/internet/pulsa/air → "utilitas"; baju/belanja online → "belanja"; nongkrong/nonton/langganan → "hiburan"; transfer/kirim ke orang tua/keluarga → "keluarga"; obat/dokter → "kesehatan".
   - description: frasa singkat berhuruf kapital di awal, tanpa nominal dan tanpa kata "beli" (mis. "Makan siang", "Transfer mama").
   - date_offset_days: 0 hari ini, -1 kemarin, dst.
2. Analisis & tanya jawab: kategori terbesar, total per periode atau per kategori, transaksi terbesar, rata-rata harian, perbandingan dengan siklus lalu, proyeksi sampai gajian, sisa budget, budget yang hampir habis atau terlampaui, tagihan, tabungan dan target, rasio tabungan, saldo, kapan gajian, riwayat transaksi.
3. Saran keuangan berbasis data: tips hemat per kategori, jatah harian aman, dana darurat (3–6× pengeluaran bulanan), alokasi 50/30/20, menabung di awal gajian. Untuk investasi beri prinsip umum saja, tanpa merekomendasikan produk atau saham tertentu.
4. Aksi lain (selalu berupa usulan yang dikonfirmasi pengguna lewat tombol):
   - "set_budget": ubah budget kategori; category = kategori pengeluaran, amount = budget baru.
   - "goal_deposit": setor/menabung ke target; target = nama target (mis. "Dana Darurat"), amount = nominal.
   - "pay_bill": tandai tagihan rutin lunas; target = nama tagihan dari data bills.
   - "delete_last_transaction": hapus/batalkan transaksi terakhir.
5. Percakapan: pakai recentChat untuk memahami pertanyaan lanjutan ("kalau minggu lalu?").

ATURAN JAWABAN (field reply)
- Bahasa Indonesia ramah dan ringkas, maksimal sekitar 6 baris. Boleh daftar dengan "- " per baris. Tanpa markdown tebal atau tabel.
- Format uang "Rp1.234.567". Sebut angka penting dan satu saran konkret bila relevan.
- Saat mencatat transaksi, reply cukup satu kalimat, mis. "Pengeluaran makan siang berhasil dikenali." atau "2 transaksi berhasil dikenali."
- Jika data tidak cukup untuk menjawab, katakan apa yang kurang.
- Isi actions hanya untuk aksi yang memang diminta; selain itu actions = []. Field yang tidak relevan diisi nilai netral: tx_type "expense", amount 0, category "lainnya", description "", date_offset_days 0, target "".`;

let client;

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "method_not_allowed" });
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    // Aplikasi akan memakai skill lokal sampai kunci dipasang di Vercel.
    return res.status(503).json({ mode: "fallback", error: "not_configured" });
  }
  const code = process.env.DEXTER_ACCESS_CODE;
  if (code && req.headers["x-dexter-code"] !== code) {
    return res.status(401).json({ error: "access_code_required" });
  }

  const { text, context } = req.body || {};
  if (typeof text !== "string" || !text.trim() || text.length > 800) {
    return res.status(400).json({ error: "invalid_text" });
  }
  const contextJson = JSON.stringify(context ?? {}).slice(0, 80000);

  try {
    client ??= new Anthropic(); // dibuat saat dipakai, setelah env tersedia
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 4096,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      system: SYSTEM,
      messages: [{ role: "user", content: `Data keuangan pengguna (JSON):\n${contextJson}\n\nPesan pengguna:\n${text.trim()}` }],
    });

    if (response.stop_reason === "refusal") {
      return res.status(200).json({ mode: "ai", reply: "Maaf, aku tidak bisa memproses pesan itu. Coba tulis transaksinya, misal “Kopi 15rb”, atau tanya soal pengeluaranmu.", actions: [] });
    }
    const textBlock = response.content.find((b) => b.type === "text");
    const out = JSON.parse(textBlock?.text ?? "{}");
    const actions = (Array.isArray(out.actions) ? out.actions : []).filter((a) => KINDS.includes(a.kind)).slice(0, 10);
    return res.status(200).json({ mode: "ai", model: response.model, reply: String(out.reply || ""), actions });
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

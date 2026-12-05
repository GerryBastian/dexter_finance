// Push notification Dexter: jadwal, isi (pantun & motivasi), penyimpanan langganan, dan pengiriman Web Push.
import { createHash } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import webpush from "web-push";
import { DEFAULT_MODEL, resolveModel } from "./server.js";
import { jakartaToday } from "./digest.js";

// Jam dalam WIB. Vercel Hobby menjalankan tiap cron sekali sehari, bisa meleset sampai ±59 menit.
export const SLOTS = {
  pagi: { hour: 9, label: "09.00", theme: "pagi hari: semangat memulai hari dan ingat jatah belanja harian" },
  siang: { hour: 12, label: "12.00", theme: "jam makan siang: makan enak tapi tetap hemat, hindari jajan berlebih" },
  sore: { hour: 15, label: "15.00", theme: "sore hari: godaan ngopi, jajan sore, dan belanja online" },
  petang: { hour: 18, label: "18.00", theme: "pulang kerja: hindari belanja impulsif dan catat pengeluaran hari ini" },
  malam: { hour: 21, label: "21.00", theme: "malam hari: refleksi pengeluaran hari ini, catat sebelum tidur, dan semangat untuk besok" },
};
export const SLOT_KEYS = Object.keys(SLOTS);

export const pushConfigured = () => Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
export const PUSH_SET = "dexter:pushsubs";
export const pushId = (endpoint) => createHash("sha256").update(String(endpoint)).digest("hex").slice(0, 24);
export const pushKey = (id) => `dexter:push:${id}`;

// Slot terdekat dari jam sekarang di Jakarta (cadangan bila cron dipanggil tanpa ?slot=).
export function slotNow(date = new Date()) {
  const h = (date.getUTCHours() + 7) % 24 + date.getUTCMinutes() / 60;
  return SLOT_KEYS.reduce((best, k) => (Math.abs(SLOTS[k].hour - h) < Math.abs(SLOTS[best].hour - h) ? k : best), SLOT_KEYS[0]);
}

const num = (v) => (Number.isFinite(+v) ? Math.round(+v) : 0);
const isoDate = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || "") ? v : null);
function cleanFood(f) {
  if (!f || typeof f !== "object") return null;
  return { on: !!f.on, perDay: num(f.perDay), date: isoDate(f.date), spentToday: num(f.spentToday), spentYesterday: num(f.spentYesterday), leftoverYesterday: num(f.leftoverYesterday), sweptTotal: num(f.sweptTotal), yInCycle: !!f.yInCycle, cycleEnd: isoDate(f.cycleEnd) };
}
// Hanya ringkasan yang dibutuhkan untuk menyesuaikan isi notifikasi; rincian transaksi tidak pernah dikirim.
export function cleanCtx(c = {}) {
  return {
    food: cleanFood(c.food),
    name: String(c.name || "").slice(0, 40),
    date: /^\d{4}-\d{2}-\d{2}$/.test(c.date) ? c.date : null,
    safe: num(c.safe),
    daily: num(c.daily),
    todaySpent: num(c.todaySpent),
    daysToPayday: num(c.daysToPayday),
    goal: c.goal && c.goal.name ? { name: String(c.goal.name).slice(0, 40), saved: num(c.goal.saved), target: num(c.goal.target) } : null,
    week: cleanWeek(c.week),
  };
}
// Ringkasan minggu (Senin-Minggu) untuk recap mingguan. Hanya angka total, tanpa rincian transaksi.
function cleanWeek(w) {
  if (!w || typeof w !== "object" || !isoDate(w.start)) return null;
  return {
    start: isoDate(w.start), end: isoDate(w.end), spent: num(w.spent), prevSpent: num(w.prevSpent), income: num(w.income), saved: num(w.saved),
    topCat: String(w.topCat || "").slice(0, 30), topCatAmt: num(w.topCatAmt), txCount: num(w.txCount), noSpendDays: num(w.noSpendDays),
    streak: num(w.streak), quests: num(w.quests), safe: num(w.safe), daysToPayday: num(w.daysToPayday),
  };
}
export const cleanSlots = (slots) => (Array.isArray(slots) ? SLOT_KEYS.filter((k) => slots.includes(k)) : SLOT_KEYS.slice());

// Recap mingguan: dikirim Minggu malam (cron "0 12 * * 0" UTC = 19.00 WIB) ke semua pelanggan push yang tidak mematikannya.
export const RECAP = "recap";
const mondayOf = (s) => { const d = new Date(`${s}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
const short = (n) => (n >= 1e6 ? `Rp${(n / 1e6).toLocaleString("id-ID", { maximumFractionDigits: 2 })}jt` : rp(n));
// Isi recap memakai angka apa adanya (bukan ditulis ulang Claude) supaya selalu akurat.
export function buildRecap(ctx, today = jakartaToday()) {
  const w = ctx?.week;
  const fresh = w && w.start === mondayOf(today);
  if (!fresh) {
    return { title: "Recap mingguan Dexter", body: "Minggu ini sudah selesai. Buka Dexter untuk lihat ke mana uangmu pergi dan siapkan minggu depan.", raw: "recap-generic", url: "#recap" };
  }
  const lines = [];
  const diff = w.prevSpent > 0 ? Math.round(((w.spent - w.prevSpent) / w.prevSpent) * 100) : null;
  lines.push(`Keluar ${short(w.spent)}${diff == null ? "" : diff < 0 ? `, ${-diff}% lebih hemat dari minggu lalu` : diff > 0 ? `, naik ${diff}% dari minggu lalu` : ", sama dengan minggu lalu"}.`);
  if (w.topCat && w.topCatAmt) lines.push(`Terboros: ${w.topCat} ${short(w.topCatAmt)}.`);
  const bits = [w.noSpendDays ? `${w.noSpendDays} hari tanpa jajan` : "", w.streak ? `streak ${w.streak} hari` : "", w.quests ? `${w.quests} quest selesai` : ""].filter(Boolean);
  if (bits.length) lines.push(bits.join(", ").replace(/^./, (c) => c.toUpperCase()) + ".");
  if (w.saved > 0) lines.push(`Ditabung ${short(w.saved)}.`);
  const title = diff != null && diff < 0 ? "Recap minggu ini: makin hemat" : "Recap minggu ini";
  return { title, body: lines.join(" ").slice(0, 300), raw: `recap-${w.start}`, url: "#recap" };
}
export const cleanSubscription = (s) =>
  s && typeof s.endpoint === "string" && /^https:\/\//.test(s.endpoint) && s.keys && typeof s.keys.p256dh === "string" && typeof s.keys.auth === "string"
    ? { endpoint: s.endpoint.slice(0, 600), keys: { p256dh: s.keys.p256dh.slice(0, 200), auth: s.keys.auth.slice(0, 100) } }
    : null;

const rp = (n) => "Rp" + Math.round(n || 0).toLocaleString("id-ID");
const shiftISO = (s, n) => { const d = new Date(`${s}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

// Kabar sisa jatah makan kemarin untuk push pagi. Kalau aplikasi terakhir disinkronkan kemarin, server menghitung
// sendiri: sisa kemarin = jatah harian - makan kemarin (data "hari ini" milik sinkronan kemarin).
export function foodNews(ctx, today = jakartaToday()) {
  const f = ctx?.food;
  if (!f || !f.on || !f.perDay || !f.date) return null;
  if (f.date === today) return f.yInCycle ? { left: f.leftoverYesterday, spent: f.spentYesterday, total: f.sweptTotal, perDay: f.perDay } : null;
  if (f.date === shiftISO(today, -1) && f.cycleEnd && today <= f.cycleEnd) {
    const left = Math.max(0, f.perDay - f.spentToday);
    return { left, spent: f.spentToday, total: f.sweptTotal + left, perDay: f.perDay };
  }
  return null; // data terlalu lama atau siklus baru: jangan menebak
}
export const foodLine = (n) => !n ? "" : n.left > 0
  ? `🍽 Sisa jatah makan kemarin ${rp(n.left)} sudah masuk uang bebas (total ${rp(n.total)} siklus ini).`
  : `🍽 Kemarin makan ${rp(n.spent)}, pas atau di atas jatah ${rp(n.perDay)}, jadi tidak ada sisa yang dipindah.`;
const pick = (a) => a[Math.floor(Math.random() * a.length)];

// Cadangan bila Claude tidak tersedia. Pantun: sampiran 2 baris, isi 2 baris, rima a-b-a-b.
export const PANTUN = [
  "Jalan-jalan ke Kota Tua,\njangan lupa membawa payung.\nGaji datang jangan dihabiskan semua,\nsisihkan dulu untuk menabung.",
  "Anak itik berenang di kali,\nair kali jernih dan dingin.\nSebelum checkout pikir dua kali,\nitu butuh atau sekadar ingin?",
  "Mendaki gunung sampai ke bukit,\nbawa bekal nasi dan sambal.\nMenabung walau hanya sedikit,\nlama-lama jadi modal.",
  "Ada udang di balik batu,\nbatu besar di tepi kali.\nKalau ingin barang baru,\ntunggu tiga hari baru beli.",
  "Kalau ada sumur di ladang,\nboleh kita menumpang mandi.\nKalau gaji sudah datang,\nnabung dulu, jajan nanti.",
  "Bunga melati bunga kenanga,\nharum semerbak di pagi hari.\nUang kecil jangan dianggap tiada,\nlama-lama bocor tanpa disadari.",
  "Ke Bandung naik kereta,\nsampai stasiun hari sudah senja.\nMau liburan boleh saja,\nasal dana darurat tetap terjaga.",
  "Pergi memancing di tepi danau,\ndapat ikan seekor gurami.\nJangan tergoda flash sale yang silau,\ningat target yang kau impikan kini.",
  "Pergi ke pasar membeli tomat,\ntomat merah dibawa pulang.\nKalau belanja dengan hemat,\nakhir bulan hati pun senang.",
  "Hujan turun di sore hari,\nanak kecil berlari-lari.\nJajan sore boleh sesekali,\njangan sampai setiap hari.",
  "Beli sayur di pasar pagi,\npulangnya mampir membeli roti.\nCatat pengeluaran setiap hari,\nbiar dompet tak bikin sakit hati.",
  "Buah mangga buah kedondong,\ndijual murah di pinggir jalan.\nHidup hemat bukan pelit dong,\ntapi pintar mengatur keuangan.",
];
export const MOTIVASI = [
  "Setiap Rp10.000 yang tidak jadi jajan hari ini adalah satu langkah kecil menuju targetmu.",
  "Orang kaya bukan yang gajinya besar, tapi yang tahu ke mana uangnya pergi. Sudah catat hari ini?",
  "Butuh atau ingin? Kalau masih ragu, tunda 72 jam. Biasanya keinginannya hilang duluan.",
  "Kopi kekinian 30rb × 20 hari = Rp600rb sebulan. Seduh sendiri sesekali, bedanya terasa.",
  "Bayar dirimu dulu: sisihkan tabungan di hari gajian, baru belanja sisanya.",
  "Diskon 50% tetap berarti kamu mengeluarkan 50%. Belanja karena perlu, bukan karena murah.",
  "Dana darurat bukan untuk liburan. Ia ada supaya kamu tetap tenang saat hal tak terduga datang.",
  "Konsisten kecil mengalahkan niat besar yang cuma sekali. Hari ini hemat, besok tenang.",
  "Coba hitung harga barang dalam jam kerja. Masih mau beli?",
  "Uang yang dicatat bisa dikendalikan. Uang yang tidak dicatat diam-diam menghilang.",
  "Bandingkan dirimu dengan dirimu bulan lalu, bukan dengan feed media sosial orang lain.",
  "Target besar dicapai dengan setoran kecil yang tidak pernah bolos.",
  "Sebelum checkout, hapus dulu dari keranjang. Kalau besok masih kepikiran, baru pertimbangkan lagi.",
];
const TITLES = { pagi: "Pagi dari Dexter ☀️", siang: "Jam makan siang 🍱", sore: "Rehat sore ☕", petang: "Pulang kerja 🚶", malam: "Sebelum tidur 🌙" };

function dataLine(ctx, slot) {
  if (!ctx || ctx.date == null) return "";
  if (slot === "malam" || slot === "petang") return ctx.todaySpent > ctx.daily && ctx.daily > 0 ? `Hari ini ${rp(ctx.todaySpent)}, lewat jatah ${rp(ctx.daily)}.` : `Jatah hari ini ${rp(ctx.daily)}. Sudah catat belum?`;
  return ctx.daily > 0 ? `Jatah aman hari ini ${rp(ctx.daily)}.` : "";
}
export function fallbackMessage(slot, ctx, recent = [], today) {
  const pool = (Math.random() < 0.5 ? PANTUN : MOTIVASI).filter((x) => !recent.includes(x));
  const text = pick(pool.length ? pool : MOTIVASI);
  const lines = [dataLine(ctx, slot), slot === "pagi" ? foodLine(foodNews(ctx, today)) : ""].filter(Boolean);
  return { title: TITLES[slot] || "Dexter", body: [text, ...lines].join("\n"), raw: text };
}

const STYLES = [
  "pantun jenaka 4 baris (sampiran 2 baris, isi 2 baris, rima a-b-a-b)",
  "pantun nasihat 4 baris (sampiran 2 baris, isi 2 baris, rima a-b-a-b)",
  "motivasi singkat ala teman dekat yang santai",
  "fakta atau hitungan keuangan kecil yang mengejutkan, lalu satu ajakan",
  "kalimat bijak dengan twist lucu soal hemat",
  "tebak-tebakan receh bertema uang beserta jawabannya",
];
const MSG_SCHEMA = {
  type: "object",
  properties: { title: { type: "string" }, body: { type: "string" } },
  required: ["title", "body"],
  additionalProperties: false,
};
let client;

// Isi notifikasi unik dari Claude; kembali ke koleksi bawaan bila Claude tidak tersedia.
export async function buildMessage(slot, ctx, recent = [], today = jakartaToday()) {
  if (!process.env.ANTHROPIC_API_KEY) return fallbackMessage(slot, ctx, recent, today);
  // Kabar sisa jatah makan ditambahkan apa adanya (angka pasti), bukan ditulis ulang oleh Claude.
  const food = slot === "pagi" ? foodLine(foodNews(ctx, today)) : "";
  const withFood = (m) => (food ? { ...m, body: `${m.body}\n${food}` } : m);
  const style = pick(STYLES);
  const { food: _food, ...rest } = ctx || {};
  // Data belum diperbarui hari ini (date null): jangan kirim angka harian lama (todaySpent/safe/daily kemarin) ke Claude,
  // supaya notifikasi tidak menyebut "hari ini kamu sudah belanja Rp…" dari data kemarin. Sama seperti dataLine().
  const ctxForClaude = rest.date ? rest : { name: rest.name, goal: rest.goal, note: "Angka harian belum diperbarui hari ini; jangan menyebut saldo, jatah, atau belanja hari ini." };
  const prompt = `Buat SATU notifikasi push untuk aplikasi pencatat keuangan Dexter Finance.
Waktu: ${SLOTS[slot].label} WIB (${SLOTS[slot].theme}).
Gaya: ${style}.
Data pengguna (boleh dipakai satu angka secara alami, jangan mengarang angka lain): ${JSON.stringify(ctxForClaude)}${food ? "\nSatu kalimat soal sisa jatah makan kemarin akan ditambahkan otomatis di akhir notifikasi; jangan membahas sisa jatah makan." : ""}
Notifikasi sebelumnya (jangan diulang atau dimiripkan): ${JSON.stringify(recent.slice(-8))}
Aturan: bahasa Indonesia santai dan hangat, panggil pengguna "kamu" (atau namanya), unik dan tidak klise.
- title: maksimal 40 karakter, boleh satu emoji.
- body: maksimal 220 karakter. Untuk pantun, pisahkan 4 barisnya dengan \\n dan pastikan rimanya a-b-a-b.`;
  const ask = (model) => {
    client ??= new Anthropic();
    return client.beta.messages.create({
      model,
      max_tokens: 1200,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: MSG_SCHEMA } },
      messages: [{ role: "user", content: prompt }],
    });
  };
  try {
    const model = resolveModel();
    let r;
    try { r = await ask(model); } catch (e) {
      if (!(e instanceof Anthropic.NotFoundError) || model === DEFAULT_MODEL) throw e;
      r = await ask(DEFAULT_MODEL);
    }
    if (r.stop_reason === "refusal") return fallbackMessage(slot, ctx, recent, today);
    const out = JSON.parse(r.content.find((b) => b.type === "text")?.text || "{}");
    const title = String(out.title || "").trim().slice(0, 60), body = String(out.body || "").trim().slice(0, 300);
    return title && body ? withFood({ title, body, raw: body }) : fallbackMessage(slot, ctx, recent, today);
  } catch (e) {
    console.error("Gagal membuat isi notifikasi:", e.message);
    return fallbackMessage(slot, ctx, recent, today);
  }
}

// Mengirim satu notifikasi. Melempar error dengan statusCode 404/410 bila langganan sudah tidak berlaku.
export async function sendPush(rec, msg) {
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || (/^https:\/\//.test(rec.appUrl || "") ? rec.appUrl : "mailto:dexter-finance@example.com"),
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY,
  );
  const hash = msg.url || "#home";
  const payload = JSON.stringify({ title: msg.title, body: msg.body, url: rec.appUrl ? `${rec.appUrl.replace(/\/+$/, "")}/${hash}` : `/${hash}`, tag: `dexter-${msg.slot || "push"}` });
  return webpush.sendNotification(rec.subscription, payload, { TTL: 3 * 3600, urgency: "normal" });
}
export const isGone = (e) => e && (e.statusCode === 404 || e.statusCode === 410);

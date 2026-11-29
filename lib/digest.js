// Menyusun email pengingat harian dari ringkasan yang disinkronkan aplikasi.
const BLN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const pad = (n) => String(n).padStart(2, "0");
const isoUTC = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const parse = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const dayDiff = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
const fmtDate = (s) => { const d = parse(s); return `${d.getUTCDate()} ${BLN[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
export const rp = (n) => `${n < 0 ? "-" : ""}Rp${Math.round(Math.abs(n)).toLocaleString("id-ID")}`;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Tanggal hari ini di zona Asia/Jakarta (UTC+7), format YYYY-MM-DD.
export function jakartaToday() {
  return isoUTC(new Date(Date.now() + 7 * 3600e3));
}

function nextDue(day, todayISO, paidDue) {
  const t = parse(todayISO);
  const mk = (y, m) => new Date(Date.UTC(y, m, Math.min(day, new Date(Date.UTC(y, m + 1, 0)).getUTCDate())));
  let d = mk(t.getUTCFullYear(), t.getUTCMonth());
  if (isoUTC(d) < todayISO || isoUTC(d) === paidDue) d = mk(t.getUTCFullYear(), t.getUTCMonth() + 1);
  return isoUTC(d);
}

export function buildDigest(p, todayISO) {
  const items = [];
  if (p.notifBills !== false) {
    for (const b of p.bills || []) {
      const due = nextDue(b.day, todayISO, b.paidDue);
      const inDays = dayDiff(todayISO, due);
      if (inDays > 2) continue;
      const when = inDays === 0 ? "hari ini" : inDays === 1 ? "besok" : "lusa";
      items.push({ tone: inDays === 0 ? "bad" : "warn", title: `${b.name} jatuh tempo ${when}`, detail: `${rp(b.amount)} · ${fmtDate(due)}` });
    }
  }
  // Data budget hanya berlaku selama siklus yang disinkronkan belum berakhir.
  if (p.notifBudget !== false && p.cycle && todayISO >= p.cycle.start && todayISO <= p.cycle.end) {
    const warnAt = p.warnAt || 85;
    for (const c of p.budgets || []) {
      if (!c.budget) continue;
      // c.spent * 100 / c.budget (bukan c.spent / c.budget * 100) agar 100,5% tidak terbaca 100%.
      const pct = Math.round((c.spent * 1000) / c.budget) / 10;
      const pctTxt = `${pct.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`;
      if (c.spent > c.budget) items.push({ tone: "bad", title: `Budget ${c.label} terlampaui`, detail: `Lewat ${rp(c.spent - c.budget)} (${pctTxt} dari ${rp(c.budget)})` });
      // Kategori tetap (kos, tagihan, keluarga) sama seperti di aplikasi: aman selama belum melewati budget.
      else if (!c.fixed && pct >= warnAt) items.push({ tone: "warn", title: `Budget ${c.label} sudah ${pctTxt}`, detail: `Sisa ${rp(c.budget - c.spent)} dari ${rp(c.budget)}` });
    }
  }
  return items;
}

// Pesan motivasi dibuat di aplikasi dari data budget dan target tabungan; server memilih satu secara acak.
export function pickNudge(p) {
  const list = p.nudge === false ? [] : (p.nudges || []).filter(Boolean);
  return list.length ? list[Math.floor(Math.random() * list.length)] : "";
}
const nudgeBox = (text, appUrl) => text
  ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:16px"><tr><td style="background:#ECEDFB;border-radius:16px;padding:14px 16px;color:#202124"><div style="font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#080B8F">${appUrl ? `<img src="${esc(logoUrl(appUrl))}" width="22" height="22" alt="" style="width:22px;height:22px;border-radius:7px;vertical-align:middle;margin-right:8px;border:0">` : ""}<span style="vertical-align:middle">Kata Dexter</span></div><div style="font-size:14px;line-height:1.5;margin-top:4px">${esc(text)}</div></td></tr></table>`
  : "";
// Logo Dexter: PNG yang di-host di aplikasi (Gmail memblokir SVG dan gambar data:).
const logoUrl = (appUrl) => (appUrl ? `${appUrl.replace(/\/+$/, "")}/icons/icon-192.png` : "");
const brandRow = (appUrl) => {
  const src = logoUrl(appUrl);
  const label = `<span style="font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#EFFF00;font-weight:700">Dexter Finance</span>`;
  return src
    ? `<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="padding-right:10px;vertical-align:middle"><img src="${esc(src)}" width="36" height="36" alt="Dexter" style="display:block;width:36px;height:36px;border-radius:11px;border:2px solid #EFFF00"></td><td style="vertical-align:middle">${label}</td></tr></table>`
    : `<div>${label}</div>`;
};
const ctaButton = (url) => url
  ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:18px"><tr><td style="background:#080B8F;border-radius:999px"><a href="${esc(url)}" style="display:inline-block;padding:12px 22px;color:#EFFF00;font-weight:700;font-size:14px;text-decoration:none">Buka Dexter Finance</a></td></tr></table>`
  : "";

// Pengingat malam: belum ada catatan hari ini, atau belanja hari ini melewati jatah harian.
export function renderEvening(p, todayISO) {
  const name = p.name || "kamu";
  const over = p.today?.date === todayISO && p.today.spent > p.today.allowance;
  const nudge = pickNudge(p);
  const subject = over ? "Belanja hari ini lewat jatah · Dexter Finance" : "Hari ini belum ada catatan · Dexter Finance";
  const heading = over ? `${esc(name)}, belanja hari ini lewat jatah` : `${esc(name)}, sudah catat pengeluaran hari ini?`;
  const body = over
    ? `Hari ini kamu belanja <b>${rp(p.today.spent)}</b>, lewat <b>${rp(p.today.spent - p.today.allowance)}</b> dari jatah harian ${rp(p.today.allowance)}. Tahan dulu belanja yang tidak wajib sampai besok, dan jadikan besok hari hemat untuk menutup kelebihannya.`
    : "Belum ada transaksi yang kamu catat hari ini. Luangkan satu menit sebelum tidur: cukup ketik ke Dexter, misalnya “makan malam 30rb” atau “kopi 15rb”. Catatan yang rutin bikin budget dan saran tabunganmu tetap akurat.";
  const html = `<!doctype html><html><body style="margin:0;background:#F5F6F8;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F6F8;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px">
<tr><td style="background:#080B8F;border-radius:20px 20px 0 0;padding:22px 24px;color:#ffffff">
${brandRow(p.appUrl)}
<div style="font-size:22px;font-weight:700;margin-top:12px">${heading}</div>
<div style="font-size:13px;color:rgba(255,255,255,.75);margin-top:4px">${fmtDate(todayISO)}</div>
</td></tr>
<tr><td style="background:#ffffff;border-radius:0 0 20px 20px;padding:20px 24px">
<p style="font-size:15px;color:#202124;line-height:1.55;margin:0">${body}</p>
${nudgeBox(nudge, p.appUrl)}
${ctaButton(p.appUrl)}
<p style="font-size:12px;color:#85889A;margin:18px 0 0">Matikan pengingat malam di aplikasi: Profil → Email pengingat.</p>
</td></tr></table></td></tr></table></body></html>`;
  const text = [over ? `${name}, belanja hari ini ${rp(p.today.spent)} lewat dari jatah harian ${rp(p.today.allowance)}.` : `${name}, hari ini (${fmtDate(todayISO)}) belum ada transaksi yang dicatat. Yuk catat sebelum tidur.`, nudge ? `Kata Dexter: ${nudge}` : "", p.appUrl || ""].filter(Boolean).join("\n\n");
  return { subject, html, text };
}

export function renderEmail(p, items, todayISO, { test = false } = {}) {
  const nudge = pickNudge(p);
  const name = p.name || "kamu";
  const subject = test
    ? "Email uji dari Dexter Finance"
    : `${items.length} hal perlu perhatianmu hari ini · Dexter Finance`;
  const rows = items.length
    ? items.map((i) => `<tr><td style="padding:12px 0;border-bottom:1px solid #E7E8EF;vertical-align:top;width:14px"><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${i.tone === "bad" ? "#DC5252" : "#E5A13B"};margin-top:5px"></span></td><td style="padding:12px 0 12px 10px;border-bottom:1px solid #E7E8EF"><div style="font-weight:600;color:#202124;font-size:15px">${esc(i.title)}</div><div style="color:#85889A;font-size:13px;margin-top:2px">${esc(i.detail)}</div></td></tr>`).join("")
    : `<tr><td style="padding:12px 0;color:#202124;font-size:15px">Tidak ada tagihan dekat jatuh tempo dan semua budget masih aman.</td></tr>`;
  const safe = typeof p.safe === "number" && p.cycle && todayISO <= p.cycle.end
    ? `<tr><td style="padding:16px 20px;background:#EFFF00;border-radius:16px;color:#10106D"><div style="font-size:13px;font-weight:600">Aman dibelanjakan (per sinkron terakhir)</div><div style="font-size:26px;font-weight:700;margin-top:4px">${rp(p.safe)}</div><div style="font-size:13px;margin-top:2px">${rp(p.daily || 0)} per hari sampai gajian</div></td></tr><tr><td style="height:16px"></td></tr>`
    : "";
  const html = `<!doctype html><html><body style="margin:0;background:#F5F6F8;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F6F8;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px">
<tr><td style="background:#080B8F;border-radius:20px 20px 0 0;padding:22px 24px;color:#ffffff">
${brandRow(p.appUrl)}
<div style="font-size:22px;font-weight:700;margin-top:12px">${test ? "Email uji berhasil" : `Halo ${esc(name)}, ini pengingatmu`}</div>
<div style="font-size:13px;color:rgba(255,255,255,.75);margin-top:4px">${fmtDate(todayISO)}</div>
</td></tr>
<tr><td style="background:#ffffff;border-radius:0 0 20px 20px;padding:20px 24px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${safe}</table>
${test ? `<p style="font-size:14px;color:#202124;margin:0 0 8px">Pengingat harian akan dikirim setiap pukul 07.00 WIB jika ada hal yang perlu diperhatikan. Isi pengingat jika dikirim hari ini:</p>` : ""}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table>
${nudgeBox(nudge, p.appUrl)}
${ctaButton(p.appUrl)}
<p style="font-size:12px;color:#85889A;margin:18px 0 0">Matikan pengingat di aplikasi: Profil → Email pengingat.</p>
</td></tr></table></td></tr></table></body></html>`;
  const text = [test ? "Email uji Dexter Finance." : `Halo ${name}, ini pengingatmu (${fmtDate(todayISO)}):`, ...(items.length ? items.map((i) => `- ${i.title}: ${i.detail}`) : ["Semua aman hari ini."]), nudge ? `\nKata Dexter: ${nudge}` : ""].join("\n");
  return { subject, html, text };
}

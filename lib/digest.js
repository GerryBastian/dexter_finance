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
      const pct = Math.round((c.spent / c.budget) * 100);
      if (c.spent > c.budget) items.push({ tone: "bad", title: `Budget ${c.label} terlampaui`, detail: `Lewat ${rp(c.spent - c.budget)} (${pct}% dari ${rp(c.budget)})` });
      else if (pct >= warnAt) items.push({ tone: "warn", title: `Budget ${c.label} sudah ${pct}%`, detail: `Sisa ${rp(c.budget - c.spent)} dari ${rp(c.budget)}` });
    }
  }
  return items;
}

export function renderEmail(p, items, todayISO, { test = false } = {}) {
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
<div style="font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#EFFF00;font-weight:700">Dexter Finance</div>
<div style="font-size:22px;font-weight:700;margin-top:6px">${test ? "Email uji berhasil" : `Halo ${esc(name)}, ini pengingatmu`}</div>
<div style="font-size:13px;color:rgba(255,255,255,.75);margin-top:4px">${fmtDate(todayISO)}</div>
</td></tr>
<tr><td style="background:#ffffff;border-radius:0 0 20px 20px;padding:20px 24px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${safe}</table>
${test ? `<p style="font-size:14px;color:#202124;margin:0 0 8px">Pengingat harian akan dikirim setiap pukul 07.00 WIB jika ada hal yang perlu diperhatikan. Isi pengingat jika dikirim hari ini:</p>` : ""}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table>
<p style="font-size:12px;color:#85889A;margin:18px 0 0">Matikan pengingat di aplikasi: Profil → Email pengingat.</p>
</td></tr></table></td></tr></table></body></html>`;
  const text = [test ? "Email uji Dexter Finance." : `Halo ${name}, ini pengingatmu (${fmtDate(todayISO)}):`, ...(items.length ? items.map((i) => `- ${i.title}: ${i.detail}`) : ["Semua aman hari ini."])].join("\n");
  return { subject, html, text };
}

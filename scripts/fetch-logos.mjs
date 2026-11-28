// Unduh logo resmi (favicon/ikon situs) untuk setiap merek di assets/brands/brands.json,
// simpan ke assets/brands/, lalu perbarui daftar BRANDS yang tertanam di index.html.
// Jalankan: node scripts/fetch-logos.mjs   (opsi --only=fore,indomaret untuk sebagian)
import { readFile, writeFile } from "node:fs/promises";

const ROOT = new URL("../", import.meta.url);
const brands = JSON.parse(await readFile(new URL("assets/brands/brands.json", ROOT), "utf8"));
const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7).split(",");

function imageInfo(buf) {
  if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) return { ext: "png", w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  if (buf.length > 6 && buf.readUInt16LE(0) === 0 && buf.readUInt16LE(2) === 1) {
    // ICO: ambil entri terbesar (lebar 0 berarti 256).
    let best = 0;
    for (let i = 0, n = buf.readUInt16LE(4); i < n; i++) best = Math.max(best, buf[6 + i * 16] || 256);
    return { ext: "ico", w: best, h: best };
  }
  if (buf[0] === 0xff && buf[1] === 0xd8) return { ext: "jpg", w: 64, h: 64 };
  if (buf.slice(0, 5).toString() === "<?xml" || buf.slice(0, 4).toString() === "<svg") return { ext: "svg", w: 512, h: 512 };
  return null;
}

async function tryUrl(url) {
  try {
    const r = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(12000), headers: { "user-agent": "Mozilla/5.0 DexterFinance-logo-fetch" } });
    if (!r.ok) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    const info = imageInfo(buf);
    return info && info.w >= 32 ? { buf, ...info, url } : null;
  } catch { return null; }
}

const manifest = {};
for (const b of brands) {
  if (only && !only.includes(b.k)) continue;
  const hosts = [b.d, `www.${b.d.replace(/^www\./, "")}`];
  const candidates = [
    ...hosts.map((h) => `https://www.google.com/s2/favicons?domain=${h}&sz=128`),
    ...hosts.map((h) => `https://${h}/apple-touch-icon.png`),
    ...hosts.map((h) => `https://icons.duckduckgo.com/ip3/${h}.ico`),
  ];
  let got = null;
  for (const url of candidates) if ((got = await tryUrl(url))) break;
  if (got) {
    const file = `${b.k}.${got.ext}`;
    await writeFile(new URL(`assets/brands/${file}`, ROOT), got.buf);
    manifest[b.k] = file;
    console.log(`ok   ${b.k.padEnd(14)} ${got.w}px  ${got.url}`);
  } else {
    manifest[b.k] = null;
    console.log(`MISS ${b.k.padEnd(14)} (monogram dipakai)`);
  }
}

// Gabungkan dengan hasil sebelumnya bila hanya sebagian yang diunduh.
const manPath = new URL("assets/brands/manifest.json", ROOT);
const prev = only ? JSON.parse(await readFile(manPath, "utf8").catch(() => "{}")) : {};
const all = { ...prev, ...manifest };
await writeFile(manPath, JSON.stringify(all, null, 2) + "\n");

// Tanam daftar merek (dengan nama file logo) ke index.html agar aplikasi tetap satu file.
const html = await readFile(new URL("index.html", ROOT), "utf8");
const list = brands.map((b) => ({ ...b, f: all[b.k] || null }));
const block = `/* BRANDS:start */\nconst BRANDS = ${JSON.stringify(list)};\n/* BRANDS:end */`;
const next = html.replace(/\/\* BRANDS:start \*\/[\s\S]*?\/\* BRANDS:end \*\//, block);
if (next === html && !html.includes("BRANDS:start")) console.warn("Penanda BRANDS:start tidak ditemukan di index.html");
await writeFile(new URL("index.html", ROOT), next);
console.log(`\n${Object.values(all).filter(Boolean).length}/${brands.length} logo tersedia.`);

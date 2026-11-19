// Lot Niaga (gerai) disimpan sebagai lot_number 101-105 dalam pangkalan data
// (supaya semua semakan tarikh/pertindihan sedia ada terus berfungsi), tetapi
// DIPAPAR kepada pengguna sebagai N1-N5. Lot 1-10 lama telah dijadikan
// 5 lot niaga ini (setiap gerai = 2 petak parkir).
export const STALL_MIN = 101;
export const STALL_MAX = 105;
export const STALL_ZONE = "N";

export function isStallLot(n) {
  const x = Number(n);
  return x >= STALL_MIN && x <= STALL_MAX;
}

export function lotLabel(n) {
  if (n === null || n === undefined || n === "") return "-";
  return isStallLot(n) ? `N${Number(n) - 100}` : String(n);
}

// "Lot 18" atau "Lot Niaga N2"
export function lotTitle(n) {
  return isStallLot(n) ? `Lot Niaga ${lotLabel(n)}` : `Lot ${lotLabel(n)}`;
}

// Lot parkir asal yang digabungkan menjadi setiap gerai (untuk rujukan).
export function stallFormerLots(n) {
  const i = Number(n) - 100;
  return `${2 * i - 1} & ${2 * i}`;
}

// Deposit cagaran gerai: pakej bulanan guna kadar bulanan, harian/mingguan guna kadar pendek.
export function stallDeposit(pkg, settings) {
  if (!pkg || pkg.zone_code !== STALL_ZONE) return 0;
  const monthly = Number(settings?.stall_deposit_monthly ?? 50);
  const short = Number(settings?.stall_deposit_short ?? 10);
  return pkg.unit === "bulan" ? monthly : short;
}

// Tarikh tamat untuk pakej qty (hari / minggu / bulan) - dikongsi client & server.
export function addMonthsStr(dateStr, months) {
  const d = new Date(dateStr);
  d.setMonth(d.getMonth() + months);
  d.setDate(d.getDate() - 1);
  return d.toISOString().slice(0, 10);
}
export function addDaysStr(dateStr, days) {
  const d = new Date(dateStr);
  d.setDate(d.getDate() + days - 1);
  return d.toISOString().slice(0, 10);
}
export function packageEndDate(pkg, start, qty) {
  if (!pkg) return start;
  const n = Math.max(1, parseInt(qty, 10) || 1);
  if (pkg.mode === "fixed") return addMonthsStr(start, pkg.duration_months);
  if (pkg.unit === "hari") return addDaysStr(start, n);
  if (pkg.unit === "minggu") return addDaysStr(start, n * 7);
  return addMonthsStr(start, n);
}

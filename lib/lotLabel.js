// Lot Niaga (gerai) disimpan sebagai lot_number 101-110 dalam pangkalan data
// (supaya semua semakan tarikh/pertindihan sedia ada terus berfungsi), tetapi
// DIPAPAR kepada pengguna sebagai N1-N10:
//   N1-N4  = bekas lot parkir 18-11 (2 petak setiap gerai), N5 = laluan sebelah lot 11
//   N6-N10 = bekas lot parkir 1-10 (2 petak setiap gerai)
export const STALL_MIN = 101;
export const STALL_MAX = 110;

const STALL_LOCATIONS = {
  101: "bekas lot parkir 18 & 17",
  102: "bekas lot parkir 16 & 15",
  103: "bekas lot parkir 14 & 13",
  104: "bekas lot parkir 12 & 11",
  105: "laluan sebelah lot 11",
  106: "bekas lot parkir 1 & 2",
  107: "bekas lot parkir 3 & 4",
  108: "bekas lot parkir 5 & 6",
  109: "bekas lot parkir 7 & 8",
  110: "bekas lot parkir 9 & 10",
};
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

// Lokasi fizikal setiap gerai (untuk rujukan peniaga & perjanjian).
export function stallLocation(n) {
  return STALL_LOCATIONS[Number(n)] || "";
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

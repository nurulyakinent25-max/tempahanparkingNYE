import { useMemo } from "react";
import { lotLabel, stallLocation } from "../lib/lotLabel";

/* ============================================================
   PETA TAPAK — v3
   - Kotak lot diperbesarkan supaya lot yang disewa boleh papar
     no. plat kenderaan + tempoh sewa terus di dalam kotak.
   - Baris atas (signage, lot 61, blok 60-57, blok 56-53, pondok)
     kini satu baris seragam (semua kotak saiz sama).
   - Koordinat dijana secara programatik (helper functions) untuk
     kurangkan ralat pengiraan manual.
   61 lot (tiada lot 62).
   ============================================================ */

const BOX_W = 108;
const BOX_H = 62;
const GAP = 8;
const ROW_PITCH = BOX_H + GAP;

// Lot 53-61 (baris atas) dipaparkan potret (tegak, sempit) - bukan landskap
// macam lot lain, sepadan bentuk sebenar petak parkir tegak lurus.
const TOP_BOX_W = 64;
const TOP_BOX_H = 116;

const ZONE_ACCENT = {
  A: "#60a5fa", // biru - Pakej Semester
  B: "#2dd4bf", // teal - Pakej 3 Bulan
  C: "#fbbf24", // ambar - Bulanan & Harian
  N: "#f97316", // oren - Lot Niaga (gerai)
};

const ASPHALT = "#334155";
const ASPHALT_DARK = "#1e293b";
const LOT_AVAILABLE_FILL = "#475569";
const LOT_OCCUPIED_FILL = "#233042";
const LOT_PENDING_FILL = "#57430f";

/* ---------- helper: susun kolum menegak ---------- */
function columnLots(lotNumbers, x, topY) {
  return lotNumbers.map((n, i) => ({ n, x, y: topY + i * ROW_PITCH }));
}

/* ---------- helper: susun baris mendatar (lebar seragam) ---------- */
function sequenceRow(items, startX, y, boxW = BOX_W, boxH = BOX_H) {
  const positions = [];
  let x = startX;
  for (const item of items) {
    if (item.type === "gap") {
      x += item.size;
      continue;
    }
    positions.push({ ...item, x, y, w: boxW, h: boxH });
    x += boxW + GAP;
  }
  return { positions, endX: x };
}

// Susun sekumpulan lot bertengah (center) di dalam satu "footprint" (julat x)
// supaya blok atas sejajar tepat di atas kolum sepadan di bawahnya - macam
// pelan asal (lot 60-57 di atas kolum 11-18/19-26, dsb).
function centeredGroup(lotNumbers, footprintStart, footprintWidth, y, boxW, boxH, innerGap = 6) {
  const contentW = lotNumbers.length * boxW + (lotNumbers.length - 1) * innerGap;
  let x = footprintStart + (footprintWidth - contentW) / 2;
  const positions = lotNumbers.map((n) => {
    const p = { type: "lot", n, x, y, w: boxW, h: boxH };
    x += boxW + innerGap;
    return p;
  });
  return positions;
}

const STALL_H = BOX_H * 2 + GAP;

const COL_X = { A: 60, B: 320, C: 320 + BOX_W + GAP, D: 700, E: 700 + BOX_W + GAP, F: 1080 };
const GRID_TOP = 296;

function buildLayout() {
  const positions = {};

  // LOT NIAGA (setiap gerai setinggi 2 petak parkir):
  //  - Kolum B: N1-N4 (lot_number 101-104) di bekas lot 18-11, N5 (105) di laluan bawah lot 11
  //  - Kolum A: N6-N10 (lot_number 106-110) di bekas lot 1-10
  for (let i = 0; i < 5; i++) {
    positions[101 + i] = { x: COL_X.B, y: GRID_TOP + i * (STALL_H + GAP), w: BOX_W, h: STALL_H, stall: true };
    positions[106 + i] = { x: COL_X.A, y: GRID_TOP + i * (STALL_H + GAP), w: BOX_W, h: STALL_H, stall: true };
  }
  columnLots([26,25,24,23,22,21,20,19], COL_X.C, GRID_TOP).forEach((p) => (positions[p.n] = { x: p.x, y: p.y, w: BOX_W, h: BOX_H }));
  columnLots([27,28,29,30,31,32,33,34], COL_X.D, GRID_TOP).forEach((p) => (positions[p.n] = { x: p.x, y: p.y, w: BOX_W, h: BOX_H }));
  columnLots([42,41,40,39,38,37,36,35], COL_X.E, GRID_TOP).forEach((p) => (positions[p.n] = { x: p.x, y: p.y, w: BOX_W, h: BOX_H }));
  columnLots([43,44,45,46,47,48,49,50,51,52], COL_X.F, GRID_TOP).forEach((p) => (positions[p.n] = { x: p.x, y: p.y, w: BOX_W, h: BOX_H }));

  // baris atas: lot 61 + blok 60-57 + blok 56-53 + pondok, SETIAP kumpulan
  // ditengahkan tepat di atas kolum sepadan di bawah (macam pelan asal).
  const TOP_Y = 76;
  const footprint2W = COL_X.C + BOX_W - COL_X.B;
  const footprint3W = COL_X.E + BOX_W - COL_X.D;

  const group1 = centeredGroup([61], COL_X.A, BOX_W, TOP_Y, TOP_BOX_W, TOP_BOX_H);
  const group2 = centeredGroup([60, 59, 58, 57], COL_X.B, footprint2W, TOP_Y, TOP_BOX_W, TOP_BOX_H);
  const group3 = centeredGroup([56, 55, 54, 53], COL_X.D, footprint3W, TOP_Y, TOP_BOX_W, TOP_BOX_H);
  const pondokW = 130;
  const pondokX = COL_X.F + (BOX_W - pondokW) / 2;
  const pondokMeta = { type: "pondok", x: pondokX, y: TOP_Y, w: pondokW, h: TOP_BOX_H };

  const topPos = [...group1, ...group2, ...group3, pondokMeta];
  const meta = { topRow: topPos, topY: TOP_Y };
  topPos.forEach((p) => {
    if (p.type === "lot") positions[p.n] = { x: p.x, y: p.y, w: p.w, h: p.h };
  });

  return { positions, meta };
}

const { positions: LAYOUT, meta: LAYOUT_META } = buildLayout();
const pondokMeta = LAYOUT_META.topRow.find((p) => p.type === "pondok");
const VIEW_W = Math.max(pondokMeta.x + pondokMeta.w, COL_X.F + BOX_W) + 60;
const VIEW_H = GRID_TOP + 10 * ROW_PITCH + 110;

function BigArrow({ x, y, dir, size = 28, color = "#f8fafc" }) {
  const r = { up: 0, right: 90, down: 180, left: 270 }[dir];
  return (
    <g transform={`translate(${x},${y}) rotate(${r})`}>
      <rect x={-size * 0.11} y={-size * 0.1} width={size * 0.22} height={size * 0.75} fill={color} />
      <path d={`M ${-size * 0.4} ${size * 0.4} L 0 ${-size * 0.6} L ${size * 0.4} ${size * 0.4} Z`} fill={color} />
    </g>
  );
}

function ZoneChip({ code, label }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: ZONE_ACCENT[code] }} />
      <span className="text-xs text-slate-300 font-medium">{label}</span>
    </span>
  );
}

function formatShortDate(dateStr) {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function formatShortDateTime(dateStr) {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  const date = `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
  const time = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  return `${date} ${time}`;
}

function LotBox({ n, pos, zoneCode, status, plateNumber, endDate, isDaily, onClick, clickAll }) {
  const isAvailable = status === "available";
  const isPending = status === "pending";
  const isOccupied = status === "occupied";
  const fill = isAvailable ? LOT_AVAILABLE_FILL : isPending ? LOT_PENDING_FILL : LOT_OCCUPIED_FILL;
  const stroke = isAvailable ? ZONE_ACCENT[zoneCode] || "#94a3b8" : isPending ? "#fbbf24" : "#475569";
  const textColor = isAvailable ? "#f8fafc" : isPending ? "#fde68a" : "#cbd5e1";
  const narrow = pos.w < 90; // kotak potret (baris atas) lebih sempit - kecilkan fon sikit
  const untilText = isDaily ? formatShortDateTime(endDate) : formatShortDate(endDate);

  return (
    <g
      transform={`translate(${pos.x},${pos.y})`}
      onClick={() => (isAvailable || clickAll) && onClick({ lot_number: n, zone_code: zoneCode, status })}
      style={{ cursor: isAvailable || clickAll ? "pointer" : "default" }}
      className={isAvailable || clickAll ? "transition-opacity hover:opacity-75" : ""}
    >
      <rect width={pos.w} height={pos.h} rx="6" fill={fill} stroke={stroke} strokeWidth={isAvailable ? 2.5 : 1.6} />

      {(isOccupied || isPending) ? (
        <>
          <text x={pos.w / 2} y={pos.h * 0.24} textAnchor="middle" fontSize={narrow ? "13" : "14"} fontWeight="800" fontFamily="ui-monospace, monospace" fill={textColor}>{n}</text>
          <text x={pos.w / 2} y={pos.h * 0.5} textAnchor="middle" fontSize={narrow ? "10.5" : "12.5"} fontWeight="700" fontFamily="ui-monospace, monospace" fill="#f8fafc" letterSpacing="0.3">{plateNumber || "-"}</text>
          <text x={pos.w / 2} y={pos.h * 0.72} textAnchor="middle" fontSize={narrow ? "8.5" : "9.5"} fontWeight="500" fill={isPending ? "#fde68a" : "#94a3b8"}>{isPending ? "menunggu" : "hingga"}</text>
          {!isPending && <text x={pos.w / 2} y={pos.h * 0.86} textAnchor="middle" fontSize={narrow ? "8" : "9"} fontWeight="500" fill="#94a3b8">{untilText}</text>}
        </>
      ) : (
        <text x={pos.w / 2} y={pos.h / 2 + 6} textAnchor="middle" fontSize="19" fontWeight="700" fontFamily="ui-monospace, monospace" fill={textColor}>{n}</text>
      )}
    </g>
  );
}

function StallBox({ n, pos, status, businessName, businessHours, endDate, onClick }) {
  const isAvailable = status === "available";
  const isPending = status === "pending";
  const accent = ZONE_ACCENT.N;
  const fill = isAvailable ? "#5b4636" : isPending ? LOT_PENDING_FILL : "#2a2622";
  const stroke = isAvailable ? accent : isPending ? "#fbbf24" : "#57534e";
  const stripes = 8;
  const sw = pos.w / stripes;
  const clipId = `stall-clip-${n}`;
  const name = (businessName || "").length > 14 ? `${businessName.slice(0, 13)}…` : businessName;
  return (
    <g
      transform={`translate(${pos.x},${pos.y})`}
      onClick={() => onClick({ lot_number: n, zone_code: "N", status })}
      style={{ cursor: "pointer" }}
      className="transition-opacity hover:opacity-80"
    >
      <rect width={pos.w} height={pos.h} rx="7" fill={fill} stroke={stroke} strokeWidth={isAvailable ? 2.6 : 1.6} />
      <clipPath id={clipId}><rect width={pos.w} height={pos.h} rx="7" /></clipPath>
      <g clipPath={`url(#${clipId})`} opacity={isAvailable ? 1 : 0.55}>
        {Array.from({ length: stripes }).map((_, k) => (
          <g key={k}>
            <rect x={k * sw} y="0" width={sw} height="16" fill={k % 2 === 0 ? "#ea580c" : "#fef3c7"} />
            <path d={`M ${k * sw} 16 A ${sw / 2} 6 0 0 0 ${(k + 1) * sw} 16 Z`} fill={k % 2 === 0 ? "#ea580c" : "#fef3c7"} />
          </g>
        ))}
      </g>
      <text x="10" y="50" fontSize={lotLabel(n).length > 2 ? 18 : 22} fontWeight="800" fontFamily="ui-monospace, monospace" fill="#fff7ed">{lotLabel(n)}</text>
      <text x={lotLabel(n).length > 2 ? 53 : 50} y="46" fontSize="9" fontWeight="800" fill="#fdba74" letterSpacing="0.4">LOT NIAGA</text>
      <text x={pos.w / 2} y="68" textAnchor="middle" fontSize="8" fontWeight="500" fill="#d6d3d1">{stallLocation(n)}</text>
      {isAvailable ? (
        <text x={pos.w / 2} y={pos.h - 22} textAnchor="middle" fontSize="11" fontWeight="700" fill="#86efac">KOSONG</text>
      ) : (
        <>
          <text x={pos.w / 2} y={pos.h - 36} textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#f8fafc">{name || (isPending ? "DITEMPAH" : "DISEWA")}</text>
          <text x={pos.w / 2} y={pos.h - 21} textAnchor="middle" fontSize="9" fontWeight="500" fill={isPending ? "#fde68a" : "#a8a29e"}>
            {isPending ? "menunggu pengesahan" : `hingga ${formatShortDate(endDate)}`}
          </text>
        </>
      )}
      <text x={pos.w / 2} y={pos.h - 7} textAnchor="middle" fontSize="8" fill="#a8a29e">{!isAvailable && businessHours ? businessHours : "Ketik untuk tempah"}</text>
    </g>
  );
}

function SignBoard({ x, y, w, h }) {
  return (
    <g transform={`translate(${x},${y})`}>
      <rect width={w} height={h} rx="6" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.4" />
      <text x={w / 2} y={h / 2 - 6} textAnchor="middle" fontSize="12" fontWeight="800" fill="#1e293b" letterSpacing="0.3">KELUAR MASUK</text>
      <text x={w / 2} y={h / 2 + 12} textAnchor="middle" fontSize="12" fontWeight="700" fill="#475569" letterSpacing="0.3">UTAMA</text>
    </g>
  );
}

function GuardHouse({ x, y, w, h }) {
  return (
    <g transform={`translate(${x},${y})`}>
      <rect width={w} height={h} rx="6" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.4" />
      <text x={w / 2} y={h / 2 - 4} textAnchor="middle" fontSize="12" fontWeight="800" fill="#1e293b" letterSpacing="0.3">PONDOK</text>
      <text x={w / 2} y={h / 2 + 13} textAnchor="middle" fontSize="12" fontWeight="800" fill="#1e293b" letterSpacing="0.3">PENGAWAL</text>
    </g>
  );
}

function BoomGate({ x, y, rotate = 0 }) {
  return (
    <g transform={`translate(${x},${y}) rotate(${rotate})`}>
      <rect x="-18" y="-4" width="36" height="8" rx="2" fill="#facc15" stroke="#1e293b" strokeWidth="0.8" />
      <rect x="-13" y="-4" width="6" height="8" fill="#1e293b" />
      <rect x="3" y="-4" width="6" height="8" fill="#1e293b" />
    </g>
  );
}

// clickAll: mod admin - lot yang disewa/menunggu juga boleh diklik (untuk lihat butiran penyewa).
export default function FloorPlan({ lots, zones, onSelectLot, clickAll = false }) {
  const lotByNumber = useMemo(() => {
    const m = {};
    lots.forEach((l) => (m[l.lot_number] = l));
    return m;
  }, [lots]);

  const lane1Mid = (COL_X.A + BOX_W + COL_X.B) / 2;
  const lane2Mid = (COL_X.C + BOX_W + COL_X.D) / 2;
  const lane3Mid = (COL_X.E + BOX_W + COL_X.F) / 2;

  return (
    <div className="rounded-xl border border-slate-700 bg-slate-900 p-3 mb-4 overflow-hidden">
      <div className="flex items-center justify-between px-1 pb-2">
        <div>
          <p className="text-xs font-bold text-slate-200 tracking-wide">PETA TAPAK</p>
          <p className="text-xs text-slate-400">Ketik lot parkir atau gerai niaga untuk tempah &middot; Leret ke kiri atau kanan untuk lihat keseluruhan</p>
        </div>
        <div className="flex flex-wrap justify-end gap-x-3 gap-y-1">
          {zones.map((z) => <ZoneChip key={z.code} code={z.code} label={z.code === "N" ? "Lot Niaga (N1–N10)" : z.tagline} />)}
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg" style={{ border: "4px solid #14532d" }}>
        <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} className="w-full min-w-[1180px] block" style={{ background: ASPHALT }}>
          {/* jalur atas: papan tanda "Keluar Masuk Utama" (kedudukan baharu) + anak panah arah */}
          <rect x="0" y="0" width={VIEW_W} height="76" fill={ASPHALT_DARK} />
          <SignBoard x={COL_X.A} y="10" w="184" h="56" />
          <BigArrow x={VIEW_W * 0.38} y="38" dir="left" size="30" />
          <BigArrow x={VIEW_W * 0.6} y="38" dir="left" size="30" />
          <BigArrow x={VIEW_W * 0.82} y="38" dir="left" size="26" />

          {/* baris lot 61 + pasangan atas + pondok */}
          <GuardHouse x={pondokMeta.x} y={pondokMeta.y} w={pondokMeta.w} h={pondokMeta.h} />

          {/* lorong dua-hala menegak */}
          {[
            { x: COL_X.A + BOX_W, w: COL_X.B - (COL_X.A + BOX_W), mid: lane1Mid, label: "MASUK" },
            { x: COL_X.C + BOX_W, w: COL_X.D - (COL_X.C + BOX_W), mid: lane2Mid, label: "MASUK / KELUAR" },
            { x: COL_X.E + BOX_W, w: COL_X.F - (COL_X.E + BOX_W), mid: lane3Mid, label: "KELUAR" },
          ].map((lane, i) => (
            <g key={i}>
              <rect x={lane.x} y={GRID_TOP - 8} width={lane.w} height={10 * ROW_PITCH} fill={ASPHALT} />
              <line x1={lane.mid} y1={GRID_TOP - 8} x2={lane.mid} y2={GRID_TOP + 10 * ROW_PITCH - 20} stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="8 8" opacity="0.5" />
              <BoomGate x={lane.mid} y={GRID_TOP - 34} />
              <text x={lane.mid} y={GRID_TOP - 14} textAnchor="middle" fontSize="12" fontWeight="800" fill="#e2e8f0" letterSpacing="1">{lane.label}</text>
              <BigArrow x={lane.mid - (lane.w > 100 ? 22 : 0)} y={GRID_TOP + 150} dir="up" size="24" />
              <BigArrow x={lane.mid + (lane.w > 100 ? 22 : 0)} y={GRID_TOP + 150} dir="down" size="24" />
              <BigArrow x={lane.mid - (lane.w > 100 ? 22 : 0)} y={GRID_TOP + 420} dir="up" size="24" />
              <BigArrow x={lane.mid + (lane.w > 100 ? 22 : 0)} y={GRID_TOP + 420} dir="down" size="24" />
            </g>
          ))}

          {/* garis sempadan - pisahkan tapak parkir daripada Jalan Pangsapuri Desa Siswa */}
          <line x1="46" y1="0" x2="46" y2={VIEW_H} stroke="#000000" strokeWidth="3" />

          {/* label jalan utama di kiri - teks tebal putih atas latar hitam */}
          <g transform={`rotate(-90 24 ${GRID_TOP + 250})`}>
            <rect x={24 - 130} y={GRID_TOP + 250 - 12} width="260" height="24" rx="4" fill="#000000" />
            <text x="24" y={GRID_TOP + 250 + 5} textAnchor="middle" fontSize="12" fontWeight="800" fill="#ffffff" letterSpacing="1.5">
              JALAN PANGSAPURI DESA SISWA
            </text>
          </g>

          {/* label zon niaga di atas kolum gerai */}
          {lots.some((l) => l.zone_code === "N") && (
            <>
              {[COL_X.A, COL_X.B].map((cx) => (
                <g key={cx} transform={`translate(${cx + BOX_W / 2},${GRID_TOP - 24})`}>
                  <rect x="-54" y="-11" width="108" height="22" rx="5" fill={ZONE_ACCENT.N} />
                  <text x="0" y="4" textAnchor="middle" fontSize="11" fontWeight="800" fill="#1c1917" letterSpacing="1">ZON NIAGA</text>
                </g>
              ))}
            </>
          )}

          {/* semua lot */}
          {Object.entries(LAYOUT).map(([n, pos]) => {
            const lotNum = Number(n);
            const data = lotByNumber[lotNum];
            if (!data) return null;
            if (pos.stall) {
              return (
                <StallBox
                  key={n}
                  n={lotNum}
                  pos={pos}
                  status={data.status}
                  businessName={data.business_name}
                  businessHours={data.business_hours}
                  endDate={data.end_date}
                  onClick={onSelectLot}
                />
              );
            }
            return (
              <LotBox
                key={n}
                n={lotNum}
                pos={pos}
                zoneCode={data.zone_code}
                status={data.status}
                plateNumber={data.plate_number}
                endDate={data.until_display || data.end_date}
                isDaily={data.is_daily}
                onClick={onSelectLot}
                clickAll={clickAll}
              />
            );
          })}

          {/* jalur bawah */}
          <rect x="0" y={VIEW_H - 66} width={VIEW_W} height="66" fill={ASPHALT_DARK} />
          <BigArrow x={VIEW_W * 0.35} y={VIEW_H - 92} dir="right" size="28" />
          <BigArrow x={VIEW_W * 0.65} y={VIEW_H - 92} dir="right" size="28" />
        </svg>
      </div>
    </div>
  );
}

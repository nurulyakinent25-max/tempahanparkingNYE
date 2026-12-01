// Ilustrasi pandangan atas tapak parkir untuk latar bahagian pembuka.
// Hiasan sahaja (aria-hidden); pudar ke kiri supaya teks kekal jelas.

const BAY_W = 74;
const BAY_H = 118;
const CAR_COLORS = ["#E9DFC7", "#D4AE57", "#7FB396", "#F3F5F1", "#4E9270", "#C69A3C", "#B0D1BE"];

function Car({ x, y, color, flip }) {
  const w = 46, h = 88;
  const cx = x + (BAY_W - w) / 2;
  const cy = y + (BAY_H - h) / 2;
  const glass = "rgba(14,46,34,0.6)";
  const front = flip ? cy + h - 30 : cy + 12;
  const rear = flip ? cy + 10 : cy + h - 22;
  return (
    <g>
      <rect x={cx + 2} y={cy + 4} width={w} height={h} rx="13" fill="rgba(0,0,0,0.25)" />
      <rect x={cx} y={cy} width={w} height={h} rx="13" fill={color} />
      <rect x={cx + 6} y={front} width={w - 12} height="18" rx="5" fill={glass} />
      <rect x={cx + 7} y={rear} width={w - 14} height="12" rx="4" fill={glass} />
      <rect x={cx + 8} y={cy + 32} width={w - 16} height={h - 58} rx="4" fill="rgba(255,255,255,0.18)" />
    </g>
  );
}

function Tree({ x, y, r }) {
  return (
    <g>
      <circle cx={x + 3} cy={y + 4} r={r} fill="rgba(0,0,0,0.25)" />
      <circle cx={x} cy={y} r={r} fill="#1E5E43" />
      <circle cx={x - r * 0.3} cy={y - r * 0.3} r={r * 0.55} fill="#2F7556" />
    </g>
  );
}

function Stall({ x, y }) {
  const w = BAY_W * 2 - 16;
  const stripes = 8;
  return (
    <g>
      <rect x={x + 10} y={y + 14} width={w} height={BAY_H - 24} rx="6" fill="rgba(0,0,0,0.25)" />
      <rect x={x + 8} y={y + 10} width={w} height={BAY_H - 24} rx="6" fill="#86651F" />
      {Array.from({ length: stripes }).map((_, i) => (
        <rect key={i} x={x + 8 + (i * w) / stripes} y={y + 10} width={w / stripes} height="30"
          fill={i % 2 ? "#F6ECD3" : "#E36414"} />
      ))}
      <rect x={x + 22} y={y + 58} width={w - 28} height="16" rx="3" fill="rgba(246,236,211,0.35)" />
    </g>
  );
}

export default function HeroArt({ className = "absolute inset-0 w-full h-full" }) {
  const cols = 14;
  const x0 = 0;
  const topY = 34;
  const botY = 300;
  // Petak yang ada kereta (indeks lajur) — corak tetap, bukan data sebenar.
  const topCars = { 1: 0, 2: 1, 4: 2, 7: 3, 8: 4, 10: 5, 12: 6, 13: 0 };
  const botCars = { 3: 1, 5: 3, 6: 2, 9: 4, 11: 0 };
  const lineCol = "rgba(243,245,241,0.42)";

  return (
    <svg aria-hidden="true" viewBox="0 0 1040 460" preserveAspectRatio="xMaxYMid slice"
      className={`${className} pointer-events-none select-none`}>
      {/* asfalt */}
      <rect width="1040" height="460" fill="#123A2B" />
      <rect y="0" width="1040" height="460" fill="url(#hero-grain)" opacity="0.5" />
      <defs>
        <pattern id="hero-grain" width="6" height="6" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r="0.7" fill="rgba(255,255,255,0.05)" />
          <circle cx="4" cy="4" r="0.6" fill="rgba(0,0,0,0.12)" />
        </pattern>
      </defs>

      {/* barisan atas */}
      {Array.from({ length: cols + 1 }).map((_, i) => (
        <line key={`t${i}`} x1={x0 + i * BAY_W} y1={topY} x2={x0 + i * BAY_W} y2={topY + BAY_H} stroke={lineCol} strokeWidth="3" />
      ))}
      <line x1={x0} y1={topY} x2={x0 + cols * BAY_W} y2={topY} stroke={lineCol} strokeWidth="3" />
      {Object.entries(topCars).map(([i, c]) => (
        <Car key={`tc${i}`} x={x0 + i * BAY_W} y={topY} color={CAR_COLORS[c]} flip={false} />
      ))}

      {/* lorong */}
      <line x1="0" y1="230" x2="1040" y2="230" stroke="#D4AE57" strokeWidth="4" strokeDasharray="34 26" opacity="0.75" />
      {[300, 620, 940].map((x) => (
        <path key={x} d={`M${x} 196 l34 0 l0 -9 l22 15 l-22 15 l0 -9 l-34 0 z`} fill="rgba(243,245,241,0.5)" />
      ))}
      {[140, 460, 780].map((x) => (
        <path key={x} d={`M${x + 56} 264 l-34 0 l0 -9 l-22 15 l22 15 l0 -9 l34 0 z`} fill="rgba(243,245,241,0.5)" />
      ))}

      {/* barisan bawah */}
      {Array.from({ length: cols + 1 }).map((_, i) => (
        <line key={`b${i}`} x1={x0 + i * BAY_W} y1={botY} x2={x0 + i * BAY_W} y2={botY + BAY_H} stroke={lineCol} strokeWidth="3" />
      ))}
      <line x1={x0} y1={botY + BAY_H} x2={x0 + cols * BAY_W} y2={botY + BAY_H} stroke={lineCol} strokeWidth="3" />
      {Object.entries(botCars).map(([i, c]) => (
        <Car key={`bc${i}`} x={x0 + i * BAY_W} y={botY} color={CAR_COLORS[c]} flip />
      ))}
      <Stall x={x0 + 12 * BAY_W} y={botY} />

      {/* petak kosong bertanda P */}
      {[[11, topY], [8, botY]].map(([i, y]) => (
        <text key={`p${i}`} x={x0 + i * BAY_W + BAY_W / 2} y={y + BAY_H / 2 + 14} textAnchor="middle"
          fontFamily="'Barlow Condensed', sans-serif" fontWeight="700" fontSize="40" fill="rgba(212,174,87,0.55)">P</text>
      ))}

      {/* pokok di tepi */}
      <Tree x={1010} y={250} r={30} />
      <Tree x={60} y={448} r={34} />
      <Tree x={420} y={8} r={26} />
    </svg>
  );
}

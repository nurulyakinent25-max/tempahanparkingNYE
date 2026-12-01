import { useState, useEffect, useRef, useCallback } from "react";
import {
  MapPin, Car, Lock, Search, Bell, Settings, CheckCircle2, XCircle,
  Upload, PenTool, ChevronRight, ChevronLeft, AlertCircle,
  Trash2, Eye, X, MessageCircle, Mail, ShieldCheck, Loader2, Download, Plus, Layers, FileText,
  ZoomIn, ZoomOut, Image as ImageIcon, Store, Zap,
} from "lucide-react";
import Head from "next/head";
import { api, adminHeaders, printReceipt, printAgreement } from "../lib/apiClient";
import FloorPlan from "../components/FloorPlan";
import { lotLabel, lotTitle, isStallLot, stallLocation, stallDeposit, packageEndDate, STALL_ZONE } from "../lib/lotLabel";

/* ============================================================
   Warna & label zon (paparan sahaja - data sebenar datang dari DB)
   ============================================================ */
const ZONE_META = {
  A: { color: "sky" },
  B: { color: "teal" },
  C: { color: "amber" },
  N: { color: "orange" },
};
const COLOR_MAP = {
  sky: { bg: "bg-sky-50", border: "border-sky-300", text: "text-sky-700", ring: "ring-sky-500", chip: "bg-sky-100 text-sky-700" },
  teal: { bg: "bg-teal-50", border: "border-teal-300", text: "text-teal-700", ring: "ring-teal-500", chip: "bg-teal-100 text-teal-700" },
  amber: { bg: "bg-amber-50", border: "border-amber-300", text: "text-amber-700", ring: "ring-amber-500", chip: "bg-amber-100 text-amber-700" },
  orange: { bg: "bg-orange-50", border: "border-orange-300", text: "text-orange-700", ring: "ring-orange-500", chip: "bg-orange-100 text-orange-700" },
};

const fmtRM = (n) => `RM ${Number(n || 0).toFixed(2)}`;
// Warna zon (sama dengan peta tapak).
const ZONE_HEX = { A: "#60a5fa", B: "#2dd4bf", C: "#fbbf24", N: "#f97316" };
const pkgPriceText = (p) => {
  const rm = `RM${Number(p.price).toFixed(0)}`;
  if (p.mode === "fixed") return `${rm} / ${p.duration_months} bulan`;
  return `${rm} / ${p.unit}`;
};
const todayStr = () => new Date().toISOString().slice(0, 10);
function fmtDateMY(dateStr) {
  if (!dateStr) return "-";
  return new Date(dateStr).toLocaleDateString("ms-MY", { day: "2-digit", month: "long", year: "numeric" });
}
function addMonths(dateStr, months) {
  const d = new Date(dateStr);
  d.setMonth(d.getMonth() + months);
  d.setDate(d.getDate() - 1);
  return d.toISOString().slice(0, 10);
}
function addDays(dateStr, days) {
  const d = new Date(dateStr);
  d.setDate(d.getDate() + days - 1);
  return d.toISOString().slice(0, 10);
}
function calcTotal(pkg, qty) {
  if (!pkg) return 0;
  return pkg.mode === "fixed" ? Number(pkg.price) : Number(pkg.price) * Math.max(1, qty || 1);
}
function calcEndDate(pkg, start, qty) {
  return packageEndDate(pkg, start, qty);
}

// Pilihan untuk borang tempahan Lot Niaga.
const BUSINESS_TYPES = ["Makanan & Minuman", "Pakaian & Fesyen", "Aksesori & Barangan", "Perkhidmatan", "Lain-lain"];
const BUSINESS_HOURS = ["Pagi 7am - 12pm", "Petang 2pm - 7pm", "Malam 5pm - 11pm", "Sepanjang hari 8am - 10pm"];
const VENDOR_DOCS = [
  { key: "doc_ic", label: "Salinan Kad Pengenalan pemilik", required: true },
  { key: "doc_ssm", label: "Sijil pendaftaran SSM", required: false },
  { key: "doc_pbt", label: "Lesen / permit berniaga PBT", required: false },
  { key: "doc_food", label: "Sijil Kursus Pengendali Makanan (F&B)", required: false },
  { key: "doc_typhoid", label: "Bukti suntikan anti-tifoid (F&B)", required: false },
];

// Perjanjian Sewaan Lot Niaga (13 fasal) - diisi automatik daripada borang.
function generateVendorContractText(b, pkg, settings) {
  const deposit = Number(b.deposit_amount || 0);
  const rent = Number(b.total_price || 0) - deposit;
  const lotName = `${lotTitle(b.lot_number)} (${stallLocation(b.lot_number)})`;
  return [
    `PERJANJIAN SEWAAN LOT NIAGA (GERAI)`,
    `Perjanjian ini dibuat pada ${fmtDateMY(b.created_at || todayStr())} di antara:\n\n1. ${settings.landlord_name}, No. Kad Pengenalan ${settings.landlord_ic}, wakil kepada Nurul Yaqeen Enterprise, beralamat di Lot 7959, Jalan Anggerik, 86400 Parit Raja, Johor, yang selepas ini dirujuk sebagai "Tuan Tanah";\n\nDAN\n\n2. ${b.renter_name}, No. Kad Pengenalan: ${b.ic_number}, No. Telefon: ${b.phone}, beralamat di ${b.address}, bagi perniagaan ${b.business_name || "-"}${b.ssm_number ? ` (No. SSM: ${b.ssm_number})` : ""}, yang selepas ini dirujuk sebagai "Peniaga".`,
    `JADUAL SEWAAN\nLot Niaga: ${lotName}\nJenis perniagaan: ${b.business_type || "-"}\nProduk dijual: ${b.products || "-"}\nPakej: ${pkg?.label || "-"}\nTempoh Sewaan: ${fmtDateMY(b.start_date)} hingga ${fmtDateMY(b.end_date)}\nWaktu Niaga: ${b.business_hours || "-"}\nSewa: ${fmtRM(rent)}\nDeposit Cagaran (dikembalikan): ${fmtRM(deposit)}\nJumlah dibayar: ${fmtRM(b.total_price)}`,
    `1. TAFSIRAN\n"Tapak" bermaksud ${settings.site_address}. "Lot Niaga" bermaksud ruang berniaga bertanda N1 hingga N10 di Tapak, setiap satu berkeluasan lebih kurang dua (2) petak parkir. "PBT" bermaksud Pihak Berkuasa Tempatan yang berkenaan.`,
    `2. BUTIRAN LOT NIAGA DAN TUJUAN KEGUNAAN\n2.1 Tuan Tanah menyewakan Lot Niaga dalam Jadual Sewaan kepada Peniaga.\n2.2 Lot Niaga hanya boleh digunakan untuk jenis perniagaan yang diisytiharkan. Perubahan jenis perniagaan memerlukan kebenaran bertulis Tuan Tanah.\n2.3 Pemilikan sah Tapak kekal pada Tuan Tanah; Perjanjian ini hanya memberi hak penggunaan.\n2.4 Peniaga menerima Lot Niaga dalam keadaan sedia ada.`,
    `3. TEMPOH SEWAAN DAN WAKTU NIAGA\n3.1 Tempoh Sewaan adalah seperti dalam Jadual Sewaan, kecuali ditamatkan lebih awal menurut Fasal 11.\n3.2 Peniaga hanya boleh berniaga dalam Waktu Niaga. Persediaan boleh dimulakan paling awal 30 minit sebelum, dan Lot Niaga mesti dikosongkan sepenuhnya dalam masa 30 minit selepas Waktu Niaga tamat.\n3.3 Pelanjutan hendaklah ditempah semula melalui laman tempahan, tertakluk kepada kekosongan.`,
    `4. SEWA, DEPOSIT CAGARAN DAN BAYARAN\n4.1 Sewa dan Deposit Cagaran hendaklah dijelaskan penuh sebelum tarikh mula melalui ${b.payment_method === "online" ? "Pembayaran Online (Kad/FPX)" : `pemindahan bank ke akaun ${settings.bank_account}`}. Tempahan hanya sah selepas disahkan oleh Tuan Tanah.\n4.2 Deposit Cagaran dikembalikan dalam tempoh 14 hari selepas Tempoh Sewaan tamat dan Lot Niaga diserahkan semula dalam keadaan bersih dan baik, selepas ditolak tunggakan, kos pembersihan atau kos membaiki kerosakan yang berpunca daripada Peniaga.\n4.3 Sewa bagi tempoh yang telah ditempah tidak dikembalikan sekiranya Peniaga tidak berniaga atau menamatkan sewaan lebih awal, kecuali dipersetujui secara bertulis oleh Tuan Tanah.`,
    `5. LESEN, PERMIT DAN PEMATUHAN UNDANG-UNDANG\n5.1 Peniaga bertanggungjawab mendapatkan dan mempamerkan lesen atau permit berniaga yang dikehendaki oleh PBT.\n5.2 Peniaga makanan dan minuman hendaklah memastikan setiap pengendali makanan telah menghadiri Kursus Pengendali Makanan dan menerima suntikan anti-tifoid, serta mematuhi undang-undang kebersihan makanan yang berkuat kuasa.\n5.3 Sebarang dakwaan halal, harga atau kualiti produk adalah tanggungjawab Peniaga.\n5.4 Sebarang kompaun, denda atau tindakan pihak berkuasa berpunca daripada perniagaan Peniaga ditanggung sepenuhnya oleh Peniaga.`,
    `6. STRUKTUR, PERALATAN DAN UTILITI\n6.1 Hanya struktur mudah alih (kanopi, meja, troli atau kenderaan niaga) dibenarkan. Struktur kekal, binaan, penggerudian, simen atau pacakan ke permukaan Tapak adalah dilarang.\n6.2 Kanopi dan peralatan mesti berada dalam sempadan Lot Niaga dan diikat dengan selamat.\n6.3 Bekalan elektrik dan air tidak disediakan kecuali dipersetujui secara bertulis. Generator dibenarkan jika bunyi dan asapnya tidak mengganggu pengguna Tapak.${b.needs_electricity ? " (Peniaga telah menyatakan keperluan elektrik - tertakluk kepada persetujuan bertulis Tuan Tanah.)" : ""}\n6.4 Peniaga yang memasak menggunakan gas hendaklah memastikan tong gas, hos dan regulator dalam keadaan baik, serta menyediakan sekurang-kurangnya satu (1) alat pemadam api yang berfungsi.`,
    `7. KEBERSIHAN DAN PENGURUSAN SISA\n7.1 Lot Niaga dan kawasan sekelilingnya mesti bersih sepanjang dan selepas Waktu Niaga.\n7.2 Peniaga hendaklah membawa keluar atau membuang sendiri semua sampah di tempat yang sah.\n7.3 Minyak, sisa makanan dan air basuhan dilarang dibuang ke permukaan Tapak, longkang atau kawasan landskap.\n7.4 Jika gagal, Tuan Tanah berhak membersihkan dan menolak kosnya daripada Deposit Cagaran.`,
    `8. KESELAMATAN, KETENTERAMAN DAN LALU LINTAS\n8.1 Peniaga, pekerja dan pelanggannya tidak boleh menghalang laluan kenderaan, pintu masuk/keluar atau petak parkir penyewa lain.\n8.2 Pelanggan Peniaga tidak dibenarkan meletak kenderaan di petak parkir yang telah disewa pihak lain.\n8.3 Peniaga hendaklah mengawal tahap bunyi dan tidak menimbulkan gangguan.\n8.4 Penjualan barangan terlarang, tiruan atau tidak berlesen adalah dilarang sama sekali.`,
    `9. LARANGAN\nPeniaga tidak dibenarkan: (a) menyewakan semula, berkongsi atau memindahkan Lot Niaga tanpa persetujuan bertulis Tuan Tanah; (b) bermalam di Lot Niaga; (c) meninggalkan gerai, kenderaan atau barangan di luar Waktu Niaga tanpa kebenaran; (d) menggunakan ruang melebihi sempadan Lot Niaga; (e) memasang papan iklan di luar Lot Niaga tanpa kebenaran.`,
    `10. LIABILITI DAN TANGGUNG RUGI\n10.1 Peniaga bertanggungjawab sepenuhnya ke atas barangan, peralatan, pekerja dan pelanggannya.\n10.2 Tuan Tanah tidak bertanggungjawab ke atas kehilangan, kecurian, kerosakan, kecederaan atau kerugian perniagaan di Tapak, termasuk akibat cuaca atau perbuatan pihak ketiga.\n10.3 Peniaga menanggung rugi Tuan Tanah terhadap sebarang tuntutan pihak ketiga yang berpunca daripada perniagaan, produk atau kecuaian Peniaga.\n10.4 Kerosakan pada Tapak yang disebabkan oleh Peniaga hendaklah dibaiki atau diganti rugi oleh Peniaga.`,
    `11. PENAMATAN\n11.1 Bagi pakej bulanan, mana-mana pihak boleh menamatkan Perjanjian ini dengan notis bertulis (termasuk WhatsApp atau e-mel) sekurang-kurangnya 14 hari awal.\n11.2 Pakej harian dan mingguan tidak boleh ditamatkan awal dengan bayaran balik.\n11.3 Tuan Tanah berhak menamatkan Perjanjian serta-merta, tanpa bayaran balik sewa, jika Peniaga melanggar terma secara serius atau berulang, atau gagal membayar sewa.\n11.4 Selepas penamatan atau tamat Tempoh Sewaan, Lot Niaga mesti dikosongkan dalam masa 24 jam; barangan yang ditinggalkan boleh dialihkan atas kos dan risiko Peniaga.`,
    `12. TEMPAHAN DAN TANDATANGAN DALAM TALIAN\n12.1 Tandatangan elektronik Peniaga dan penandaan kotak persetujuan semasa tempahan mempunyai kesan yang sama seperti tandatangan bertulis, selaras dengan Akta Perdagangan Elektronik 2006.\n12.2 Perjanjian ini berkuat kuasa apabila tempahan disahkan oleh Tuan Tanah.\n12.3 Peniaga mengesahkan semua maklumat dan dokumen yang dikemukakan adalah benar; maklumat palsu membolehkan Tuan Tanah membatalkan tempahan serta-merta.`,
    `13. PERUNTUKAN AM\n13.1 Pindaan hendaklah dibuat secara bertulis dan dipersetujui kedua-dua pihak.\n13.2 Notis boleh dihantar melalui WhatsApp, e-mel atau alamat yang didaftarkan semasa tempahan.\n13.3 Perjanjian ini tertakluk kepada undang-undang Malaysia.\n13.4 Jika mana-mana peruntukan didapati tidak sah, peruntukan selebihnya kekal berkuat kuasa.`,
  ].join("\n\n");
}

function resizeImage(file, maxWidth = 900, quality = 0.72) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement("canvas");
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// Dokumen peniaga: gambar dikecilkan; PDF dihantar seadanya (had 5MB).
function readDocFile(file) {
  if (file.type === "application/pdf") {
    if (file.size > 5 * 1024 * 1024) return Promise.reject(new Error("PDF melebihi 5MB."));
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }
  return resizeImage(file, 1400, 0.78);
}

function generateContractText(b, pkg, settings) {
  return [
    `PERJANJIAN SEWAAN TAPAK PARKIR`,
    `Perjanjian ini dibuat pada ${fmtDateMY(b.start_date)} di antara:\n\n1. ${settings.landlord_name}, No. Kad Pengenalan ${settings.landlord_ic}, wakil kepada Nurul Yaqeen Enterprise, beralamat di Lot 7959, Jalan Anggerik, 86400 Parit Raja, Johor, yang selepas ini dirujuk sebagai "Tuan Tanah";\n\nDAN\n\n2. ${b.renter_name}, No. Kad Pengenalan: ${b.ic_number}, No. Telefon: ${b.phone}, beralamat di ${b.address}, yang selepas ini dirujuk sebagai "Penyewa".`,
    `1. OBJEKTIF PERJANJIAN\nPerjanjian ini bertujuan menetapkan terma sewaan tapak parkir Lot No. ${b.lot_number} yang terletak di ${settings.site_address}. Pemilikan sah kekal pada Tuan Tanah; hak penggunaan diberikan kepada Penyewa mengikut syarat dalam dokumen ini.`,
    `2. TEMPOH SEWAAN\nTempoh sewaan adalah untuk ${pkg.label}, bermula ${fmtDateMY(b.start_date)} sehingga ${fmtDateMY(b.end_date)}, kecuali ditamatkan lebih awal menurut klausa penamatan.`,
    `3. KADAR SEWAAN DAN PEMBAYARAN\n3.1 Penyewa bersetuju membayar jumlah keseluruhan ${fmtRM(b.total_price)} secara penuh bagi tempoh sewaan di atas.\n3.2 Pembayaran hendaklah diselesaikan sepenuhnya sebelum penggunaan lot dibenarkan, melalui ${b.payment_method === "online" ? "Pembayaran Online (Kad/FPX)" : `Pemindahan Bank ke akaun ${settings.bank_account}`}.\n3.3 Kelewatan pembayaran melebihi 2 minggu akan dikenakan penalti RM ${settings.late_fee_per_month} setiap bulan.`,
    `4. SKOP KEGUNAAN\nPenyewa hanya dibenarkan meletak kenderaan jenis ${b.vehicle_type} (Jenama: ${b.vehicle_brand}, Warna: ${b.vehicle_color}, No. Plat: ${b.plate_number}), tanpa aktiviti tambahan yang tidak dibenarkan, dan tidak boleh menyewa semula tanpa kebenaran bertulis Tuan Tanah.`,
    `5. KEWAJIPAN PENYEWA\nPenyewa bertanggungjawab menjaga kebersihan kawasan, membaik-pulih sebarang kerosakan akibat kecuaiannya, mematuhi peraturan pihak berkuasa/pengurusan, dan menanggung sepenuhnya sebarang pertikaian dengan pihak ketiga.`,
    `6. PENAMATAN\nMana-mana pihak boleh menamatkan perjanjian dengan notis bertulis 2 minggu awal. Tuan Tanah berhak menamatkan serta-merta jika berlaku pelanggaran serius.`,
    `7. PENAFIAN LIABILITI\nTuan Tanah tidak bertanggungjawab terhadap kehilangan, kecurian, kerosakan kenderaan, atau insiden lain di kawasan tapak parkir.`,
    `8. PENGESAHAN\nDokumen ini disahkan secara digital oleh Penyewa melalui tandatangan elektronik yang dilampirkan, direkodkan pada ${fmtDateMY(b.created_at || todayStr())}.`,
  ].join("\n\n");
}

/* ============================================================
   SignaturePad
   ============================================================ */
function SignaturePad({ onChange }) {
  const canvasRef = useRef(null);
  const drawing = useRef(false);
  const hasDrawn = useRef(false);

  useEffect(() => {
    const ctx = canvasRef.current.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
  }, []);

  const pos = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return { x: clientX - rect.left, y: clientY - rect.top };
  };
  const start = (e) => { e.preventDefault(); drawing.current = true; hasDrawn.current = true; const { x, y } = pos(e); const ctx = canvasRef.current.getContext("2d"); ctx.beginPath(); ctx.moveTo(x, y); };
  const move = (e) => { if (!drawing.current) return; e.preventDefault(); const { x, y } = pos(e); const ctx = canvasRef.current.getContext("2d"); ctx.lineTo(x, y); ctx.stroke(); };
  const end = () => { if (!drawing.current) return; drawing.current = false; if (hasDrawn.current) onChange(canvasRef.current.toDataURL("image/png")); };
  const clear = () => { const c = canvasRef.current; const ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); hasDrawn.current = false; onChange(null); };

  return (
    <div>
      <canvas ref={canvasRef} width={320} height={130} className="w-full border-2 border-dashed border-slate-300 rounded-lg touch-none bg-white"
        onMouseDown={start} onMouseMove={move} onMouseUp={end} onMouseLeave={end}
        onTouchStart={start} onTouchMove={move} onTouchEnd={end} />
      <button onClick={clear} type="button" className="mt-2 text-xs text-slate-500 underline">Padam &amp; tandatangan semula</button>
    </div>
  );
}

/* ============================================================
   AvailabilityCalendar — kalendar visual (gaya tempahan hotel/court)
   supaya pelanggan boleh KLIK terus tarikh kosong, bukan taip/teka.
   ============================================================ */
function AvailabilityCalendar({ busyRanges, selectedDate, onSelectDate, mode = "single", rangeStart, rangeEnd, onSelectRange }) {
  const todayStr = new Date().toISOString().slice(0, 10);

  const initial = (mode === "range" ? rangeStart : selectedDate) ? new Date((mode === "range" ? rangeStart : selectedDate) + "T00:00:00") : new Date();
  const [viewYear, setViewYear] = useState(initial.getFullYear());
  const [viewMonth, setViewMonth] = useState(initial.getMonth()); // 0-11

  const isBusy = (dateStr) => busyRanges.some((r) => dateStr >= r.start_date && dateStr <= r.end_date);
  // Utk mod julat: semak ada hari SIBUK antara dua tarikh (elak pilih julat yg melangkaui tempahan sedia ada.
  const hasBusyBetween = (a, b) => {
    const start = a < b ? a : b, end = a < b ? b : a;
    return busyRanges.some((r) => r.start_date <= end && r.end_date >= start);
  };

  const firstOfMonth = new Date(viewYear, viewMonth, 1);
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const startWeekday = firstOfMonth.getDay(); // 0=Ahad

  const cells = [];
  for (let i = 0; i < startWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    cells.push({ day: d, dateStr, busy: isBusy(dateStr), past: dateStr < todayStr });
  }

  const goPrevMonth = () => {
    if (viewMonth === 0) { setViewYear((y) => y - 1); setViewMonth(11); } else { setViewMonth((m) => m - 1); }
  };
  const goNextMonth = () => {
    if (viewMonth === 11) { setViewYear((y) => y + 1); setViewMonth(0); } else { setViewMonth((m) => m + 1); }
  };

  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString("ms-MY", { month: "long", year: "numeric" });

  const handleClick = (dateStr) => {
    if (mode !== "range") { onSelectDate(dateStr); return; }
    // Klik 1: mula pemilihan baharu (check-in). Klik semula selepas julat lengkap pun mula baharu.
    if (!rangeStart || (rangeStart && rangeEnd) || dateStr < rangeStart) {
      onSelectRange(dateStr, null);
      return;
    }
    // Klik 2 (check-out) - tolak kalau ada hari sibuk antara check-in & check-out ni.
    if (hasBusyBetween(rangeStart, dateStr)) {
      onSelectRange(dateStr, null); // anggap sebagai check-in baharu sahaja
      return;
    }
    onSelectRange(rangeStart, dateStr);
  };

  return (
    <div className="border border-slate-200 rounded-lg p-3">
      <div className="flex items-center justify-between mb-2">
        <button type="button" onClick={goPrevMonth} className="p-1 rounded hover:bg-slate-100"><ChevronLeft size={16} /></button>
        <p className="text-sm font-semibold text-slate-700 capitalize">{monthLabel}</p>
        <button type="button" onClick={goNextMonth} className="p-1 rounded hover:bg-slate-100"><ChevronRight size={16} /></button>
      </div>
      {mode === "range" && (
        <p className="text-[11px] text-slate-400 mb-2">{!rangeStart ? "Ketik tarikh MASUK (check-in)" : !rangeEnd ? "Ketik tarikh KELUAR (check-out)" : "Julat dipilih - ketik semula utk tukar"}</p>
      )}
      <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-slate-400 mb-1">
        {["Ahd", "Isn", "Sel", "Rab", "Kha", "Jum", "Sab"].map((d) => <div key={d}>{d}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((c, i) => {
          if (!c) return <div key={i} />;
          const disabled = c.busy || c.past;
          const isSelected = mode === "range"
            ? (c.dateStr === rangeStart || c.dateStr === rangeEnd)
            : c.dateStr === selectedDate;
          const isInRange = mode === "range" && rangeStart && rangeEnd && c.dateStr > rangeStart && c.dateStr < rangeEnd;
          return (
            <button
              type="button"
              key={i}
              disabled={disabled}
              onClick={() => handleClick(c.dateStr)}
              className={`aspect-square rounded-lg text-xs font-medium flex items-center justify-center border transition-colors
                ${isSelected ? "bg-brand-600 text-white border-brand-600"
                  : isInRange ? "bg-brand-100 text-brand-700 border-brand-200"
                  : c.busy ? "bg-slate-700 text-slate-400 border-slate-700 cursor-not-allowed"
                  : c.past ? "bg-slate-50 text-slate-300 border-slate-100 cursor-not-allowed"
                  : "bg-white text-slate-700 border-slate-300 hover:border-brand-400 hover:bg-brand-50"}`}
            >
              {c.day}
            </button>
          );
        })}
      </div>
      <div className="flex items-center gap-3 mt-2.5 text-[10px] text-slate-500 flex-wrap">
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-brand-600" /> Dipilih</span>
        {mode === "range" && <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-brand-100 border border-brand-200" /> Dalam julat</span>}
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded border border-slate-300" /> Kosong</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-slate-700" /> Ditempah</span>
      </div>
    </div>
  );
}

/* ============================================================
   BookingModal
   ============================================================ */
function BookingModal({ lot, zones, packages, settings, onClose, onSubmitted, initialPkgId, initialStartDate }) {
  const zone = zones.find((z) => z.code === lot.zone_code);
  // Tempoh pengecualian sementara: Pakej Harian boleh ditempah utk SEMUA
  // zon (bukan Zon C sahaja) jika admin tetapkan tempoh di Tetapan.
  const dailyOverrideActive = !!(settings.daily_override_start && settings.daily_override_end);
  // Lot Niaga (gerai N1-N10): borang khas peniaga, pakej niaga sahaja.
  const isStall = lot.zone_code === STALL_ZONE;
  const availablePkgs = packages.filter((p) => p.zone_code === lot.zone_code || (dailyOverrideActive && p.id === "harian" && !isStall));

  // Tarikh yang SUDAH ditempah untuk lot ini - dipapar di Langkah 1 supaya
  // pelanggan boleh terus nampak tarikh mana yang kosong, macam tempahan hotel.
  const [busyRanges, setBusyRanges] = useState([]);
  const [busyLoading, setBusyLoading] = useState(true);
  useEffect(() => {
    setBusyLoading(true);
    api.get(`/api/bookings/lot-schedule?lot_number=${lot.lot_number}`)
      .then((d) => setBusyRanges(d.busyRanges || []))
      .catch(() => setBusyRanges([]))
      .finally(() => setBusyLoading(false));
  }, [lot.lot_number]);

  const [step, setStep] = useState(1);
  const [pkgId, setPkgId] = useState(initialPkgId || availablePkgs[0]?.id);
  const pkg = packages.find((p) => p.id === pkgId);
  const [qty, setQty] = useState(1);
  const [qtyInput, setQtyInput] = useState("1");
  const [startDate, setStartDate] = useState(initialStartDate || todayStr());
  const [form, setForm] = useState({ renterName: "", ic: "", phone: "", address: "", vehicleType: "Kereta", vehicleBrand: "", vehicleColor: "", plateNumber: "" });
  const [biz, setBiz] = useState({ businessName: "", businessType: BUSINESS_TYPES[0], products: "", ssmNumber: "", businessHours: BUSINESS_HOURS[2], needsElectricity: false });
  const updateBiz = (k, v) => setBiz((x) => ({ ...x, [k]: v }));
  const [docs, setDocs] = useState({}); // { doc_ic: dataUrl, ... }
  const [docBusy, setDocBusy] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("transfer");
  const [paymentRef, setPaymentRef] = useState("");
  const [proofImage, setProofImage] = useState(null);
  const [proofUploading, setProofUploading] = useState(false);
  const [proofLightbox, setProofLightbox] = useState(false);
  const [signature, setSignature] = useState(null);
  const [agree, setAgree] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  const rentPrice = calcTotal(pkg, qty);
  const depositAmount = isStall ? stallDeposit(pkg, settings) : 0;
  const totalPrice = rentPrice + depositAmount;
  const endDate = calcEndDate(pkg, startDate, qty);
  const updateForm = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  // Pakej Harian: guna kalendar gaya "check-in/check-out" (ketik 2 tarikh
  // terus) - bilangan hari dikira automatik, tak perlu taip nombor.
  const isDailyPkg = pkg?.mode === "qty" && pkg?.unit === "hari";
  // Kalau Pakej Harian ni dipilih utk lot ZON LAIN (bukan Zon C asalnya),
  // ini bermakna ia guna "tempoh pengecualian sementara" - tarikh yang
  // dipilih MESTI jatuh dalam tempoh tu, jika tidak pelayan akan tolak.
  const isOverrideBooking = pkg?.id === "harian" && pkg?.zone_code !== lot.zone_code;
  const [rangeStart, setRangeStart] = useState(null);
  const [rangeEnd, setRangeEnd] = useState(null);
  useEffect(() => {
    if (!isDailyPkg || !rangeStart || !rangeEnd) return;
    const days = Math.round((new Date(rangeEnd) - new Date(rangeStart)) / 86400000) + 1;
    setStartDate(rangeStart);
    setQty(days);
    setQtyInput(String(days));
  }, [isDailyPkg, rangeStart, rangeEnd]);

  const overrideDateInvalid = isOverrideBooking && rangeStart && rangeEnd &&
    (!settings.daily_override_start || !settings.daily_override_end ||
      rangeStart < settings.daily_override_start || rangeEnd > settings.daily_override_end);

  // Semak ketersediaan tarikh secara automatik (dengan lengah sedikit)
  // supaya pelanggan tahu SEGERA kalau tarikh bertindih, tanpa perlu isi
  // borang penuh dulu sebelum ditolak di langkah akhir.
  const [availability, setAvailability] = useState({ checking: false, available: true, checked: false });
  useEffect(() => {
    if (!lot?.lot_number || !startDate || !endDate) return;
    setAvailability((a) => ({ ...a, checking: true }));
    const t = setTimeout(() => {
      api.get(`/api/bookings/check-availability?lot_number=${lot.lot_number}&start_date=${startDate}&end_date=${endDate}`)
        .then((d) => setAvailability({ checking: false, available: d.available, checked: true }))
        .catch(() => setAvailability({ checking: false, available: true, checked: false }));
    }, 400);
    return () => clearTimeout(t);
  }, [lot?.lot_number, startDate, endDate]);

  const handleProofFile = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setProofUploading(true);
    try { setProofImage(await resizeImage(file)); }
    catch { setError("Gagal memuat naik bukti pembayaran. Cuba imej lain."); }
    setProofUploading(false);
  };

  const handleDocFile = (key) => async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setDocBusy(key);
    try { const dataUrl = await readDocFile(file); setDocs((d) => ({ ...d, [key]: dataUrl })); }
    catch (err) { setError(err?.message === "PDF melebihi 5MB." ? "Fail PDF melebihi 5MB. Sila guna fail lebih kecil." : "Gagal memproses dokumen. Sila guna gambar (JPG/PNG) atau PDF."); }
    setDocBusy("");
  };

  const ownerOk = form.renterName && form.ic.length === 12 && form.phone.length >= 9 && form.address;
  const canGoStep3 = isStall
    ? !!(ownerOk && biz.businessName && biz.businessType && biz.products && biz.businessHours && docs.doc_ic)
    : !!(ownerOk && form.vehicleBrand && form.vehicleColor && form.plateNumber);

  // Data untuk jana kontrak (pratonton & simpanan).
  const contractData = {
    lot_number: lot.lot_number, start_date: startDate, end_date: endDate, total_price: totalPrice, deposit_amount: depositAmount,
    renter_name: form.renterName, ic_number: form.ic, phone: form.phone, address: form.address,
    vehicle_type: form.vehicleType, vehicle_brand: form.vehicleBrand, vehicle_color: form.vehicleColor,
    plate_number: form.plateNumber, payment_method: paymentMethod,
    business_name: biz.businessName, business_type: biz.businessType, products: biz.products,
    ssm_number: biz.ssmNumber, business_hours: biz.businessHours, needs_electricity: biz.needsElectricity,
  };
  const makeContract = (b) => (isStall ? generateVendorContractText(b, pkg, settings) : generateContractText(b, pkg, settings));
  const canGoStep4 = paymentMethod === "online" ? true : !!proofImage;
  const canSubmit = agree && !!signature;

  const handleSubmit = async () => {
    setError("");
    if (!canSubmit) { setError("Sila lengkapkan tandatangan dan bersetuju dengan terma."); return; }
    setSubmitting(true);
    try {
      const contractText = makeContract(contractData);

      const { booking } = await api.post("/api/bookings/create", {
        lot_number: lot.lot_number,
        package_id: pkg.id,
        renter_name: form.renterName,
        ic_number: form.ic,
        phone: form.phone,
        address: form.address,
        vehicle_type: form.vehicleType,
        vehicle_brand: form.vehicleBrand,
        vehicle_color: form.vehicleColor,
        plate_number: form.plateNumber,
        qty,
        start_date: startDate,
        payment_method: paymentMethod,
        contract_text: contractText,
        ...(isStall ? {
          business_name: biz.businessName,
          business_type: biz.businessType,
          products: biz.products,
          ssm_number: biz.ssmNumber,
          business_hours: biz.businessHours,
          needs_electricity: biz.needsElectricity,
        } : {}),
      });

      await api.post("/api/upload", { bookingId: booking.id, type: "signature", dataUrl: signature });
      // Dokumen peniaga dimuat naik SEBELUM bukti bayaran (bukti bayaran mencetuskan notifikasi admin).
      if (isStall) {
        for (const d of VENDOR_DOCS) {
          if (docs[d.key]) await api.post("/api/upload", { bookingId: booking.id, type: d.key, dataUrl: docs[d.key] });
        }
      }
      if (paymentMethod === "transfer" && proofImage) {
        await api.post("/api/upload", { bookingId: booking.id, type: "proof", dataUrl: proofImage });
      }

      if (paymentMethod === "online") {
        const { url } = await api.post("/api/create-checkout-session", { bookingId: booking.id });
        window.location.href = url; // redirect penuh ke Billplz
        return;
      }

      setResult(booking);
      onSubmitted && onSubmitted();
    } catch (e) {
      setError(e.message || "Berlaku ralat semasa menghantar tempahan. Sila cuba lagi.");
    }
    setSubmitting(false);
  };

  if (result) {
    const adminLink = `${typeof window !== "undefined" ? window.location.origin : ""}?admin=1`;
    const waMsg = encodeURIComponent(
      `Tempahan baru diterima!\n${lotTitle(result.lot_number)} (${zone.name})\nPenyewa: ${form.renterName}\n${isStall ? `Perniagaan: ${biz.businessName}\n` : ""}Telefon: ${form.phone}\nPakej: ${pkg.label}\nJumlah: ${fmtRM(totalPrice)}\nKaedah bayaran: Pindahan Bank\n\nSila semak & sahkan tempahan ini:\n${adminLink}`
    );
    const waLink = settings.admin_whatsapp ? `https://wa.me/${settings.admin_whatsapp}?text=${waMsg}` : null;
    const mailLink = settings.admin_email ? `mailto:${settings.admin_email}?subject=${encodeURIComponent("Tempahan Baru - " + lotTitle(result.lot_number))}&body=${waMsg}` : null;

    return (
      <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
        <div className="bg-white rounded-xl max-w-md w-full p-6 max-h-[90vh] overflow-y-auto">
          <div className="flex flex-col items-center text-center mb-4">
            <CheckCircle2 className="text-green-600 mb-2" size={40} />
            <h3 className="font-bold text-lg text-slate-800">Tempahan Dihantar!</h3>
            <p className="text-sm text-slate-500 mt-1">{lotTitle(result.lot_number)} kini "Menunggu Pengesahan Admin". Sila selesaikan pindahan bank &amp; tunggu admin sahkan bukti pembayaran.</p>
          </div>
          <div className="bg-slate-50 rounded-lg p-3 text-sm mb-4 space-y-1">
            <div className="flex justify-between"><span className="text-slate-500">Rujukan Tempahan</span><span className="font-mono font-semibold">{result.id}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Jumlah Bayaran</span><span className="font-semibold">{fmtRM(totalPrice)}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Tempoh</span><span>{fmtDateMY(result.start_date)} - {fmtDateMY(result.end_date)}</span></div>
          </div>
          <p className="text-xs text-slate-500 mb-2">Beritahu admin sekarang (satu ketik untuk hantar):</p>
          <div className="flex gap-2 mb-4">
            <a href={waLink || "#"} onClick={(e) => !waLink && e.preventDefault()} target="_blank" rel="noreferrer"
              className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-medium ${waLink ? "bg-green-600 text-white" : "bg-slate-100 text-slate-400 cursor-not-allowed"}`}>
              <MessageCircle size={16} /> WhatsApp
            </a>
            <a href={mailLink || "#"} onClick={(e) => !mailLink && e.preventDefault()}
              className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-medium ${mailLink ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-400 cursor-not-allowed"}`}>
              <Mail size={16} /> Emel
            </a>
          </div>
          {(!waLink || !mailLink) && <p className="text-[11px] text-amber-600 mb-3">Admin belum isi No. WhatsApp/emel di Tetapan.</p>}
          <button
            onClick={() => printReceipt({ ...result, renter_name: form.renterName, package_label: pkg.label, total_price: totalPrice, deposit_amount: depositAmount, business_name: isStall ? biz.businessName : null })}
            className="w-full py-2.5 rounded-lg border border-slate-300 text-slate-700 font-medium mb-2 flex items-center justify-center gap-2"
          >
            <Download size={16} /> Muat Turun / Cetak Resit
          </button>
          <button
            onClick={() => printAgreement({ contractText: result.contract_text || makeContract({ ...contractData, ...result }), signatureDataUrl: signature, lotNumber: result.lot_number })}
            className="w-full py-2.5 rounded-lg border border-slate-300 text-slate-700 font-medium mb-2 flex items-center justify-center gap-2"
          >
            <FileText size={16} /> Muat Turun Surat Perjanjian
          </button>
          <button onClick={onClose} className="w-full py-2.5 rounded-lg bg-slate-800 text-white font-medium">Tutup</button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-xl max-w-lg w-full max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between p-4 border-b">
          <div>
            <h3 className="font-bold text-slate-800 flex items-center gap-2">
              {isStall && <Store size={17} className="text-orange-500" />}
              Tempah {lotTitle(lot.lot_number)}
              {lot.status !== "available" && (
                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-amber-100 text-amber-700">
                  {lot.status === "occupied" ? "Disewa hari ini" : "Menunggu pengesahan hari ini"}
                </span>
              )}
            </h3>
            <p className="text-xs text-slate-500">{isStall ? `Zon Niaga · ${stallLocation(lot.lot_number)}` : `${zone.name} · ${zone.tagline}`}</p>
          </div>
          <button onClick={onClose} aria-label="Tutup"><X size={20} className="text-slate-400" /></button>
        </div>
        <div className="flex px-4 pt-3 gap-1">{[1, 2, 3, 4].map((s) => <div key={s} className={`h-1 flex-1 rounded-full ${s <= step ? "bg-brand-600" : "bg-slate-200"}`} />)}</div>

        <div className="p-4">
          {error && <div className="mb-3 flex items-start gap-2 bg-red-50 border border-red-200 text-red-700 text-sm p-2.5 rounded-lg"><AlertCircle size={16} className="mt-0.5 shrink-0" /> {error}</div>}

          {step === 1 && (
            <div className="space-y-4">
              {busyLoading && (
                <p className="text-xs text-slate-400 flex items-center gap-1"><Loader2 size={12} className="animate-spin" /> Menyemak tarikh yang telah ditempah...</p>
              )}

              <div>
                <label className="text-sm font-medium text-slate-700">{isStall ? "Pilih Pakej Niaga" : "Pilih Pakej"}</label>
                <div className="grid grid-cols-1 gap-2 mt-1.5">
                  {availablePkgs.map((p) => {
                    const isOverrideOption = p.id === "harian" && p.zone_code !== lot.zone_code;
                    return (
                      <button key={p.id} onClick={() => setPkgId(p.id)} className={`text-left px-3 py-2.5 rounded-lg border text-sm ${pkgId === p.id ? "border-brand-500 bg-brand-50 ring-1 ring-brand-500" : "border-slate-200"}`}>
                        <div className="font-medium text-slate-800 flex items-center gap-1.5">
                          {p.label}
                          {isOverrideOption && <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-700">Tempoh Terhad</span>}
                        </div>
                        <div className="text-xs text-slate-500">
                          {p.mode === "fixed" ? `${fmtRM(p.price)} / ${p.duration_months} bulan` : `${fmtRM(p.price)} / ${p.unit}`}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {pkg?.mode === "qty" && !isDailyPkg && (
                <div>
                  <label className="text-sm font-medium text-slate-700">Bilangan {pkg.unit}</label>
                  <input type="text" inputMode="numeric" pattern="[0-9]*" value={qtyInput}
                    onChange={(e) => { const d = e.target.value.replace(/[^0-9]/g, ""); setQtyInput(d); const n = parseInt(d, 10); if (!isNaN(n) && n > 0) setQty(n); }}
                    onBlur={() => { if (qtyInput === "" || parseInt(qtyInput, 10) < 1) { setQtyInput("1"); setQty(1); } }}
                    className="mt-1 w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
                </div>
              )}

              <div>
                <label className="text-sm font-medium text-slate-700 mb-1.5 block">
                  {isDailyPkg ? "Pilih Tarikh Masuk (Check-in) & Keluar (Check-out)" : "Pilih Tarikh Mula"}
                </label>
                {isDailyPkg ? (
                  <>
                    <AvailabilityCalendar
                      busyRanges={busyRanges} mode="range"
                      rangeStart={rangeStart} rangeEnd={rangeEnd}
                      onSelectRange={(s, e) => { setRangeStart(s); setRangeEnd(e); }}
                    />
                    {rangeStart && rangeEnd && (
                      <p className="text-xs text-slate-500 mt-1.5">{fmtDateMY(rangeStart)} &rarr; {fmtDateMY(rangeEnd)} &middot; <strong>{qty} hari</strong></p>
                    )}
                    {overrideDateInvalid && (
                      <div className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-700 text-xs p-2.5 rounded-lg mt-2">
                        <AlertCircle size={15} className="mt-0.5 shrink-0" />
                        Pakej Harian untuk lot ini hanya sah pada {settings.daily_override_start ? fmtDateMY(settings.daily_override_start) : "?"} &ndash; {settings.daily_override_end ? fmtDateMY(settings.daily_override_end) : "?"}. Sila pilih tarikh dalam tempoh tersebut.
                      </div>
                    )}
                  </>
                ) : (
                  <AvailabilityCalendar busyRanges={busyRanges} selectedDate={startDate} onSelectDate={setStartDate} />
                )}
              </div>

              <div className="bg-slate-50 rounded-lg p-3 text-sm space-y-1">
                <div className="flex justify-between"><span className="text-slate-500">Tarikh Tamat</span><span>{fmtDateMY(endDate)}</span></div>
                {isStall && (
                  <>
                    <div className="flex justify-between"><span className="text-slate-500">Sewa</span><span>{fmtRM(rentPrice)}</span></div>
                    <div className="flex justify-between"><span className="text-slate-500">Deposit cagaran <span className="text-[10px] text-green-600">(dikembalikan)</span></span><span>{fmtRM(depositAmount)}</span></div>
                  </>
                )}
                <div className="flex justify-between font-semibold"><span className="text-slate-600">Jumlah Perlu Bayar</span><span>{fmtRM(totalPrice)}</span></div>
              </div>
              <p className="text-xs text-slate-400">Pembayaran perlu dijelaskan penuh mengikut jumlah pakej di atas — tiada bayaran ansuran/separa.</p>

              {availability.checking && (
                <p className="text-xs text-slate-400 flex items-center gap-1"><Loader2 size={12} className="animate-spin" /> Menyemak ketersediaan tarikh...</p>
              )}
              {!availability.checking && availability.checked && !availability.available && (
                <div className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-700 text-xs p-2.5 rounded-lg">
                  <AlertCircle size={15} className="mt-0.5 shrink-0" />
                  Lot ini sudah ditempah untuk tempoh yang bertindih dengan tarikh dipilih. Sila tukar tarikh mula atau pilih lot lain.
                </div>
              )}

              <button
                onClick={() => setStep(2)}
                disabled={(availability.checked && !availability.available) || (isDailyPkg && (!rangeStart || !rangeEnd)) || overrideDateInvalid}
                className={`w-full py-2.5 rounded-lg font-medium flex items-center justify-center gap-1 ${(availability.checked && !availability.available) || (isDailyPkg && (!rangeStart || !rangeEnd)) || overrideDateInvalid ? "bg-slate-200 text-slate-400" : "bg-brand-600 text-white"}`}
              >
                Seterusnya <ChevronRight size={16} />
              </button>
            </div>
          )}

          {step === 2 && isStall && (
            <div className="space-y-3">
              <p className="text-xs font-bold text-slate-700 uppercase tracking-wide">Maklumat Pemilik</p>
              <input placeholder="Nama Penuh (seperti dalam KP)" value={form.renterName} onChange={(e) => updateForm("renterName", e.target.value.toUpperCase())} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
              <div>
                <input placeholder="No. Kad Pengenalan (12 digit, tanpa sengkang)" value={form.ic} inputMode="numeric" pattern="[0-9]*" maxLength={12}
                  onChange={(e) => updateForm("ic", e.target.value.replace(/[^0-9]/g, "").slice(0, 12))}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
                {form.ic && form.ic.length !== 12 && <p className="text-[11px] text-amber-600 mt-1">No. KP mesti tepat 12 digit ({form.ic.length}/12)</p>}
              </div>
              <input placeholder="No. Telefon (WhatsApp)" value={form.phone} inputMode="numeric" pattern="[0-9]*"
                onChange={(e) => updateForm("phone", e.target.value.replace(/[^0-9]/g, ""))} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
              <textarea placeholder="Alamat" value={form.address} onChange={(e) => updateForm("address", e.target.value.toUpperCase())} rows={2} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />

              <p className="text-xs font-bold text-slate-700 uppercase tracking-wide pt-1">Maklumat Perniagaan</p>
              <input placeholder="Nama Perniagaan / Gerai" value={biz.businessName} onChange={(e) => updateBiz("businessName", e.target.value.toUpperCase())} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
              <div className="grid grid-cols-2 gap-3">
                <input placeholder="No. SSM (jika ada)" value={biz.ssmNumber} onChange={(e) => updateBiz("ssmNumber", e.target.value.toUpperCase())} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
                <select aria-label="Jenis perniagaan" value={biz.businessType} onChange={(e) => updateBiz("businessType", e.target.value)} className="border border-slate-300 rounded-lg px-3 py-2 text-sm">
                  {BUSINESS_TYPES.map((t) => <option key={t}>{t}</option>)}
                </select>
              </div>
              <input placeholder="Produk / barang dijual (cth. burger, air balang)" value={biz.products} onChange={(e) => updateBiz("products", e.target.value.toUpperCase())} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
              <div>
                <label className="text-xs font-medium text-slate-600">Waktu berniaga</label>
                <div className="grid grid-cols-2 gap-2 mt-1">
                  {BUSINESS_HOURS.map((h) => (
                    <button key={h} type="button" onClick={() => updateBiz("businessHours", h)}
                      className={`py-2 px-2 rounded-lg border text-xs ${biz.businessHours === h ? "border-orange-500 bg-orange-50 font-semibold text-orange-700" : "border-slate-200 text-slate-600"}`}>{h}</button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input placeholder="No. Plat kenderaan niaga (jika ada)" value={form.plateNumber} onChange={(e) => updateForm("plateNumber", e.target.value.toUpperCase())} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
                <label className="flex items-center gap-2 border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-700">
                  <input type="checkbox" checked={biz.needsElectricity} onChange={(e) => updateBiz("needsElectricity", e.target.checked)} />
                  <Zap size={13} className="text-amber-500" /> Perlu bekalan elektrik
                </label>
              </div>
              {biz.needsElectricity && <p className="text-[11px] text-amber-600 -mt-1">Bekalan elektrik tidak disediakan secara standard &mdash; tertakluk kepada persetujuan admin.</p>}

              <div className="rounded-lg border border-orange-200 bg-orange-50 p-2.5 space-y-1.5">
                <p className="text-[11px] font-semibold text-orange-800">Dokumen sokongan (gambar JPG/PNG atau PDF, maks 5MB)</p>
                {VENDOR_DOCS.map((d) => (
                  <div key={d.key} className="flex items-center justify-between gap-2 text-[11px] bg-white rounded border border-orange-100 px-2 py-1.5">
                    <span className="text-slate-700">{d.label} {d.required ? <b className="text-red-600">(wajib)</b> : <span className="text-slate-400">(jika ada)</span>}</span>
                    <label className={`shrink-0 flex items-center gap-1 cursor-pointer ${docs[d.key] ? "text-green-600" : "text-slate-500"}`}>
                      {docBusy === d.key ? <Loader2 size={12} className="animate-spin" /> : docs[d.key] ? <CheckCircle2 size={12} /> : <Upload size={12} />}
                      {docs[d.key] ? "dimuat naik" : "muat naik"}
                      <input type="file" accept="image/*,application/pdf" className="hidden" onChange={handleDocFile(d.key)} />
                    </label>
                  </div>
                ))}
                <div className="flex items-center justify-between text-[11px] bg-white rounded border border-orange-100 px-2 py-1.5">
                  <span className="text-slate-700">Bukti bayaran sewa &amp; deposit <b className="text-red-600">(wajib)</b></span>
                  <span className="text-slate-400 shrink-0">di Langkah 3</span>
                </div>
              </div>
              <p className="text-[10.5px] text-slate-400 leading-relaxed">
                Maklumat &amp; dokumen digunakan semata-mata untuk pengesahan tempahan &amp; perjanjian sewaan, dan tidak dikongsi dengan pihak ketiga.
              </p>
              <div className="flex gap-2 pt-2">
                <button onClick={() => setStep(1)} className="flex-1 py-2.5 rounded-lg border border-slate-300 text-slate-600 font-medium flex items-center justify-center gap-1"><ChevronLeft size={16} /> Kembali</button>
                <button disabled={!canGoStep3} onClick={() => setStep(3)} className={`flex-1 py-2.5 rounded-lg font-medium flex items-center justify-center gap-1 ${canGoStep3 ? "bg-brand-600 text-white" : "bg-slate-200 text-slate-400"}`}>Seterusnya <ChevronRight size={16} /></button>
              </div>
              {!docs.doc_ic && <p className="text-[11px] text-slate-400 text-center -mt-1">Salinan Kad Pengenalan wajib dimuat naik sebelum meneruskan.</p>}
            </div>
          )}

          {step === 2 && !isStall && (
            <div className="space-y-3">
              <input placeholder="Nama Penuh" value={form.renterName} onChange={(e) => updateForm("renterName", e.target.value.toUpperCase())} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
              <div>
                <input placeholder="No. Kad Pengenalan (12 digit, tanpa sengkang)" value={form.ic} inputMode="numeric" pattern="[0-9]*" maxLength={12}
                  onChange={(e) => updateForm("ic", e.target.value.replace(/[^0-9]/g, "").slice(0, 12))}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
                {form.ic && form.ic.length !== 12 && <p className="text-[11px] text-amber-600 mt-1">No. KP mesti tepat 12 digit ({form.ic.length}/12)</p>}
              </div>
              <input placeholder="No. Telefon" value={form.phone} inputMode="numeric" pattern="[0-9]*"
                onChange={(e) => updateForm("phone", e.target.value.replace(/[^0-9]/g, ""))} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
              <textarea placeholder="Alamat" value={form.address} onChange={(e) => updateForm("address", e.target.value.toUpperCase())} rows={2} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
              <div className="grid grid-cols-2 gap-3">
                <select value={form.vehicleType} onChange={(e) => updateForm("vehicleType", e.target.value)} className="border border-slate-300 rounded-lg px-3 py-2 text-sm"><option>Kereta</option><option>Motosikal</option></select>
                <input placeholder="No. Plat" value={form.plateNumber} onChange={(e) => updateForm("plateNumber", e.target.value.toUpperCase())} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input placeholder="Jenama & Model Kenderaan (taip atau pilih)" list="vehicle-brands-1" value={form.vehicleBrand} onChange={(e) => updateForm("vehicleBrand", e.target.value.toUpperCase())} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
              <datalist id="vehicle-brands-1">
<option value="Proton Saga" /><option value="Proton Persona" /><option value="Proton Iriz" />
        <option value="Proton Exora" /><option value="Proton X50" /><option value="Proton X70" />
        <option value="Proton X90" /><option value="Proton Wira" /><option value="Proton Satria" />
        <option value="Perodua Axia" /><option value="Perodua Bezza" /><option value="Perodua Myvi" />
        <option value="Perodua Alza" /><option value="Perodua Aruz" /><option value="Perodua Ativa" />
        <option value="Perodua Kancil" /><option value="Perodua Viva" />
        <option value="Toyota Vios" /><option value="Toyota Yaris" /><option value="Toyota Corolla Altis" />
        <option value="Toyota Camry" /><option value="Toyota Hilux" /><option value="Toyota Fortuner" />
        <option value="Toyota Innova" /><option value="Toyota Avanza" /><option value="Toyota Rush" />
        <option value="Honda City" /><option value="Honda Civic" /><option value="Honda Accord" />
        <option value="Honda CR-V" /><option value="Honda HR-V" /><option value="Honda Jazz" /><option value="Honda BR-V" />
        <option value="Nissan Almera" /><option value="Nissan X-Trail" /><option value="Nissan Navara" />
        <option value="Mazda2" /><option value="Mazda3" /><option value="Mazda CX-5" /><option value="Mazda CX-3" />
        <option value="Mitsubishi Triton" /><option value="Mitsubishi ASX" /><option value="Mitsubishi Xpander" />
        <option value="Hyundai Elantra" /><option value="Hyundai Tucson" /><option value="Kia Picanto" /><option value="Kia Sportage" />
        <option value="BMW 3 Series" /><option value="BMW 5 Series" /><option value="BMW X1" /><option value="BMW X5" />
        <option value="Mercedes-Benz C-Class" /><option value="Mercedes-Benz E-Class" /><option value="Mercedes-Benz GLC" />
        <option value="Volkswagen Polo" /><option value="Volkswagen Passat" /><option value="Ford Ranger" />
        <option value="Isuzu D-Max" />
        <option value="Honda EX5" /><option value="Honda Wave" /><option value="Honda RS150" /><option value="Honda PCX" />
        <option value="Yamaha Y15ZR" /><option value="Yamaha LC135" /><option value="Yamaha NVX" /><option value="Yamaha Ego" />
        <option value="Modenas Kriss" /><option value="Modenas Karisma" />
              </datalist>
                <input placeholder="Warna Kenderaan" value={form.vehicleColor} onChange={(e) => updateForm("vehicleColor", e.target.value.toUpperCase())} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
              </div>
              <p className="text-[10.5px] text-slate-400 leading-relaxed">
                Maklumat peribadi (Nama, No. KP, telefon, kenderaan) digunakan semata-mata untuk pengesahan tempahan &amp; kontrak sewa, dan tidak dikongsi dengan pihak ketiga.
              </p>
              <div className="flex gap-2 pt-2">
                <button onClick={() => setStep(1)} className="flex-1 py-2.5 rounded-lg border border-slate-300 text-slate-600 font-medium flex items-center justify-center gap-1"><ChevronLeft size={16} /> Kembali</button>
                <button disabled={!canGoStep3} onClick={() => setStep(3)} className={`flex-1 py-2.5 rounded-lg font-medium flex items-center justify-center gap-1 ${canGoStep3 ? "bg-brand-600 text-white" : "bg-slate-200 text-slate-400"}`}>Seterusnya <ChevronRight size={16} /></button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button onClick={() => setPaymentMethod("transfer")} className={`py-2.5 rounded-lg border text-sm font-medium ${paymentMethod === "transfer" ? "border-brand-500 bg-brand-50" : "border-slate-200"}`}>Pindahan Bank</button>
                <button onClick={() => setPaymentMethod("online")} className={`py-2.5 rounded-lg border text-sm font-medium ${paymentMethod === "online" ? "border-brand-500 bg-brand-50" : "border-slate-200"}`}>Online (Kad/FPX)</button>
              </div>

              {paymentMethod === "transfer" ? (
                <div className="bg-slate-50 rounded-lg p-3 text-sm space-y-2">
                  <p>Sila pindahkan <strong>{fmtRM(totalPrice)}</strong> ke:</p>
                  <p className="font-mono font-semibold">{settings.bank_account}</p>
                  <img src="/qr-bank.jpg" alt="QR Kod Pindahan Bank Nurul Yaqeen Enterprise" className="mx-auto w-40 h-auto rounded-lg border border-slate-200" />
                  <p className="text-[11px] text-slate-400 text-center">Atau imbas QR di atas menggunakan aplikasi perbankan/e-wallet anda.</p>
                  <input placeholder="No. Rujukan Transaksi" value={paymentRef} onChange={(e) => setPaymentRef(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
                  <div>
                    <label className="text-xs text-slate-500 flex items-center gap-1 mb-1"><Upload size={13} /> Muat Naik Bukti Pembayaran</label>
                    <input type="file" accept="image/*" onChange={handleProofFile} className="text-sm w-full" />
                    {proofUploading && <p className="text-xs text-slate-400 mt-1">Memproses imej...</p>}
                    {proofImage && (
                      <div className="relative mt-2 inline-block">
                        <img
                          src={proofImage}
                          alt="Bukti pembayaran"
                          onClick={() => setProofLightbox(true)}
                          className="rounded-lg border max-h-40 object-contain cursor-zoom-in"
                        />
                        <button
                          type="button"
                          onClick={() => setProofLightbox(true)}
                          className="absolute bottom-1 right-1 bg-slate-900/70 text-white p-1 rounded"
                          aria-label="Zum gambar"
                        >
                          <ZoomIn size={13} />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="bg-slate-50 rounded-lg p-3 text-sm space-y-2">
                  <p className="text-slate-600">Anda akan diarahkan ke gerbang pembayaran Billplz (Kad/FPX) untuk membayar <strong>{fmtRM(totalPrice)}</strong>.</p>
                  <p className="text-xs text-slate-500">Selepas tandatangan di langkah seterusnya, anda akan dibawa terus ke halaman pembayaran selamat Billplz.</p>
                </div>
              )}

              <div className="flex gap-2 pt-1">
                <button onClick={() => setStep(2)} className="flex-1 py-2.5 rounded-lg border border-slate-300 text-slate-600 font-medium flex items-center justify-center gap-1"><ChevronLeft size={16} /> Kembali</button>
                <button disabled={!canGoStep4} onClick={() => setStep(4)} className={`flex-1 py-2.5 rounded-lg font-medium flex items-center justify-center gap-1 ${canGoStep4 ? "bg-brand-600 text-white" : "bg-slate-200 text-slate-400"}`}>Seterusnya <ChevronRight size={16} /></button>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-3">
              <p className="text-xs text-slate-500">Semak kontrak sewa yang dijana automatik di bawah, kemudian tandatangan untuk mengesahkan.</p>
              <div className="border border-slate-200 rounded-lg p-3 max-h-48 overflow-y-auto text-[11px] leading-relaxed text-slate-600 whitespace-pre-wrap bg-slate-50">
                {makeContract(contractData)}
              </div>
              <div>
                <label className="text-sm font-medium text-slate-700 flex items-center gap-1 mb-1"><PenTool size={15} /> Tandatangan Elektronik</label>
                <SignaturePad onChange={setSignature} />
              </div>
              <label className="flex items-start gap-2 text-xs text-slate-600">
                <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5" />
                {isStall
                  ? "Saya telah membaca dan bersetuju dengan semua terma Perjanjian Sewaan Lot Niaga di atas, dan mengesahkan maklumat & dokumen yang diberi adalah benar."
                  : "Saya faham dan bersetuju dengan terma dan syarat perjanjian sewaan tapak parkir di atas."}
              </label>
              <div className="flex gap-2 pt-1">
                <button onClick={() => setStep(3)} className="flex-1 py-2.5 rounded-lg border border-slate-300 text-slate-600 font-medium flex items-center justify-center gap-1"><ChevronLeft size={16} /> Kembali</button>
                <button disabled={!canSubmit || submitting} onClick={handleSubmit} className={`flex-1 py-2.5 rounded-lg font-medium flex items-center justify-center gap-1 ${canSubmit && !submitting ? "bg-green-600 text-white" : "bg-slate-200 text-slate-400"}`}>
                  {submitting ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />} Hantar Tempahan
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {proofLightbox && proofImage && (
        <ImageLightbox src={proofImage} alt="Bukti pembayaran" onClose={() => setProofLightbox(false)} />
      )}
    </div>
  );
}

/* ============================================================
   LookupBooking
   ============================================================ */
function LookupBooking({ onClose }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  const statusLabel = (s) => ({
    menunggu_admin: { text: "Menunggu Pengesahan", color: "text-amber-600 bg-amber-50" },
    disahkan: { text: "Disahkan", color: "text-green-600 bg-green-50" },
    ditolak: { text: "Ditolak", color: "text-red-600 bg-red-50" },
  }[s] || { text: s, color: "text-slate-500 bg-slate-50" });

  const search = async () => {
    setErr(""); setLoading(true);
    try {
      const { bookings } = await api.get(`/api/bookings/lookup?query=${encodeURIComponent(query.trim())}`);
      setResults(bookings);
    } catch (e) { setErr(e.message); }
    setLoading(false);
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-xl max-w-md w-full max-h-[85vh] overflow-y-auto p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-slate-800 flex items-center gap-2"><Search size={18} /> Semak Tempahan Saya</h3>
          <button onClick={onClose} aria-label="Tutup"><X size={20} className="text-slate-400" /></button>
        </div>
        <p className="text-xs text-slate-500 mb-2">Masukkan No. KP (12 digit) atau No. Telefon PENUH yang digunakan semasa tempah.</p>
        <div className="flex gap-2 mb-3">
          <input placeholder="No. KP / No. Telefon" value={query} onChange={(e) => setQuery(e.target.value)} className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-sm" />
          <button onClick={search} className="px-3 py-2 rounded-lg bg-brand-600 text-white"><Search size={16} /></button>
        </div>
        {err && <p className="text-sm text-red-500 mb-2">{err}</p>}
        {loading && <p className="text-sm text-slate-400">Mencari...</p>}
        {results && results.length === 0 && <p className="text-sm text-slate-400">Tiada tempahan dijumpai.</p>}
        <div className="space-y-2">
          {results && results.map((r) => (
            <div key={r.id} className="border border-slate-200 rounded-lg p-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-slate-800">{lotTitle(r.lot_number)} · {r.package_id}</p>
                <span className={`text-xs px-2 py-0.5 rounded ${statusLabel(r.status).color}`}>{statusLabel(r.status).text}</span>
              </div>
              <p className="text-xs text-slate-400 mt-1">{fmtDateMY(r.start_date)} - {fmtDateMY(r.end_date)} · {fmtRM(r.total_price)} · Bayaran: {r.payment_status}</p>
              {r.admin_note && <p className="text-xs text-slate-500 mt-1">Nota admin: {r.admin_note}</p>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   AdminDashboard
   ============================================================ */
function ManualBookingForm({ adminSecret, zones, packages, lots, settings, onDone }) {
  // Tempah Manual: lot parkir DAN Lot Niaga (peniaga walk-in).
  const availableLots = lots.filter((l) => l.status === "available").sort((a, b) => a.lot_number - b.lot_number);
  const [lotNumber, setLotNumber] = useState("");
  const selectedLot = availableLots.find((l) => l.lot_number === Number(lotNumber));
  const isStall = selectedLot?.zone_code === STALL_ZONE;
  const dailyOverrideActive = !!(settings?.daily_override_start && settings?.daily_override_end);
  const zonePkgs = selectedLot ? packages.filter((p) => p.zone_code === selectedLot.zone_code || (dailyOverrideActive && p.id === "harian" && !isStall)) : [];
  const emptyBiz = { businessName: "", businessType: BUSINESS_TYPES[0], products: "", ssmNumber: "", businessHours: BUSINESS_HOURS[2], needsElectricity: false };
  const [biz, setBiz] = useState(emptyBiz);
  const updateBiz = (k, v) => setBiz((x) => ({ ...x, [k]: v }));
  const [docs, setDocs] = useState({});
  const [docBusy, setDocBusy] = useState("");
  const handleDocFile = (key) => async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setDocBusy(key);
    try { const dataUrl = await readDocFile(file); setDocs((d) => ({ ...d, [key]: dataUrl })); }
    catch (err) { setError(err?.message === "PDF melebihi 5MB." ? "Fail PDF melebihi 5MB." : "Gagal memproses dokumen."); }
    setDocBusy("");
  };
  const [pkgId, setPkgId] = useState("");
  const pkg = zonePkgs.find((p) => p.id === pkgId);
  const [qty, setQty] = useState(1);
  const [startDate, setStartDate] = useState(todayStr());
  const [form, setForm] = useState({ renterName: "", ic: "", phone: "", address: "", vehicleType: "Kereta", vehicleBrand: "", vehicleColor: "", plateNumber: "" });
  const [paymentMethod, setPaymentMethod] = useState("tunai");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // Jadual sibuk lot yang dipilih - utk kalendar (sama gaya spt borang pelanggan).
  const [busyRanges, setBusyRanges] = useState([]);
  useEffect(() => {
    if (!lotNumber) { setBusyRanges([]); return; }
    api.get(`/api/bookings/lot-schedule?lot_number=${lotNumber}`)
      .then((d) => setBusyRanges(d.busyRanges || []))
      .catch(() => setBusyRanges([]));
  }, [lotNumber]);

  // Pakej Harian: kalendar gaya check-in/check-out (sama spt borang pelanggan).
  const isDailyPkg = pkg?.mode === "qty" && pkg?.unit === "hari";
  const isOverrideBooking = pkg?.id === "harian" && selectedLot && pkg?.zone_code !== selectedLot.zone_code;
  const [rangeStart, setRangeStart] = useState(null);
  const [rangeEnd, setRangeEnd] = useState(null);
  useEffect(() => {
    if (!isDailyPkg || !rangeStart || !rangeEnd) return;
    const days = Math.round((new Date(rangeEnd) - new Date(rangeStart)) / 86400000) + 1;
    setStartDate(rangeStart);
    setQty(days);
  }, [isDailyPkg, rangeStart, rangeEnd]);

  const overrideDateInvalid = isOverrideBooking && rangeStart && rangeEnd &&
    (!settings?.daily_override_start || !settings?.daily_override_end ||
      rangeStart < settings.daily_override_start || rangeEnd > settings.daily_override_end);

  const updateForm = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const rentPrice = pkg ? calcTotal(pkg, qty) : 0;
  const depositAmount = isStall && pkg ? stallDeposit(pkg, settings) : 0;
  const totalPrice = rentPrice + depositAmount;
  const endDate = pkg ? calcEndDate(pkg, startDate, qty) : startDate;

  const detailsOk = isStall
    ? !!(biz.businessName && biz.businessType && biz.products && biz.businessHours)
    : !!(form.vehicleBrand && form.vehicleColor && form.plateNumber);
  const canSubmit = selectedLot && pkg && form.renterName && form.ic.length === 12 && form.phone.length >= 9 &&
    form.address && detailsOk &&
    (!isDailyPkg || (rangeStart && rangeEnd)) && !overrideDateInvalid;

  const handleSubmit = async () => {
    setError("");
    if (!canSubmit) { setError("Sila lengkapkan semua ruangan."); return; }
    setSubmitting(true);
    try {
      const vendorFields = isStall ? {
        business_name: biz.businessName,
        business_type: biz.businessType,
        products: biz.products,
        ssm_number: biz.ssmNumber,
        business_hours: biz.businessHours,
        needs_electricity: biz.needsElectricity,
        contract_text: generateVendorContractText({
          lot_number: selectedLot.lot_number, start_date: startDate, end_date: endDate, total_price: totalPrice, deposit_amount: depositAmount,
          renter_name: form.renterName, ic_number: form.ic, phone: form.phone, address: form.address, payment_method: paymentMethod,
          business_name: biz.businessName, business_type: biz.businessType, products: biz.products, ssm_number: biz.ssmNumber,
          business_hours: biz.businessHours, needs_electricity: biz.needsElectricity,
        }, pkg, settings),
      } : {};
      const { booking } = await api.post("/api/admin/bookings/create-manual", {
        ...vendorFields,
        lot_number: selectedLot.lot_number,
        package_id: pkg.id,
        renter_name: form.renterName,
        ic_number: form.ic,
        phone: form.phone,
        address: form.address,
        vehicle_type: form.vehicleType,
        vehicle_brand: form.vehicleBrand,
        vehicle_color: form.vehicleColor,
        plate_number: form.plateNumber,
        qty,
        start_date: startDate,
        payment_method: paymentMethod,
      }, adminHeaders(adminSecret));
      // Dokumen peniaga (pilihan untuk walk-in) - dimuat naik sebagai admin.
      if (isStall && booking?.id) {
        for (const d of VENDOR_DOCS) {
          if (docs[d.key]) await api.post("/api/upload", { bookingId: booking.id, type: d.key, dataUrl: docs[d.key] }, adminHeaders(adminSecret));
        }
      }
      setForm({ renterName: "", ic: "", phone: "", address: "", vehicleType: "Kereta", vehicleBrand: "", vehicleColor: "", plateNumber: "" });
      setBiz(emptyBiz); setDocs({});
      setLotNumber(""); setPkgId(""); setQty(1);
      onDone && onDone(`${lotTitle(selectedLot.lot_number)} berjaya didaftarkan untuk ${form.renterName}.`);
    } catch (e) {
      setError(e.message || "Gagal mencipta tempahan.");
    }
    setSubmitting(false);
  };

  return (
    <div className="max-w-md space-y-3">
      <p className="text-xs text-slate-500">Untuk pelanggan walk-in/telefon - tempahan terus disahkan (tiada tempoh "menunggu").</p>
      {error && <div className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-700 text-sm p-2.5 rounded-lg"><AlertCircle size={16} className="mt-0.5 shrink-0" /> {error}</div>}

      <div>
        <label className="text-xs text-slate-500">Lot Kosong</label>
        <select value={lotNumber} onChange={(e) => { setLotNumber(e.target.value); setPkgId(""); setRangeStart(null); setRangeEnd(null); }} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mt-1">
          <option value="">Pilih lot...</option>
          {availableLots.map((l) => (
            <option key={l.lot_number} value={l.lot_number}>{lotTitle(l.lot_number)} ({zones.find((z) => z.code === l.zone_code)?.name})</option>
          ))}
        </select>
      </div>

      {selectedLot && (
        <div>
          <label className="text-xs text-slate-500">Pakej</label>
          <select value={pkgId} onChange={(e) => { setPkgId(e.target.value); setRangeStart(null); setRangeEnd(null); }} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mt-1">
            <option value="">Pilih pakej...</option>
            {zonePkgs.map((p) => <option key={p.id} value={p.id}>{p.label} ({fmtRM(p.price)}{p.mode === "qty" ? `/${p.unit}` : ""})</option>)}
          </select>
        </div>
      )}

      {pkg && pkg.mode === "qty" && !isDailyPkg && (
        <div>
          <label className="text-xs text-slate-500">Bilangan {pkg.unit}</label>
          <input type="number" min={1} value={qty} onChange={(e) => setQty(Math.max(1, parseInt(e.target.value) || 1))} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mt-1" />
        </div>
      )}

      {pkg && isDailyPkg ? (
        <div>
          <label className="text-xs text-slate-500 mb-1.5 block">Tarikh Masuk (Check-in) &amp; Keluar (Check-out)</label>
          <AvailabilityCalendar
            busyRanges={busyRanges} mode="range"
            rangeStart={rangeStart} rangeEnd={rangeEnd}
            onSelectRange={(s, e) => { setRangeStart(s); setRangeEnd(e); }}
          />
          {rangeStart && rangeEnd && (
            <p className="text-[11px] text-slate-500 mt-1.5">{fmtDateMY(rangeStart)} &rarr; {fmtDateMY(rangeEnd)} &middot; <strong>{qty} hari</strong></p>
          )}
          {overrideDateInvalid && (
            <div className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-700 text-xs p-2.5 rounded-lg mt-2">
              <AlertCircle size={15} className="mt-0.5 shrink-0" />
              Pakej Harian untuk lot ini hanya sah pada {settings?.daily_override_start ? fmtDateMY(settings.daily_override_start) : "?"} &ndash; {settings?.daily_override_end ? fmtDateMY(settings.daily_override_end) : "?"}.
            </div>
          )}
        </div>
      ) : (
        <div>
          <label className="text-xs text-slate-500">Tarikh Mula</label>
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mt-1" />
        </div>
      )}

      {pkg && (
        <div className="bg-slate-50 rounded-lg p-2.5 text-xs space-y-1">
          {isStall && (
            <>
              <div className="flex justify-between"><span className="text-slate-500">Sewa</span><span>{fmtRM(rentPrice)}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Deposit cagaran (dikembalikan)</span><span>{fmtRM(depositAmount)}</span></div>
            </>
          )}
          <div className="flex justify-between">
            <span className="text-slate-500">Jumlah ({fmtDateMY(startDate)} - {fmtDateMY(endDate)})</span>
            <span className="font-semibold">{fmtRM(totalPrice)}</span>
          </div>
        </div>
      )}

      <input placeholder="Nama Penuh" value={form.renterName} onChange={(e) => updateForm("renterName", e.target.value.toUpperCase())} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
      <input placeholder="No. Kad Pengenalan (12 digit)" value={form.ic} inputMode="numeric" maxLength={12}
        onChange={(e) => updateForm("ic", e.target.value.replace(/[^0-9]/g, "").slice(0, 12))} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
      <input placeholder="No. Telefon" value={form.phone} inputMode="numeric"
        onChange={(e) => updateForm("phone", e.target.value.replace(/[^0-9]/g, ""))} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
      <textarea placeholder="Alamat" value={form.address} onChange={(e) => updateForm("address", e.target.value.toUpperCase())} rows={2} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
      {isStall && (
        <div className="space-y-3 rounded-lg border border-orange-200 bg-orange-50/50 p-3">
          <p className="text-xs font-semibold text-orange-800">Maklumat Perniagaan (Lot Niaga)</p>
          <input placeholder="Nama Perniagaan / Gerai" value={biz.businessName} onChange={(e) => updateBiz("businessName", e.target.value.toUpperCase())} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <input placeholder="No. SSM (jika ada)" value={biz.ssmNumber} onChange={(e) => updateBiz("ssmNumber", e.target.value.toUpperCase())} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
            <select aria-label="Jenis perniagaan" value={biz.businessType} onChange={(e) => updateBiz("businessType", e.target.value)} className="border border-slate-300 rounded-lg px-3 py-2 text-sm">
              {BUSINESS_TYPES.map((t) => <option key={t}>{t}</option>)}
            </select>
          </div>
          <input placeholder="Produk / barang dijual" value={biz.products} onChange={(e) => updateBiz("products", e.target.value.toUpperCase())} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <select aria-label="Waktu berniaga" value={biz.businessHours} onChange={(e) => updateBiz("businessHours", e.target.value)} className="border border-slate-300 rounded-lg px-3 py-2 text-sm">
              {BUSINESS_HOURS.map((h) => <option key={h}>{h}</option>)}
            </select>
            <input placeholder="No. Plat (jika ada)" value={form.plateNumber} onChange={(e) => updateForm("plateNumber", e.target.value.toUpperCase())} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input type="checkbox" checked={biz.needsElectricity} onChange={(e) => updateBiz("needsElectricity", e.target.checked)} /> Perlu bekalan elektrik
          </label>
          <div className="space-y-1.5">
            <p className="text-[11px] text-slate-500">Dokumen (pilihan untuk walk-in - gambar atau PDF):</p>
            {VENDOR_DOCS.map((d) => (
              <div key={d.key} className="flex items-center justify-between gap-2 text-[11px] bg-white rounded border border-orange-100 px-2 py-1.5">
                <span className="text-slate-700">{d.label}</span>
                <label className={`shrink-0 flex items-center gap-1 cursor-pointer ${docs[d.key] ? "text-green-600" : "text-slate-500"}`}>
                  {docBusy === d.key ? <Loader2 size={12} className="animate-spin" /> : docs[d.key] ? <CheckCircle2 size={12} /> : <Upload size={12} />}
                  {docs[d.key] ? "dimuat naik" : "muat naik"}
                  <input type="file" accept="image/*,application/pdf" className="hidden" onChange={handleDocFile(d.key)} />
                </label>
              </div>
            ))}
          </div>
        </div>
      )}

      {!isStall && (<>
      <div className="grid grid-cols-2 gap-3">
        <select value={form.vehicleType} onChange={(e) => updateForm("vehicleType", e.target.value)} className="border border-slate-300 rounded-lg px-3 py-2 text-sm"><option>Kereta</option><option>Motosikal</option></select>
        <input placeholder="No. Plat" value={form.plateNumber} onChange={(e) => updateForm("plateNumber", e.target.value.toUpperCase())} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <input placeholder="Jenama & Model Kenderaan (taip atau pilih)" list="vehicle-brands-2" value={form.vehicleBrand} onChange={(e) => updateForm("vehicleBrand", e.target.value.toUpperCase())} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
              <datalist id="vehicle-brands-2">
<option value="Proton Saga" /><option value="Proton Persona" /><option value="Proton Iriz" />
        <option value="Proton Exora" /><option value="Proton X50" /><option value="Proton X70" />
        <option value="Proton X90" /><option value="Proton Wira" /><option value="Proton Satria" />
        <option value="Perodua Axia" /><option value="Perodua Bezza" /><option value="Perodua Myvi" />
        <option value="Perodua Alza" /><option value="Perodua Aruz" /><option value="Perodua Ativa" />
        <option value="Perodua Kancil" /><option value="Perodua Viva" />
        <option value="Toyota Vios" /><option value="Toyota Yaris" /><option value="Toyota Corolla Altis" />
        <option value="Toyota Camry" /><option value="Toyota Hilux" /><option value="Toyota Fortuner" />
        <option value="Toyota Innova" /><option value="Toyota Avanza" /><option value="Toyota Rush" />
        <option value="Honda City" /><option value="Honda Civic" /><option value="Honda Accord" />
        <option value="Honda CR-V" /><option value="Honda HR-V" /><option value="Honda Jazz" /><option value="Honda BR-V" />
        <option value="Nissan Almera" /><option value="Nissan X-Trail" /><option value="Nissan Navara" />
        <option value="Mazda2" /><option value="Mazda3" /><option value="Mazda CX-5" /><option value="Mazda CX-3" />
        <option value="Mitsubishi Triton" /><option value="Mitsubishi ASX" /><option value="Mitsubishi Xpander" />
        <option value="Hyundai Elantra" /><option value="Hyundai Tucson" /><option value="Kia Picanto" /><option value="Kia Sportage" />
        <option value="BMW 3 Series" /><option value="BMW 5 Series" /><option value="BMW X1" /><option value="BMW X5" />
        <option value="Mercedes-Benz C-Class" /><option value="Mercedes-Benz E-Class" /><option value="Mercedes-Benz GLC" />
        <option value="Volkswagen Polo" /><option value="Volkswagen Passat" /><option value="Ford Ranger" />
        <option value="Isuzu D-Max" />
        <option value="Honda EX5" /><option value="Honda Wave" /><option value="Honda RS150" /><option value="Honda PCX" />
        <option value="Yamaha Y15ZR" /><option value="Yamaha LC135" /><option value="Yamaha NVX" /><option value="Yamaha Ego" />
        <option value="Modenas Kriss" /><option value="Modenas Karisma" />
              </datalist>
        <input placeholder="Warna Kenderaan" value={form.vehicleColor} onChange={(e) => updateForm("vehicleColor", e.target.value.toUpperCase())} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
      </div>
      </>)}

      <div>
        <label className="text-xs text-slate-500">Kaedah Bayaran</label>
        <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mt-1">
          <option value="tunai">Tunai</option>
          <option value="transfer">Pindahan Bank</option>
        </select>
      </div>

      <button onClick={handleSubmit} disabled={!canSubmit || submitting} className={`w-full py-2.5 rounded-lg font-medium flex items-center justify-center gap-2 ${canSubmit && !submitting ? "bg-green-600 text-white" : "bg-slate-200 text-slate-400"}`}>
        {submitting ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />} Daftar & Sahkan Tempahan
      </button>
    </div>
  );
}

function BulkBookingForm({ adminSecret, lots, onDone }) {
  const parkingLotNumbers = lots.filter((l) => l.zone_code !== STALL_ZONE).map((l) => l.lot_number).sort((a, b) => a - b);
  const stallLotNumbers = lots.filter((l) => l.zone_code === STALL_ZONE).map((l) => l.lot_number).sort((a, b) => a - b);
  const allLotNumbers = [...parkingLotNumbers, ...stallLotNumbers];
  const [selectedLots, setSelectedLots] = useState(new Set(parkingLotNumbers)); // default: semua lot PARKIR (lot niaga pilih sendiri)
  const [eventName, setEventName] = useState("");
  const [startDate, setStartDate] = useState(todayStr());
  const [endDate, setEndDate] = useState(todayStr());
  const [form, setForm] = useState({ renterName: "", ic: "", phone: "", address: "" });
  const [totalPrice, setTotalPrice] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("tunai");
  const [submitting, setSubmitting] = useState(false);

  // Senarai kumpulan pukal AKTIF (utk batalkan seluruh kumpulan sekali gus).
  const [batches, setBatches] = useState([]);
  const [loadingBatches, setLoadingBatches] = useState(true);
  const [cancellingBatch, setCancellingBatch] = useState(null);

  const loadBatches = useCallback(async () => {
    setLoadingBatches(true);
    try { const d = await api.get("/api/admin/bookings/bulk-batches", adminHeaders(adminSecret)); setBatches(d.batches || []); }
    catch {}
    setLoadingBatches(false);
  }, [adminSecret]);

  useEffect(() => { loadBatches(); }, [loadBatches]);

  const [batchError, setBatchError] = useState("");
  const cancelBatch = async (batchId, renterName) => {
    if (!window.confirm(`Batalkan SELURUH tempahan pukal untuk "${renterName}"? Semua lot dalam kumpulan ini akan dibebaskan semula.`)) return;
    setBatchError("");
    setCancellingBatch(batchId);
    try {
      await api.post("/api/admin/bookings/cancel-batch", { batch_id: batchId }, adminHeaders(adminSecret));
      loadBatches();
      onDone && onDone(`Tempahan pukal "${renterName}" dibatalkan.`);
    } catch (e) {
      setBatchError(e.message || "Gagal membatalkan tempahan pukal.");
    }
    setCancellingBatch(null);
  };

  const [error, setError] = useState("");

  const updateForm = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const toggleLot = (n) => setSelectedLots((prev) => {
    const next = new Set(prev);
    next.has(n) ? next.delete(n) : next.add(n);
    return next;
  });
  const selectAll = () => setSelectedLots(new Set(allLotNumbers));
  const stallsSelected = stallLotNumbers.some((x) => selectedLots.has(x));
  const selectNone = () => setSelectedLots(new Set());

  const n = selectedLots.size;
  const perLot = n > 0 && totalPrice ? (Number(totalPrice) / n).toFixed(2) : "0.00";

  const canSubmit = n > 0 && startDate && endDate && endDate >= startDate &&
    form.renterName && form.ic.length === 12 && form.phone.length >= 9 && form.address &&
    totalPrice && Number(totalPrice) > 0;

  const handleSubmit = async () => {
    setError("");
    if (!canSubmit) { setError("Sila lengkapkan semua ruangan dengan betul."); return; }
    setSubmitting(true);
    try {
      const { bookings } = await api.post("/api/admin/bookings/create-bulk", {
        lot_numbers: Array.from(selectedLots),
        renter_name: form.renterName,
        ic_number: form.ic,
        phone: form.phone,
        address: form.address,
        start_date: startDate,
        end_date: endDate,
        total_price: Number(totalPrice),
        payment_method: paymentMethod,
        business_name: eventName,
      }, adminHeaders(adminSecret));
      setForm({ renterName: "", ic: "", phone: "", address: "" });
      setEventName("");
      setTotalPrice("");
      loadBatches();
      onDone && onDone(`${bookings.length} lot berjaya ditempah secara pukal untuk ${form.renterName}.`);
    } catch (e) {
      setError(e.message || "Gagal mencipta tempahan pukal.");
    }
    setSubmitting(false);
  };

  return (
    <div className="max-w-lg space-y-3">
      <p className="text-xs text-slate-500">Untuk tempahan PUKAL (lumpsum) merangkumi banyak lot serentak - cth. acara/kumpulan yang sewa keseluruhan tapak. Jumlah bayaran akan dibahagi sama rata antara lot yang dipilih.</p>
      {error && <div className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-700 text-sm p-2.5 rounded-lg"><AlertCircle size={16} className="mt-0.5 shrink-0" /> {error}</div>}

      <div>
        <div className="flex items-center justify-between mb-1.5">
          <label className="text-xs text-slate-500">Pilih Lot ({n} dipilih daripada {allLotNumbers.length})</label>
          <div className="flex gap-2">
            <button type="button" onClick={selectAll} className="text-xs text-brand-600 underline">Pilih Semua</button>
            <button type="button" onClick={selectNone} className="text-xs text-slate-400 underline">Nyahpilih Semua</button>
          </div>
        </div>
        <div className="border border-slate-200 rounded-lg p-2 max-h-40 overflow-y-auto grid grid-cols-6 sm:grid-cols-8 gap-1.5">
          {parkingLotNumbers.map((num) => (
            <button
              type="button"
              key={num}
              onClick={() => toggleLot(num)}
              className={`text-xs py-1.5 rounded font-medium border ${selectedLots.has(num) ? "bg-brand-600 text-white border-brand-600" : "bg-white text-slate-500 border-slate-200"}`}
            >
              {num}
            </button>
          ))}
        </div>
        {stallLotNumbers.length > 0 && (
          <div className="mt-2">
            <p className="text-[11px] text-orange-700 font-semibold mb-1 flex items-center gap-1"><Store size={12} /> Lot Niaga</p>
            <div className="grid grid-cols-5 gap-1.5">
              {stallLotNumbers.map((num) => (
                <button
                  type="button"
                  key={num}
                  onClick={() => toggleLot(num)}
                  className={`text-xs py-1.5 rounded font-medium border ${selectedLots.has(num) ? "bg-orange-500 text-white border-orange-500" : "bg-white text-orange-600 border-orange-200"}`}
                >
                  {lotLabel(num)}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-xs text-slate-500">Tarikh Mula</label>
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mt-1" />
        </div>
        <div>
          <label className="text-xs text-slate-500">Tarikh Akhir</label>
          <input type="date" value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mt-1" />
        </div>
      </div>

      <div>
        <label className="text-xs text-slate-500">Jumlah Bayaran PUKAL Keseluruhan (RM)</label>
        <input type="number" min="0" step="0.01" value={totalPrice} onChange={(e) => setTotalPrice(e.target.value)} placeholder="cth. 300" className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mt-1" />
        {n > 0 && totalPrice && (
          <p className="text-[11px] text-slate-400 mt-1">= {fmtRM(perLot)} setiap lot ({n} lot)</p>
        )}
      </div>

      {stallsSelected && (
        <div>
          <input placeholder="Nama acara / perniagaan untuk dipapar pada gerai (pilihan)" value={eventName} onChange={(e) => setEventName(e.target.value.toUpperCase())} className="w-full border border-orange-300 rounded-lg px-3 py-2 text-sm" />
          <p className="text-[11px] text-slate-400 mt-1">Jika kosong, nama penyewa dipapar pada gerai yang dipilih.</p>
        </div>
      )}

      <input placeholder="Nama Penuh / Nama Kumpulan" value={form.renterName} onChange={(e) => updateForm("renterName", e.target.value.toUpperCase())} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
      <input placeholder="No. Kad Pengenalan (12 digit)" value={form.ic} inputMode="numeric" maxLength={12}
        onChange={(e) => updateForm("ic", e.target.value.replace(/[^0-9]/g, "").slice(0, 12))} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
      <input placeholder="No. Telefon" value={form.phone} inputMode="numeric"
        onChange={(e) => updateForm("phone", e.target.value.replace(/[^0-9]/g, ""))} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
      <textarea placeholder="Alamat" value={form.address} onChange={(e) => updateForm("address", e.target.value.toUpperCase())} rows={2} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />

      <div>
        <label className="text-xs text-slate-500">Kaedah Bayaran</label>
        <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mt-1">
          <option value="tunai">Tunai</option>
          <option value="transfer">Pindahan Bank</option>
        </select>
      </div>

      <button onClick={handleSubmit} disabled={!canSubmit || submitting} className={`w-full py-2.5 rounded-lg font-medium flex items-center justify-center gap-2 ${canSubmit && !submitting ? "bg-green-600 text-white" : "bg-slate-200 text-slate-400"}`}>
        {submitting ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />} Daftar Tempahan Pukal ({n} Lot)
      </button>

      <div className="pt-4 border-t border-slate-200">
        <p className="text-sm font-semibold text-slate-700 mb-2">Tempahan Pukal Aktif</p>
        {batchError && <p className="text-xs text-red-600 mb-2">{batchError}</p>}
        {loadingBatches ? (
          <p className="text-xs text-slate-400">Memuatkan...</p>
        ) : batches.length === 0 ? (
          <p className="text-xs text-slate-400">Tiada tempahan pukal aktif setakat ini.</p>
        ) : (
          <div className="space-y-2">
            {batches.map((b) => (
              <div key={b.batch_id} className="border border-slate-200 rounded-lg p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-slate-800">{b.renter_name}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{fmtDateMY(b.start_date)} &ndash; {fmtDateMY(b.end_date)}</p>
                    <p className="text-xs text-slate-500">{b.lot_numbers.length} lot: {b.lot_numbers.map(lotLabel).join(", ")}</p>
                    <p className="text-xs text-slate-500">Jumlah: {fmtRM(b.total_price)}</p>
                  </div>
                  <button
                    onClick={() => cancelBatch(b.batch_id, b.renter_name)}
                    disabled={cancellingBatch === b.batch_id}
                    className="shrink-0 text-xs px-3 py-1.5 rounded-lg border border-red-300 text-red-600 font-medium flex items-center gap-1"
                  >
                    {cancellingBatch === b.batch_id ? <Loader2 size={13} className="animate-spin" /> : <XCircle size={13} />} Batal
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function AdminDashboard({ adminSecret, zones, packages, settings, onClose, onLogout, onChanged, initialBookingId }) {
  const [tab, setTab] = useState("pending");
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [settingsData, setSettingsData] = useState(null);
  const [savingCfg, setSavingCfg] = useState(false);
  const [overviewLots, setOverviewLots] = useState([]);
  const [toast, setToast] = useState(null); // { type: 'success'|'error', message }
  const [searchQuery, setSearchQuery] = useState("");
  const [lightbox, setLightbox] = useState(null); // { src, alt } | null

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const h = adminHeaders(adminSecret);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    try { const { bookings } = await api.get("/api/admin/bookings", h); setBookings(bookings); } catch {}
    setLoading(false);
  }, [adminSecret]);

  const loadOverview = useCallback(async () => {
    try { const { lots } = await api.get("/api/lots"); setOverviewLots(lots); } catch {}
  }, []);

  const loadSettings = useCallback(async () => {
    try { const data = await api.get("/api/admin/settings", h); setSettingsData(data); } catch {}
  }, [adminSecret]);

  useEffect(() => { loadBookings(); loadOverview(); }, [loadBookings, loadOverview]);
  useEffect(() => { if (tab === "settings" && !settingsData) loadSettings(); }, [tab, settingsData, loadSettings]);

  const openBooking = async (id) => {
    try { const { booking } = await api.get(`/api/admin/bookings/${id}`, h); setSelected(booking); } catch {}
  };

  // Dibuka dari peta (mod admin): terus tunjuk butiran penuh tempahan itu.
  useEffect(() => {
    if (initialBookingId) { setTab("all"); openBooking(initialBookingId); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialBookingId]);

  const decide = async (decision) => {
    if (!selected) return;
    try {
      const { booking } = await api.patch(`/api/admin/bookings/${selected.id}`, { decision }, h);
      setSelected({ ...selected, ...booking });
      loadBookings(); loadOverview(); onChanged && onChanged();
      setToast({ type: "success", message: decision === "disahkan" ? "Tempahan disahkan." : "Tempahan ditolak." });
    } catch (e) { setToast({ type: "error", message: e.message }); }
  };

  const saveSettings = async () => {
    setSavingCfg(true);
    try {
      await api.patch("/api/admin/settings", { settings: settingsData.settings, packages: settingsData.packages }, h);
      setToast({ type: "success", message: "Tetapan berjaya disimpan." });
      onChanged && onChanged();
    } catch (e) { setToast({ type: "error", message: e.message }); }
    setSavingCfg(false);
  };

  const pending = bookings.filter((b) => b.status === "menunggu_admin");
  const statusChip = (s) => ({ menunggu_admin: "text-amber-600 bg-amber-50", disahkan: "text-green-600 bg-green-50", ditolak: "text-red-600 bg-red-50" }[s] || "text-slate-500 bg-slate-50");

  return (
    <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-2 sm:p-4 z-50">
      <div className="bg-white rounded-xl w-full max-w-3xl max-h-[95vh] overflow-hidden flex flex-col">
        {toast && (
          <div className={`px-4 py-2.5 text-sm font-medium flex items-center justify-between ${toast.type === "success" ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>
            <span className="flex items-center gap-2">
              {toast.type === "success" ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />} {toast.message}
            </span>
            <button onClick={() => setToast(null)} aria-label="Tutup notifikasi"><X size={14} /></button>
          </div>
        )}
        <div className="flex items-center justify-between p-4 border-b">
          <h3 className="font-bold text-slate-800 flex items-center gap-2"><ShieldCheck size={18} className="text-brand-600" /> Dashboard Admin</h3>
          <div className="flex items-center gap-3">
            <button onClick={onLogout} className="text-xs text-slate-400 underline hover:text-slate-600">Log Keluar</button>
            <button onClick={onClose} aria-label="Tutup"><X size={20} className="text-slate-400" /></button>
          </div>
        </div>
        <div className="flex border-b overflow-x-auto shrink-0">
          {[{ key: "pending", label: `Menunggu (${pending.length})`, icon: Bell }, { key: "overview", label: "Ringkasan Zon", icon: MapPin }, { key: "manual", label: "Tempah Manual", icon: Plus }, { key: "bulk", label: "Tempahan Pukal", icon: Layers }, { key: "all", label: "Semua Tempahan", icon: Eye }, { key: "settings", label: "Tetapan", icon: Settings }].map((t) => (
            <button key={t.key} onClick={() => { setTab(t.key); setSelected(null); }} className={`flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium whitespace-nowrap border-b-2 ${tab === t.key ? "border-brand-600 text-brand-600" : "border-transparent text-slate-500"}`}>
              <t.icon size={14} /> {t.label}
            </button>
          ))}
        </div>

        <div className="p-4 overflow-y-auto flex-1">
          {tab === "overview" && (
            <div className="grid sm:grid-cols-3 gap-3">
              {zones.map((z) => {
                const zl = overviewLots.filter((l) => l.zone_code === z.code);
                const avail = zl.filter((l) => l.status === "available").length;
                const occ = zl.filter((l) => l.status === "occupied").length;
                const pend = zl.filter((l) => l.status === "pending").length;
                const c = COLOR_MAP[ZONE_META[z.code]?.color || "blue"];
                return (
                  <div key={z.code} className={`rounded-lg border ${c.border} ${c.bg} p-3`}>
                    <p className={`text-xs font-bold ${c.text}`}>{z.name} · {z.tagline}</p>
                    <p className="text-2xl font-bold text-slate-800 mt-1">{avail}<span className="text-sm text-slate-400 font-normal"> kosong</span></p>
                    <p className="text-xs text-slate-500">{occ} disewa · {pend} menunggu · {zl.length} jumlah</p>
                  </div>
                );
              })}
            </div>
          )}

          {tab === "manual" && (
            <ManualBookingForm
              adminSecret={adminSecret}
              zones={zones}
              packages={packages}
              lots={overviewLots}
              settings={settings}
              onDone={(msg) => { setToast({ type: "success", message: msg }); loadOverview(); loadBookings(); onChanged && onChanged(); }}
            />
          )}

          {tab === "bulk" && (
            <BulkBookingForm
              adminSecret={adminSecret}
              lots={overviewLots}
              onDone={(msg) => { setToast({ type: "success", message: msg }); loadOverview(); loadBookings(); onChanged && onChanged(); }}
            />
          )}

          {(tab === "pending" || tab === "all") && !selected && (
            <div className="space-y-2">
              {tab === "all" && (
                <div className="relative mb-1">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    placeholder="Cari ikut no. lot, nama, atau telefon..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg pl-9 pr-3 py-2 text-sm"
                  />
                </div>
              )}
              {loading && <p className="text-sm text-slate-400">Memuatkan...</p>}
              {(() => {
                const list = tab === "pending" ? pending : bookings;
                const q = searchQuery.trim().toLowerCase();
                const filtered = tab === "all" && q
                  ? list.filter((b) =>
                      String(b.lot_number).includes(q) ||
                      lotLabel(b.lot_number).toLowerCase().includes(q) ||
                      (b.business_name || "").toLowerCase().includes(q) ||
                      (b.renter_name || "").toLowerCase().includes(q) ||
                      (b.phone || "").includes(q)
                    )
                  : list;
                if (filtered.length === 0 && !loading) return <p className="text-sm text-slate-400">Tiada rekod.</p>;
                return filtered.map((b) => (
                  <button key={b.id} onClick={() => openBooking(b.id)} className="w-full text-left border border-slate-200 rounded-lg p-3 flex items-center justify-between hover:bg-slate-50">
                    <div><p className="text-sm font-medium text-slate-800">{lotTitle(b.lot_number)} · {b.renter_name}{b.business_name ? ` (${b.business_name})` : ""}</p><p className="text-xs text-slate-400">{b.package_id || "Tempahan Pukal"} · {b.phone}</p></div>
                    <span className={`text-xs px-2 py-0.5 rounded ${statusChip(b.status)}`}>{b.status}</span>
                  </button>
                ));
              })()}
            </div>
          )}

          {selected && (
            <div>
              <button onClick={() => setSelected(null)} className="text-xs text-brand-600 mb-3 flex items-center gap-1"><ChevronLeft size={14} /> Kembali</button>
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-1.5 text-sm">
                  <p className="font-semibold text-slate-800 mb-1">Maklumat Penyewa</p>
                  <p><span className="text-slate-500">Nama:</span> {selected.renter_name}</p>
                  <p><span className="text-slate-500">IC:</span> {selected.ic_number}</p>
                  <p><span className="text-slate-500">Telefon:</span> {selected.phone}</p>
                  <p><span className="text-slate-500">Alamat:</span> {selected.address}</p>
                  {isStallLot(selected.lot_number) ? (
                    <>
                      <p className="font-semibold text-slate-800 mt-3 mb-1">Maklumat Perniagaan</p>
                      <p><span className="text-slate-500">Nama:</span> {selected.business_name || "-"}</p>
                      <p><span className="text-slate-500">Jenis:</span> {selected.business_type || "-"}</p>
                      <p><span className="text-slate-500">Produk:</span> {selected.products || "-"}</p>
                      <p><span className="text-slate-500">No. SSM:</span> {selected.ssm_number || "-"}</p>
                      <p><span className="text-slate-500">Waktu niaga:</span> {selected.business_hours || "-"}</p>
                      <p><span className="text-slate-500">Elektrik:</span> {selected.needs_electricity ? "Diminta" : "Tidak perlu"}</p>
                      <p><span className="text-slate-500">No. plat:</span> {selected.plate_number || "-"}</p>
                    </>
                  ) : (
                    <p><span className="text-slate-500">Kenderaan:</span> {selected.vehicle_type} · {selected.vehicle_brand} · {selected.vehicle_color} · {selected.plate_number}</p>
                  )}
                  <p className="font-semibold text-slate-800 mt-3 mb-1">Tempahan</p>
                  <p><span className="text-slate-500">Lot:</span> {lotTitle(selected.lot_number)}</p>
                  <p><span className="text-slate-500">Pakej:</span> {selected.packages?.label || selected.package_id || "Tempahan Pukal (Lumpsum)"}</p>
                  <p><span className="text-slate-500">Tempoh:</span> {fmtDateMY(selected.start_date)} - {fmtDateMY(selected.end_date)}</p>
                  <p><span className="text-slate-500">Jumlah:</span> {fmtRM(selected.total_price)}{Number(selected.deposit_amount) > 0 ? ` (termasuk deposit ${fmtRM(selected.deposit_amount)})` : ""}</p>
                  <p><span className="text-slate-500">Bayaran:</span> {selected.payment_method === "online" ? "Online" : "Pindahan Bank"} · Status: {selected.payment_status}</p>
                </div>
                <div className="space-y-3">
                  <div>
                    <p className="text-xs font-semibold text-slate-500 mb-1">Bukti Pembayaran</p>
                    {selected.proofUrl ? (
                      <div className="relative inline-block">
                        <img src={selected.proofUrl} alt="Bukti" onClick={() => setLightbox({ src: selected.proofUrl, alt: "Bukti Pembayaran" })} className="rounded-lg border max-h-40 object-contain cursor-zoom-in" />
                        <button onClick={() => setLightbox({ src: selected.proofUrl, alt: "Bukti Pembayaran" })} className="absolute bottom-1 right-1 bg-slate-900/70 text-white p-1 rounded" aria-label="Zum gambar">
                          <ZoomIn size={13} />
                        </button>
                      </div>
                    ) : <p className="text-xs text-slate-400">Tiada</p>}
                  </div>
                  <div>
                    {isStallLot(selected.lot_number) && (
                      <div className="mb-3">
                        <p className="text-xs font-semibold text-slate-500 mb-1">Dokumen Peniaga</p>
                        {(selected.documentLinks || []).length === 0 ? (
                          <p className="text-xs text-red-500">Tiada dokumen dimuat naik</p>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            {selected.documentLinks.map((d) => d.isPdf ? (
                              <a key={d.key} href={d.url || "#"} target="_blank" rel="noreferrer"
                                className="text-xs px-2 py-1 rounded border border-orange-300 bg-orange-50 text-orange-700 flex items-center gap-1">
                                <FileText size={12} /> {d.label} (PDF)
                              </a>
                            ) : (
                              <button key={d.key} type="button" disabled={!d.url} onClick={() => setLightbox({ src: d.url, alt: d.label })}
                                className="text-xs px-2 py-1 rounded border border-orange-300 bg-orange-50 text-orange-700 flex items-center gap-1">
                                <FileText size={12} /> {d.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                    <p className="text-xs font-semibold text-slate-500 mb-1">Tandatangan</p>
                    {selected.signatureUrl ? (
                      <div className="relative inline-block">
                        <img src={selected.signatureUrl} alt="Tandatangan" onClick={() => setLightbox({ src: selected.signatureUrl, alt: "Tandatangan" })} className="rounded-lg border bg-white max-h-24 object-contain cursor-zoom-in" />
                        <button onClick={() => setLightbox({ src: selected.signatureUrl, alt: "Tandatangan" })} className="absolute bottom-1 right-1 bg-slate-900/70 text-white p-1 rounded" aria-label="Zum gambar">
                          <ZoomIn size={13} />
                        </button>
                      </div>
                    ) : <p className="text-xs text-slate-400">Tiada</p>}
                  </div>
                </div>
              </div>
              <details className="mt-3">
                <summary className="text-xs font-semibold text-slate-500 cursor-pointer">Lihat Kontrak Penuh</summary>
                <div className="text-[11px] whitespace-pre-wrap text-slate-600 bg-slate-50 rounded-lg p-3 mt-2 max-h-56 overflow-y-auto">{selected.contract_text}</div>
              </details>
              {selected.status === "menunggu_admin" ? (
                <div className="flex gap-2 mt-4">
                  <button onClick={() => decide("ditolak")} className="flex-1 py-2.5 rounded-lg border border-red-300 text-red-600 font-medium flex items-center justify-center gap-1"><XCircle size={16} /> Tolak</button>
                  <button onClick={() => decide("disahkan")} className="flex-1 py-2.5 rounded-lg bg-green-600 text-white font-medium flex items-center justify-center gap-1"><CheckCircle2 size={16} /> Sahkan Tempahan</button>
                </div>
              ) : selected.status === "disahkan" ? (
                <div className="mt-4 space-y-2">
                  <span className={`text-xs px-2 py-1 rounded inline-block ${statusChip(selected.status)}`}>{selected.status}</span>
                  <button
                    onClick={() => { if (window.confirm(`Batalkan tempahan ${lotTitle(selected.lot_number)}? Lot akan dibebaskan semula untuk ditempah orang lain.`)) decide("ditolak"); }}
                    className="w-full py-2.5 rounded-lg border border-red-300 text-red-600 font-medium flex items-center justify-center gap-1"
                  >
                    <XCircle size={16} /> Batalkan Tempahan
                  </button>
                </div>
              ) : (
                <div className="mt-4"><span className={`text-xs px-2 py-1 rounded ${statusChip(selected.status)}`}>{selected.status}</span></div>
              )}
            </div>
          )}

          {tab === "settings" && (
            !settingsData ? <p className="text-sm text-slate-400">Memuatkan tetapan...</p> :
            <div className="space-y-3 max-w-md">
              <div><label className="text-xs text-slate-500">No. WhatsApp Admin (format 60123456789)</label>
                <input value={settingsData.settings.admin_whatsapp || ""} onChange={(e) => setSettingsData({ ...settingsData, settings: { ...settingsData.settings, admin_whatsapp: e.target.value } })} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mt-1" /></div>
              <div><label className="text-xs text-slate-500">Emel Admin</label>
                <input value={settingsData.settings.admin_email || ""} onChange={(e) => setSettingsData({ ...settingsData, settings: { ...settingsData.settings, admin_email: e.target.value } })} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mt-1" /></div>
              <div><label className="text-xs text-slate-500">Akaun Bank</label>
                <input value={settingsData.settings.bank_account} onChange={(e) => setSettingsData({ ...settingsData, settings: { ...settingsData.settings, bank_account: e.target.value } })} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mt-1" /></div>

              <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
                <p className="text-xs font-semibold text-amber-800 mb-1">Tempoh Pengecualian Pakej Harian (sementara)</p>
                <p className="text-[11px] text-amber-700 mb-2">Dalam tempoh ni, Pakej Harian boleh ditempah untuk SEMUA zon (bukan Zon C sahaja) - cth. hari pendaftaran pelajar. Kosongkan kedua-dua tarikh untuk matikan.</p>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] text-amber-700">Dari</label>
                    <input type="date" value={settingsData.settings.daily_override_start || ""} onChange={(e) => setSettingsData({ ...settingsData, settings: { ...settingsData.settings, daily_override_start: e.target.value || null } })} className="w-full border border-amber-300 rounded-lg px-3 py-2 text-sm mt-1" />
                  </div>
                  <div>
                    <label className="text-[11px] text-amber-700">Hingga</label>
                    <input type="date" value={settingsData.settings.daily_override_end || ""} onChange={(e) => setSettingsData({ ...settingsData, settings: { ...settingsData.settings, daily_override_end: e.target.value || null } })} className="w-full border border-amber-300 rounded-lg px-3 py-2 text-sm mt-1" />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {settingsData.packages.map((p, i) => (
                  <div key={p.id}>
                    <label className="text-xs text-slate-500">{p.label} (RM)</label>
                    <input type="number" value={p.price} onChange={(e) => { const packages = [...settingsData.packages]; packages[i] = { ...p, price: +e.target.value }; setSettingsData({ ...settingsData, packages }); }} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mt-1" />
                  </div>
                ))}
                <div><label className="text-xs text-slate-500">Deposit Lot Niaga - Bulanan (RM)</label>
                  <input type="number" value={settingsData.settings.stall_deposit_monthly ?? 50} onChange={(e) => setSettingsData({ ...settingsData, settings: { ...settingsData.settings, stall_deposit_monthly: +e.target.value } })} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mt-1" /></div>
                <div><label className="text-xs text-slate-500">Deposit Lot Niaga - Harian/Mingguan (RM)</label>
                  <input type="number" value={settingsData.settings.stall_deposit_short ?? 10} onChange={(e) => setSettingsData({ ...settingsData, settings: { ...settingsData.settings, stall_deposit_short: +e.target.value } })} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mt-1" /></div>
                <div><label className="text-xs text-slate-500">Penalti Lewat (RM/bulan)</label>
                  <input type="number" value={settingsData.settings.late_fee_per_month} onChange={(e) => setSettingsData({ ...settingsData, settings: { ...settingsData.settings, late_fee_per_month: +e.target.value } })} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mt-1" /></div>
              </div>
              <button onClick={saveSettings} disabled={savingCfg} className="w-full py-2.5 rounded-lg bg-brand-600 text-white font-medium flex items-center justify-center gap-2">
                {savingCfg ? <Loader2 size={16} className="animate-spin" /> : null} Simpan Tetapan
              </button>
            </div>
          )}
        </div>
      </div>

      {lightbox && <ImageLightbox src={lightbox.src} alt={lightbox.alt} onClose={() => setLightbox(null)} />}
    </div>
  );
}

/* ============================================================
   AdminLotPanel — mod admin: klik lot pada peta untuk lihat butiran
   penyewa semasa & akan datang bagi lot tersebut.
   ============================================================ */
function AdminLotPanel({ lot, adminSecret, onClose, onOpenFull, onBook }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    api.get(`/api/admin/bookings/by-lot?lot=${lot.lot_number}`, adminHeaders(adminSecret))
      .then((d) => { if (alive) setRows(d.bookings || []); })
      .catch((e) => { if (alive) setError(e.message || "Gagal memuatkan butiran lot."); });
    return () => { alive = false; };
  }, [lot.lot_number, adminSecret]);

  const stall = isStallLot(lot.lot_number);
  const today = todayStr();
  const statusLabel = (b) => b.status === "menunggu_admin" ? "Menunggu pengesahan" : (b.start_date <= today ? "Sedang menyewa" : "Akan datang");
  const statusCls = (b) => b.status === "menunggu_admin" ? "bg-amber-50 text-amber-700" : (b.start_date <= today ? "bg-green-50 text-green-700" : "bg-brand-50 text-brand-700");
  const waNumber = (p) => { const d = String(p || "").replace(/[^0-9]/g, ""); return d.startsWith("0") ? `6${d}` : d; };

  return (
    <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-3 z-50" onClick={onClose}>
      <div className="bg-white rounded-xl w-full max-w-md max-h-[90vh] overflow-hidden flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between p-4 border-b">
          <div>
            <h3 className="font-bold text-slate-800 flex items-center gap-2">
              <ShieldCheck size={17} className="text-brand-600" /> {lotTitle(lot.lot_number)}
            </h3>
            <p className="text-xs text-slate-500">{stall ? `Zon Niaga · ${stallLocation(lot.lot_number)}` : "Butiran penyewa (mod admin)"}</p>
          </div>
          <button onClick={onClose} aria-label="Tutup"><X size={20} className="text-slate-400" /></button>
        </div>
        <div className="p-4 overflow-y-auto space-y-3">
          {error && <p className="text-sm text-red-600">{error}</p>}
          {!error && rows === null && <p className="text-sm text-slate-400 flex items-center gap-2"><Loader2 size={15} className="animate-spin" /> Memuatkan...</p>}
          {rows && rows.length === 0 && <p className="text-sm text-slate-500">Lot ini kosong &mdash; tiada tempahan semasa atau akan datang.</p>}
          {rows && rows.map((b) => (
            <div key={b.id} className="rounded-lg border border-slate-200 p-3 text-sm space-y-1">
              <div className="flex items-start justify-between gap-2">
                <p className="font-semibold text-slate-800">{b.renter_name}</p>
                <span className={`text-[11px] px-2 py-0.5 rounded shrink-0 ${statusCls(b)}`}>{statusLabel(b)}</span>
              </div>
              {b.business_name && <p className="text-orange-700 font-medium">{b.business_name}{b.business_hours ? ` · ${b.business_hours}` : ""}</p>}
              <p><span className="text-slate-500">IC:</span> {b.ic_number}</p>
              <p><span className="text-slate-500">Telefon:</span> {b.phone}</p>
              <p><span className="text-slate-500">Alamat:</span> {b.address}</p>
              {!stall && <p><span className="text-slate-500">Kenderaan:</span> {[b.vehicle_type, b.vehicle_brand, b.vehicle_color].filter(Boolean).join(" · ")} · <b>{b.plate_number}</b></p>}
              {stall && b.products && <p><span className="text-slate-500">Produk:</span> {b.products}</p>}
              <p><span className="text-slate-500">Pakej:</span> {b.packages?.label || b.package_id || "Tempahan Pukal"}</p>
              <p><span className="text-slate-500">Tempoh:</span> {fmtDateMY(b.start_date)} - {fmtDateMY(b.end_date)}</p>
              <p><span className="text-slate-500">Bayaran:</span> {fmtRM(b.total_price)} · {b.payment_status === "paid" ? "Dibayar" : "Belum disahkan"}</p>
              <div className="flex gap-2 pt-1.5">
                <a href={`https://wa.me/${waNumber(b.phone)}`} target="_blank" rel="noreferrer"
                  className="flex-1 py-2 rounded-lg bg-green-600 text-white text-xs font-medium flex items-center justify-center gap-1">
                  <MessageCircle size={13} /> WhatsApp
                </a>
                <button onClick={() => onOpenFull(b.id)}
                  className="flex-1 py-2 rounded-lg border border-slate-300 text-slate-700 text-xs font-medium flex items-center justify-center gap-1">
                  <Eye size={13} /> Butiran penuh
                </button>
              </div>
            </div>
          ))}
          <button onClick={onBook} className="w-full py-2.5 rounded-lg border border-brand-300 text-brand-700 text-sm font-medium flex items-center justify-center gap-1">
            <Plus size={15} /> Buat tempahan untuk lot ini
          </button>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   ImageLightbox — paparan zum (in/out) untuk gambar (bukti bayaran,
   tandatangan, dsb.) supaya butiran kecil senang disemak.
   ============================================================ */
function ImageLightbox({ src, alt, onClose }) {
  const [zoom, setZoom] = useState(1);
  return (
    <div className="fixed inset-0 bg-black/85 z-[70] flex items-center justify-center p-4" onClick={onClose}>
      <div className="absolute top-4 right-4 flex gap-2 z-10" onClick={(e) => e.stopPropagation()}>
        <button onClick={() => setZoom((z) => Math.max(1, +(z - 0.5).toFixed(1)))} className="p-2 bg-white/15 hover:bg-white/25 rounded-lg text-white" aria-label="Zum keluar"><ZoomOut size={18} /></button>
        <button onClick={() => setZoom((z) => Math.min(4, +(z + 0.5).toFixed(1)))} className="p-2 bg-white/15 hover:bg-white/25 rounded-lg text-white" aria-label="Zum masuk"><ZoomIn size={18} /></button>
        <button onClick={onClose} className="p-2 bg-white/15 hover:bg-white/25 rounded-lg text-white" aria-label="Tutup"><X size={18} /></button>
      </div>
      <div className="overflow-auto max-w-full max-h-full" onClick={(e) => e.stopPropagation()}>
        <img
          src={src} alt={alt}
          style={{ transform: `scale(${zoom})`, transformOrigin: "center", transition: "transform 0.15s" }}
          className="max-w-none"
        />
      </div>
      <p className="absolute bottom-4 left-1/2 -translate-x-1/2 text-white/70 text-xs">{Math.round(zoom * 100)}%</p>
    </div>
  );
}

/* ============================================================
   SiteLayoutModal — papar pelan tapak sebenar (gambar rujukan)
   supaya pelanggan/admin boleh bandingkan dengan peta interaktif.
   ============================================================ */
function SiteLayoutModal({ onClose }) {
  return (
    <div className="fixed inset-0 bg-black/85 z-[70] flex items-center justify-center p-4" onClick={onClose}>
      <div className="max-w-4xl w-full" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-2">
          <p className="text-white text-sm font-medium">Pelan Tapak Sebenar</p>
          <button onClick={onClose} className="p-2 bg-white/15 hover:bg-white/25 rounded-lg text-white" aria-label="Tutup"><X size={18} /></button>
        </div>
        <img src="/site-layout.jpg" alt="Pelan tapak parkir sebenar" className="w-full h-auto rounded-lg" />
      </div>
    </div>
  );
}

/* ============================================================
   QuickSearch — "Carian Pantas" untuk pelanggan yang malas klik
   satu-satu: pilih pakej & tarikh, sistem terus cadangkan lot kosong.
   ============================================================ */
function QuickSearch({ packages, onFoundLot }) {
  const [pkgId, setPkgId] = useState("");
  const [startDate, setStartDate] = useState(todayStr());
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState(null); // { availableLots, overrideActive } | null
  const [error, setError] = useState("");

  const search = async () => {
    if (!pkgId) { setError("Sila pilih pakej dahulu."); return; }
    setError(""); setSearching(true); setResults(null);
    try {
      const d = await api.get(`/api/bookings/find-available-lots?package_id=${pkgId}&start_date=${startDate}`);
      setResults(d);
    } catch (e) {
      setError(e.message || "Gagal mencari lot kosong.");
    }
    setSearching(false);
  };

  return (
    <div className="bg-white text-ink rounded-xl p-5 shadow-lg shadow-brand-900/30">
      <p className="font-display font-bold text-2xl leading-tight">Cari petak kosong</p>
      <p className="text-sm text-slate-500 mt-1 mb-4">Pilih pakej dan tarikh mula. Kami senaraikan petak yang kosong.</p>
      <label className="block text-xs font-semibold text-slate-600 mb-1" htmlFor="qs-pkg">Pakej</label>
      <select id="qs-pkg" value={pkgId} onChange={(e) => { setPkgId(e.target.value); setResults(null); }} className="w-full h-11 border border-slate-300 rounded-lg px-3 text-sm bg-white mb-3">
        <option value="">Pilih pakej...</option>
        {packages.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
      </select>
      <label className="block text-xs font-semibold text-slate-600 mb-1" htmlFor="qs-date">Tarikh mula</label>
      <input id="qs-date" type="date" value={startDate} min={todayStr()} onChange={(e) => { setStartDate(e.target.value); setResults(null); }} className="w-full h-11 border border-slate-300 rounded-lg px-3 text-sm mb-4" />
      <button onClick={search} disabled={searching} className="w-full h-11 rounded-lg bg-gold-500 hover:bg-gold-600 text-brand-900 text-sm font-bold flex items-center justify-center gap-2">
        {searching ? <Loader2 size={15} className="animate-spin" /> : <Search size={15} />} Cari petak kosong
      </button>
      {error && <p className="text-xs text-red-500 mt-2">{error}</p>}
      {results && (
        results.availableLots.length === 0 ? (
          <p className="text-xs text-amber-600 mt-3">Maaf, tiada lot kosong untuk pakej &amp; tarikh ini. Cuba tarikh lain.</p>
        ) : (
          <div className="mt-3">
            <p className="text-xs text-slate-500 mb-1.5">
              {results.availableLots.length} lot kosong dijumpai &mdash; klik untuk terus tempah:
              {results.overrideActive && <span className="ml-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-700">Tempoh Terhad - semua zon</span>}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {results.availableLots.map((l) => (
                <button
                  key={l.lot_number}
                  onClick={() => onFoundLot(l.lot_number, l.zone_code, pkgId, startDate)}
                  className="px-3 py-1.5 rounded-lg bg-brand-50 border border-brand-300 text-brand-700 text-sm font-medium hover:bg-brand-100"
                >
                  {lotTitle(l.lot_number)}
                </button>
              ))}
            </div>
          </div>
        )
      )}
    </div>
  );
}

/* ============================================================
   HALAMAN UTAMA
   ============================================================ */
export default function Home() {
  const [boot, setBoot] = useState(null); // { lots, packages, zones, settings }
  const [selectedLot, setSelectedLot] = useState(null);
  const [prefill, setPrefill] = useState(null); // { pkgId, startDate } - dari Carian Pantas
  const [showLookup, setShowLookup] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);
  const [showLayout, setShowLayout] = useState(false);
  const [adminLot, setAdminLot] = useState(null); // mod admin: lot yang diklik pada peta
  const [adminOpenBooking, setAdminOpenBooking] = useState(null);
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const [adminSecret, setAdminSecret] = useState("");
  const [pwInput, setPwInput] = useState("");
  const [pwError, setPwError] = useState("");
  const [checkingPw, setCheckingPw] = useState(false);
  const [loadError, setLoadError] = useState("");

  const loadBoot = useCallback(async () => {
    try { setBoot(await api.get("/api/lots")); }
    catch (e) { setLoadError(e.message); }
  }, []);

  useEffect(() => { loadBoot(); }, [loadBoot]);

  useEffect(() => {
    // Bila pautan dari notifikasi WhatsApp/emel (?admin=1) diklik, terus buka mod admin.
    const params = new URLSearchParams(window.location.search);
    if (params.get("admin") === "1") setShowAdmin(true);
  }, []);

  useEffect(() => {
    // Pulihkan sesi admin (kalau ada) supaya tak perlu log masuk semula lepas refresh page.
    try {
      const saved = sessionStorage.getItem("adminSecret");
      if (saved) {
        api.get("/api/admin/bookings", adminHeaders(saved))
          .then(() => { setAdminSecret(saved); setAdminUnlocked(true); })
          .catch(() => { try { sessionStorage.removeItem("adminSecret"); } catch {} });
      }
    } catch {}
  }, []);

  const handleAdminLogout = () => {
    try { sessionStorage.removeItem("adminSecret"); } catch {}
    setAdminLot(null);
    setAdminUnlocked(false);
    setAdminSecret("");
    setShowAdmin(false);
  };

  const tryAdminLogin = async () => {
    setCheckingPw(true); setPwError("");
    try {
      await api.get("/api/admin/bookings", adminHeaders(pwInput));
      setAdminSecret(pwInput);
      setAdminUnlocked(true);
      try { sessionStorage.setItem("adminSecret", pwInput); } catch {}
    } catch {
      setPwError("Kata laluan salah.");
    }
    setCheckingPw(false);
  };

  if (loadError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
        <div className="bg-white border border-red-200 rounded-xl p-5 max-w-sm text-center">
          <AlertCircle className="mx-auto text-red-500 mb-2" size={28} />
          <p className="text-sm text-slate-600">{loadError}</p>
          <p className="text-xs text-slate-400 mt-2">Pastikan environment variables Supabase sudah ditetapkan (lihat .env.local / Vercel Settings).</p>
        </div>
      </div>
    );
  }

  if (!boot) {
    return <div className="min-h-screen flex items-center justify-center bg-slate-50"><Loader2 className="animate-spin text-brand-600" size={28} /></div>;
  }

  const parkingLots = boot.lots.filter((l) => l.zone_code !== STALL_ZONE);
  const stallLots = boot.lots.filter((l) => l.zone_code === STALL_ZONE);
  const totalAvailable = parkingLots.filter((l) => l.status === "available").length;
  const stallsAvailable = stallLots.filter((l) => l.status === "available").length;
  const openFirstFreeStall = () => {
    const free = stallLots.find((l) => l.status === "available") || stallLots[0];
    if (free) { setPrefill(null); setSelectedLot(free); }
  };

  return (
    <>
      <Head>
        <title>Tempahan Tapak Parkir - Nurul Yaqeen Enterprise</title>
        <meta name="description" content="Tempah lot tapak parkir (bulanan, 3 bulan, semester, harian) atau lot niaga/gerai (harian, mingguan, bulanan) di Parit Raja secara dalam talian. Semak status lot secara live dan buat tempahan dalam beberapa minit." />
        <meta property="og:title" content="Tempahan Tapak Parkir - Nurul Yaqeen Enterprise" />
        <meta property="og:description" content="Tempah lot tapak parkir secara dalam talian di Parit Raja - pakej semester, 3 bulan, bulanan atau harian." />
        <meta property="og:type" content="website" />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
      </Head>
    <div className="min-h-screen bg-paper text-ink">
      <header className="bg-brand-800 text-white sticky top-0 z-30 border-b border-brand-900">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img src="/logo-company.jpg" alt="" className="w-10 h-10 rounded-lg object-cover ring-1 ring-gold-500/60 shrink-0" />
            <div className="min-w-0">
              <p className="font-bold text-[15px] leading-tight truncate">Nurul Yaqeen Enterprise</p>
              <p className="text-xs text-brand-100/80 leading-tight truncate">Tapak parkir &amp; lot niaga, Parit Raja</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button onClick={() => setShowLookup(true)} className="h-10 px-3 rounded-lg bg-brand-700 hover:bg-brand-600 text-sm font-medium flex items-center gap-2">
              <Search size={16} /><span className="hidden sm:inline">Semak tempahan saya</span>
            </button>
            <button onClick={() => setShowAdmin(true)} aria-label="Log masuk admin" className="h-10 w-10 rounded-lg bg-brand-700 hover:bg-brand-600 flex items-center justify-center">
              <Lock size={16} />
            </button>
          </div>
        </div>
      </header>

      <main>
        {/* ---------- pembuka ---------- */}
        <section className="relative overflow-hidden bg-brand-800 text-white">
          <img src="/hero-site.jpg" alt="" aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover object-center" />
          <div aria-hidden="true" className="absolute inset-0 hidden lg:block"
            style={{ background: "linear-gradient(90deg,rgba(19,61,45,0.97) 0%,rgba(19,61,45,0.92) 38%,rgba(19,61,45,0.55) 62%,rgba(19,61,45,0.25) 100%)" }} />
          <div aria-hidden="true" className="absolute inset-0 lg:hidden"
            style={{ background: "linear-gradient(180deg,rgba(19,61,45,0.95) 0%,rgba(19,61,45,0.9) 55%,rgba(19,61,45,0.5) 100%)" }} />
          <div className="relative max-w-6xl mx-auto px-4 pt-10 pb-14 grid lg:grid-cols-[1fr_420px] gap-8 items-start">
            <div>
              <h1 className="font-display font-bold text-[44px] sm:text-[56px] leading-[0.95] tracking-tight">
                Sewa petak parkir di Parit Raja
              </h1>
              <p className="mt-4 text-brand-100 text-base sm:text-lg max-w-xl leading-relaxed">
                Pilih petak pada peta, tandatangan perjanjian dan bayar dalam talian. Pakej semester, 3 bulan, bulanan dan harian.
              </p>
              <div className="mt-6 flex flex-wrap gap-x-6 gap-y-3">
                <p className="flex items-baseline gap-2">
                  <span className="font-display font-bold text-4xl text-gold-400 tabular">{totalAvailable}</span>
                  <span className="text-sm text-brand-100">daripada {parkingLots.length} petak kosong hari ini</span>
                </p>
                {stallLots.length > 0 && (
                  <p className="flex items-baseline gap-2">
                    <span className="font-display font-bold text-4xl text-gold-400 tabular">{stallsAvailable}</span>
                    <span className="text-sm text-brand-100">gerai niaga kosong</span>
                  </p>
                )}
              </div>
              <div className="mt-6 flex flex-wrap gap-2 text-sm">
                <a href="https://www.google.com/maps/search/?api=1&query=1.8625125,103.1000196" target="_blank" rel="noreferrer"
                  className="h-10 px-3 rounded-lg border border-brand-500 hover:bg-brand-700 flex items-center gap-2">
                  <MapPin size={16} className="text-gold-400" /> Buka lokasi di Google Maps
                </a>
                <button onClick={() => setShowLayout(true)} className="h-10 px-3 rounded-lg border border-brand-500 hover:bg-brand-700 flex items-center gap-2">
                  <ImageIcon size={16} className="text-gold-400" /> Lihat foto pelan tapak
                </button>
              </div>
            </div>
            <QuickSearch
              packages={boot.packages}
              onFoundLot={(lotNumber, zoneCode, pkgId, startDate) => {
                setPrefill({ pkgId, startDate });
                setSelectedLot({ lot_number: lotNumber, zone_code: zoneCode, status: "available" });
              }}
            />
          </div>
          <div aria-hidden="true" className="relative h-2" style={{ backgroundImage: "repeating-linear-gradient(90deg,#D4AE57 0 40px,#0E2E22 40px 80px)" }} />
        </section>

        {/* ---------- harga ikut zon (juga petunjuk warna peta) ---------- */}
        <section className="relative overflow-hidden">
          <div aria-hidden="true" className="absolute inset-x-0 top-0 h-72 pointer-events-none"
            style={{
              backgroundImage: "repeating-linear-gradient(90deg, rgba(19,61,45,0.07) 0 2px, transparent 2px 76px)",
              WebkitMaskImage: "linear-gradient(180deg,#000 0%,transparent 100%)",
              maskImage: "linear-gradient(180deg,#000 0%,transparent 100%)",
            }} />
          <div className="relative max-w-6xl mx-auto px-4 pt-12 pb-12">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-4xl">Harga ikut zon</h2>
                <p className="text-sm text-slate-600 mt-1">Warna zon sama dengan warna petak pada peta di bawah.</p>
              </div>
              <p className="text-sm text-slate-600 flex items-center gap-2"><ShieldCheck size={16} className="text-brand-600" /> Harga tetap. Tiada caj tersembunyi.</p>
            </div>
            <div className="mt-6 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {boot.zones.map((z) => {
                const pkgs = boot.packages.filter((p) => p.zone_code === z.code);
                const count = boot.lots.filter((l) => l.zone_code === z.code).length;
                const free = boot.lots.filter((l) => l.zone_code === z.code && l.status === "available").length;
                const isN = z.code === STALL_ZONE;
                const hex = ZONE_HEX[z.code] || "#64748b";
                const pct = count ? Math.round((free / count) * 100) : 0;
                return (
                  <div key={z.code} className="relative bg-white rounded-2xl shadow-[0_1px_2px_rgba(19,61,45,0.06),0_8px_24px_-12px_rgba(19,61,45,0.25)] overflow-hidden flex flex-col">
                    <div aria-hidden="true" className="h-1.5" style={{ backgroundColor: hex }} />
                    <div className="p-5 flex-1 flex flex-col">
                      <div className="flex items-center gap-3">
                        <span className="w-11 h-11 rounded-lg flex items-center justify-center font-display font-bold text-3xl text-brand-900 shrink-0"
                          style={{ backgroundColor: hex }}>{isN ? "N" : z.code}</span>
                        <div className="min-w-0">
                          <p className="font-bold leading-tight">{isN ? "Lot niaga (gerai)" : `Zon ${z.code}`}</p>
                          <p className="text-xs text-slate-500">{free > 0 ? `${free} kosong daripada ${count}` : `Penuh, ${count} ${isN ? "gerai" : "petak"} disewa`}</p>
                        </div>
                      </div>
                      <div aria-hidden="true" className="mt-3 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: hex }} />
                      </div>
                      <ul className="mt-4 space-y-2 border-t border-dashed border-slate-200 pt-3">
                        {pkgs.map((p) => (
                          <li key={p.id} className="flex justify-between items-baseline gap-3">
                            <span className="text-sm text-slate-600">{p.label.replace(/^Pakej /, "").replace(/^Niaga /, "")}</span>
                            <span className="font-display font-bold text-xl tabular whitespace-nowrap text-ink">{pkgPriceText(p)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* ---------- cara menempah ---------- */}
        <section className="bg-brand-50 border-y border-brand-100">
          <div className="max-w-6xl mx-auto px-4 py-10">
            <h2 className="font-display font-bold text-3xl">Cara menempah</h2>
            <ol className="mt-6 grid md:grid-cols-3 gap-4">
              {[
                { icon: MapPin, t: "Pilih petak dan pakej", d: "Ketik petak kosong pada peta, kemudian pilih pakej dan tarikh mula." },
                { icon: PenTool, t: "Isi butiran dan tandatangan", d: "Masukkan maklumat kenderaan dan tandatangan perjanjian sewa terus di telefon." },
                { icon: CheckCircle2, t: "Bayar dan terima pengesahan", d: "Selesaikan bayaran. Resit dan pengesahan dihantar melalui WhatsApp." },
              ].map((st, i) => (
                <li key={st.t} className="bg-white rounded-2xl p-5 flex gap-4 border border-brand-100">
                  <div className="relative shrink-0">
                    <span className="w-12 h-12 rounded-full bg-brand-700 text-gold-400 flex items-center justify-center"><st.icon size={22} /></span>
                    <span className="absolute -top-1 -right-1 w-6 h-6 rounded-full bg-gold-500 text-brand-900 text-xs font-bold flex items-center justify-center ring-2 ring-white">{i + 1}</span>
                  </div>
                  <div>
                    <p className="font-bold">{st.t}</p>
                    <p className="text-sm text-slate-600 mt-1 leading-relaxed">{st.d}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ---------- peta ---------- */}
        <section className="relative bg-brand-900 text-white overflow-hidden">
          <div aria-hidden="true" className="absolute inset-0 pointer-events-none"
            style={{
              backgroundImage: "radial-gradient(circle at 15% 0%, rgba(212,174,87,0.16), transparent 45%), radial-gradient(circle at 90% 100%, rgba(78,146,112,0.25), transparent 50%)",
            }} />
          <div className="relative max-w-6xl mx-auto px-4 pt-12 pb-12">
            <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
              <div>
                <h2 className="font-display font-bold text-4xl">Pilih petak pada peta</h2>
                <p className="text-sm text-brand-100 mt-1">Ketik petak yang kosong untuk mula menempah.<span className="lg:hidden"> Leret peta ke kiri dan kanan untuk lihat seluruh tapak.</span></p>
              </div>
              <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-brand-100">
                <li className="flex items-center gap-1.5"><span className="w-3.5 h-3.5 rounded border-2 border-slate-300 bg-slate-500/80" /> Kosong</li>
                <li className="flex items-center gap-1.5"><span className="w-3.5 h-3.5 rounded border-2 border-amber-400 bg-amber-900/70" /> Menunggu pengesahan</li>
                <li className="flex items-center gap-1.5"><span className="w-3.5 h-3.5 rounded border-2 border-slate-300 bg-slate-950" /> Disewa</li>
              </ul>
            </div>
            {adminUnlocked && (
              <div className="mb-3 rounded-lg bg-gold-100 text-brand-900 text-sm px-3 py-2 flex items-center gap-2">
                <ShieldCheck size={15} /> Mod admin aktif. Ketik mana-mana petak untuk lihat butiran penyewa.
              </div>
            )}
            <div className="rounded-2xl ring-1 ring-white/10 shadow-2xl shadow-black/40">
              <FloorPlan lots={boot.lots} zones={boot.zones} clickAll={adminUnlocked} onSelectLot={(l) => {
                setPrefill(null);
                if (adminUnlocked) setAdminLot(l); else setSelectedLot(l);
              }} />
            </div>
          </div>
        </section>

        {/* ---------- lot niaga ---------- */}
        {stallLots.length > 0 && (
          <section className="max-w-6xl mx-auto px-4 pt-12">
            <div className="relative rounded-2xl overflow-hidden bg-gradient-to-br from-gold-100 to-white border border-gold-300/60">
              <div aria-hidden="true" className="h-4" style={{ backgroundImage: "repeating-linear-gradient(90deg,#E36414 0 28px,#F6ECD3 28px 56px)" }} />
              <div aria-hidden="true" className="h-3" style={{ backgroundImage: "radial-gradient(circle at 14px -6px, #E36414 12px, transparent 13px), radial-gradient(circle at 42px -6px, #F6ECD3 12px, transparent 13px)", backgroundSize: "56px 12px" }} />
              <div className="p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="flex gap-4">
                  <span className="w-14 h-14 rounded-xl bg-brand-800 text-gold-400 flex items-center justify-center shrink-0"><Store size={26} /></span>
                  <div>
                    <p className="font-display font-bold text-3xl leading-tight">Berniaga di tapak kami</p>
                    <p className="text-slate-700 mt-1 max-w-xl leading-relaxed">
                      {stallLots.length} lot niaga di tepi Jalan Pangsapuri Desa Siswa, laluan harian pelajar dan penduduk. Sewa harian, mingguan atau bulanan, dengan perjanjian ditandatangani dalam talian.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2 text-sm">
                      <span className="px-3 py-1 rounded-full bg-white border border-gold-300 font-semibold">{stallsAvailable} gerai kosong</span>
                      {(() => {
                        const d = boot.packages.find((p) => p.zone_code === STALL_ZONE && p.unit === "hari");
                        return d ? <span className="px-3 py-1 rounded-full bg-white border border-gold-300">Dari RM{Number(d.price).toFixed(0)} sehari</span> : null;
                      })()}
                    </div>
                  </div>
                </div>
                <button onClick={openFirstFreeStall} className="h-12 px-6 rounded-xl bg-brand-700 hover:bg-brand-800 text-white font-semibold flex items-center justify-center gap-1 shrink-0">
                  Tempah lot niaga <ChevronRight size={18} />
                </button>
              </div>
            </div>
          </section>
        )}

        {/* ---------- terma ---------- */}
        <section className="max-w-6xl mx-auto px-4 pt-6 pb-14">
          <details className="bg-white rounded-2xl border border-slate-200 p-5 text-sm text-slate-600">
            <summary className="font-semibold text-ink cursor-pointer">Terma &amp; syarat pembatalan</summary>
            <ul className="mt-3 space-y-1.5 list-disc pl-5">
              <li>Notis bertulis sekurang-kurangnya <strong>2 minggu</strong> diperlukan sebelum tarikh penamatan sewaan yang diingini.</li>
              <li>Bayaran yang telah dibuat bagi tempoh yang telah digunakan <strong>tidak akan dikembalikan (tiada refund)</strong>.</li>
              <li>Tuan Tanah berhak menamatkan perjanjian serta-merta sekiranya berlaku pelanggaran serius terhadap terma sewaan.</li>
              <li>Sebarang pertanyaan berkaitan pembatalan, sila hubungi admin melalui WhatsApp/emel yang didaftarkan.</li>
            </ul>
          </details>
        </section>
      </main>

      <footer className="bg-brand-900 text-brand-100">
        <div className="max-w-6xl mx-auto px-4 py-8 grid sm:grid-cols-2 gap-6 text-sm">
          <div>
            <p className="font-semibold text-white">Nurul Yaqeen Enterprise</p>
            <p className="mt-1 max-w-sm leading-relaxed">{boot.settings?.site_address}</p>
          </div>
          <div className="flex flex-wrap sm:justify-end items-start gap-2">
            <button onClick={() => setShowLookup(true)} className="h-10 px-3 rounded-lg border border-brand-600 hover:bg-brand-800 flex items-center gap-2"><Search size={15} /> Semak tempahan saya</button>
            {boot.settings?.admin_whatsapp && (
              <a href={`https://wa.me/${String(boot.settings.admin_whatsapp).replace(/[^0-9]/g, "")}`} target="_blank" rel="noreferrer"
                className="h-10 px-3 rounded-lg border border-brand-600 hover:bg-brand-800 flex items-center gap-2"><MessageCircle size={15} /> WhatsApp kami</a>
            )}
          </div>
        </div>
      </footer>

      {selectedLot && (
        <BookingModal lot={selectedLot} zones={boot.zones} packages={boot.packages} settings={boot.settings}
          initialPkgId={prefill?.pkgId} initialStartDate={prefill?.startDate}
          onClose={() => { setSelectedLot(null); setPrefill(null); }} onSubmitted={loadBoot} />
      )}

      {adminLot && adminUnlocked && (
        <AdminLotPanel lot={adminLot} adminSecret={adminSecret}
          onClose={() => setAdminLot(null)}
          onOpenFull={(id) => { setAdminLot(null); setAdminOpenBooking(id); setShowAdmin(true); }}
          onBook={() => { const l = adminLot; setAdminLot(null); setSelectedLot(l); }} />
      )}

      {showLookup && <LookupBooking onClose={() => setShowLookup(false)} />}

      {showLayout && <SiteLayoutModal onClose={() => setShowLayout(false)} />}

      {showAdmin && !adminUnlocked && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-xs w-full p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-slate-800 flex items-center gap-2"><Lock size={16} /> Log Masuk Admin</h3>
              <button onClick={() => { setShowAdmin(false); setPwInput(""); setPwError(""); }} aria-label="Tutup"><X size={18} className="text-slate-400" /></button>
            </div>
            <input type="password" placeholder="Kata Laluan Admin" value={pwInput} onChange={(e) => setPwInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && tryAdminLogin()} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mb-2" />
            {pwError && <p className="text-xs text-red-500 mb-2">{pwError}</p>}
            <button onClick={tryAdminLogin} disabled={checkingPw} className="w-full py-2.5 rounded-lg bg-slate-800 text-white font-medium flex items-center justify-center gap-2">
              {checkingPw ? <Loader2 size={16} className="animate-spin" /> : null} Masuk
            </button>
          </div>
        </div>
      )}

      {showAdmin && adminUnlocked && (
        <AdminDashboard adminSecret={adminSecret} zones={boot.zones} packages={boot.packages} settings={boot.settings}
          initialBookingId={adminOpenBooking}
          onClose={() => { setShowAdmin(false); setAdminOpenBooking(null); }}
          onLogout={handleAdminLogout}
          onChanged={loadBoot} />
      )}
    </div>
    </>
  );
}

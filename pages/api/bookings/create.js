import { supabaseAdmin } from "../../../lib/supabaseAdmin";
import { checkRateLimit } from "../../../lib/rateLimit";
import { packageEndDate, STALL_ZONE } from "../../../lib/lotLabel";
import { parseBusiness, businessIncomplete, cleanPlate, computeStallDeposit } from "../../../lib/stallBooking";

// Peraturan harga (disalin daripada supabase/schema.sql jadual `packages`
// supaya jumlah bayaran dikira semula di server - JANGAN percaya
// harga yang dihantar oleh client).
async function getPackage(packageId) {
  const { data, error } = await supabaseAdmin
    .from("packages")
    .select("*")
    .eq("id", packageId)
    .single();
  if (error || !data) throw new Error("Pakej tidak ditemui");
  return data;
}


export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const rl = await checkRateLimit(req, { action: "create_booking", limit: 3, windowMinutes: 10 });
  if (!rl.allowed) {
    return res.status(429).json({ error: rl.message });
  }

  try {
    const b = req.body;

    // --- Pengesahan asas di server (Fix #4 & #5: IC 12 digit, telefon nombor) ---
    if (!b.ic_number || !/^[0-9]{12}$/.test(b.ic_number)) {
      return res.status(400).json({ error: "No. Kad Pengenalan mesti tepat 12 digit nombor." });
    }
    if (!b.phone || !/^[0-9]{9,15}$/.test(b.phone)) {
      return res.status(400).json({ error: "No. Telefon hanya boleh mengandungi nombor." });
    }
    if (!b.lot_number || !b.package_id || !b.renter_name || !b.address) {
      return res.status(400).json({ error: "Maklumat tempahan tidak lengkap." });
    }

    const pkg = await getPackage(b.package_id);
    const startDate = b.start_date || new Date().toISOString().slice(0, 10);
    const qty = pkg.mode === "qty" ? Math.max(1, parseInt(b.qty) || 1) : 1;
    const isStall = pkg.zone_code === STALL_ZONE;

    // Lot Niaga: maklumat perniagaan wajib (kenderaan pula pilihan).
    const business = isStall ? parseBusiness(b) : null;
    if (isStall && businessIncomplete(business)) {
      return res.status(400).json({ error: "Sila lengkapkan maklumat perniagaan (nama, jenis, produk & waktu niaga)." });
    }

    // --- Kira semula harga, deposit & tarikh tamat di SERVER (jangan percaya nilai dari client) ---
    const deposit = isStall ? await computeStallDeposit(supabaseAdmin, pkg) : 0;
    const rent = pkg.mode === "fixed" ? Number(pkg.price) : Number(pkg.price) * qty;
    const totalPrice = rent + deposit;
    const endDate = packageEndDate(pkg, startDate, qty);

    const { data, error } = await supabaseAdmin.rpc("create_booking", {
      payload: {
        lot_number: b.lot_number,
        package_id: b.package_id,
        user_id: b.user_id || null,
        renter_name: b.renter_name,
        ic_number: b.ic_number,
        phone: b.phone,
        address: b.address,
        vehicle_type: isStall ? "Kenderaan Niaga" : b.vehicle_type,
        vehicle_brand: isStall ? (b.vehicle_brand || "-") : b.vehicle_brand,
        vehicle_color: isStall ? (b.vehicle_color || "-") : b.vehicle_color,
        plate_number: isStall ? cleanPlate(b.plate_number) : b.plate_number,
        qty,
        start_date: startDate,
        end_date: endDate,
        total_price: totalPrice,
        payment_method: b.payment_method === "online" ? "online" : "transfer",
        contract_text: b.contract_text || null,
      },
    });

    if (error) {
      if (error.message && error.message.includes("DATE_CONFLICT")) {
        return res.status(409).json({ error: "Maaf, lot ini sudah ditempah oleh orang lain untuk tempoh tarikh yang bertindih dengan pilihan anda. Sila pilih tarikh mula yang lain atau lot lain." });
      }
      if (error.message && error.message.includes("ZONE_MISMATCH")) {
        return res.status(400).json({ error: "Pakej yang dipilih tidak sah untuk zon lot ini." });
      }
      if (error.message && error.message.includes("PACKAGE_NOT_FOUND")) {
        return res.status(400).json({ error: "Pakej tidak ditemui." });
      }
      throw error;
    }

    let booking = data;
    if (isStall) {
      const { data: updated, error: upErr } = await supabaseAdmin
        .from("bookings")
        .update({ ...business, deposit_amount: deposit })
        .eq("id", data.id)
        .select("*")
        .single();
      if (upErr) throw upErr;
      booking = updated;
    }

    return res.status(200).json({ booking });
  } catch (err) {
    console.error("bookings/create error:", err);
    return res.status(500).json({ error: "Gagal mencipta tempahan. Sila cuba lagi." });
  }
}

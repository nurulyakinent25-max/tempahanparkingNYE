import { supabaseAdmin } from "../../../../lib/supabaseAdmin";
import { requireAdmin } from "../../../../lib/requireAdmin";

// Mod admin: klik lot pada peta -> senarai tempahan semasa & akan datang untuk lot itu
// (penuh dengan butiran penyewa). Hanya untuk admin.
export default async function handler(req, res) {
  if (!requireAdmin(req, res)) return;
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });

  const lot = parseInt(req.query.lot, 10);
  if (!Number.isInteger(lot) || lot < 1 || lot > 999) {
    return res.status(400).json({ error: "Nombor lot tidak sah." });
  }

  try {
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kuala_Lumpur" });
    const { data, error } = await supabaseAdmin
      .from("bookings")
      .select("id, lot_number, package_id, renter_name, ic_number, phone, address, vehicle_type, vehicle_brand, vehicle_color, plate_number, business_name, business_type, products, business_hours, start_date, end_date, status, payment_status, payment_method, total_price, deposit_amount, packages(label)")
      .eq("lot_number", lot)
      .in("status", ["menunggu_admin", "disahkan"])
      .gte("end_date", today)
      .order("start_date", { ascending: true });
    if (error) throw error;
    return res.status(200).json({ bookings: data || [] });
  } catch (err) {
    console.error("admin/bookings/by-lot error:", err);
    return res.status(500).json({ error: "Gagal memuatkan butiran lot." });
  }
}

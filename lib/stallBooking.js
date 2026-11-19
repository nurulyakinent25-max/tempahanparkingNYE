// Logik server untuk tempahan Lot Niaga (dikongsi oleh borang pelanggan & Tempah Manual admin).
import { stallDeposit } from "./lotLabel";

const clean = (v, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");

// Ambil & bersihkan maklumat perniagaan daripada body permintaan.
export function parseBusiness(b) {
  return {
    business_name: clean(b.business_name, 80).toUpperCase(),
    business_type: clean(b.business_type, 60),
    products: clean(b.products, 300).toUpperCase(),
    ssm_number: clean(b.ssm_number, 30).toUpperCase() || null,
    business_hours: clean(b.business_hours, 60),
    needs_electricity: !!b.needs_electricity,
  };
}

export function businessIncomplete(biz) {
  return !biz.business_name || !biz.business_type || !biz.products || !biz.business_hours;
}

export function cleanPlate(v) {
  return clean(v, 15).toUpperCase() || "-";
}

// Deposit cagaran dikira di server daripada tetapan semasa (jangan percaya client).
export async function computeStallDeposit(supabaseAdmin, pkg) {
  const { data: settings } = await supabaseAdmin
    .from("site_settings").select("stall_deposit_monthly, stall_deposit_short").eq("id", 1).single();
  return stallDeposit(pkg, settings);
}

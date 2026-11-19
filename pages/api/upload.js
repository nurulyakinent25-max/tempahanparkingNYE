import { supabaseAdmin } from "../../lib/supabaseAdmin";
import { notifyAdmin } from "../../lib/notify";
import { isStallLot } from "../../lib/lotLabel";
import { isAdminRequest } from "../../lib/requireAdmin";

// Dokumen sokongan peniaga (Lot Niaga) - disimpan dalam lajur bookings.documents (jsonb).
const DOC_TYPES = ["doc_ic", "doc_ssm", "doc_pbt", "doc_food", "doc_typhoid"];

// Imej (bukti pembayaran / tandatangan) dihantar sebagai base64 dataURL.
// Naikkan had saiz body sebab imej boleh lebih besar daripada 1MB default Next.js.
export const config = {
  api: { bodyParser: { sizeLimit: "8mb" } },
};

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const { bookingId, type, dataUrl } = req.body; // type: 'proof' | 'signature' | doc_*
    const isDoc = DOC_TYPES.includes(type);
    if (!bookingId || !(["proof", "signature"].includes(type) || isDoc) || !dataUrl) {
      return res.status(400).json({ error: "Parameter tidak lengkap." });
    }

    // Dokumen peniaga boleh jadi gambar ATAU PDF; bukti bayaran & tandatangan gambar sahaja.
    const match = isDoc
      ? dataUrl.match(/^data:(image\/\w+|application\/pdf);base64,(.+)$/)
      : dataUrl.match(/^data:(image\/\w+);base64,(.+)$/);
    if (!match) return res.status(400).json({ error: isDoc ? "Format dokumen tidak sah (gambar atau PDF sahaja)." : "Format imej tidak sah." });
    const contentType = match[1];
    const buffer = Buffer.from(match[2], "base64");
    if (buffer.length > 5 * 1024 * 1024) return res.status(400).json({ error: "Saiz fail melebihi 5MB." });
    const ext = contentType === "application/pdf" ? "pdf" : (contentType.split("/")[1] || "jpg");
    const path = isDoc ? `docs/${bookingId}/${type}.${ext}` : `${type}/${bookingId}.${ext}`;

    if (isDoc) {
      // Dokumen hanya untuk tempahan Lot Niaga yang masih menunggu pengesahan.
      const { data: target } = await supabaseAdmin
        .from("bookings").select("id, lot_number, status, documents").eq("id", bookingId).single();
      const allowed = target && isStallLot(target.lot_number) &&
        (target.status === "menunggu_admin" || (target.status === "disahkan" && isAdminRequest(req)));
      if (!allowed) {
        return res.status(400).json({ error: "Dokumen tidak boleh dimuat naik untuk tempahan ini." });
      }
      const { error: docUpErr } = await supabaseAdmin.storage
        .from("booking-uploads")
        .upload(path, buffer, { contentType, upsert: true });
      if (docUpErr) throw docUpErr;
      const documents = { ...(target.documents || {}), [type]: path };
      const { error: docErr } = await supabaseAdmin.from("bookings").update({ documents }).eq("id", bookingId);
      if (docErr) throw docErr;
      return res.status(200).json({ path });
    }

    // Nota: bucket 'booking-uploads' perlu dicipta dahulu di Supabase Dashboard
    // -> Storage -> New bucket -> nama: booking-uploads -> Private.
    const { error: uploadError } = await supabaseAdmin.storage
      .from("booking-uploads")
      .upload(path, buffer, { contentType, upsert: true });

    if (uploadError) throw uploadError;

    const column = type === "proof" ? "proof_image_url" : "signature_url";
    const { error: updateError } = await supabaseAdmin
      .from("bookings")
      .update({ [column]: path })
      .eq("id", bookingId);

    if (updateError) throw updateError;

    // Selepas bukti pembayaran (pindahan bank) berjaya dimuat naik,
    // ini penanda tempahan lengkap sepenuhnya - beritahu admin serta-merta.
    if (type === "proof") {
      const { data: booking } = await supabaseAdmin
        .from("bookings")
        .select("*, packages(label)")
        .eq("id", bookingId)
        .single();
      if (booking) {
        try {
          await notifyAdmin({
            lot_number: booking.lot_number,
            renter_name: booking.renter_name,
            plate_number: booking.plate_number,
            business_name: booking.business_name,
            package_label: booking.packages?.label,
            package_id: booking.package_id,
            total_price: booking.total_price,
            payment_method: booking.payment_method,
            start_date: booking.start_date,
            end_date: booking.end_date,
            proofImageDataUrl: dataUrl,
          });
        } catch (e) {
          console.error("notifyAdmin error:", e);
        }
      }
    }

    return res.status(200).json({ path });
  } catch (err) {
    console.error("upload error:", err);
    return res.status(500).json({ error: "Gagal memuat naik imej." });
  }
}

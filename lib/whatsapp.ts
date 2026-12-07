import type { OwnerOrder } from "@/lib/order-status";

/** Converts a Malaysian phone number (`01x` / `601x`) into `60...` digits for `wa.me`. */
export function formatMalaysiaWhatsApp(phone: string): string | null {
  const digits = phone.replace(/\D/g, "");
  let normalized: string | null = null;

  if (digits.startsWith("0")) {
    normalized = `60${digits.slice(1)}`;
  } else if (digits.startsWith("60")) {
    normalized = digits;
  } else if (digits.startsWith("1")) {
    normalized = `60${digits}`;
  }

  if (!normalized || !/^60\d{8,11}$/.test(normalized)) {
    return null;
  }
  return normalized;
}

/** Builds a pre-filled `wa.me` link to notify the customer when their order is ready. */
export function buildReadyWhatsAppUrl(
  order: Pick<
    OwnerOrder,
    "kod" | "nama" | "wa" | "price" | "paid" | "delivery" | "blok" | "hantar_jenis"
  >,
): string | null {
  const waNumber = formatMalaysiaWhatsApp(order.wa);
  if (!waNumber) return null;

  const deliveryText =
    order.delivery === "hantar"
      ? `Penghantaran ke Blok ${order.blok ?? "-"}${
          order.hantar_jenis === "bilik"
            ? " (sampai bilik)"
            : order.hantar_jenis === "bawah"
              ? " (bawah blok)"
              : ""
        }.`
      : "Sedia untuk diambil (pickup).";

  const paymentText = order.paid ? "Sudah dibayar" : "Belum dibayar";
  const message = [
    `Hai ${order.nama}, tempahan cetak anda #${order.kod} sudah siap!`,
    deliveryText,
    `Jumlah: RM${order.price.toFixed(2)} (${paymentText})`,
  ].join("\n");

  return `https://wa.me/${waNumber}?text=${encodeURIComponent(message)}`;
}

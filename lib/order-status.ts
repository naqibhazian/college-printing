export const statusLabels = {
  baru: "Baru",
  print: "Printing",
  siap: "Siap",
  selesai: "Selesai",
} as const;

export type OrderStatus = keyof typeof statusLabels;

export const nextOrderStatus: Partial<Record<OrderStatus, { status: OrderStatus; label: string }>> = {
  baru: { status: "print", label: "Mula print" },
  print: { status: "siap", label: "Tanda siap" },
  siap: { status: "selesai", label: "Selesai" },
};

export function isOrderStatus(value: unknown): value is OrderStatus {
  return typeof value === "string" && Object.hasOwn(statusLabels, value);
}

export const ownerOrderColumns = "id, kod, nama, file_name, pages, copies, color, sides, delivery, blok, note, price, status, paid, created_at";

export type OrderChange = { status: OrderStatus } | { paid: boolean };

export type OwnerOrder = {
  id: string;
  kod: string;
  nama: string;
  file_name: string | null;
  pages: number;
  copies: number;
  color: "bw" | "color";
  sides: number;
  delivery: "pickup" | "hantar";
  blok: string | null;
  note: string | null;
  price: number;
  paid: boolean;
  status: string;
  created_at: string;
};

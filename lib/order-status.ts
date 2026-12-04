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
  siap: { status: "selesai", label: "Selesaikan tempahan" },
};

export function isOrderStatus(value: unknown): value is OrderStatus {
  return typeof value === "string" && Object.hasOwn(statusLabels, value);
}

export type OwnerOrder = {
  id: string;
  kod: string;
  nama: string;
  status: string;
  created_at: string;
};

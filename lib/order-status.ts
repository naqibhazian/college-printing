export const statusLabels = {
  pending: "Baru",
  printing: "Printing",
  ready: "Siap",
  completed: "Selesai",
} as const;

export type OrderStatus = keyof typeof statusLabels;

export const nextOrderStatus: Partial<Record<OrderStatus, { status: OrderStatus; label: string }>> = {
  pending: { status: "printing", label: "Mula print" },
  printing: { status: "ready", label: "Tanda siap" },
  ready: { status: "completed", label: "Selesaikan tempahan" },
};

export function isOrderStatus(value: unknown): value is OrderStatus {
  return typeof value === "string" && Object.hasOwn(statusLabels, value);
}

export type OwnerOrder = {
  id: string | number;
  status: string;
  created_at: string;
};

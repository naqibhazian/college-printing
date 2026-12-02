export const RATE = { bw: 0.10, color: 0.50 };
export const HANTAR_JAUH = 2.0;

export function kiraHarga(p: {
  pages: number;
  copies: number;
  color: "bw" | "color";
  delivery: "pickup" | "hantar";
  blok?: string | null;
}) {
  const jauh = p.delivery === "hantar" && (p.blok === "Tuah" || p.blok === "Jebat");
  return p.pages * p.copies * RATE[p.color] + (jauh ? HANTAR_JAUH : 0);
}
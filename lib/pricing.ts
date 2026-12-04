export const RATE = {
  bw:    { 1: 0.10, 2: 0.20 }, // RM per helai kertas
  color: { 1: 0.30, 2: 0.50 },
} as const;

export const HANTAR = { bawah_blok: 0.70, bilik: 1.00 } as const; // Tuah/Jebat sahaja

export function kiraHarga(p: {
  pages: number; copies: number; color: "bw" | "color";
  sides: 1 | 2; blok?: string; hantar_jenis?: "bawah_blok" | "bilik";
}) {
  const sheets = p.sides === 2 ? Math.ceil(p.pages / 2) : p.pages;
  let total = sheets * p.copies * RATE[p.color][p.sides];
  if ((p.blok === "Tuah" || p.blok === "Jebat") && p.hantar_jenis) {
    total += HANTAR[p.hantar_jenis];
  }
  return Math.round(total * 100) / 100;
}
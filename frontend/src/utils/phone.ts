export const phoneDigits = (value: string) => value.replace(/\D/g, "");

/** Máscara de telefone com DDD: (00) 0000-0000 ou (00) 00000-0000. */
export function formatPhone(value: string) {
  const digits = phoneDigits(value).slice(0, 11);
  if (!digits) return "";
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  const split = digits.length <= 10 ? 6 : 7;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, split)}-${digits.slice(split)}`;
}

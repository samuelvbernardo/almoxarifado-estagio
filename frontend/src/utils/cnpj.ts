/** Tira a pontuação e deixa em maiúsculo, mantendo letras e números (CNPJ alfanumérico), como o backend faz. */
export const normalizeCnpj = (value: string) => value.toUpperCase().replace(/[^0-9A-Z]/g, "");

/** Mesmo cálculo de apps/suppliers/validators.py: pesos 6..2 e 9..2; cada caractere vale o seu código ASCII menos 48. */
function checkDigit(base: string) {
  const weights = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2].slice(-base.length);
  const sum = [...base].reduce((total, char, index) => total + (char.charCodeAt(0) - 48) * weights[index], 0);
  const rest = sum % 11;
  return rest < 2 ? 0 : 11 - rest;
}

/** Mensagem de erro do CNPJ (formato, tamanho, CPF e dígitos verificadores) ou `null` se estiver válido. */
export function cnpjError(value: string): string | null {
  const cnpj = normalizeCnpj(value);
  if (cnpj.length === 11) return "CPF não é aceito: o fornecedor deve ser pessoa jurídica (CNPJ).";
  if (cnpj.length !== 14) return "O CNPJ deve ter 14 caracteres.";
  if (!/^[0-9A-Z]{12}[0-9]{2}$/.test(cnpj)) return "CNPJ inválido: formato incorreto.";
  if (/^(.)\1{13}$/.test(cnpj)) return "CNPJ inválido.";
  const first = checkDigit(cnpj.slice(0, 12));
  const second = checkDigit(cnpj.slice(0, 12) + first);
  if (cnpj.slice(12) !== `${first}${second}`) return "CNPJ inválido: dígito verificador incorreto.";
  return null;
}

/** Aplica a máscara 00.000.000/0000-00 enquanto a pessoa digita (a API devolve só os 14 caracteres). */
export function formatCnpj(value: string) {
  const cnpj = normalizeCnpj(value).slice(0, 14);
  const [a, b, c, d, e] = [cnpj.slice(0, 2), cnpj.slice(2, 5), cnpj.slice(5, 8), cnpj.slice(8, 12), cnpj.slice(12, 14)];
  return a + (b ? `.${b}` : "") + (c ? `.${c}` : "") + (d ? `/${d}` : "") + (e ? `-${e}` : "");
}

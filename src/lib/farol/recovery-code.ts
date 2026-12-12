/**
 * Código do aparelho.
 *
 * Cada aparelho cria sozinho uma conta (e-mail + senha gerados), sem tela de
 * login. O par vira um código curto que o usuário pode anotar para recuperar os
 * contatos em outro celular. Módulo puro: sem imports do app, testável no Node.
 *
 * Formato: 10 caracteres de identificação + 26 de segredo, alfabeto Crockford
 * base32 (sem I, L, O, U). Segredo = 130 bits.
 */

const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const ID_LENGTH = 10;
const SECRET_LENGTH = 26;
export const CODE_LENGTH = ID_LENGTH + SECRET_LENGTH;

/** Domínio reservado (RFC 2606): nunca recebe e-mail de verdade. */
const EMAIL_DOMAIN = "device.farol.invalid";

export type DeviceCredentials = { email: string; password: string };

function randomChars(length: number): string {
  const bytes = new Uint8Array(length);
  globalThis.crypto.getRandomValues(bytes);
  // 256 é múltiplo de 32: `& 31` não introduz viés.
  return Array.from(bytes, (byte) => ALPHABET[byte & 31]).join("");
}

/** Gera um código novo e aleatório (36 caracteres, sem separadores). */
export function newRecoveryCode(): string {
  return randomChars(ID_LENGTH) + randomChars(SECRET_LENGTH);
}

/**
 * Aceita o que o usuário digitar: minúsculas, espaços, hífens e as confusões
 * clássicas (O→0, I/L→1). Devolve o código canônico ou `null` se for inválido.
 */
export function normalizeRecoveryCode(input: string): string | null {
  const cleaned = input
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, "")
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1");
  if (cleaned.length !== CODE_LENGTH) return null;
  for (const char of cleaned) if (!ALPHABET.includes(char)) return null;
  return cleaned;
}

/** Credenciais do Better Auth derivadas de um código canônico. */
export function credentialsFromCode(code: string): DeviceCredentials {
  return {
    email: `${code.slice(0, ID_LENGTH).toLowerCase()}@${EMAIL_DOMAIN}`,
    password: code.slice(ID_LENGTH),
  };
}

/** Para exibir: `ABCD EFGH JK12 ...` (grupos de 4). */
export function formatRecoveryCode(code: string): string {
  return code.replace(/(.{4})/g, "$1 ").trim();
}

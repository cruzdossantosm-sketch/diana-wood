import { authClient } from "@/lib/auth/client";
import { credentialsFromCode, newRecoveryCode, normalizeRecoveryCode } from "./recovery-code";

/**
 * Conta automática por aparelho.
 *
 * Sem tela de login: na primeira abertura o app gera um código, cria uma conta
 * com ele e guarda o código neste aparelho. Nas próximas aberturas só entra de
 * novo, se o cookie de sessão tiver expirado. O mesmo código, digitado em outro
 * celular, entra na mesma conta (ver `restoreFromCode`).
 *
 * O botão de pânico NUNCA depende disto: contatos continuam no aparelho e o SOS
 * lê de lá. A conta serve para backup e para trocar de celular.
 */

const STORAGE_KEY = "farol-device-v1";

export type DeviceState = "ready" | "unavailable";

export function readStoredCode(): string | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? normalizeRecoveryCode(raw) : null;
  } catch {
    return null;
  }
}

function writeStoredCode(code: string | null): void {
  try {
    if (code) window.localStorage.setItem(STORAGE_KEY, code);
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* sem armazenamento: a conta vale só nesta sessão */
  }
}

async function signUpWith(code: string): Promise<boolean> {
  const { email, password } = credentialsFromCode(code);
  const { error } = await authClient.signUp.email({ email, password, name: "Farol" });
  return !error;
}

async function signInWith(code: string): Promise<boolean> {
  const { email, password } = credentialsFromCode(code);
  const { error } = await authClient.signIn.email({ email, password });
  return !error;
}

async function hasSession(): Promise<boolean> {
  const { data } = await authClient.getSession();
  return Boolean(data?.user);
}

let pending: Promise<DeviceState> | null = null;

/** Garante uma sessão válida para este aparelho. Idempotente e sem corrida. */
export function ensureDeviceSession(): Promise<DeviceState> {
  pending ??= run()
    .catch((): DeviceState => "unavailable")
    .then((state) => {
      // Falhou (sem rede, servidor fora)? Deixa tentar de novo na próxima chamada.
      if (state !== "ready") pending = null;
      return state;
    });
  return pending;
}

async function run(): Promise<DeviceState> {
  const stored = readStoredCode();
  const signedIn = await hasSession();

  if (stored && signedIn) return "ready";

  if (!stored) {
    // Aparelho novo (ou armazenamento limpo): conta nova com código novo. Um
    // cookie sobrando não dá para reaproveitar, porque não temos o código dele.
    if (signedIn) await authClient.signOut();
    const code = newRecoveryCode();
    writeStoredCode(code); // antes do cadastro: se cair no meio, a próxima abertura continua
    return (await signUpWith(code)) ? "ready" : "unavailable";
  }

  // Tem código, mas a sessão expirou: entra de novo; se a conta não existir (banco
  // zerado, por exemplo), recria com o MESMO código.
  if (await signInWith(stored)) return "ready";
  return (await signUpWith(stored)) ? "ready" : "unavailable";
}

export type RestoreResult = "ok" | "invalid-format" | "not-found" | "network";

/** Entra na conta de outro aparelho a partir do código anotado. */
export async function restoreFromCode(input: string): Promise<RestoreResult> {
  const code = normalizeRecoveryCode(input);
  if (!code) return "invalid-format";
  try {
    const { error } = await authClient.signIn.email({
      ...credentialsFromCode(code),
    });
    if (error) {
      return error.status === 401 || error.status === 400 || error.status === 404
        ? "not-found"
        : "network";
    }
  } catch {
    return "network";
  }
  writeStoredCode(code);
  pending = Promise.resolve("ready");
  return "ok";
}

/** Esquece a conta deste aparelho (depois de apagada no servidor). */
export function forgetDeviceAccount(): void {
  writeStoredCode(null);
  pending = null;
}

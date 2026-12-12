import { z } from "zod";

/** Limites iguais aos do store local (`store.ts`). */
export const CONTACT_COUNT = 5;
const NAME_MAX = 40;
const PHONE_MAX = 24;
const OWNER_MAX = 60;
const POLICE_MAX = 8;

export type CloudContact = { name: string; phone: string };
export type CloudPayload = {
  contacts: CloudContact[];
  ownerName: string;
  policeNumber: string;
};
export type CloudSnapshot = CloudPayload & { exists: boolean };

const rawSchema = z.object({
  contacts: z
    .array(z.object({ name: z.string().max(500), phone: z.string().max(500) }))
    .max(CONTACT_COUNT),
  ownerName: z.string().max(500),
  policeNumber: z.string().max(500),
});

export function emptyPayload(): CloudPayload {
  return {
    contacts: Array.from({ length: CONTACT_COUNT }, () => ({ name: "", phone: "" })),
    ownerName: "",
    policeNumber: "190",
  };
}

/**
 * Valida e limpa a entrada vinda do cliente: sempre devolve exatamente cinco
 * contatos, com tamanhos limitados e só caracteres de telefone. Lança se a forma
 * estiver errada.
 */
export function sanitizePayload(input: unknown): CloudPayload {
  const parsed = rawSchema.parse(input);
  const contacts = parsed.contacts.map((contact) => ({
    name: contact.name.trim().slice(0, NAME_MAX),
    phone: contact.phone
      .replace(/[^\d+()\-\s]/g, "")
      .trim()
      .slice(0, PHONE_MAX),
  }));
  while (contacts.length < CONTACT_COUNT) contacts.push({ name: "", phone: "" });
  return {
    contacts,
    ownerName: parsed.ownerName.trim().slice(0, OWNER_MAX),
    policeNumber: parsed.policeNumber.replace(/\D/g, "").slice(0, POLICE_MAX),
  };
}

/** Sem nenhum dado do usuário (o número da polícia padrão não conta). */
export function isEmptyPayload(payload: CloudPayload): boolean {
  return (
    payload.ownerName.trim() === "" &&
    payload.contacts.every((c) => c.name.trim() === "" && c.phone.trim() === "")
  );
}

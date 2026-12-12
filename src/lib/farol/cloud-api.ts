import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import { getSql } from "@/lib/db";
import { CONTACT_COUNT, emptyPayload, sanitizePayload, type CloudSnapshot } from "./cloud-schema";

/**
 * Funções de servidor dos dados do Farol. Todas passam pelo `authMiddleware`:
 * o dono vem SEMPRE da sessão verificada (`context.userId`), nunca do cliente.
 */

/** Lê contatos e perfil da conta do aparelho. `exists` = já há algo salvo. */
export const getFarolData = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<CloudSnapshot> => {
    const sql = await getSql();
    const profile = await sql<{ owner_name: string; police_number: string }>`
      select owner_name, police_number from farol_profile
      where user_id = ${context.userId}`;
    const rows = await sql<{ position: number; name: string; phone: string }>`
      select position, name, phone from farol_contacts
      where user_id = ${context.userId} order by position`;

    const snapshot = emptyPayload();
    for (const row of rows) {
      if (row.position >= 0 && row.position < CONTACT_COUNT) {
        snapshot.contacts[row.position] = { name: row.name, phone: row.phone };
      }
    }
    if (profile[0]) {
      snapshot.ownerName = profile[0].owner_name;
      snapshot.policeNumber = profile[0].police_number;
    }
    return { ...snapshot, exists: profile.length > 0 || rows.length > 0 };
  });

/**
 * Grava tudo de uma vez (cinco contatos + perfil) em UMA instrução SQL, então é
 * atômico: ou grava o conjunto inteiro ou nada.
 */
export const saveFarolData = createServerFn({ method: "POST" })
  .validator((input: unknown) => sanitizePayload(input))
  .middleware([authMiddleware])
  .handler(async ({ context, data }): Promise<{ ok: true }> => {
    const sql = await getSql();
    await sql.query(
      `with profile as (
         insert into farol_profile (user_id, owner_name, police_number, updated_at)
         values ($1::text, $2::text, $3::text, now())
         on conflict (user_id) do update
           set owner_name = excluded.owner_name,
               police_number = excluded.police_number,
               updated_at = now()
         returning 1
       )
       insert into farol_contacts (user_id, position, name, phone, updated_at)
       select $1::text, t.position, t.name, t.phone, now()
       from unnest($4::int[], $5::text[], $6::text[]) as t(position, name, phone)
       on conflict (user_id, position) do update
         set name = excluded.name, phone = excluded.phone, updated_at = now()`,
      [
        context.userId,
        data.ownerName,
        data.policeNumber,
        data.contacts.map((_, index) => index),
        data.contacts.map((contact) => contact.name),
        data.contacts.map((contact) => contact.phone),
      ],
    );
    return { ok: true };
  });

/**
 * Apaga a conta do aparelho e tudo que está ligado a ela (sessões, contatos,
 * perfil) — o `on delete cascade` das tabelas faz o resto.
 */
export const deleteFarolAccount = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<{ ok: true }> => {
    const sql = await getSql();
    await sql`delete from "user" where id = ${context.userId}`;
    return { ok: true };
  });

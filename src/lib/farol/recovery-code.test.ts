import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CODE_LENGTH,
  credentialsFromCode,
  formatRecoveryCode,
  newRecoveryCode,
  normalizeRecoveryCode,
} from "./recovery-code.ts";
import { emptyPayload, isEmptyPayload, sanitizePayload } from "./cloud-schema.ts";

test("código novo tem 36 caracteres válidos e é diferente a cada chamada", () => {
  const a = newRecoveryCode();
  const b = newRecoveryCode();
  assert.equal(a.length, CODE_LENGTH);
  assert.match(a, /^[0-9A-HJKMNP-TV-Z]+$/);
  assert.notEqual(a, b);
  assert.equal(normalizeRecoveryCode(a), a);
});

test("normaliza minúsculas, espaços, hífens e confusões O/I/L", () => {
  const code = "0123456789ABCDEFGHJKMNPQRSTVWXYZ0123".slice(0, CODE_LENGTH);
  assert.equal(normalizeRecoveryCode(formatRecoveryCode(code).toLowerCase()), code);
  assert.equal(normalizeRecoveryCode(code.replace(/0/g, "o").replace(/1/g, "l")), code);
  assert.equal(normalizeRecoveryCode(formatRecoveryCode(code).replace(/ /g, "-")), code);
});

test("rejeita código curto, longo ou com caractere fora do alfabeto", () => {
  const code = newRecoveryCode();
  assert.equal(normalizeRecoveryCode(code.slice(1)), null);
  assert.equal(normalizeRecoveryCode(code + "A"), null);
  assert.equal(normalizeRecoveryCode("U" + code.slice(1)), null);
  assert.equal(normalizeRecoveryCode(""), null);
});

test("credenciais: e-mail do domínio reservado e senha dentro do limite do Better Auth", () => {
  const { email, password } = credentialsFromCode(newRecoveryCode());
  assert.match(email, /^[0-9a-z]{10}@device\.farol\.invalid$/);
  assert.equal(password.length, 26);
});

test("sanitizePayload completa para 5 contatos e limpa os campos", () => {
  const result = sanitizePayload({
    contacts: [{ name: "  Ana  ", phone: "(11) 98888-7777 <script>" }],
    ownerName: "  Maria ",
    policeNumber: "1a9b0",
  });
  assert.equal(result.contacts.length, 5);
  assert.deepEqual(result.contacts[0], { name: "Ana", phone: "(11) 98888-7777" });
  assert.equal(result.ownerName, "Maria");
  assert.equal(result.policeNumber, "190");
});

test("sanitizePayload limita tamanhos e rejeita forma errada", () => {
  const long = sanitizePayload({
    contacts: [{ name: "x".repeat(100), phone: "1".repeat(100) }],
    ownerName: "y".repeat(100),
    policeNumber: "1".repeat(20),
  });
  assert.equal(long.contacts[0].name.length, 40);
  assert.equal(long.contacts[0].phone.length, 24);
  assert.equal(long.ownerName.length, 60);
  assert.equal(long.policeNumber.length, 8);
  assert.throws(() => sanitizePayload({ contacts: "x" }));
  assert.throws(() =>
    sanitizePayload({
      contacts: Array.from({ length: 6 }, () => ({ name: "", phone: "" })),
      ownerName: "",
      policeNumber: "",
    }),
  );
});

test("isEmptyPayload ignora o número da polícia padrão", () => {
  assert.equal(isEmptyPayload(emptyPayload()), true);
  const filled = emptyPayload();
  filled.contacts[2].phone = "11988887777";
  assert.equal(isEmptyPayload(filled), false);
});

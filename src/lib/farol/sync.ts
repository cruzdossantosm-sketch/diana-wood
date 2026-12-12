import { useEffect } from "react";
import { create } from "zustand";
import { deleteFarolAccount, getFarolData, saveFarolData } from "./cloud-api";
import { isEmptyPayload, type CloudPayload } from "./cloud-schema";
import { ensureDeviceSession, forgetDeviceAccount } from "./device-account";
import { five, useFarol } from "./store";

/**
 * Sincronização "local primeiro".
 *
 * O aparelho é a fonte da verdade para o botão de pânico: nada aqui bloqueia o
 * SOS. A nuvem guarda uma cópia para trocar de celular:
 *  - abriu o app: se o aparelho está vazio e a conta já tem dados, traz os dados;
 *    senão, envia o que está no aparelho;
 *  - editou: envia depois de uma pausa de digitação;
 *  - sem rede: tenta de novo quando a conexão voltar.
 */

export type SyncStatus = "idle" | "syncing" | "saved" | "offline";

export const useSyncStatus = create<{ status: SyncStatus; set: (s: SyncStatus) => void }>(
  (set) => ({ status: "idle", set: (status) => set({ status }) }),
);

const DEBOUNCE_MS = 800;

function snapshot(): CloudPayload {
  const { contacts, ownerName, policeNumber } = useFarol.getState();
  return { contacts: five(contacts), ownerName, policeNumber };
}

async function push(): Promise<void> {
  const { set } = useSyncStatus.getState();
  set("syncing");
  try {
    if ((await ensureDeviceSession()) !== "ready") throw new Error("sem sessão");
    await saveFarolData({ data: snapshot() });
    set("saved");
  } catch {
    set("offline");
  }
}

/** Traz os dados da conta para o aparelho, sobrescrevendo o que há aqui. */
export async function pullFromCloud(): Promise<boolean> {
  const remote = await getFarolData();
  if (!remote.exists) return false;
  useFarol.getState().replaceAll({
    contacts: remote.contacts,
    ownerName: remote.ownerName,
    policeNumber: remote.policeNumber,
  });
  // Quem restaura de outro celular já conhece o Farol: não repete a apresentação.
  useFarol.getState().setOnboarded(true);
  useSyncStatus.getState().set("saved");
  return true;
}

/** Apaga a conta e os dados na nuvem. Os contatos continuam neste aparelho. */
export async function deleteCloudAccount(): Promise<void> {
  await deleteFarolAccount();
  forgetDeviceAccount();
  useSyncStatus.getState().set("idle");
  // Cria uma conta nova, vazia, para o app continuar fazendo backup.
  void push();
}

/** Liga a sincronização. Chamar uma vez, dentro do componente raiz do app. */
export function useFarolSync(): void {
  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    // Enquanto a primeira conferência com a nuvem não termina, nada é enviado:
    // um aparelho com o armazenamento limpo não pode sobrescrever a cópia da
    // conta com contatos vazios antes de olhar o que já está salvo lá.
    let initialDone = false;

    const initial = async () => {
      useSyncStatus.getState().set("syncing");
      try {
        if ((await ensureDeviceSession()) !== "ready") throw new Error("sem sessão");
        const remote = await getFarolData();
        if (cancelled) return;
        if (remote.exists && isEmptyPayload(snapshot())) {
          await pullFromCloud();
        } else {
          await push();
        }
      } catch {
        if (!cancelled) useSyncStatus.getState().set("offline");
      } finally {
        initialDone = true;
      }
    };

    // Rehidrata o store (localStorage) antes de comparar com a nuvem.
    void Promise.resolve(useFarol.persist.rehydrate()).then(() => {
      if (!cancelled) void initial();
    });

    const unsubscribe = useFarol.subscribe((state, previous) => {
      const changed =
        state.contacts !== previous.contacts ||
        state.ownerName !== previous.ownerName ||
        state.policeNumber !== previous.policeNumber;
      if (!changed || !initialDone) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void push(), DEBOUNCE_MS);
    });

    const onOnline = () => {
      if (initialDone) void push();
    };
    window.addEventListener("online", onOnline);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener("online", onOnline);
      unsubscribe();
    };
  }, []);
}

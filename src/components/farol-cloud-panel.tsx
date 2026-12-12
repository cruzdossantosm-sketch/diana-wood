import { useEffect, useState } from "react";
import { toast } from "sonner";
import { readStoredCode, restoreFromCode } from "@/lib/farol/device-account";
import { formatRecoveryCode } from "@/lib/farol/recovery-code";
import {
  deleteCloudAccount,
  pullFromCloud,
  useSyncStatus,
  type SyncStatus,
} from "@/lib/farol/sync";

const field =
  "h-12 w-full rounded-2xl border border-muted/30 bg-bg px-4 text-base text-fg outline-none placeholder:text-muted/70";
const ghost =
  "inline-flex h-12 items-center justify-center rounded-full border border-muted/40 bg-transparent px-5 text-sm text-fg";

const STATUS_LABEL: Record<SyncStatus, string> = {
  idle: "Cópia na conta: aguardando",
  syncing: "Cópia na conta: salvando…",
  saved: "Cópia na conta: salva",
  offline: "Cópia na conta: sem conexão. Tentamos de novo quando voltar.",
};

/**
 * Backup na conta do aparelho + recuperação em outro celular.
 * `restoreOnly` (tela de boas-vindas): só o campo para restaurar.
 */
export function FarolCloudPanel({ restoreOnly = false }: { restoreOnly?: boolean }) {
  const status = useSyncStatus((state) => state.status);
  const [code, setCode] = useState<string | null>(null);
  const [shown, setShown] = useState(false);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setCode(readStoredCode());
  }, [status]);

  async function onRestore() {
    setBusy(true);
    try {
      const result = await restoreFromCode(input);
      if (result === "invalid-format") {
        toast("Código incompleto. Ele tem 36 letras e números.");
        return;
      }
      if (result === "not-found") {
        toast("Não encontramos esse código. Confira e tente de novo.");
        return;
      }
      if (result === "network") {
        toast("Sem conexão agora. Tente de novo em instantes.");
        return;
      }
      const found = await pullFromCloud();
      setInput("");
      setCode(readStoredCode());
      toast(found ? "Contatos recuperados." : "Conta encontrada, mas ainda sem contatos salvos.");
    } catch {
      toast("Não foi possível recuperar agora.");
    } finally {
      setBusy(false);
    }
  }

  async function onCopy() {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      toast("Código copiado.");
    } catch {
      toast("Não foi possível copiar. Anote o código na tela.");
    }
  }

  async function onDelete() {
    if (!window.confirm("Apagar a cópia na conta? Os contatos continuam neste celular.")) return;
    setBusy(true);
    try {
      await deleteCloudAccount();
      setShown(false);
      toast("Cópia apagada.");
    } catch {
      toast("Não foi possível apagar agora. Tente de novo.");
    } finally {
      setBusy(false);
    }
  }

  const restore = (
    <div>
      <label className="block text-sm text-muted" htmlFor="restore-code">
        Já usa o Farol em outro celular? Digite o código dele.
      </label>
      <input
        id="restore-code"
        className={`mt-2 ${field}`}
        value={input}
        placeholder="Código do outro celular"
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        onChange={(event) => setInput(event.target.value)}
      />
      <button
        type="button"
        className={`mt-2 ${ghost}`}
        disabled={busy || input.trim().length === 0}
        onClick={() => void onRestore()}
      >
        Recuperar meus contatos
      </button>
    </div>
  );

  if (restoreOnly) return restore;

  return (
    <section className="mt-8 border-t border-muted/25 pt-6" aria-label="Cópia na conta">
      <h2 className="font-display text-2xl leading-none tracking-widest text-fg">CÓPIA NA CONTA</h2>
      <p className="mt-3 text-pretty text-sm text-muted">
        Seus contatos ficam neste celular e também numa conta criada sozinha para ele, sem senha
        para lembrar. Se trocar de celular, use o código abaixo.
      </p>
      <p className="mt-3 text-sm text-fg" role="status">
        {STATUS_LABEL[status]}
      </p>

      {code ? (
        <div className="mt-4">
          <button
            type="button"
            className={ghost}
            onClick={() => setShown((value) => !value)}
            aria-expanded={shown}
          >
            {shown ? "Esconder código" : "Mostrar meu código"}
          </button>
          {shown ? (
            <>
              <p className="mt-3 break-all rounded-2xl border border-muted/30 px-4 py-3 font-mono text-base tracking-wider text-fg">
                {formatRecoveryCode(code)}
              </p>
              <p className="mt-2 text-pretty text-sm text-muted">
                Quem tiver este código acessa seus contatos. Guarde num lugar seguro e não mande em
                grupo.
              </p>
              <button type="button" className={`mt-2 ${ghost}`} onClick={() => void onCopy()}>
                Copiar código
              </button>
            </>
          ) : null}
        </div>
      ) : null}

      <div className="mt-6">{restore}</div>

      <button
        type="button"
        className="mt-6 min-h-11 text-left text-sm text-muted underline"
        disabled={busy}
        onClick={() => void onDelete()}
      >
        Apagar a cópia na conta
      </button>
    </section>
  );
}

import { useEffect, useRef, useState, type ReactNode } from "react";
import { toast, Toaster } from "sonner";
import {
  buildSmsHref,
  buildSosText,
  copyText,
  dispatchAlerts,
  policeDigits,
  toSmsAddress,
  type DispatchResult,
} from "@/lib/farol/alert";
import { formatAccuracy, formatBytes, formatClock, formatWhen, mapsUrl } from "@/lib/farol/format";
import { RECORD_MS, micMessage, startCapture, type ActiveCapture } from "@/lib/farol/recorder";
import {
  canShareAudio,
  deleteRecording,
  downloadRecording,
  listRecordings,
  saveRecording,
  saveToPersonalCloud,
  type StoredRecording,
} from "@/lib/farol/recordings";
import { five, useFarol, type Contact } from "@/lib/farol/store";
import { useFarolSync } from "@/lib/farol/sync";
import { FarolCloudPanel } from "@/components/farol-cloud-panel";

type Phase = "idle" | "live" | "done";
type GpsState = "idle" | "buscando" | "ok" | "negado" | "falhou";
type Fix = { lat: number; lng: number; accuracy: number };
type EndReason = "saved" | "cancelled" | "empty" | "error" | null;

type Session = {
  startedAt: number;
  endsAt: number;
  dispatch: DispatchResult;
  text: string;
  lat: number | null;
  lng: number | null;
  smsHadLocation: boolean;
};

const btnPrimary =
  "inline-flex h-14 w-full items-center justify-center rounded-full bg-signal px-6 text-base font-medium text-fg";
const btnGhost =
  "inline-flex h-14 w-full items-center justify-center rounded-full border border-muted/40 bg-transparent px-6 text-base text-fg";
const btnLight =
  "inline-flex h-12 items-center justify-center rounded-full bg-fg px-5 text-sm font-medium text-bg";
const fieldClass =
  "h-12 w-full rounded-2xl border border-muted/30 bg-bg px-4 text-base text-fg outline-none placeholder:text-muted/70";

function TickMarks() {
  const marks = [];
  for (let i = 0; i < 60; i += 1) {
    const angle = (i / 60) * Math.PI * 2 - Math.PI / 2;
    const long = i % 5 === 0;
    const inner = long ? 100 : 106;
    const outer = 114;
    marks.push(
      <line
        key={i}
        x1={120 + Math.cos(angle) * inner}
        y1={120 + Math.sin(angle) * inner}
        x2={120 + Math.cos(angle) * outer}
        y2={120 + Math.sin(angle) * outer}
        stroke="currentColor"
        strokeWidth={long ? 1.4 : 0.7}
      />,
    );
  }
  return <g className="text-muted">{marks}</g>;
}

function Shell({ wide, children }: { wide?: boolean; children: ReactNode }) {
  return (
    <main
      className={`shell mx-auto flex min-h-dvh w-full flex-col ${wide ? "max-w-5xl" : "max-w-md"}`}
    >
      {children}
    </main>
  );
}

function useObjectUrl(blob: Blob | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) {
      setUrl(null);
      return;
    }
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url;
}

export function FarolApp() {
  const contacts = five(useFarol((state) => state.contacts));
  const ownerName = useFarol((state) => state.ownerName);
  const policeNumber = useFarol((state) => state.policeNumber);
  const training = useFarol((state) => state.training);
  const onboarded = useFarol((state) => state.onboarded);
  const setContact = useFarol((state) => state.setContact);
  const setOwnerName = useFarol((state) => state.setOwnerName);
  const setPoliceNumber = useFarol((state) => state.setPoliceNumber);
  const setTraining = useFarol((state) => state.setTraining);
  const setOnboarded = useFarol((state) => state.setOnboarded);

  const [view, setView] = useState<"home" | "contacts" | "archive">("home");
  const [phase, setPhase] = useState<Phase>("idle");
  const [gpsState, setGpsState] = useState<GpsState>("idle");
  const [fix, setFix] = useState<Fix | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [recording, setRecording] = useState(false);
  const [micPending, setMicPending] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<StoredRecording | null>(null);
  const [endReason, setEndReason] = useState<EndReason>(null);
  const [recordings, setRecordings] = useState<StoredRecording[]>([]);
  const [count, setCount] = useState(0);

  const phaseRef = useRef<Phase>("idle");
  const fixRef = useRef<Fix | null>(null);
  const watchRef = useRef<number | null>(null);
  const captureRef = useRef<ActiveCapture | null>(null);
  const captureGen = useRef(0);
  const cancelRef = useRef(false);
  const wakeRef = useRef<WakeLockSentinel | null>(null);
  const fireRef = useRef<() => void>(() => {});

  const ready = contacts.filter((contact) => toSmsAddress(contact.phone)).length;
  const police = policeDigits(policeNumber);

  function movePhase(next: Phase) {
    phaseRef.current = next;
    setPhase(next);
  }

  function ensureGps(force = false) {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsState("falhou");
      return;
    }
    if (watchRef.current != null) {
      if (!force) return;
      navigator.geolocation.clearWatch(watchRef.current);
      watchRef.current = null;
    }
    setGpsState((current) => (current === "ok" ? current : "buscando"));
    watchRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const next = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        };
        fixRef.current = next;
        setFix((prev) => {
          if (
            prev &&
            Math.abs(prev.lat - next.lat) < 0.00005 &&
            Math.abs(prev.lng - next.lng) < 0.00005 &&
            Math.abs(prev.accuracy - next.accuracy) < 15
          ) {
            return prev;
          }
          return next;
        });
        setGpsState("ok");
      },
      (err) => {
        setGpsState(err.code === err.PERMISSION_DENIED ? "negado" : "falhou");
      },
      { enableHighAccuracy: true, maximumAge: 15000, timeout: 20000 },
    );
  }

  async function refreshList() {
    try {
      const all = await listRecordings();
      setRecordings(all);
      setCount(all.length);
    } catch {
      /* the archive screen explains an empty list */
    }
  }

  async function beginCapture() {
    const gen = ++captureGen.current;
    setMicPending(true);
    setMicError(null);
    setRecording(false);
    setEndReason(null);
    let wake: WakeLockSentinel | null = null;
    try {
      wake = (await navigator.wakeLock?.request("screen")) ?? null;
    } catch {
      wake = null;
    }
    if (captureGen.current !== gen) {
      void wake?.release();
      return;
    }
    wakeRef.current = wake;

    try {
      const capture = await startCapture();
      if (captureGen.current !== gen || cancelRef.current) {
        capture.stop();
      }
      captureRef.current = capture;
      const startedAt = Date.now();
      setMicPending(false);
      setRecording(true);
      setSession((current) =>
        current ? { ...current, startedAt, endsAt: startedAt + RECORD_MS } : current,
      );
      const result = await capture.finished;
      if (captureRef.current === capture) captureRef.current = null;
      void wake?.release().catch(() => undefined);
      if (captureGen.current !== gen) return;
      setRecording(false);
      setSaving(false);
      if (cancelRef.current && result.durationMs < 1500) {
        setSaved(null);
        setEndReason("cancelled");
        movePhase("done");
        return;
      }
      if (result.blob.size < 32) {
        setMicError("A gravação ficou vazia.");
        setEndReason("empty");
        movePhase("done");
        return;
      }
      try {
        const here = fixRef.current;
        const stored = await saveRecording({
          blob: result.blob,
          mime: result.mime,
          durationMs: result.durationMs,
          lat: here?.lat ?? null,
          lng: here?.lng ?? null,
        });
        if (captureGen.current !== gen) return;
        setSaved(stored);
        setEndReason("saved");
        movePhase("done");
        downloadRecording(stored);
        await refreshList();
      } catch {
        if (captureGen.current !== gen) return;
        setMicError("Não coube mais áudio neste celular. Libere espaço e tente de novo.");
        setEndReason("error");
        movePhase("done");
      }
    } catch (error) {
      if (captureGen.current !== gen) return;
      setMicPending(false);
      setRecording(false);
      setSaving(false);
      setMicError(micMessage(error));
    }
  }

  fireRef.current = () => {
    if (phaseRef.current !== "idle") return;
    const state = useFarol.getState();
    const people = five(state.contacts);
    cancelRef.current = false;
    const current = fixRef.current;
    const when = new Date();
    const text = buildSosText({
      ownerName: state.ownerName,
      lat: current?.lat ?? null,
      lng: current?.lng ?? null,
      when,
    });
    const dispatch = dispatchAlerts({
      training: state.training,
      phones: people.map((contact) => contact.phone),
      body: text,
      police: state.policeNumber,
    });
    void copyText(text);
    try {
      navigator.vibrate?.([40, 30, 40, 30, 120]);
    } catch {
      /* vibration is optional */
    }
    setSaved(null);
    setMicError(null);
    setEndReason(null);
    setSession({
      startedAt: when.getTime(),
      endsAt: 0,
      dispatch,
      text,
      lat: current?.lat ?? null,
      lng: current?.lng ?? null,
      smsHadLocation: current != null,
    });
    movePhase("live");
    void beginCapture();
  };

  useFarolSync();

  useEffect(() => {
    void useFarol.persist.rehydrate();
    void refreshList();
    return () => {
      if (watchRef.current != null) navigator.geolocation.clearWatch(watchRef.current);
    };
  }, []);

  useEffect(() => {
    if (!onboarded || phase !== "idle") return;
    ensureGps();
  }, [onboarded, phase]);

  useEffect(() => {
    if (phase !== "live") return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [phase]);

  useEffect(() => {
    if (phase !== "live") return;
    const onVis = () => {
      if (document.visibilityState !== "visible") return;
      void navigator.wakeLock
        ?.request("screen")
        .then((lock) => {
          wakeRef.current = lock;
        })
        .catch(() => undefined);
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [phase]);

  useEffect(() => {
    setSession((current) => {
      if (!current) return current;
      const lat = fix?.lat ?? null;
      const lng = fix?.lng ?? null;
      const text = buildSosText({
        ownerName,
        lat,
        lng,
        when: new Date(current.startedAt),
      });
      if (current.lat === lat && current.lng === lng && current.text === text) return current;
      return { ...current, lat, lng, text };
    });
  }, [fix, ownerName]);

  function endEarly() {
    setSaving(true);
    if (captureRef.current) {
      captureRef.current.stop();
      return;
    }
    cancelRef.current = true;
    if (!micPending) {
      setSaving(false);
      setEndReason(micError ? "error" : "cancelled");
      movePhase("done");
    }
  }

  function retryMic() {
    cancelRef.current = false;
    movePhase("live");
    void beginCapture();
  }

  function skipAudio() {
    cancelRef.current = true;
    captureGen.current += 1;
    captureRef.current?.stop();
    captureRef.current = null;
    setRecording(false);
    setMicPending(false);
    setSaving(false);
    setEndReason("error");
    movePhase("done");
  }

  function goHome() {
    movePhase("idle");
    setSession(null);
    setRecording(false);
    setMicPending(false);
    setSaving(false);
    setMicError(null);
    setEndReason(null);
    setView("home");
  }

  async function onCloud(rec: StoredRecording) {
    try {
      const result = await saveToPersonalCloud(rec);
      if (result === "shared") {
        toast("Escolha Drive, iCloud, Dropbox ou Arquivos. A conta é sua.");
      } else if (result === "downloaded") {
        toast("Áudio baixado neste aparelho. Envie o arquivo para a sua nuvem.");
      } else {
        toast("O áudio continua guardado neste celular.");
      }
    } catch {
      toast("Não deu para abrir a nuvem. O áudio segue neste celular.");
    }
  }

  async function onDelete(id: string) {
    try {
      await deleteRecording(id);
      if (saved?.id === id) setSaved(null);
      await refreshList();
    } catch {
      toast("Não foi possível apagar esta gravação.");
    }
  }

  const shareReady = phase === "done" && canShareAudio();

  return (
    <>
      <Toaster
        theme="dark"
        position="top-center"
        toastOptions={{
          style: {
            background: "var(--color-surface)",
            color: "var(--color-fg)",
            border: "1px solid color-mix(in srgb, var(--color-muted) 35%, transparent)",
          },
        }}
      />
      {phase !== "idle" && session ? (
        <LiveScreen
          session={session}
          training={training}
          police={police}
          contacts={contacts}
          recording={recording}
          micPending={micPending}
          micError={micError}
          saving={saving}
          now={now}
          gpsState={gpsState}
          accuracy={fix?.accuracy ?? null}
          saved={saved}
          endReason={endReason}
          shareReady={shareReady}
          onCopy={() => {
            void copyText(session.text).then((ok) => {
              toast(ok ? "Mensagem copiada." : "Não foi possível copiar.");
            });
          }}
          onEnd={endEarly}
          onRetry={retryMic}
          onSkip={skipAudio}
          onHome={goHome}
          onCloud={(rec) => void onCloud(rec)}
          onMarkSent={() => {
            setSession((current) => (current ? { ...current, smsHadLocation: true } : current));
          }}
        />
      ) : view === "contacts" ? (
        <ContactsScreen
          contacts={contacts}
          ownerName={ownerName}
          policeNumber={policeNumber}
          training={training}
          onBack={() => setView("home")}
          onContact={setContact}
          onOwner={setOwnerName}
          onPolice={setPoliceNumber}
          onTraining={setTraining}
          onHelp={() => setOnboarded(false)}
        />
      ) : view === "archive" ? (
        <ArchiveScreen
          recordings={recordings}
          onBack={() => setView("home")}
          onCloud={(rec) => void onCloud(rec)}
          onDelete={(id) => void onDelete(id)}
          shareReady={canShareAudio()}
        />
      ) : !onboarded ? (
        <Onboarding
          onReal={() => {
            setTraining(false);
            setOnboarded(true);
          }}
          onTrain={() => {
            setTraining(true);
            setOnboarded(true);
          }}
        />
      ) : (
        <HomeScreen
          training={training}
          ready={ready}
          police={police}
          count={count}
          gpsState={gpsState}
          onTrain={() => setTraining(true)}
          onReal={() => setTraining(false)}
          onContacts={() => setView("contacts")}
          onArchive={() => {
            void refreshList();
            setView("archive");
          }}
          onGps={() => ensureGps(true)}
          onPanic={() => {
            ensureGps();
            fireRef.current();
          }}
        />
      )}
    </>
  );
}

function Onboarding({ onReal, onTrain }: { onReal: () => void; onTrain: () => void }) {
  return (
    <Shell wide>
      <div className="grid w-full gap-x-16 gap-y-8 md:grid-cols-2 md:items-start">
        <div className="md:col-start-1 md:row-start-1">
          <div className="grid size-14 place-items-center rounded-full border border-signal">
            <span className="size-4 rounded-full bg-signal" />
          </div>
          <p className="mt-6 font-display text-5xl leading-none tracking-widest text-fg">FAROL</p>
          <h1 className="mt-4 max-w-xl text-balance text-3xl font-medium leading-tight text-fg md:text-4xl">
            Um toque avisa, liga e grava neste celular.
          </h1>
          <p className="mt-4 max-w-xl text-pretty text-base text-muted">
            Para quem precisa pedir socorro sem procurar número, sem digitar endereço e sem
            depender de outra pessoa apertar o gravador.
          </p>
        </div>
        <ol className="md:col-start-2 md:row-span-2 md:row-start-1 md:self-center">
          <Step
            n="01"
            title="SMS com a localização"
            body="Até cinco números salvos neste celular recebem um mapa de onde você está."
          />
          <Step
            n="02"
            title="Ligação para a polícia"
            body="O discador abre no 190, ou no número que você definir."
          />
          <Step
            n="03"
            title="Cinco minutos de áudio"
            body="Depois da mensagem, o microfone deste celular grava por cinco minutos. O arquivo fica no aparelho e é salvo na nuvem da sua conta — Drive, iCloud ou Arquivos. O Farol não guarda esse áudio."
          />
        </ol>
        <div className="flex flex-col gap-3 md:col-start-1 md:row-start-2">
          <p className="max-w-xl text-pretty text-sm text-muted">
            No celular, o Mensagens e o discador pedem confirmação. Uma página não consegue
            mandar SMS nem ligar em silêncio — e a gravação precisa desta tela aberta.
          </p>
          <button type="button" className={btnPrimary} onClick={onReal}>
            É uma emergência de verdade
          </button>
          <button type="button" className={btnGhost} onClick={onTrain}>
            Quero só treinar
          </button>
          <details className="mt-2">
            <summary className="min-h-11 cursor-pointer py-3 text-sm text-muted underline">
              Já uso o Farol em outro celular
            </summary>
            <div className="mt-2">
              <FarolCloudPanel restoreOnly />
            </div>
          </details>
        </div>
      </div>
    </Shell>
  );
}

function Step({ n, title, body }: { n: string; title: string; body: string }) {
  return (
    <li className="flex gap-5 border-t border-muted/25 py-5 last:border-b">
      <span className="font-display text-4xl leading-none text-signal tabular-nums">{n}</span>
      <div>
        <p className="text-lg text-fg">{title}</p>
        <p className="mt-1 text-pretty text-sm text-muted">{body}</p>
      </div>
    </li>
  );
}

function HomeScreen({
  training,
  ready,
  police,
  count,
  gpsState,
  onTrain,
  onReal,
  onContacts,
  onArchive,
  onGps,
  onPanic,
}: {
  training: boolean;
  ready: number;
  police: string;
  count: number;
  gpsState: GpsState;
  onTrain: () => void;
  onReal: () => void;
  onContacts: () => void;
  onArchive: () => void;
  onGps: () => void;
  onPanic: () => void;
}) {
  const gpsLabel =
    gpsState === "ok"
      ? "Localização pronta"
      : gpsState === "buscando"
        ? "Lendo localização…"
        : gpsState === "negado"
          ? "Localização bloqueada"
          : gpsState === "falhou"
            ? "Sem sinal de GPS"
            : "Preparar localização";

  return (
    <Shell>
      <header className="flex items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl leading-none tracking-widest text-fg">FAROL</h1>
          <p className="mt-2 text-sm text-muted">Pedido de socorro</p>
        </div>
        <button
          type="button"
          onClick={onContacts}
          className="grid size-11 place-items-center rounded-full border border-muted/30 text-sm text-fg"
        >
          {ready}/5
          <span className="sr-only">Abrir contatos</span>
        </button>
      </header>

      {training ? (
        <div className="mt-5 flex items-center justify-between gap-3 rounded-2xl border border-muted/30 px-4 py-3">
          <p className="text-sm text-fg">Modo treino. Nada é enviado.</p>
          <button type="button" className="shrink-0 text-sm text-fg underline" onClick={onReal}>
            Ativar de verdade
          </button>
        </div>
      ) : null}

      <div className="flex flex-1 flex-col items-center justify-center py-8">
        <button
          type="button"
          className="sos-hit relative grid size-64 place-items-center rounded-full"
          aria-label="Pedir socorro"
          aria-describedby="sos-hint"
          onClick={onPanic}
        >
          <svg className="pointer-events-none absolute inset-0 size-full" viewBox="0 0 240 240" aria-hidden>
            <TickMarks />
            <circle
              className="hold-progress"
              cx="120"
              cy="120"
              r="92"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
            />
          </svg>
          <span className="grid size-44 place-items-center rounded-full bg-signal text-fg">
            <span className="font-display text-6xl font-bold leading-none tracking-widest">SOS</span>
          </span>
        </button>
        <p id="sos-hint" className="mt-6 max-w-xs text-center text-pretty text-sm text-muted">
          Um toque. A mensagem sai, a polícia é chamada e este celular grava por 5 minutos.
        </p>
        <p className="mt-3 max-w-xs text-center text-pretty text-sm text-fg">
          {training
            ? "No treino nada é enviado. O microfone grava mesmo assim, para você testar o arquivo."
            : `Avisa ${ready === 1 ? "1 contato" : `${ready} contatos`}, liga para ${police} e guarda o áudio neste aparelho.`}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted">
        <span>{ready}/5 contatos</span>
        <span aria-hidden="true">·</span>
        <span>{police}</span>
        <span aria-hidden="true">·</span>
        {gpsState === "ok" ? (
          <span>Localização pronta</span>
        ) : (
          <button type="button" className="text-fg underline" onClick={onGps}>
            {gpsLabel}
          </button>
        )}
      </div>
      <div className="mt-3 flex gap-2 border-t border-muted/25 pt-3">
        <button type="button" className="min-h-11 flex-1 text-left text-sm text-fg" onClick={onContacts}>
          Contatos
        </button>
        <button type="button" className="min-h-11 flex-1 text-right text-sm text-fg" onClick={onArchive}>
          Gravações · {count}
        </button>
      </div>
      {!training ? (
        <button type="button" className="mt-1 min-h-11 text-left text-sm text-muted underline" onClick={onTrain}>
          Treinar sem ligar
        </button>
      ) : null}
    </Shell>
  );
}

function ContactsScreen({
  contacts,
  ownerName,
  policeNumber,
  training,
  onBack,
  onContact,
  onOwner,
  onPolice,
  onTraining,
  onHelp,
}: {
  contacts: Contact[];
  ownerName: string;
  policeNumber: string;
  training: boolean;
  onBack: () => void;
  onContact: (index: number, patch: Partial<Contact>) => void;
  onOwner: (value: string) => void;
  onPolice: (value: string) => void;
  onTraining: (value: boolean) => void;
  onHelp: () => void;
}) {
  return (
    <Shell>
      <header className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Voltar"
          className="grid size-11 place-items-center rounded-full border border-muted/30 text-lg text-fg"
        >
          ←
        </button>
        <h1 className="font-display text-4xl leading-none tracking-widest text-fg">CONTATOS</h1>
      </header>
      <p className="mt-4 text-pretty text-sm text-muted">
        Estes números recebem o SMS com o mapa. Ficam neste celular e numa cópia na sua conta, para recuperar em outro celular. Inclua o DDD.
      </p>

      <label className="mt-6 block text-sm text-muted" htmlFor="owner-name">
        Seu nome na mensagem
      </label>
      <input
        id="owner-name"
        className={`mt-2 ${fieldClass}`}
        value={ownerName}
        placeholder="Como te chamar no alerta"
        autoComplete="name"
        onChange={(event) => onOwner(event.target.value)}
      />

      <ol className="mt-4">
        {contacts.map((contact, index) => {
          const valid = Boolean(toSmsAddress(contact.phone));
          const short = contact.phone.trim().length > 0 && !valid;
          return (
            <li key={index} className="border-t border-muted/25 py-4">
              <div className="mb-3 flex items-baseline justify-between">
                <span className="font-display text-2xl leading-none text-signal tabular-nums">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="text-sm text-muted">{valid ? "pronto" : "vazio"}</span>
              </div>
              <input
                className={fieldClass}
                value={contact.name}
                placeholder="Nome"
                autoComplete="name"
                aria-label={`Nome do contato ${index + 1}`}
                onChange={(event) => onContact(index, { name: event.target.value })}
              />
              <input
                className={`mt-2 ${fieldClass}`}
                value={contact.phone}
                placeholder="11988887777"
                inputMode="tel"
                autoComplete="tel"
                aria-label={`Telefone do contato ${index + 1}`}
                onChange={(event) => onContact(index, { phone: event.target.value })}
              />
              {short ? (
                <p className="mt-2 text-sm text-signal">Número incompleto. Use DDD + telefone.</p>
              ) : null}
            </li>
          );
        })}
      </ol>

      <label className="mt-2 block text-sm text-muted" htmlFor="police-number">
        Número da polícia
      </label>
      <input
        id="police-number"
        className={`mt-2 ${fieldClass}`}
        value={policeNumber}
        placeholder="190"
        inputMode="tel"
        autoComplete="off"
        onChange={(event) => onPolice(event.target.value)}
      />
      <p className="mt-2 text-pretty text-sm text-muted">
        190 é a Polícia Militar na maior parte do Brasil. O SMS usa o chip deste celular e a
        operadora pode cobrar.
      </p>

      <button
        type="button"
        role="switch"
        aria-checked={training}
        onClick={() => onTraining(!training)}
        className="mt-6 flex h-14 w-full items-center justify-between rounded-2xl border border-muted/30 px-4 text-left"
      >
        <span>
          <span className="block text-base text-fg">Modo treino</span>
          <span className="block text-sm text-muted">Não liga e não manda SMS</span>
        </span>
        <span
          className={`flex h-7 w-12 items-center rounded-full px-1 ${training ? "justify-end bg-fg" : "justify-start bg-muted/30"}`}
        >
          <span className={`size-5 rounded-full ${training ? "bg-bg" : "bg-fg"}`} />
        </span>
      </button>

      <FarolCloudPanel />

      <button type="button" className="mt-6 min-h-11 text-left text-sm text-muted underline" onClick={onHelp}>
        Ler de novo como o Farol funciona
      </button>
      <div className="h-6" />
    </Shell>
  );
}

function ArchiveScreen({
  recordings,
  onBack,
  onCloud,
  onDelete,
  shareReady,
}: {
  recordings: StoredRecording[];
  onBack: () => void;
  onCloud: (rec: StoredRecording) => void;
  onDelete: (id: string) => void;
  shareReady: boolean;
}) {
  return (
    <Shell>
      <header className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Voltar"
          className="grid size-11 place-items-center rounded-full border border-muted/30 text-lg text-fg"
        >
          ←
        </button>
        <h1 className="font-display text-4xl leading-none tracking-widest text-fg">GRAVAÇÕES</h1>
      </header>
      <p className="mt-4 text-pretty text-sm text-muted">
        O áudio foi gravado neste celular. Envie a cópia para a nuvem da sua conta quando quiser.
        O Farol não recebe esse arquivo.
      </p>
      {recordings.length === 0 ? (
        <p className="mt-10 text-pretty text-base text-fg">
          Nenhuma gravação ainda. Depois de um pedido de socorro, o áudio aparece aqui.
        </p>
      ) : (
        <ul className="mt-4">
          {recordings.map((rec) => (
            <RecordingRow
              key={rec.id}
              rec={rec}
              shareReady={shareReady}
              onCloud={onCloud}
              onDelete={onDelete}
            />
          ))}
        </ul>
      )}
    </Shell>
  );
}

function RecordingRow({
  rec,
  shareReady,
  onCloud,
  onDelete,
}: {
  rec: StoredRecording;
  shareReady: boolean;
  onCloud: (rec: StoredRecording) => void;
  onDelete: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [armed, setArmed] = useState(false);
  const url = useObjectUrl(open ? rec.blob : null);

  return (
    <li className="border-t border-muted/25 py-4">
      <p className="text-base text-fg">{formatWhen(rec.createdAt)}</p>
      <p className="text-sm text-muted tabular-nums">
        {formatClock(rec.durationMs)} · {formatBytes(rec.bytes)}
      </p>
      {rec.lat != null && rec.lng != null ? (
        <a
          className="mt-1 inline-flex min-h-11 items-center text-sm text-fg underline"
          href={mapsUrl(rec.lat, rec.lng)}
          target="_blank"
          rel="noreferrer"
        >
          Ver mapa do alerta
        </a>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={btnLight} onClick={() => onCloud(rec)}>
          {shareReady ? "Salvar na minha nuvem" : "Baixar neste aparelho"}
        </button>
        <button
          type="button"
          className="inline-flex h-12 items-center justify-center rounded-full border border-muted/40 px-5 text-sm text-fg"
          onClick={() => setOpen((value) => !value)}
        >
          {open ? "Fechar" : "Ouvir"}
        </button>
        <button
          type="button"
          className="inline-flex h-12 items-center justify-center rounded-full px-4 text-sm text-muted"
          onClick={() => {
            if (!armed) {
              setArmed(true);
              return;
            }
            onDelete(rec.id);
          }}
        >
          {armed ? "Confirmar apagar" : "Apagar"}
        </button>
      </div>
      {open && url ? <audio className="mt-3 w-full" controls src={url} preload="none" /> : null}
    </li>
  );
}

function LiveScreen({
  session,
  training,
  police,
  contacts,
  recording,
  micPending,
  micError,
  saving,
  now,
  gpsState,
  accuracy,
  saved,
  endReason,
  shareReady,
  onCopy,
  onEnd,
  onRetry,
  onSkip,
  onHome,
  onCloud,
  onMarkSent,
}: {
  session: Session;
  training: boolean;
  police: string;
  contacts: Contact[];
  recording: boolean;
  micPending: boolean;
  micError: string | null;
  saving: boolean;
  now: number;
  gpsState: GpsState;
  accuracy: number | null;
  saved: StoredRecording | null;
  endReason: EndReason;
  shareReady: boolean;
  onCopy: () => void;
  onEnd: () => void;
  onRetry: () => void;
  onSkip: () => void;
  onHome: () => void;
  onCloud: (rec: StoredRecording) => void;
  onMarkSent: () => void;
}) {
  if (session && phaseDone(endReason)) {
    return (
      <DoneScreen
        session={session}
        training={training}
        saved={saved}
        endReason={endReason}
        micError={micError}
        shareReady={shareReady}
        onHome={onHome}
        onRetry={onRetry}
        onCloud={onCloud}
        onCopy={onCopy}
      />
    );
  }

  const remaining = Math.max(0, (session.endsAt || 0) - now);
  const elapsed = session.endsAt ? Math.min(RECORD_MS, Math.max(0, now - session.startedAt)) : 0;
  const pct = session.endsAt ? Math.min(100, (elapsed / RECORD_MS) * 100) : 0;
  const individuals = contacts
    .map((contact, index) => {
      const address = toSmsAddress(contact.phone);
      if (!address) return null;
      return {
        href: buildSmsHref([address], session.text),
        label: contact.name.trim() || `Contato ${index + 1}`,
      };
    })
    .filter((item): item is { href: string; label: string } => Boolean(item));
  const groupHref =
    session.dispatch.recipients.length > 0
      ? buildSmsHref(session.dispatch.recipients, session.text)
      : null;
  const showResend =
    !training && !session.smsHadLocation && session.lat != null && session.dispatch.mode !== "training";

  const where =
    session.lat != null && session.lng != null
      ? `${session.lat.toFixed(5)}, ${session.lng.toFixed(5)}`
      : gpsState === "buscando"
        ? "Buscando…"
        : "Indisponível";

  return (
    <Shell>
      <p className="sr-only" aria-live="polite">
        {recording ? `Gravando. Faltam ${formatClock(remaining)}.` : micPending ? "Abrindo o microfone." : "Alerta em curso."}
      </p>
      <div className="flex items-center gap-3">
        <span className={`size-2.5 rounded-full bg-signal ${recording ? "rec-dot" : ""}`} />
        <p className="font-display text-2xl tracking-widest text-fg">
          {training ? "TREINO" : recording ? "GRAVANDO" : "ALERTA"}
        </p>
      </div>
      <p className="mt-6 font-display text-6xl leading-none text-fg tabular-nums">
        {recording ? formatClock(remaining) : micPending ? "Microfone" : micError ? "Sem áudio" : "Alerta"}
      </p>
      <div className="mt-4 h-1 w-full overflow-hidden rounded-full bg-muted/20">
        <div className="h-full bg-signal" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-4 text-pretty text-sm text-muted">
        {training
          ? "Nada foi enviado. O microfone deste celular grava por 5 minutos. Pode encerrar antes para testar o arquivo."
          : "Mensagem disparada. Este celular está gravando por 5 minutos. Deixe a tela aberta — se o Mensagens ou o discador abrir, confirme e volte. No fim, o áudio fica neste aparelho e na nuvem da sua conta."}
      </p>

      {showResend ? (
        <p className="mt-4 text-pretty text-sm text-fg">
          A localização chegou depois do primeiro SMS. Envie de novo para incluir o mapa.
        </p>
      ) : null}

      {micError ? <p className="mt-4 text-pretty text-sm text-signal">{micError}</p> : null}

      <div className="mt-6 flex flex-col gap-3">
        {!training && (
          <a className={btnPrimary} href={`tel:${police}`}>
            Ligar para {police}
          </a>
        )}
        {!training && groupHref ? (
          <a className={btnGhost} href={groupHref} onClick={onMarkSent}>
            Abrir SMS para os contatos
          </a>
        ) : null}
        {recording ? (
          <button type="button" className={btnGhost} onClick={onEnd} disabled={saving}>
            {saving ? "Guardando…" : "Encerrar e guardar"}
          </button>
        ) : null}
        {micError ? (
          <>
            <button type="button" className={btnGhost} onClick={onRetry}>
              Tentar o microfone de novo
            </button>
            <button type="button" className="min-h-11 text-sm text-muted underline" onClick={onSkip}>
              Seguir sem áudio
            </button>
          </>
        ) : null}
      </div>

      <dl className="mt-8">
        <StatusRow label="Localização" value={accuracy != null && session.lat != null ? `${where} ${formatAccuracy(accuracy)}` : where} />
        <StatusRow
          label="Mensagem"
          value={
            training
              ? "Treino — nada enviado"
              : session.dispatch.mode === "desktop"
                ? "Toque em abrir SMS"
                : session.dispatch.smsOpened
                  ? "Aberta no Mensagens"
                  : "Sem números salvos"
          }
        />
        <StatusRow
          label="Polícia"
          value={training ? "Treino — ninguém foi ligado" : session.dispatch.mode === "desktop" ? "Toque em ligar" : `Discador do ${police}`}
        />
        <StatusRow
          label="Microfone"
          value={recording ? "Gravando neste celular" : micPending ? "Pedindo permissão" : micError ? "Falhou" : "Aguardando"}
        />
      </dl>

      <div className="mt-6 rounded-2xl bg-surface px-4 py-3">
        <p className="sos-copy text-pretty text-sm text-fg">{session.text}</p>
      </div>
      <button type="button" className="mt-3 min-h-11 text-left text-sm text-fg underline" onClick={onCopy}>
        Copiar mensagem
      </button>

      {!training && individuals.length > 0 ? (
        <details className="mt-4 border-t border-muted/25 pt-4">
          <summary className="min-h-11 text-sm text-fg">Enviar um a um</summary>
          <div className="mt-2 flex flex-col gap-2">
            {individuals.map((item) => (
              <a key={item.href + item.label} className={btnGhost} href={item.href}>
                SMS · {item.label}
              </a>
            ))}
          </div>
          <p className="mt-2 text-pretty text-sm text-muted">
            No iPhone o Mensagens às vezes aceita um número por vez.
          </p>
        </details>
      ) : null}
      <div className="h-6" />
    </Shell>
  );
}

function phaseDone(endReason: EndReason) {
  return endReason != null;
}

function DoneScreen({
  session,
  training,
  saved,
  endReason,
  micError,
  shareReady,
  onHome,
  onRetry,
  onCloud,
  onCopy,
}: {
  session: Session;
  training: boolean;
  saved: StoredRecording | null;
  endReason: EndReason;
  micError: string | null;
  shareReady: boolean;
  onHome: () => void;
  onRetry: () => void;
  onCloud: (rec: StoredRecording) => void;
  onCopy: () => void;
}) {
  const url = useObjectUrl(saved?.blob ?? null);
  const headline =
    endReason === "saved" && saved
      ? "Áudio guardado neste celular"
      : endReason === "cancelled"
        ? "Gravação encerrada"
        : "Sem arquivo de áudio";

  return (
    <Shell>
      <p className="font-display text-2xl tracking-widest text-fg">{training ? "TREINO" : "FAROL"}</p>
      <h1 className="mt-4 text-balance text-3xl font-medium leading-tight text-fg">{headline}</h1>
      {saved ? (
        <>
          <p className="mt-3 text-sm text-muted tabular-nums">
            {formatClock(saved.durationMs)} · {formatBytes(saved.bytes)}
          </p>
          <p className="mt-4 text-pretty text-base text-fg">
            O áudio de 5 minutos já está neste celular
            {shareReady
              ? " e o download foi pedido para a pasta de arquivos do aparelho. Toque abaixo para mandar a cópia ao Drive, iCloud ou Arquivos — a conta é a sua. O Farol não fica com o áudio."
              : ". Baixe o arquivo e envie para a nuvem da sua conta pelo app Arquivos, Drive ou iCloud."}
          </p>
          <button type="button" className={`${btnLight} mt-6 w-full`} onClick={() => onCloud(saved)}>
            {shareReady ? "Salvar na minha nuvem" : "Baixar o áudio neste aparelho"}
          </button>
          {url ? <audio className="mt-4 w-full" controls src={url} preload="metadata" /> : null}
        </>
      ) : (
        <>
          <p className="mt-4 text-pretty text-base text-fg">
            {micError ??
              "Não houve áudio para guardar. Se a mensagem e a ligação abriram, elas não voltam atrás."}
          </p>
          <button type="button" className={`${btnGhost} mt-6`} onClick={onRetry}>
            Tentar o microfone de novo
          </button>
        </>
      )}

      {!training ? (
        <p className="mt-6 text-pretty text-sm text-muted">
          {session.dispatch.mode === "training"
            ? "Nada foi enviado."
            : "Confira se o SMS saiu e se a ligação foi atendida."}
        </p>
      ) : (
        <p className="mt-6 text-pretty text-sm text-muted">
          Nenhuma ligação foi feita e nenhum SMS saiu.
        </p>
      )}

      <div className="mt-4 rounded-2xl bg-surface px-4 py-3">
        <p className="sos-copy text-pretty text-sm text-fg">{session.text}</p>
      </div>
      <button type="button" className="mt-3 min-h-11 text-left text-sm text-fg underline" onClick={onCopy}>
        Copiar mensagem
      </button>
      <button type="button" className={`${btnGhost} mt-6`} onClick={onHome}>
        Voltar ao início
      </button>
    </Shell>
  );
}

function StatusRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-muted/20 py-3">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="text-right text-sm text-fg">{value}</dd>
    </div>
  );
}


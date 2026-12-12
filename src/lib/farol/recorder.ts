export const RECORD_MS = 5 * 60 * 1000;

export type Capture = {
  blob: Blob;
  mime: string;
  durationMs: number;
};

export type ActiveCapture = {
  stop: () => void;
  finished: Promise<Capture>;
};

function pickMime(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const types = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/aac"];
  return types.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
}

export function micMessage(error: unknown): string {
  const name =
    error instanceof DOMException ? error.name : error instanceof Error ? error.name : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return "Microfone bloqueado. Libere o microfone do Farol nas permissões do navegador e tente de novo.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return "Este aparelho não tem um microfone disponível.";
  }
  if (name === "NotReadableError") {
    return "O microfone está ocupado por outro aplicativo.";
  }
  if (error instanceof Error && error.message) return error.message;
  return "Não foi possível gravar o microfone deste celular.";
}

export async function startCapture(): Promise<ActiveCapture> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("Este navegador não acessa o microfone.");
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true },
  });

  const mime = pickMime();
  let recorder: MediaRecorder;
  try {
    recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
  } catch (error) {
    stream.getTracks().forEach((track) => track.stop());
    throw error;
  }

  const chunks: Blob[] = [];
  const started = performance.now();
  let settled = false;
  let timer = 0;
  let finish: (value: Capture) => void = () => {};
  const finished = new Promise<Capture>((resolve) => {
    finish = resolve;
  });

  const complete = () => {
    if (settled) return;
    settled = true;
    window.clearTimeout(timer);
    stream.getTracks().forEach((track) => track.stop());
    const type = recorder.mimeType || mime || "audio/webm";
    finish({
      blob: new Blob(chunks, { type }),
      mime: type,
      durationMs: Math.round(performance.now() - started),
    });
  };

  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  };
  recorder.onstop = () => complete();
  recorder.onerror = () => {
    if (recorder.state === "recording") recorder.stop();
    else complete();
  };

  recorder.start(1000);
  timer = window.setTimeout(() => {
    if (recorder.state === "recording") recorder.stop();
    else complete();
  }, RECORD_MS);

  return {
    stop: () => {
      if (recorder.state === "recording") recorder.stop();
      else complete();
    },
    finished,
  };
}

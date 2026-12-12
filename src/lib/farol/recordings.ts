const DB_NAME = "farol";
const STORE = "recordings";

export type StoredRecording = {
  id: string;
  createdAt: number;
  mime: string;
  durationMs: number;
  bytes: number;
  lat: number | null;
  lng: number | null;
  blob: Blob;
};

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("Este navegador não guarda arquivos."));
  }
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: "id" });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        dbPromise = null;
        reject(request.error ?? new Error("Não foi possível abrir o arquivo local."));
      };
    });
  }
  return dbPromise;
}

function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T> | void,
): Promise<T | undefined> {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        let value: T | undefined;
        const request = run(tx.objectStore(STORE));
        if (request) {
          request.onsuccess = () => {
            value = request.result;
          };
          request.onerror = () => reject(request.error ?? new Error("Falha no arquivo local."));
        }
        tx.oncomplete = () => resolve(value);
        tx.onerror = () => reject(tx.error ?? new Error("Falha ao gravar o áudio."));
        tx.onabort = () => reject(tx.error ?? new Error("Gravação interrompida."));
      }),
  );
}

export async function saveRecording(input: {
  blob: Blob;
  mime: string;
  durationMs: number;
  lat: number | null;
  lng: number | null;
}): Promise<StoredRecording> {
  const row: StoredRecording = {
    id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    createdAt: Date.now(),
    mime: input.mime,
    durationMs: input.durationMs,
    bytes: input.blob.size,
    lat: input.lat,
    lng: input.lng,
    blob: input.blob,
  };
  await withStore("readwrite", (store) => store.put(row));
  try {
    await navigator.storage?.persist?.();
  } catch {
    /* best effort so the browser does not evict the file */
  }
  return row;
}

export async function listRecordings(): Promise<StoredRecording[]> {
  const rows = await withStore<StoredRecording[]>("readonly", (store) => store.getAll());
  return (rows ?? []).sort((a, b) => b.createdAt - a.createdAt);
}

export async function deleteRecording(id: string): Promise<void> {
  await withStore("readwrite", (store) => store.delete(id));
}

function pad(value: number): string {
  return value.toString().padStart(2, "0");
}

export function fileFor(rec: StoredRecording): File {
  const ext = /mp4|aac|m4a/.test(rec.mime) ? "m4a" : "webm";
  const stamp = new Date(rec.createdAt);
  const name = `farol-${stamp.getFullYear()}${pad(stamp.getMonth() + 1)}${pad(stamp.getDate())}-${pad(stamp.getHours())}${pad(stamp.getMinutes())}.${ext}`;
  return new File([rec.blob], name, { type: rec.mime || "audio/webm" });
}

export function canShareAudio(): boolean {
  if (typeof navigator === "undefined" || typeof navigator.canShare !== "function") return false;
  try {
    const probe = new File([new Blob(["x"], { type: "audio/webm" })], "farol.webm", {
      type: "audio/webm",
    });
    return navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

export function downloadRecording(rec: StoredRecording) {
  const file = fileFor(rec);
  const url = URL.createObjectURL(file);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = file.name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function saveToPersonalCloud(
  rec: StoredRecording,
): Promise<"shared" | "downloaded" | "cancelled"> {
  const file = fileFor(rec);
  try {
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: "Gravação Farol",
          text: "Áudio gravado neste celular durante o pedido de socorro.",
        });
        return "shared";
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
      }
    }
  } catch {
    /* canShare is unsupported or threw */
  }

  downloadRecording(rec);
  return "downloaded";
}

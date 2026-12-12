import { i as __toESM } from "../_runtime.mjs";
import { q as require_react, x as require_jsx_runtime } from "../_libs/@tanstack/react-router+[...].mjs";
import { n as toast, t as Toaster } from "../_libs/sonner.mjs";
import { n as persist, r as create, t as createJSONStorage } from "../_libs/zustand.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/routes-CCV4j0gu.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
function formatClock(ms) {
	const total = Math.max(0, Math.ceil(ms / 1e3));
	return `${Math.floor(total / 60)}:${(total % 60).toString().padStart(2, "0")}`;
}
function formatWhen(ts) {
	return new Intl.DateTimeFormat("pt-BR", {
		day: "2-digit",
		month: "short",
		hour: "2-digit",
		minute: "2-digit"
	}).format(ts);
}
function formatBytes(bytes) {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1048576) return `${Math.round(bytes / 1024)} KB`;
	return `${(bytes / 1048576).toFixed(1)} MB`;
}
function formatAccuracy(meters) {
	if (!Number.isFinite(meters) || meters < 0) return "";
	if (meters >= 1e3) return `± ${(meters / 1e3).toFixed(1)} km`;
	return `± ${Math.round(meters)} m`;
}
function mapsUrl(lat, lng) {
	return `https://maps.google.com/?q=${lat.toFixed(5)},${lng.toFixed(5)}`;
}
function toSmsAddress(phone) {
	const trimmed = phone.trim();
	const digits = trimmed.replace(/\D/g, "");
	if (digits.length < 8 || digits.length > 15) return null;
	if (trimmed.startsWith("+")) return digits;
	if (digits.startsWith("55") && digits.length >= 12) return digits;
	if (digits.length === 10 || digits.length === 11) return `55${digits}`;
	return digits;
}
function policeDigits(raw) {
	return raw.replace(/\D/g, "") || "190";
}
function buildSosText(input) {
	const who = input.ownerName.trim();
	const lead = who ? `SOCORRO. ${who} precisa de ajuda agora.` : "SOCORRO. Preciso de ajuda agora.";
	const time = new Intl.DateTimeFormat("pt-BR", {
		day: "2-digit",
		month: "2-digit",
		hour: "2-digit",
		minute: "2-digit"
	}).format(input.when);
	const lines = [lead];
	if (input.lat != null && input.lng != null) lines.push(`Mapa: ${mapsUrl(input.lat, input.lng)}`);
	else lines.push("Localização ainda indisponível.");
	lines.push(time);
	return lines.join("\n");
}
function isMobileUa() {
	if (typeof navigator === "undefined") return false;
	return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}
function buildSmsHref(numbers, body) {
	const list = numbers.join(",");
	const encoded = encodeURIComponent(body);
	if (typeof navigator !== "undefined" && /iPhone|iPad|iPod/i.test(navigator.userAgent)) return `sms:/open?addresses=${list}&body=${encoded}`;
	return `sms:${list}?body=${encoded}`;
}
function clickHref(href) {
	const anchor = document.createElement("a");
	anchor.href = href;
	anchor.rel = "noopener";
	document.body.appendChild(anchor);
	anchor.click();
	anchor.remove();
}
async function copyText(text) {
	try {
		if (!navigator.clipboard?.writeText) return false;
		await navigator.clipboard.writeText(text);
		return true;
	} catch {
		return false;
	}
}
function dispatchAlerts(opts) {
	const recipients = opts.phones.map((phone) => toSmsAddress(phone)).filter((value) => Boolean(value));
	if (opts.training) return {
		mode: "training",
		recipients,
		smsOpened: false,
		callOpened: false
	};
	if (!isMobileUa()) return {
		mode: "desktop",
		recipients,
		smsOpened: false,
		callOpened: false
	};
	if (recipients.length > 0) clickHref(buildSmsHref(recipients, opts.body));
	window.setTimeout(() => {
		clickHref(`tel:${policeDigits(opts.police)}`);
	}, 700);
	return {
		mode: "mobile",
		recipients,
		smsOpened: recipients.length > 0,
		callOpened: true
	};
}
var RECORD_MS = 3e5;
function pickMime() {
	if (typeof MediaRecorder === "undefined") return "";
	return [
		"audio/webm;codecs=opus",
		"audio/webm",
		"audio/mp4",
		"audio/aac"
	].find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
}
function micMessage(error) {
	const name = error instanceof DOMException ? error.name : error instanceof Error ? error.name : "";
	if (name === "NotAllowedError" || name === "PermissionDeniedError") return "Microfone bloqueado. Libere o microfone do Farol nas permissões do navegador e tente de novo.";
	if (name === "NotFoundError" || name === "DevicesNotFoundError") return "Este aparelho não tem um microfone disponível.";
	if (name === "NotReadableError") return "O microfone está ocupado por outro aplicativo.";
	if (error instanceof Error && error.message) return error.message;
	return "Não foi possível gravar o microfone deste celular.";
}
async function startCapture() {
	if (!navigator.mediaDevices?.getUserMedia) throw new Error("Este navegador não acessa o microfone.");
	const stream = await navigator.mediaDevices.getUserMedia({ audio: {
		echoCancellation: true,
		noiseSuppression: true
	} });
	const mime = pickMime();
	let recorder;
	try {
		recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : void 0);
	} catch (error) {
		stream.getTracks().forEach((track) => track.stop());
		throw error;
	}
	const chunks = [];
	const started = performance.now();
	let settled = false;
	let timer = 0;
	let finish = () => {};
	const finished = new Promise((resolve) => {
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
			durationMs: Math.round(performance.now() - started)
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
	recorder.start(1e3);
	timer = window.setTimeout(() => {
		if (recorder.state === "recording") recorder.stop();
		else complete();
	}, RECORD_MS);
	return {
		stop: () => {
			if (recorder.state === "recording") recorder.stop();
			else complete();
		},
		finished
	};
}
var DB_NAME = "farol";
var STORE = "recordings";
var dbPromise = null;
function openDb() {
	if (typeof indexedDB === "undefined") return Promise.reject(/* @__PURE__ */ new Error("Este navegador não guarda arquivos."));
	if (!dbPromise) dbPromise = new Promise((resolve, reject) => {
		const request = indexedDB.open(DB_NAME, 1);
		request.onupgradeneeded = () => {
			const db = request.result;
			if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
		};
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => {
			dbPromise = null;
			reject(request.error ?? /* @__PURE__ */ new Error("Não foi possível abrir o arquivo local."));
		};
	});
	return dbPromise;
}
function withStore(mode, run) {
	return openDb().then((db) => new Promise((resolve, reject) => {
		const tx = db.transaction(STORE, mode);
		let value;
		const request = run(tx.objectStore(STORE));
		if (request) {
			request.onsuccess = () => {
				value = request.result;
			};
			request.onerror = () => reject(request.error ?? /* @__PURE__ */ new Error("Falha no arquivo local."));
		}
		tx.oncomplete = () => resolve(value);
		tx.onerror = () => reject(tx.error ?? /* @__PURE__ */ new Error("Falha ao gravar o áudio."));
		tx.onabort = () => reject(tx.error ?? /* @__PURE__ */ new Error("Gravação interrompida."));
	}));
}
async function saveRecording(input) {
	const row = {
		id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`,
		createdAt: Date.now(),
		mime: input.mime,
		durationMs: input.durationMs,
		bytes: input.blob.size,
		lat: input.lat,
		lng: input.lng,
		blob: input.blob
	};
	await withStore("readwrite", (store) => store.put(row));
	try {
		await navigator.storage?.persist?.();
	} catch {}
	return row;
}
async function listRecordings() {
	return (await withStore("readonly", (store) => store.getAll()) ?? []).sort((a, b) => b.createdAt - a.createdAt);
}
async function deleteRecording(id) {
	await withStore("readwrite", (store) => store.delete(id));
}
function pad(value) {
	return value.toString().padStart(2, "0");
}
function fileFor(rec) {
	const ext = /mp4|aac|m4a/.test(rec.mime) ? "m4a" : "webm";
	const stamp = new Date(rec.createdAt);
	const name = `farol-${stamp.getFullYear()}${pad(stamp.getMonth() + 1)}${pad(stamp.getDate())}-${pad(stamp.getHours())}${pad(stamp.getMinutes())}.${ext}`;
	return new File([rec.blob], name, { type: rec.mime || "audio/webm" });
}
function canShareAudio() {
	if (typeof navigator === "undefined" || typeof navigator.canShare !== "function") return false;
	try {
		const probe = new File([new Blob(["x"], { type: "audio/webm" })], "farol.webm", { type: "audio/webm" });
		return navigator.canShare({ files: [probe] });
	} catch {
		return false;
	}
}
function downloadRecording(rec) {
	const file = fileFor(rec);
	const url = URL.createObjectURL(file);
	const anchor = document.createElement("a");
	anchor.href = url;
	anchor.download = file.name;
	document.body.appendChild(anchor);
	anchor.click();
	anchor.remove();
	window.setTimeout(() => URL.revokeObjectURL(url), 4e3);
}
async function saveToPersonalCloud(rec) {
	const file = fileFor(rec);
	try {
		if (navigator.canShare?.({ files: [file] })) try {
			await navigator.share({
				files: [file],
				title: "Gravação Farol",
				text: "Áudio gravado neste celular durante o pedido de socorro."
			});
			return "shared";
		} catch (error) {
			if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
		}
	} catch {}
	downloadRecording(rec);
	return "downloaded";
}
function five(contacts) {
	const next = (Array.isArray(contacts) ? contacts.slice(0, 5) : []).map((contact) => ({
		name: typeof contact?.name === "string" ? contact.name : "",
		phone: typeof contact?.phone === "string" ? contact.phone : ""
	}));
	while (next.length < 5) next.push({
		name: "",
		phone: ""
	});
	return next;
}
var memoryStorage = {
	getItem: () => null,
	setItem: () => {},
	removeItem: () => {}
};
var useFarol = create()(persist((set) => ({
	contacts: five([]),
	ownerName: "",
	policeNumber: "190",
	training: false,
	onboarded: false,
	setContact: (index, patch) => set((state) => {
		return { contacts: five(state.contacts).map((contact, i) => {
			if (i !== index) return contact;
			return {
				name: (patch.name ?? contact.name).slice(0, 40),
				phone: (patch.phone ?? contact.phone).slice(0, 24)
			};
		}) };
	}),
	setOwnerName: (ownerName) => set({ ownerName: ownerName.slice(0, 60) }),
	setPoliceNumber: (policeNumber) => set({ policeNumber: policeNumber.replace(/\D/g, "").slice(0, 8) }),
	setTraining: (training) => set({ training }),
	setOnboarded: (onboarded) => set({ onboarded })
}), {
	name: "farol-v1",
	skipHydration: true,
	storage: createJSONStorage(() => typeof window === "undefined" ? memoryStorage : localStorage)
}));
var btnPrimary = "inline-flex h-14 w-full items-center justify-center rounded-full bg-signal px-6 text-base font-medium text-fg";
var btnGhost = "inline-flex h-14 w-full items-center justify-center rounded-full border border-muted/40 bg-transparent px-6 text-base text-fg";
var btnLight = "inline-flex h-12 items-center justify-center rounded-full bg-fg px-5 text-sm font-medium text-bg";
var fieldClass = "h-12 w-full rounded-2xl border border-muted/30 bg-bg px-4 text-base text-fg outline-none placeholder:text-muted/70";
function TickMarks() {
	const marks = [];
	for (let i = 0; i < 60; i += 1) {
		const angle = i / 60 * Math.PI * 2 - Math.PI / 2;
		const long = i % 5 === 0;
		const inner = long ? 100 : 106;
		const outer = 114;
		marks.push(/* @__PURE__ */ (0, import_jsx_runtime.jsx)("line", {
			x1: 120 + Math.cos(angle) * inner,
			y1: 120 + Math.sin(angle) * inner,
			x2: 120 + Math.cos(angle) * outer,
			y2: 120 + Math.sin(angle) * outer,
			stroke: "currentColor",
			strokeWidth: long ? 1.4 : .7
		}, i));
	}
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("g", {
		className: "text-muted",
		children: marks
	});
}
function Shell({ wide, children }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("main", {
		className: `shell mx-auto flex min-h-dvh w-full flex-col ${wide ? "max-w-5xl" : "max-w-md"}`,
		children
	});
}
function useObjectUrl(blob) {
	const [url, setUrl] = (0, import_react.useState)(null);
	(0, import_react.useEffect)(() => {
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
function FarolApp() {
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
	const [view, setView] = (0, import_react.useState)("home");
	const [phase, setPhase] = (0, import_react.useState)("idle");
	const [gpsState, setGpsState] = (0, import_react.useState)("idle");
	const [fix, setFix] = (0, import_react.useState)(null);
	const [session, setSession] = (0, import_react.useState)(null);
	const [now, setNow] = (0, import_react.useState)(() => Date.now());
	const [recording, setRecording] = (0, import_react.useState)(false);
	const [micPending, setMicPending] = (0, import_react.useState)(false);
	const [micError, setMicError] = (0, import_react.useState)(null);
	const [saving, setSaving] = (0, import_react.useState)(false);
	const [saved, setSaved] = (0, import_react.useState)(null);
	const [endReason, setEndReason] = (0, import_react.useState)(null);
	const [recordings, setRecordings] = (0, import_react.useState)([]);
	const [count, setCount] = (0, import_react.useState)(0);
	const phaseRef = (0, import_react.useRef)("idle");
	const fixRef = (0, import_react.useRef)(null);
	const watchRef = (0, import_react.useRef)(null);
	const captureRef = (0, import_react.useRef)(null);
	const captureGen = (0, import_react.useRef)(0);
	const cancelRef = (0, import_react.useRef)(false);
	const wakeRef = (0, import_react.useRef)(null);
	const fireRef = (0, import_react.useRef)(() => {});
	const ready = contacts.filter((contact) => toSmsAddress(contact.phone)).length;
	const police = policeDigits(policeNumber);
	function movePhase(next) {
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
		setGpsState((current) => current === "ok" ? current : "buscando");
		watchRef.current = navigator.geolocation.watchPosition((pos) => {
			const next = {
				lat: pos.coords.latitude,
				lng: pos.coords.longitude,
				accuracy: pos.coords.accuracy
			};
			fixRef.current = next;
			setFix((prev) => {
				if (prev && Math.abs(prev.lat - next.lat) < 5e-5 && Math.abs(prev.lng - next.lng) < 5e-5 && Math.abs(prev.accuracy - next.accuracy) < 15) return prev;
				return next;
			});
			setGpsState("ok");
		}, (err) => {
			setGpsState(err.code === err.PERMISSION_DENIED ? "negado" : "falhou");
		}, {
			enableHighAccuracy: true,
			maximumAge: 15e3,
			timeout: 2e4
		});
	}
	async function refreshList() {
		try {
			const all = await listRecordings();
			setRecordings(all);
			setCount(all.length);
		} catch {}
	}
	async function beginCapture() {
		const gen = ++captureGen.current;
		setMicPending(true);
		setMicError(null);
		setRecording(false);
		setEndReason(null);
		let wake = null;
		try {
			wake = await navigator.wakeLock?.request("screen") ?? null;
		} catch {
			wake = null;
		}
		if (captureGen.current !== gen) {
			wake?.release();
			return;
		}
		wakeRef.current = wake;
		try {
			const capture = await startCapture();
			if (captureGen.current !== gen || cancelRef.current) capture.stop();
			captureRef.current = capture;
			const startedAt = Date.now();
			setMicPending(false);
			setRecording(true);
			setSession((current) => current ? {
				...current,
				startedAt,
				endsAt: startedAt + RECORD_MS
			} : current);
			const result = await capture.finished;
			if (captureRef.current === capture) captureRef.current = null;
			wake?.release().catch(() => void 0);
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
					lng: here?.lng ?? null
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
		const when = /* @__PURE__ */ new Date();
		const text = buildSosText({
			ownerName: state.ownerName,
			lat: current?.lat ?? null,
			lng: current?.lng ?? null,
			when
		});
		const dispatch = dispatchAlerts({
			training: state.training,
			phones: people.map((contact) => contact.phone),
			body: text,
			police: state.policeNumber
		});
		copyText(text);
		try {
			navigator.vibrate?.([
				40,
				30,
				40,
				30,
				120
			]);
		} catch {}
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
			smsHadLocation: current != null
		});
		movePhase("live");
		beginCapture();
	};
	(0, import_react.useEffect)(() => {
		useFarol.persist.rehydrate();
		refreshList();
		return () => {
			if (watchRef.current != null) navigator.geolocation.clearWatch(watchRef.current);
		};
	}, []);
	(0, import_react.useEffect)(() => {
		if (!onboarded || phase !== "idle") return;
		ensureGps();
	}, [onboarded, phase]);
	(0, import_react.useEffect)(() => {
		if (phase !== "live") return;
		const id = window.setInterval(() => setNow(Date.now()), 250);
		return () => window.clearInterval(id);
	}, [phase]);
	(0, import_react.useEffect)(() => {
		if (phase !== "live") return;
		const onVis = () => {
			if (document.visibilityState !== "visible") return;
			navigator.wakeLock?.request("screen").then((lock) => {
				wakeRef.current = lock;
			}).catch(() => void 0);
		};
		document.addEventListener("visibilitychange", onVis);
		return () => document.removeEventListener("visibilitychange", onVis);
	}, [phase]);
	(0, import_react.useEffect)(() => {
		setSession((current) => {
			if (!current) return current;
			const lat = fix?.lat ?? null;
			const lng = fix?.lng ?? null;
			const text = buildSosText({
				ownerName,
				lat,
				lng,
				when: new Date(current.startedAt)
			});
			if (current.lat === lat && current.lng === lng && current.text === text) return current;
			return {
				...current,
				lat,
				lng,
				text
			};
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
		beginCapture();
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
	async function onCloud(rec) {
		try {
			const result = await saveToPersonalCloud(rec);
			if (result === "shared") toast("Escolha Drive, iCloud, Dropbox ou Arquivos. A conta é sua.");
			else if (result === "downloaded") toast("Áudio baixado neste aparelho. Envie o arquivo para a sua nuvem.");
			else toast("O áudio continua guardado neste celular.");
		} catch {
			toast("Não deu para abrir a nuvem. O áudio segue neste celular.");
		}
	}
	async function onDelete(id) {
		try {
			await deleteRecording(id);
			if (saved?.id === id) setSaved(null);
			await refreshList();
		} catch {
			toast("Não foi possível apagar esta gravação.");
		}
	}
	const shareReady = phase === "done" && canShareAudio();
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Toaster, {
		theme: "dark",
		position: "top-center",
		toastOptions: { style: {
			background: "var(--color-surface)",
			color: "var(--color-fg)",
			border: "1px solid color-mix(in srgb, var(--color-muted) 35%, transparent)"
		} }
	}), phase !== "idle" && session ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LiveScreen, {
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
		accuracy: fix?.accuracy ?? null,
		saved,
		endReason,
		shareReady,
		onCopy: () => {
			copyText(session.text).then((ok) => {
				toast(ok ? "Mensagem copiada." : "Não foi possível copiar.");
			});
		},
		onEnd: endEarly,
		onRetry: retryMic,
		onSkip: skipAudio,
		onHome: goHome,
		onCloud: (rec) => void onCloud(rec),
		onMarkSent: () => {
			setSession((current) => current ? {
				...current,
				smsHadLocation: true
			} : current);
		}
	}) : view === "contacts" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ContactsScreen, {
		contacts,
		ownerName,
		policeNumber,
		training,
		onBack: () => setView("home"),
		onContact: setContact,
		onOwner: setOwnerName,
		onPolice: setPoliceNumber,
		onTraining: setTraining,
		onHelp: () => setOnboarded(false)
	}) : view === "archive" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ArchiveScreen, {
		recordings,
		onBack: () => setView("home"),
		onCloud: (rec) => void onCloud(rec),
		onDelete: (id) => void onDelete(id),
		shareReady: canShareAudio()
	}) : !onboarded ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Onboarding, {
		onReal: () => {
			setTraining(false);
			setOnboarded(true);
		},
		onTrain: () => {
			setTraining(true);
			setOnboarded(true);
		}
	}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(HomeScreen, {
		training,
		ready,
		police,
		count,
		gpsState,
		onTrain: () => setTraining(true),
		onReal: () => setTraining(false),
		onContacts: () => setView("contacts"),
		onArchive: () => {
			refreshList();
			setView("archive");
		},
		onGps: () => ensureGps(true),
		onPanic: () => {
			ensureGps();
			fireRef.current();
		}
	})] });
}
function Onboarding({ onReal, onTrain }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Shell, {
		wide: true,
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "grid w-full gap-x-16 gap-y-8 md:grid-cols-2 md:items-start",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "md:col-start-1 md:row-start-1",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "grid size-14 place-items-center rounded-full border border-signal",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "size-4 rounded-full bg-signal" })
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-6 font-display text-5xl leading-none tracking-widest text-fg",
							children: "FAROL"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
							className: "mt-4 max-w-xl text-balance text-3xl font-medium leading-tight text-fg md:text-4xl",
							children: "Um toque avisa, liga e grava neste celular."
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-4 max-w-xl text-pretty text-base text-muted",
							children: "Para quem precisa pedir socorro sem procurar número, sem digitar endereço e sem depender de outra pessoa apertar o gravador."
						})
					]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("ol", {
					className: "md:col-start-2 md:row-span-2 md:row-start-1 md:self-center",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Step, {
							n: "01",
							title: "SMS com a localização",
							body: "Até cinco números salvos neste celular recebem um mapa de onde você está."
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Step, {
							n: "02",
							title: "Ligação para a polícia",
							body: "O discador abre no 190, ou no número que você definir."
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Step, {
							n: "03",
							title: "Cinco minutos de áudio",
							body: "Depois da mensagem, o microfone deste celular grava por cinco minutos. O arquivo fica no aparelho e é salvo na nuvem da sua conta — Drive, iCloud ou Arquivos. O Farol não guarda esse áudio."
						})
					]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex flex-col gap-3 md:col-start-1 md:row-start-2",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "max-w-xl text-pretty text-sm text-muted",
							children: "No celular, o Mensagens e o discador pedem confirmação. Uma página não consegue mandar SMS nem ligar em silêncio — e a gravação precisa desta tela aberta."
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: btnPrimary,
							onClick: onReal,
							children: "É uma emergência de verdade"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: btnGhost,
							onClick: onTrain,
							children: "Quero só treinar"
						})
					]
				})
			]
		})
	});
}
function Step({ n, title, body }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
		className: "flex gap-5 border-t border-muted/25 py-5 last:border-b",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
			className: "font-display text-4xl leading-none text-signal tabular-nums",
			children: n
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "text-lg text-fg",
			children: title
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "mt-1 text-pretty text-sm text-muted",
			children: body
		})] })]
	});
}
function HomeScreen({ training, ready, police, count, gpsState, onTrain, onReal, onContacts, onArchive, onGps, onPanic }) {
	const gpsLabel = gpsState === "ok" ? "Localização pronta" : gpsState === "buscando" ? "Lendo localização…" : gpsState === "negado" ? "Localização bloqueada" : gpsState === "falhou" ? "Sem sinal de GPS" : "Preparar localização";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Shell, { children: [
		/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
			className: "flex items-start justify-between gap-4",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
				className: "font-display text-4xl leading-none tracking-widest text-fg",
				children: "FAROL"
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-2 text-sm text-muted",
				children: "Pedido de socorro"
			})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
				type: "button",
				onClick: onContacts,
				className: "grid size-11 place-items-center rounded-full border border-muted/30 text-sm text-fg",
				children: [
					ready,
					"/5",
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "sr-only",
						children: "Abrir contatos"
					})
				]
			})]
		}),
		training ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "mt-5 flex items-center justify-between gap-3 rounded-2xl border border-muted/30 px-4 py-3",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "text-sm text-fg",
				children: "Modo treino. Nada é enviado."
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				type: "button",
				className: "shrink-0 text-sm text-fg underline",
				onClick: onReal,
				children: "Ativar de verdade"
			})]
		}) : null,
		/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "flex flex-1 flex-col items-center justify-center py-8",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					className: "sos-hit relative grid size-64 place-items-center rounded-full",
					"aria-label": "Pedir socorro",
					"aria-describedby": "sos-hint",
					onClick: onPanic,
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
						className: "pointer-events-none absolute inset-0 size-full",
						viewBox: "0 0 240 240",
						"aria-hidden": true,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TickMarks, {}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
							className: "hold-progress",
							cx: "120",
							cy: "120",
							r: "92",
							fill: "none",
							stroke: "currentColor",
							strokeWidth: "3"
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "grid size-44 place-items-center rounded-full bg-signal text-fg",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "font-display text-6xl font-bold leading-none tracking-widest",
							children: "SOS"
						})
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					id: "sos-hint",
					className: "mt-6 max-w-xs text-center text-pretty text-sm text-muted",
					children: "Um toque. A mensagem sai, a polícia é chamada e este celular grava por 5 minutos."
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "mt-3 max-w-xs text-center text-pretty text-sm text-fg",
					children: training ? "No treino nada é enviado. O microfone grava mesmo assim, para você testar o arquivo." : `Avisa ${ready === 1 ? "1 contato" : `${ready} contatos`}, liga para ${police} e guarda o áudio neste aparelho.`
				})
			]
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [ready, "/5 contatos"] }),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					"aria-hidden": "true",
					children: "·"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: police }),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					"aria-hidden": "true",
					children: "·"
				}),
				gpsState === "ok" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Localização pronta" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					className: "text-fg underline",
					onClick: onGps,
					children: gpsLabel
				})
			]
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "mt-3 flex gap-2 border-t border-muted/25 pt-3",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				type: "button",
				className: "min-h-11 flex-1 text-left text-sm text-fg",
				onClick: onContacts,
				children: "Contatos"
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
				type: "button",
				className: "min-h-11 flex-1 text-right text-sm text-fg",
				onClick: onArchive,
				children: ["Gravações · ", count]
			})]
		}),
		!training ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
			type: "button",
			className: "mt-1 min-h-11 text-left text-sm text-muted underline",
			onClick: onTrain,
			children: "Treinar sem ligar"
		}) : null
	] });
}
function ContactsScreen({ contacts, ownerName, policeNumber, training, onBack, onContact, onOwner, onPolice, onTraining, onHelp }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Shell, { children: [
		/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
			className: "flex items-center gap-3",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				type: "button",
				onClick: onBack,
				"aria-label": "Voltar",
				className: "grid size-11 place-items-center rounded-full border border-muted/30 text-lg text-fg",
				children: "←"
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
				className: "font-display text-4xl leading-none tracking-widest text-fg",
				children: "CONTATOS"
			})]
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "mt-4 text-pretty text-sm text-muted",
			children: "Estes números recebem o SMS com o mapa. Fica salvo só neste celular. Inclua o DDD."
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
			className: "mt-6 block text-sm text-muted",
			htmlFor: "owner-name",
			children: "Seu nome na mensagem"
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
			id: "owner-name",
			className: `mt-2 ${fieldClass}`,
			value: ownerName,
			placeholder: "Como te chamar no alerta",
			autoComplete: "name",
			onChange: (event) => onOwner(event.target.value)
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("ol", {
			className: "mt-4",
			children: contacts.map((contact, index) => {
				const valid = Boolean(toSmsAddress(contact.phone));
				const short = contact.phone.trim().length > 0 && !valid;
				return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
					className: "border-t border-muted/25 py-4",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "mb-3 flex items-baseline justify-between",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "font-display text-2xl leading-none text-signal tabular-nums",
								children: String(index + 1).padStart(2, "0")
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-sm text-muted",
								children: valid ? "pronto" : "vazio"
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							className: fieldClass,
							value: contact.name,
							placeholder: "Nome",
							autoComplete: "name",
							"aria-label": `Nome do contato ${index + 1}`,
							onChange: (event) => onContact(index, { name: event.target.value })
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							className: `mt-2 ${fieldClass}`,
							value: contact.phone,
							placeholder: "11988887777",
							inputMode: "tel",
							autoComplete: "tel",
							"aria-label": `Telefone do contato ${index + 1}`,
							onChange: (event) => onContact(index, { phone: event.target.value })
						}),
						short ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-2 text-sm text-signal",
							children: "Número incompleto. Use DDD + telefone."
						}) : null
					]
				}, index);
			})
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
			className: "mt-2 block text-sm text-muted",
			htmlFor: "police-number",
			children: "Número da polícia"
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
			id: "police-number",
			className: `mt-2 ${fieldClass}`,
			value: policeNumber,
			placeholder: "190",
			inputMode: "tel",
			autoComplete: "off",
			onChange: (event) => onPolice(event.target.value)
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "mt-2 text-pretty text-sm text-muted",
			children: "190 é a Polícia Militar na maior parte do Brasil. O SMS usa o chip deste celular e a operadora pode cobrar."
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
			type: "button",
			role: "switch",
			"aria-checked": training,
			onClick: () => onTraining(!training),
			className: "mt-6 flex h-14 w-full items-center justify-between rounded-2xl border border-muted/30 px-4 text-left",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "block text-base text-fg",
				children: "Modo treino"
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "block text-sm text-muted",
				children: "Não liga e não manda SMS"
			})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: `flex h-7 w-12 items-center rounded-full px-1 ${training ? "justify-end bg-fg" : "justify-start bg-muted/30"}`,
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `size-5 rounded-full ${training ? "bg-bg" : "bg-fg"}` })
			})]
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
			type: "button",
			className: "mt-6 min-h-11 text-left text-sm text-muted underline",
			onClick: onHelp,
			children: "Ler de novo como o Farol funciona"
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "h-6" })
	] });
}
function ArchiveScreen({ recordings, onBack, onCloud, onDelete, shareReady }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Shell, { children: [
		/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
			className: "flex items-center gap-3",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				type: "button",
				onClick: onBack,
				"aria-label": "Voltar",
				className: "grid size-11 place-items-center rounded-full border border-muted/30 text-lg text-fg",
				children: "←"
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
				className: "font-display text-4xl leading-none tracking-widest text-fg",
				children: "GRAVAÇÕES"
			})]
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "mt-4 text-pretty text-sm text-muted",
			children: "O áudio foi gravado neste celular. Envie a cópia para a nuvem da sua conta quando quiser. O Farol não recebe esse arquivo."
		}),
		recordings.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "mt-10 text-pretty text-base text-fg",
			children: "Nenhuma gravação ainda. Depois de um pedido de socorro, o áudio aparece aqui."
		}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
			className: "mt-4",
			children: recordings.map((rec) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RecordingRow, {
				rec,
				shareReady,
				onCloud,
				onDelete
			}, rec.id))
		})
	] });
}
function RecordingRow({ rec, shareReady, onCloud, onDelete }) {
	const [open, setOpen] = (0, import_react.useState)(false);
	const [armed, setArmed] = (0, import_react.useState)(false);
	const url = useObjectUrl(open ? rec.blob : null);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
		className: "border-t border-muted/25 py-4",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "text-base text-fg",
				children: formatWhen(rec.createdAt)
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
				className: "text-sm text-muted tabular-nums",
				children: [
					formatClock(rec.durationMs),
					" · ",
					formatBytes(rec.bytes)
				]
			}),
			rec.lat != null && rec.lng != null ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", {
				className: "mt-1 inline-flex min-h-11 items-center text-sm text-fg underline",
				href: mapsUrl(rec.lat, rec.lng),
				target: "_blank",
				rel: "noreferrer",
				children: "Ver mapa do alerta"
			}) : null,
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mt-3 flex flex-wrap gap-2",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						className: btnLight,
						onClick: () => onCloud(rec),
						children: shareReady ? "Salvar na minha nuvem" : "Baixar neste aparelho"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						className: "inline-flex h-12 items-center justify-center rounded-full border border-muted/40 px-5 text-sm text-fg",
						onClick: () => setOpen((value) => !value),
						children: open ? "Fechar" : "Ouvir"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						className: "inline-flex h-12 items-center justify-center rounded-full px-4 text-sm text-muted",
						onClick: () => {
							if (!armed) {
								setArmed(true);
								return;
							}
							onDelete(rec.id);
						},
						children: armed ? "Confirmar apagar" : "Apagar"
					})
				]
			}),
			open && url ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("audio", {
				className: "mt-3 w-full",
				controls: true,
				src: url,
				preload: "none"
			}) : null
		]
	});
}
function LiveScreen({ session, training, police, contacts, recording, micPending, micError, saving, now, gpsState, accuracy, saved, endReason, shareReady, onCopy, onEnd, onRetry, onSkip, onHome, onCloud, onMarkSent }) {
	if (session && phaseDone(endReason)) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(DoneScreen, {
		session,
		training,
		saved,
		endReason,
		micError,
		shareReady,
		onHome,
		onRetry,
		onCloud,
		onCopy
	});
	const remaining = Math.max(0, (session.endsAt || 0) - now);
	const elapsed = session.endsAt ? Math.min(RECORD_MS, Math.max(0, now - session.startedAt)) : 0;
	const pct = session.endsAt ? Math.min(100, elapsed / RECORD_MS * 100) : 0;
	const individuals = contacts.map((contact, index) => {
		const address = toSmsAddress(contact.phone);
		if (!address) return null;
		return {
			href: buildSmsHref([address], session.text),
			label: contact.name.trim() || `Contato ${index + 1}`
		};
	}).filter((item) => Boolean(item));
	const groupHref = session.dispatch.recipients.length > 0 ? buildSmsHref(session.dispatch.recipients, session.text) : null;
	const showResend = !training && !session.smsHadLocation && session.lat != null && session.dispatch.mode !== "training";
	const where = session.lat != null && session.lng != null ? `${session.lat.toFixed(5)}, ${session.lng.toFixed(5)}` : gpsState === "buscando" ? "Buscando…" : "Indisponível";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Shell, { children: [
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "sr-only",
			"aria-live": "polite",
			children: recording ? `Gravando. Faltam ${formatClock(remaining)}.` : micPending ? "Abrindo o microfone." : "Alerta em curso."
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "flex items-center gap-3",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `size-2.5 rounded-full bg-signal ${recording ? "rec-dot" : ""}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "font-display text-2xl tracking-widest text-fg",
				children: training ? "TREINO" : recording ? "GRAVANDO" : "ALERTA"
			})]
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "mt-6 font-display text-6xl leading-none text-fg tabular-nums",
			children: recording ? formatClock(remaining) : micPending ? "Microfone" : micError ? "Sem áudio" : "Alerta"
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "mt-4 h-1 w-full overflow-hidden rounded-full bg-muted/20",
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "h-full bg-signal",
				style: { width: `${pct}%` }
			})
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "mt-4 text-pretty text-sm text-muted",
			children: training ? "Nada foi enviado. O microfone deste celular grava por 5 minutos. Pode encerrar antes para testar o arquivo." : "Mensagem disparada. Este celular está gravando por 5 minutos. Deixe a tela aberta — se o Mensagens ou o discador abrir, confirme e volte. No fim, o áudio fica neste aparelho e na nuvem da sua conta."
		}),
		showResend ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "mt-4 text-pretty text-sm text-fg",
			children: "A localização chegou depois do primeiro SMS. Envie de novo para incluir o mapa."
		}) : null,
		micError ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "mt-4 text-pretty text-sm text-signal",
			children: micError
		}) : null,
		/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "mt-6 flex flex-col gap-3",
			children: [
				!training && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("a", {
					className: btnPrimary,
					href: `tel:${police}`,
					children: ["Ligar para ", police]
				}),
				!training && groupHref ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", {
					className: btnGhost,
					href: groupHref,
					onClick: onMarkSent,
					children: "Abrir SMS para os contatos"
				}) : null,
				recording ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					className: btnGhost,
					onClick: onEnd,
					disabled: saving,
					children: saving ? "Guardando…" : "Encerrar e guardar"
				}) : null,
				micError ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					className: btnGhost,
					onClick: onRetry,
					children: "Tentar o microfone de novo"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					className: "min-h-11 text-sm text-muted underline",
					onClick: onSkip,
					children: "Seguir sem áudio"
				})] }) : null
			]
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("dl", {
			className: "mt-8",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(StatusRow, {
					label: "Localização",
					value: accuracy != null && session.lat != null ? `${where} ${formatAccuracy(accuracy)}` : where
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(StatusRow, {
					label: "Mensagem",
					value: training ? "Treino — nada enviado" : session.dispatch.mode === "desktop" ? "Toque em abrir SMS" : session.dispatch.smsOpened ? "Aberta no Mensagens" : "Sem números salvos"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(StatusRow, {
					label: "Polícia",
					value: training ? "Treino — ninguém foi ligado" : session.dispatch.mode === "desktop" ? "Toque em ligar" : `Discador do ${police}`
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(StatusRow, {
					label: "Microfone",
					value: recording ? "Gravando neste celular" : micPending ? "Pedindo permissão" : micError ? "Falhou" : "Aguardando"
				})
			]
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "mt-6 rounded-2xl bg-surface px-4 py-3",
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "sos-copy text-pretty text-sm text-fg",
				children: session.text
			})
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
			type: "button",
			className: "mt-3 min-h-11 text-left text-sm text-fg underline",
			onClick: onCopy,
			children: "Copiar mensagem"
		}),
		!training && individuals.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("details", {
			className: "mt-4 border-t border-muted/25 pt-4",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("summary", {
					className: "min-h-11 text-sm text-fg",
					children: "Enviar um a um"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "mt-2 flex flex-col gap-2",
					children: individuals.map((item) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("a", {
						className: btnGhost,
						href: item.href,
						children: ["SMS · ", item.label]
					}, item.href + item.label))
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "mt-2 text-pretty text-sm text-muted",
					children: "No iPhone o Mensagens às vezes aceita um número por vez."
				})
			]
		}) : null,
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "h-6" })
	] });
}
function phaseDone(endReason) {
	return endReason != null;
}
function DoneScreen({ session, training, saved, endReason, micError, shareReady, onHome, onRetry, onCloud, onCopy }) {
	const url = useObjectUrl(saved?.blob ?? null);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Shell, { children: [
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "font-display text-2xl tracking-widest text-fg",
			children: training ? "TREINO" : "FAROL"
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
			className: "mt-4 text-balance text-3xl font-medium leading-tight text-fg",
			children: endReason === "saved" && saved ? "Áudio guardado neste celular" : endReason === "cancelled" ? "Gravação encerrada" : "Sem arquivo de áudio"
		}),
		saved ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
				className: "mt-3 text-sm text-muted tabular-nums",
				children: [
					formatClock(saved.durationMs),
					" · ",
					formatBytes(saved.bytes)
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
				className: "mt-4 text-pretty text-base text-fg",
				children: ["O áudio de 5 minutos já está neste celular", shareReady ? " e o download foi pedido para a pasta de arquivos do aparelho. Toque abaixo para mandar a cópia ao Drive, iCloud ou Arquivos — a conta é a sua. O Farol não fica com o áudio." : ". Baixe o arquivo e envie para a nuvem da sua conta pelo app Arquivos, Drive ou iCloud."]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				type: "button",
				className: `${btnLight} mt-6 w-full`,
				onClick: () => onCloud(saved),
				children: shareReady ? "Salvar na minha nuvem" : "Baixar o áudio neste aparelho"
			}),
			url ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("audio", {
				className: "mt-4 w-full",
				controls: true,
				src: url,
				preload: "metadata"
			}) : null
		] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "mt-4 text-pretty text-base text-fg",
			children: micError ?? "Não houve áudio para guardar. Se a mensagem e a ligação abriram, elas não voltam atrás."
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
			type: "button",
			className: `${btnGhost} mt-6`,
			onClick: onRetry,
			children: "Tentar o microfone de novo"
		})] }),
		!training ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "mt-6 text-pretty text-sm text-muted",
			children: session.dispatch.mode === "training" ? "Nada foi enviado." : "Confira se o SMS saiu e se a ligação foi atendida."
		}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "mt-6 text-pretty text-sm text-muted",
			children: "Nenhuma ligação foi feita e nenhum SMS saiu."
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "mt-4 rounded-2xl bg-surface px-4 py-3",
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "sos-copy text-pretty text-sm text-fg",
				children: session.text
			})
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
			type: "button",
			className: "mt-3 min-h-11 text-left text-sm text-fg underline",
			onClick: onCopy,
			children: "Copiar mensagem"
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
			type: "button",
			className: `${btnGhost} mt-6`,
			onClick: onHome,
			children: "Voltar ao início"
		})
	] });
}
function StatusRow({ label, value }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "flex items-baseline justify-between gap-4 border-b border-muted/20 py-3",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", {
			className: "text-sm text-muted",
			children: label
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", {
			className: "text-right text-sm text-fg",
			children: value
		})]
	});
}
function Home() {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(FarolApp, {});
}
//#endregion
export { Home as component };

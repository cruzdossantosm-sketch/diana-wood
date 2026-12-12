import { mapsUrl } from "./format";

export type DispatchMode = "training" | "mobile" | "desktop";

export type DispatchResult = {
  mode: DispatchMode;
  recipients: string[];
  smsOpened: boolean;
  callOpened: boolean;
};

export function toSmsAddress(phone: string): string | null {
  const trimmed = phone.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 15) return null;
  if (trimmed.startsWith("+")) return digits;
  if (digits.startsWith("55") && digits.length >= 12) return digits;
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  return digits;
}

export function policeDigits(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  return digits || "190";
}

export function buildSosText(input: {
  ownerName: string;
  lat: number | null;
  lng: number | null;
  when: Date;
}): string {
  const who = input.ownerName.trim();
  const lead = who
    ? `SOCORRO. ${who} precisa de ajuda agora.`
    : "SOCORRO. Preciso de ajuda agora.";
  const time = new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(input.when);
  const lines = [lead];
  if (input.lat != null && input.lng != null) {
    lines.push(`Mapa: ${mapsUrl(input.lat, input.lng)}`);
  } else {
    lines.push("Localização ainda indisponível.");
  }
  lines.push(time);
  return lines.join("\n");
}

export function isMobileUa(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

export function buildSmsHref(numbers: string[], body: string): string {
  const list = numbers.join(",");
  const encoded = encodeURIComponent(body);
  const ios =
    typeof navigator !== "undefined" && /iPhone|iPad|iPod/i.test(navigator.userAgent);
  if (ios) return `sms:/open?addresses=${list}&body=${encoded}`;
  return `sms:${list}?body=${encoded}`;
}

export function clickHref(href: string) {
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (!navigator.clipboard?.writeText) return false;
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function dispatchAlerts(opts: {
  training: boolean;
  phones: string[];
  body: string;
  police: string;
}): DispatchResult {
  const recipients = opts.phones
    .map((phone) => toSmsAddress(phone))
    .filter((value): value is string => Boolean(value));

  if (opts.training) {
    return { mode: "training", recipients, smsOpened: false, callOpened: false };
  }

  if (!isMobileUa()) {
    return { mode: "desktop", recipients, smsOpened: false, callOpened: false };
  }

  if (recipients.length > 0) {
    clickHref(buildSmsHref(recipients, opts.body));
  }
  window.setTimeout(() => {
    clickHref(`tel:${policeDigits(opts.police)}`);
  }, 700);

  return {
    mode: "mobile",
    recipients,
    smsOpened: recipients.length > 0,
    callOpened: true,
  };
}

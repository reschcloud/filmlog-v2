// SPDX-FileCopyrightText: 2026 Michael Resch
// SPDX-License-Identifier: EUPL-1.2

// Passkeys (WebAuthn, ADR-0052). Der Server schickt und erwartet alle Binärwerte als base64url.
// Eigene Umwandlung statt PublicKeyCredential.parse…FromJSON(): Das fehlt in älteren Safari-Versionen.

import { api } from "../api";
import type { PasskeyInfo } from "../types";

interface CredentialRef {
  id: string;
  type: "public-key";
  transports?: AuthenticatorTransport[];
}

interface CreationOptionsJson
  extends Omit<PublicKeyCredentialCreationOptions, "challenge" | "user" | "excludeCredentials"> {
  challenge: string;
  user: { id: string; name: string; displayName: string };
  excludeCredentials?: CredentialRef[];
}

interface RequestOptionsJson extends Omit<PublicKeyCredentialRequestOptions, "challenge" | "allowCredentials"> {
  challenge: string;
}

function toBytes(value: string): Uint8Array<ArrayBuffer> {
  const raw = atob(value.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

function toBase64url(buffer: ArrayBuffer): string {
  let raw = "";
  for (const b of new Uint8Array(buffer)) raw += String.fromCharCode(b);
  return btoa(raw).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Warum Passkeys hier nicht gehen, oder null. */
export function passkeyProblem(): string | null {
  const host = location.hostname;
  if (/^[\d.]+$/.test(host) || host.includes(":")) {
    return "Passkeys funktionieren nur über einen Domainnamen, nicht über eine IP-Adresse.";
  }
  if (!window.isSecureContext) return "Passkeys funktionieren nur über HTTPS mit einem gültigen Zertifikat.";
  if (!("PublicKeyCredential" in window)) return "Dieser Browser unterstützt keine Passkeys.";
  return null;
}

/** Die Browser melden Abbruch, Zeitablauf und „kein Passkey vorhanden“ absichtlich gleich. */
function readable(e: unknown): Error {
  if (e instanceof DOMException) {
    if (e.name === "InvalidStateError") return new Error("Auf diesem Gerät gibt es schon einen Passkey für Filmlog.");
    if (e.name === "NotAllowedError" || e.name === "AbortError") {
      return new Error("Abgebrochen, oder es gibt keinen passenden Passkey.");
    }
    if (e.name === "SecurityError") return new Error("Für diese Adresse lässt der Browser keine Passkeys zu.");
    return new Error("Der Passkey konnte nicht verwendet werden.");
  }
  return e instanceof Error ? e : new Error("Der Passkey konnte nicht verwendet werden.");
}

function envelope(c: PublicKeyCredential, response: Record<string, unknown>): Record<string, unknown> {
  return {
    id: c.id,
    rawId: toBase64url(c.rawId),
    type: c.type,
    clientExtensionResults: c.getClientExtensionResults(),
    response: { clientDataJSON: toBase64url(c.response.clientDataJSON), ...response },
  };
}

/** Gibt es für diese Adresse einen Passkey? Fehler zählen als nein: Das Passwort geht immer. */
export async function passkeyAvailable(): Promise<boolean> {
  if (passkeyProblem()) return false;
  try {
    const query = `host=${encodeURIComponent(location.hostname)}`;
    return (await api.get<{ available: boolean }>(`/auth/login/passkey?${query}`)).available;
  } catch {
    return false;
  }
}

export async function loginWithPasskey(remember: boolean): Promise<void> {
  const options = await api.post<RequestOptionsJson>("/auth/login/passkey/options");
  let credential: PublicKeyCredential;
  try {
    credential = (await navigator.credentials.get({
      publicKey: { ...options, challenge: toBytes(options.challenge), allowCredentials: [] },
    })) as PublicKeyCredential;
  } catch (e) {
    throw readable(e);
  }
  const r = credential.response as AuthenticatorAssertionResponse;
  await api.post("/auth/login/passkey", {
    remember,
    credential: envelope(credential, {
      authenticatorData: toBase64url(r.authenticatorData),
      signature: toBase64url(r.signature),
      userHandle: r.userHandle ? toBase64url(r.userHandle) : null,
    }),
  });
}

export async function createPasskey(name: string, password: string): Promise<PasskeyInfo> {
  const options = await api.post<CreationOptionsJson>("/auth/passkeys/options", { password });
  let credential: PublicKeyCredential;
  try {
    credential = (await navigator.credentials.create({
      publicKey: {
        ...options,
        challenge: toBytes(options.challenge),
        user: { ...options.user, id: toBytes(options.user.id) },
        excludeCredentials: (options.excludeCredentials ?? []).map((c) => ({ ...c, id: toBytes(c.id) })),
      },
    })) as PublicKeyCredential;
  } catch (e) {
    throw readable(e);
  }
  const r = credential.response as AuthenticatorAttestationResponse;
  return api.post<PasskeyInfo>("/auth/passkeys", {
    name,
    credential: envelope(credential, { attestationObject: toBase64url(r.attestationObject) }),
  });
}

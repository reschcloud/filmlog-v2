// SPDX-FileCopyrightText: 2026 Michael Resch
// SPDX-License-Identifier: EUPL-1.2

let rerender: (keepScroll?: boolean) => void = () => {};

export function setRerender(fn: (keepScroll?: boolean) => void): void {
  rerender = fn;
}

/**
 * Hash-Navigation, z. B. navigate("film/42/5"). Gleiche Adresse -> Ansicht neu laden.
 * keepScroll hält die Leseposition (z. B. nach dem Verwerfen einer Offline-Aufnahme).
 */
export function navigate(path: string, keepScroll = false): void {
  if (location.hash.slice(1) === path) {
    rerender(keepScroll);
  } else {
    location.hash = path;
  }
}

export function currentRoute(): { name: string; params: string[] } {
  const [name, ...params] = location.hash.slice(1).split("/");
  return { name: name || "start", params };
}

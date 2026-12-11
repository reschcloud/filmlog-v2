// SPDX-FileCopyrightText: 2026 Michael Resch
// SPDX-License-Identifier: EUPL-1.2

export interface ViewContext {
  el: HTMLElement;
  params: string[];
  /** Beendet Listener und andere laufende Arbeit beim Verlassen der Ansicht. */
  signal: AbortSignal;
  /** false, sobald der Nutzer die Ansicht verlassen hat */
  alive: () => boolean;
}

export type ViewFn = (ctx: ViewContext) => void | Promise<void>;

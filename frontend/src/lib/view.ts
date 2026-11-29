export interface ViewContext {
  el: HTMLElement;
  params: string[];
  /** Beendet Listener und andere laufende Arbeit beim Verlassen der Ansicht. */
  signal: AbortSignal;
  /** false, sobald der Nutzer die Ansicht verlassen hat */
  alive: () => boolean;
}

export type ViewFn = (ctx: ViewContext) => void | Promise<void>;

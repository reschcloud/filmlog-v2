// SPDX-FileCopyrightText: 2026 Michael Resch
// SPDX-License-Identifier: EUPL-1.2

import { errMsg } from "../api";
import { login } from "../lib/auth";
import { qs, showError, withBusy } from "../lib/dom";

export function renderLogin(el: HTMLElement, onSuccess: () => void): void {
  el.classList.add("login-view");
  // Aufbau wie in pishow, wo Strongbox unter iOS das Passwort anbietet: eigenes Label mit for/id und
  // kein Namensfeld, auch kein verstecktes (ADR-0051).
  el.innerHTML = `
    <h1 class="view-title">Anmelden</h1>
    <form id="loginForm" class="card" method="post">
      <div class="login-field">
        <label for="password">Passwort</label>
        <input id="password" name="password" type="password" autocomplete="current-password" required>
      </div>
      <label class="check-label">
        <input type="checkbox" name="remember" checked>
        Angemeldet bleiben
      </label>
      <button type="submit" class="btn-primary">Anmelden</button>
    </form>`;
  const form = qs<HTMLFormElement>(el, "#loginForm");
  const submit = qs<HTMLButtonElement>(form, "button[type=submit]");
  form.onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const password = String(fd.get("password") ?? "");
    const remember = form.elements.namedItem("remember") as HTMLInputElement;
    await withBusy(submit, async () => {
      try {
        await login(password, remember.checked);
        onSuccess();
      } catch (err) {
        showError(form, errMsg(err));
      }
    });
  };
  // Auf Touch nicht automatisch fokussieren: Die Tastatur würde den Anmelden-Button verdecken.
  if (window.matchMedia?.("(pointer: fine)").matches) qs<HTMLInputElement>(form, "#password").focus();
}

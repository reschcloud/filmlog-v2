// SPDX-FileCopyrightText: 2026 Michael Resch
// SPDX-License-Identifier: EUPL-1.2

import { api, ApiError, NetworkError } from "../api";
import { cacheClear } from "./cache";
import { isNetworkBlocked } from "./connection";

export type MeResult = "ok" | "unauthorized" | "offline";

export async function fetchMe(): Promise<MeResult> {
  if (isNetworkBlocked()) return "offline";
  try {
    await api.get("/auth/me", { timeoutMs: 6000 });
    return "ok";
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) return "unauthorized";
    if (e instanceof NetworkError || e instanceof ApiError) return "offline";
    throw e;
  }
}

export async function login(username: string, password: string, remember: boolean): Promise<void> {
  await api.post("/auth/login", { username, password, remember });
}

export async function logout(): Promise<void> {
  try {
    await api.post("/auth/logout");
  } finally {
    cacheClear();
  }
}

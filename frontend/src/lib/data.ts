// SPDX-FileCopyrightText: 2026 Michael Resch
// SPDX-License-Identifier: EUPL-1.2

import { fetchCached, cacheGet, cacheSet, type Cached } from "./cache";
import { api } from "../api";
import type { Catalog, Dashboard, FrameSuggestion } from "../types";

const CATALOG_KEY = "catalog";
const DASHBOARD_KEY = "dashboard";

/** cachedTimeoutMs: Wartezeit auf den Server, wenn ein lokaler Stand vorliegt (danach Cache). */
export function getCatalog(cachedTimeoutMs?: number): Promise<Cached<Catalog>> {
  return fetchCached<Catalog>(CATALOG_KEY, "/api/v2/catalog", cachedTimeoutMs);
}

export function getDashboard(cachedTimeoutMs?: number): Promise<Cached<Dashboard>> {
  return fetchCached<Dashboard>(DASHBOARD_KEY, "/api/v2/dashboard", cachedTimeoutMs);
}

const suggestionKey = (roll: number) => `frame-suggestion.${roll}`;

export function getFrameSuggestion(roll: number): Promise<Cached<FrameSuggestion>> {
  return fetchCached<FrameSuggestion>(suggestionKey(roll), `/api/v2/suggestions/frame?roll=${roll}`);
}

/** Zuletzt geladener Vorschlag ohne Netzwerk – zum sofortigen Vorbelegen. */
export function cachedFrameSuggestion(roll: number): FrameSuggestion | null {
  return cacheGet<FrameSuggestion>(suggestionKey(roll))?.data ?? null;
}

/** Katalog nach Änderungen frisch laden und im Cache ablegen. */
export async function reloadCatalog(): Promise<Catalog> {
  const data = await api.get<Catalog>("/api/v2/catalog");
  cacheSet(CATALOG_KEY, data);
  return data;
}

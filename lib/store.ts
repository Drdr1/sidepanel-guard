/** Saved sites live in chrome.storage.local so the side panel, the background worker and pages all see the same list. */
import { browser } from 'wxt/browser';

export type SavedSite = { site: string; label: string; steps: string };

const KEY = 'savedSites';

export async function getSites(): Promise<SavedSite[]> {
  const found = await browser.storage.local.get(KEY);
  return Array.isArray(found[KEY]) ? (found[KEY] as SavedSite[]) : [];
}

export async function saveSite(entry: SavedSite): Promise<SavedSite[]> {
  const rest = (await getSites()).filter((s) => s.site !== entry.site);
  const next = [...rest, entry].sort((a, b) => a.label.localeCompare(b.label));
  await browser.storage.local.set({ [KEY]: next });
  return next;
}

export async function removeSite(site: string): Promise<SavedSite[]> {
  const next = (await getSites()).filter((s) => s.site !== site);
  await browser.storage.local.set({ [KEY]: next });
  return next;
}

export function onSitesChanged(listener: (sites: SavedSite[]) => void): () => void {
  const handler = (changes: Record<string, { newValue?: unknown }>, area: string) => {
    if (area === 'local' && changes[KEY]) listener((changes[KEY].newValue as SavedSite[]) ?? []);
  };
  browser.storage.onChanged.addListener(handler);
  return () => browser.storage.onChanged.removeListener(handler);
}

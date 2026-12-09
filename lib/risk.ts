/**
 * Decides whether a sign-in page should be paused, and says why in plain language.
 * Pure functions: no browser APIs, so every rule is unit-tested.
 */

export type Reason = { code: 'known_dangerous' | 'lookalike' | 'not_encrypted' | 'numeric_address'; text: string };
export type Assessment = { risky: boolean; reasons: Reason[] };

/** Hosts used by the demo and the tests. A real build would load a maintained list. */
export const KNOWN_DANGEROUS = ['account-verify-now.test', 'free-prize-claim.test'];

/** "www.MyBank.com:8443" -> "mybank.com" (naive: last two labels, no public-suffix list). */
export function siteOf(host: string): string {
  const clean = (host.toLowerCase().split(':')[0] ?? '').replace(/\.$/, '');
  if (/^\d+\.\d+\.\d+\.\d+$/.test(clean)) return clean;
  return clean.split('.').slice(-2).join('.');
}

export function hostFromInput(input: string): string | null {
  const text = input.trim();
  if (!text) return null;
  try {
    const url = new URL(/^[a-z]+:\/\//i.test(text) ? text : `https://${text}`);
    return url.hostname.includes('.') ? siteOf(url.hostname) : null;
  } catch {
    return null;
  }
}

function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next.push(Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)));
    }
    row = next;
  }
  return row[b.length]!;
}

/** Letters that are commonly swapped for look-alike digits or pairs. */
function unmask(name: string): string {
  return name.replace(/0/g, 'o').replace(/1/g, 'l').replace(/3/g, 'e').replace(/5/g, 's').replace(/rn/g, 'm').replace(/vv/g, 'w');
}

/** The saved site this host imitates, if any. The saved site itself is never a lookalike. */
export function lookalikeOf(host: string, savedSites: string[]): string | null {
  const site = siteOf(host);
  const name = site.split('.')[0] ?? '';
  for (const saved of savedSites) {
    if (site === saved) return null;
  }
  for (const saved of savedSites) {
    const savedName = saved.split('.')[0] ?? '';
    if (savedName.length < 4) continue; // too short to compare safely
    const close = distance(name, savedName) <= (savedName.length >= 8 ? 2 : 1);
    const masked = unmask(name) === savedName;
    const embedded = name !== savedName && name.split(/[-_]/).includes(savedName);
    const subdomainTrick = host.toLowerCase().split('.').slice(0, -2).includes(savedName);
    const otherEnding = name === savedName; // same name, different ending (.co instead of .com)
    if (close || masked || embedded || subdomainTrick || otherEnding) return saved;
  }
  return null;
}

/** Only pages that ask for a password are paused: with nothing to steal there is nothing to warn about. */
export function assess(pageUrl: string, hasPasswordField: boolean, savedSites: string[], knownDangerous: string[] = KNOWN_DANGEROUS): Assessment {
  const reasons: Reason[] = [];
  let url: URL;
  try {
    url = new URL(pageUrl);
  } catch {
    return { risky: false, reasons };
  }
  if (!hasPasswordField || !/^https?:$/.test(url.protocol)) return { risky: false, reasons };

  const site = siteOf(url.hostname);
  if (knownDangerous.includes(site)) {
    reasons.push({ code: 'known_dangerous', text: `${site} is on a list of sites known to steal passwords.` });
  }
  const imitated = lookalikeOf(url.hostname, savedSites);
  if (imitated) {
    reasons.push({ code: 'lookalike', text: `This address is ${site}. It looks like your saved site ${imitated}, but it is a different site.` });
  }
  if (/^\d+\.\d+\.\d+\.\d+$/.test(url.hostname) && url.hostname !== '127.0.0.1') {
    reasons.push({ code: 'numeric_address', text: 'This page uses a number instead of a name for its address. Real sign-in pages rarely do.' });
  }
  if (url.protocol === 'http:' && !['localhost', '127.0.0.1'].includes(url.hostname) && reasons.length === 0 && !savedSites.includes(site)) {
    reasons.push({ code: 'not_encrypted', text: 'This page is not protected (no padlock), so a password typed here could be read by others.' });
  }
  return { risky: reasons.length > 0, reasons };
}

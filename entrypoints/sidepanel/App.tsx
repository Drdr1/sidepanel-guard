import { useEffect, useState, type FormEvent } from 'react';
import { browser } from 'wxt/browser';
import { hostFromInput } from '@/lib/risk';
import { getSites, onSitesChanged, removeSite, saveSite, type SavedSite } from '@/lib/store';

export default function App() {
  const [sites, setSites] = useState<SavedSite[] | null>(null);
  const [address, setAddress] = useState('');
  const [label, setLabel] = useState('');
  const [steps, setSteps] = useState('');
  const [error, setError] = useState('');
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    getSites().then(setSites).catch(() => setError('Saved sites could not be loaded. Close and reopen this panel.'));
    return onSitesChanged(setSites);
  }, []);

  async function useCurrentTab() {
    const [tab] = await browser.tabs.query({ active: true, lastFocusedWindow: true });
    const host = tab?.url ? hostFromInput(tab.url) : null;
    if (!host) return setError('Open the website in a tab first, then press this button again.');
    setError('');
    setAddress(host);
    if (!label) setLabel(tab?.title?.slice(0, 40) ?? host);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const site = hostFromInput(address);
    if (!site) return setError('Type a website address like mybank.com.');
    setError('');
    setSites(await saveSite({ site, label: label.trim() || site, steps: steps.trim() }));
    setAddress('');
    setLabel('');
    setSteps('');
  }

  return (
    <main>
      <h1>Your trusted sites</h1>
      <p className="lede">Sign-in pages that imitate a site you saved here are paused before you can type a password.</p>

      {sites === null ? (
        <p>Loading your sites.</p>
      ) : sites.length === 0 ? (
        <p className="empty">No sites saved yet. Add your bank or email below to protect them.</p>
      ) : (
        <ul className="sites" aria-label="Saved sites">
          {sites.map((s) => (
            <li key={s.site}>
              <div className="head">
                <a href={`https://${s.site}`} target="_blank" rel="noreferrer">{s.label}</a>
                <span className="addr">{s.site}</span>
              </div>
              <div className="row">
                {s.steps && (
                  <button aria-expanded={open === s.site} onClick={() => setOpen(open === s.site ? null : s.site)}>
                    {open === s.site ? 'Hide steps' : 'Show steps'}
                  </button>
                )}
                <button onClick={async () => setSites(await removeSite(s.site))} aria-label={`Remove ${s.label}`}>Remove</button>
              </div>
              {open === s.site && <p className="steps">{s.steps}</p>}
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={submit}>
        <h2>Add a site</h2>
        <button type="button" onClick={useCurrentTab}>Use the site I have open</button>
        <label>Website address<input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="mybank.com" /></label>
        <label>Name to show<input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="My bank" /></label>
        <label>Steps to remember (optional)<textarea value={steps} onChange={(e) => setSteps(e.target.value)} rows={3} placeholder="How I sign in or pay a bill here" /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" className="primary">Save site</button>
      </form>
    </main>
  );
}

import { browser } from 'wxt/browser';
import { defineContentScript } from 'wxt/utils/define-content-script';
import { assess, siteOf, type Reason } from '@/lib/risk';
import { getSites } from '@/lib/store';

/**
 * Runs on every page. If the page asks for a password and something about its address looks wrong,
 * it covers the page with a plain-language warning before anything can be typed.
 */
export default defineContentScript({
  matches: ['http://*/*', 'https://*/*'],
  runAt: 'document_idle',
  main() {
    let shown = false;
    let allowed = false;

    async function check() {
      if (shown || allowed) return;
      if (!document.querySelector('input[type="password"]')) return;
      const saved = (await getSites()).map((s) => s.site);
      const result = assess(location.href, true, saved);
      if (result.risky && !shown && !allowed) {
        shown = true;
        pause(result.reasons);
        void browser.runtime.sendMessage({ type: 'paused', site: siteOf(location.hostname) }).catch(() => {});
      }
    }

    function pause(reasons: Reason[]) {
      const host = document.createElement('div');
      host.id = 'sidepanel-guard-pause';
      const root = host.attachShadow({ mode: 'open' });
      root.innerHTML = `
        <style>
          :host { all: initial; }
          .cover { position: fixed; inset: 0; z-index: 2147483647; background: #fdf6e7; color: #1c1a17;
                   font: 20px/1.5 system-ui, sans-serif; display: grid; place-items: center; padding: 24px; overflow: auto; }
          .box { max-width: 640px; }
          h1 { font-size: 32px; line-height: 1.2; margin: 0 0 16px; }
          ul { margin: 0 0 24px; padding-left: 24px; } li { margin-bottom: 10px; }
          .row { display: flex; flex-wrap: wrap; gap: 12px; }
          button { font: inherit; font-weight: 600; padding: 14px 22px; border-radius: 8px; cursor: pointer; border: 2px solid #1c1a17; }
          .leave { background: #1c1a17; color: #fff; }
          .stay { background: transparent; color: #1c1a17; }
          button:focus-visible { outline: 4px solid #0b57d0; outline-offset: 3px; }
          p { margin: 0 0 16px; }
        </style>
        <div class="cover" role="alertdialog" aria-modal="true" aria-labelledby="t" aria-describedby="d">
          <div class="box">
            <h1 id="t">Wait before you type your password</h1>
            <p id="d">Something about this page does not look right:</p>
            <ul></ul>
            <p>If an email or message sent you here, do not sign in. Ask someone you trust first.</p>
            <div class="row">
              <button class="leave">Leave this page</button>
              <button class="stay">I checked, continue</button>
            </div>
          </div>
        </div>`;
      const list = root.querySelector('ul')!;
      for (const reason of reasons) {
        const item = document.createElement('li');
        item.textContent = reason.text; // text only: nothing from the page or the address is treated as HTML
        list.append(item);
      }
      root.querySelector('.leave')!.addEventListener('click', () => location.replace('about:blank'));
      root.querySelector('.stay')!.addEventListener('click', () => {
        allowed = true;
        host.remove();
      });
      document.documentElement.append(host);
      (root.querySelector('.leave') as HTMLButtonElement).focus();
    }

    void check();
    // Sign-in forms are often added after the page loads.
    new MutationObserver(() => void check()).observe(document.documentElement, { childList: true, subtree: true });
  },
});

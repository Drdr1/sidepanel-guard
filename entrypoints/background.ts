import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';

export default defineBackground(() => {
  // Clicking the toolbar button opens the side panel.
  browser.sidePanel?.setPanelBehavior({ openPanelOnActionClick: true }).catch((e) => console.error('sidePanel', e));

  // Count pauses so the panel can show that the guard is working. Kept in session storage: gone when Chrome closes.
  browser.runtime.onMessage.addListener((message: { type?: string; site?: string }) => {
    if (message?.type !== 'paused') return;
    void browser.storage.session.get('pauses').then(async ({ pauses }) => {
      const list = Array.isArray(pauses) ? pauses : [];
      await browser.storage.session.set({ pauses: [...list, { site: message.site, at: Date.now() }].slice(-20) });
    });
  });
});

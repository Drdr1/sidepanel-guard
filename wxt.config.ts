import { defineConfig } from 'wxt';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'Sidepanel Guard',
    description: 'Pauses sign-in pages that look wrong and keeps your trusted sites in a side panel.',
    permissions: ['storage', 'sidePanel', 'tabs'],
    action: { default_title: 'Open Sidepanel Guard' },
  },
});

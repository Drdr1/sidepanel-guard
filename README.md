# Sidepanel Guard

A small Chrome extension that pauses a sign-in page when its address looks wrong, explains why in plain language, and keeps a person's trusted sites and their own how-to notes in a side panel. It is written for people who are not confident online, so the text is large, the wording is plain and every control works from the keyboard.

It is a sample project, built to show how I build and verify an extension: React, TypeScript, WXT, Manifest V3, with the checks run in a real installed Chrome. The site names in it are fictional and the "known dangerous" list is a two-entry test list.

![The pause shown on a lookalike sign-in page](docs/pause.png)

## What it does

- **Pauses risky sign-in pages.** Only pages that ask for a password are checked. The page is covered before anything can be typed, with the reason stated in a sentence: the address imitates a site you saved, the site is on the dangerous list, the address is a bare number, or the page is unprotected.
- **Lets the person decide.** "Leave this page" has the focus. "I checked, continue" removes the pause for that page and does not ask again.
- **Side panel.** Save a site with a name and optional steps to remember, reopen it later, remove it. Saved sites are what the lookalike check compares against.

Everything stays in the browser. The extension makes no network requests and has no backend.

## How it is verified

| Check | Command | What it covers |
|---|---|---|
| Unit tests | `npm test` | 22 tests on the risk rules: lookalike patterns, the saved site itself never flagged, pages without a password field never paused |
| Installed-browser tests | `npm run e2e` | 10 tests that load the built extension into Chrome and use it |
| Types | `npm run typecheck` | Strict TypeScript, including unchecked index access |

The browser tests install the contents of `.output/chrome-mv3`, the same files `npm run zip` packages. They cover:

1. The side panel renders, with no console errors.
2. A saved site and its steps are still there after the panel is closed and reopened.
3. At 320px wide with text size doubled, nothing overflows sideways and every button can be reached.
4. Text that is not a web address is rejected with a message.
5. A lookalike sign-in page is paused, the reason names both addresses, and the safe button has focus.
6. After "I checked, continue" the pause does not return on that page.
7. The real saved site is not paused, and a lookalike page with no password field is not paused.
8. A known-dangerous site is paused even when nothing is saved.
9. A password field added after the page loads is still caught.
10. Removing a saved site stops the lookalike warning.

CI runs all of this on every push, then packages the ZIP, prints its SHA-256 and attaches it to the run, so a tested build can be matched to the exact file.

## Run it

```bash
npm install
npm run build
npm test
npx playwright install chromium     # once
npm run e2e
```

To try it by hand: open `chrome://extensions`, turn on Developer mode, choose "Load unpacked" and pick `.output/chrome-mv3`. Click the toolbar button to open the side panel, save `mybank.com`, then visit a sign-in page on a similar-looking address.

## If a side panel opens blank

The order I check in, since this is the most common failure after installing a build:

1. **The panel's own console.** Right-click inside the panel, Inspect. A startup error there (a thrown exception, a failed import) means React never mounted.
2. **The Network tab in that same inspector.** A 404 for the script or stylesheet means the built HTML points at a path that is not in the package, usually an absolute path where a relative one is needed.
3. **Content Security Policy.** Manifest V3 pages cannot run inline scripts or load scripts from another site. Chrome reports the block in the console and renders nothing.
4. **The manifest in the installed copy.** `side_panel.default_path` must name a file that exists in the installed folder, and the `sidePanel` permission must be present.
5. **The service worker.** On `chrome://extensions`, the extension's "Errors" button and "service worker" link show background failures, which matter when the panel waits on a message that never arrives.
6. **Which build is installed.** Compare the version and checksum of the installed files with the build that was tested. A blank panel is often simply an older ZIP.

## Limits

- The lookalike check uses simple rules on the site name (edit distance, common character swaps, the saved name used as a subdomain or with extra words). It does not use a public-suffix list, so addresses like `example.co.uk` are compared on their last two labels.
- The dangerous-site list is a fixed test list, not a maintained feed.
- Tested in Chrome on Linux, locally and in CI. Not tested on macOS or Windows.
- No voice, calls, messaging or accounts. Those need a backend and are outside this sample.

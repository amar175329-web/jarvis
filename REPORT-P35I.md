# REPORT — P35i (Chat Layout Real Fix + Default Latest Thread + Home `+ Naya chat` + Playwright Self-Test)

- **Date:** 2026-12-03
- **Base branch / commit:** `p35h-chatlayout` -> `cee5610a1aa361c46632cc856544bdf26e04a174` (`cee5610`)
- **Preview branch / commit:** `p35i-chatflow` -> `1047ec7e20d7d7dcad872a8dd96e9220a9b7092d` (`1047ec7`)
- **Report branch:** `reports/p35i`
- **Playwright MCP status:** Playwright MCP tools are not connected in this session; used Python Playwright (`playwright.sync_api` + Chromium headless) against local `vite preview` with `page.route('**/api/**')` mocks inside the test script only (zero app auth bypass).
- **Rounds needed:** **1 round** (9/9 Playwright assertions passed on Round 1 + visual screenshot inspection confirmed).
- **Guardrails honored:** Production/`main`/`jarvis-v2` untouched ✅ | No force push ✅ | Zero new `api/` files & zero server code changes ✅ | No DB/migration/tests-real/kill-switch ✅ | No secrets ✅

---

## 1. Asli Wajah (Why Compose Hid & Page Scrolled on Android Chrome)

1. **`min-height: 100vh` beat `height: var(--app-vh)` (`app/src/ui.css:3`):** `body` aur `.app` par base rule `min-height: 100vh` tha, jise P35h mein override nahi kiya gaya tha. CSS spec ke hisaab se `min-height` hamesha `height` aur `max-height` ko hara deta hai. Android Chrome par `100vh` (large viewport) visible height (`--app-vh`, address bar + keyboard ke saath) se bada hota hai, isliye `.app` screen se lamba ho jaata tha, compose neeche chhup jaata tha, aur `+` dabane par poora page scroll ho kar upar ka header gayab kar deta tha.
2. **Default purani chat & loading:** P35f mein `startEmpty={true}` se Chat page hamesha khaali khulta tha aur loading state (`Chat load ho rahi hai...`) nahi thi; saath hi `threads.list` khaali hone par purana code khud naya thread create kar deta tha.

---

## 2. Badli Hui Files (4 files, +53 / -40 lines — zero server/API changes)

1. **`app/src/ui.css`:**
   - `html.chat-lock-body, body.chat-lock-body` aur `.app.chat-page-open` par `min-height: 0 !important;` joda (ab `var(--app-vh, 100dvh)` kabhi `100vh` se override nahi hota).
   - `.app.chat-page-open .chat-page-card` par `min-height: 0 !important; flex: 1 1 0;` (koi apni `100vh`/`dvh`/`--app-vh` height nahi).
   - Card ke andar: `.chat-page-bar` (`flex: 0 0 auto`), `.chat-thread` (`flex: 1 1 0; min-height: 0; overflow-y: auto`), `.chat-bottom-dock` (`flex: 0 0 auto`).
   - Short/keyboard viewport (`@media(max-height: 460px)`) ke liye compact spacing taaki `390x380` par bhi Topbar + `+ Naya chat` + messages + chip + compose sab ek saath dikhein.
   - Added `.chat-loading` / `.chat-empty-hint` styles.
2. **`app/src/components/Chat.tsx`:**
   - Replaced `startEmpty` with `showHeaderBar`; Chat page aur Home widget dono ab default `threads.list` ka sabse haali (latest) thread uske messages ke saath auto-load karte hain.
   - Agar koi thread nahi hai to khud naya thread nahi banta (khaali state rehti hai; naya thread sirf pehla message bhejne par `ensureThread()` se banta hai).
   - Added `loadingThread` state showing **`Chat load ho rahi hai...`** during fetch (no blank white page).
   - Added `resetNonce` prop so Home widget ka `+ Naya chat` button bhi wahi empty-chat reset chalata hai.
3. **`app/src/components/HomePage.tsx`:**
   - Chat header (`.companion-head`) mein chhota **`+ Naya chat`** button joda (`newChatNonce` -> `<Chat resetNonce={newChatNonce} />`).
4. **`app/src/App.tsx`:**
   - Chat page par `showHeaderBar={true}` pass kiya (History ka `"Isi chat ko jaari rakho"` pehle jaisa `initialThreadId` se chalta hai).

---

## 3. Playwright Self-Test Pass/Fail Table (Local `vite preview`, `page.route('**/api/**')` SIMULATED — Round 1)

| Check | Mode | Result | Evidence | Screenshot |
|---|---|---|---|---|
| Home `+ Naya chat` & compose size (`390x740`) | SIMULATED | ✅ PASS | `btn=True`, `composeH=66.0px`, `taH=44.0px` | *(verified in DOM)* |
| Chat loaded (`390x740`) | SIMULATED | ✅ PASS | `sh=740 <= ih=740` (`noPageScroll=true`), `titleVis=true`, `barVis=true`, `composeBottom=723 <= 740`, `threadH=537`, `threadScrolls=true`, `taFont=16`, `msgs=14` | `reports/p35i/screens/chat_390x740_loaded.png` |
| Chat with file chip (`390x740`) | SIMULATED | ✅ PASS | `sh=740 <= ih=740`, `titleVis=true`, `barVis=true`, `composeBottom=723 <= 740`, `threadH=497 >= 48` | `reports/p35i/screens/chat_390x740_chip.png` |
| Upload 503 fallback (`390x740`) | SIMULATED | ✅ PASS | `chipGone=True`, `"File upload nahi ho payi"` shown, text still sent (`textSent=True`) | `reports/p35i/screens/chat_390x740_upload503.png` |
| `+ Naya chat` resets to empty (`390x740`) | SIMULATED | ✅ PASS | `msgs=0`, `emptyHint=True` | `reports/p35i/screens/chat_390x740_newchat.png` |
| Chat loaded (`390x660`) | SIMULATED | ✅ PASS | `sh=660 <= ih=660`, `titleVis=true`, `barVis=true`, `composeBottom=643 <= 660`, `threadH=457`, `threadScrolls=true`, `taFont=16`, `msgs=14` | `reports/p35i/screens/chat_390x660_loaded.png` |
| Chat with file chip (`390x660`) | SIMULATED | ✅ PASS | `sh=660 <= ih=660`, `titleVis=true`, `barVis=true`, `composeBottom=643 <= 660`, `threadH=417 >= 48` | `reports/p35i/screens/chat_390x660_chip.png` |
| Chat loaded (`390x380` keyboard) | SIMULATED | ✅ PASS | `sh=380 <= ih=380`, `titleVis=true`, `barVis=true`, `composeBottom=367 <= 380`, `threadH=204`, `threadScrolls=true`, `taFont=16`, `msgs=14` | `reports/p35i/screens/chat_390x380_kbd_loaded.png` |
| Chat with file chip (`390x380` keyboard) | SIMULATED | ✅ PASS | `sh=380 <= ih=380`, `titleVis=true`, `barVis=true`, `composeBottom=367 <= 380`, `threadH=164 >= 48` | `reports/p35i/screens/chat_390x380_kbd_chip.png` |
| Live Vercel Preview browser check | REAL | ⛔ NOT RUN | BLOCKED — Vercel Authentication SSO (`HTTP 302` to `vercel.com/sso-api`); not bypassed | — |

- **JS `pageerror` count:** `0` across all 3 viewports. (Only expected browser network log for the intentionally mocked `503` upload test.)

---

## 4. Repo Checks & Build Results

- **`npm run register`:** ✅ PASS (`170 units, 0 agent office(s) created, 5 registry file(s) rewritten`)
- **`npm run check`:** ✅ PASS (`170 units, 40 containers`)
- **`npm run test:all`:** ✅ PASS (`ALL PASSED: 545 tests in 19 packages`, 0 failed; `packages/db/tests-real` NOT run)
- **`npm run build --prefix app` (`tsc --noEmit && vite build`):** ✅ PASS (`96 modules transformed`, `2.59s`; `Chat-AsRB6nd1.js` `10.48 kB`, `index-DBGF4njX.css` `51.99 kB`)
- **Secret scan:** ✅ PASS (`0 matches`)

---

## 5. Preview URL & Memory Status

- **Preview Branch (`p35i-chatflow`, `1047ec7`):** https://jarvis-git-p35i-chatflow-shehamar70-9192s-projects.vercel.app
- **Vercel Inspect URL:** https://vercel.com/shehamar70-9192s-projects/jarvis/7s6E6dP2bTgaP4TDnAwb39WfKZFj
- **Vercel Deploy Status (`1047ec7`):** `success` (`Deployment has completed`)
- **HTTP Probe:** `HTTP 302` (`location: https://vercel.com/sso-api?...`, `time_total=0.178s`)
- **Memory updated:** `no`

---

## 6. Amit ka agla kaam

1. Apne Android Chrome par Preview URL kholo (Vercel SSO login karke): https://jarvis-git-p35i-chatflow-shehamar70-9192s-projects.vercel.app — Sidebar se **Chat** kholkar confirm karo ki purani chat auto-load hoti hai, upar **Chat + `+ Naya chat`** aur neeche compose dono ek saath dikhte hain (`+` chip aur keyboard khulne par bhi), aur Home widget par bhi `+ Naya chat` kaam karta hai.

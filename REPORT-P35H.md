# REPORT — P35h (Chat Mobile Layout + Upload Error Fallback + Larger Home/Chat Compose)

- **Date:** 2026-12-03
- **Base branch / commit:** `p35g-attachfix` -> `afa20d27b7fb8bfebb30d2bdea133933966bf808` (`afa20d2`)
- **Preview branch / commit:** `p35h-chatlayout` -> `cee5610a1aa361c46632cc856544bdf26e04a174` (`cee5610`)
- **Report branch:** `reports/p35h`
- **Guardrails honored:** Production/`main`/`jarvis-v2` untouched ✅ | No force push ✅ | Zero new `api/` files & zero server code changes ✅ | No DB/migration/tests-real/kill-switch ✅ | No secrets ✅

---

## 1. Asli Wajah (BUG A, BUG B, BUG C)

### BUG A — Android Chrome ~390px par compose neeche chhup jaana + chip par messages gayab
- `html, body` par `min-height: 100vh` tha (Android Chrome address bar + soft keyboard ke saath `100vh` / `100dvh` visible viewport se bada ho jaata tha), isliye `.chat-page-card` screen ke neeche nikal jaata tha aur `.chat-compose` neeche chhup jaata tha.
- `.chat-thread` par `min-height: 0` ke saath overflow/flex collapse ho raha tha jab chip aata tha, aur bottom controls sticky dock mein nahi the.

### BUG B — File attach karke Send par kuch nahi hota / chip wahi rehta hai (Full Upload Trace)
`notesFilesApi` (`workspace.files.upload-url -> PUT -> complete-upload`) ka exact rasta aur rukawat:
1. **Step 1 (`POST /api/notes-files/workspace.files.upload-url` -> `api/tasks/index.ts:311` `runMutation`):** Power `workspace.files.upload-url` check hota hai. Agar `0074` power seed live DB mein apply nahi hua ya power **L0** par hai -> **`403 forbidden`** yahin rok deta hai.
2. **Step 2 (`api/tasks/index.ts:284` `storageCreateUploadUrl`):** `POST ${SUPABASE_URL}/storage/v1/object/upload/sign/files/${ownerId}/${id}.${ext}` call hota hai. Live Supabase mein private **`files`** Storage bucket + RLS policy nahi bani hai -> **`503 storage_unavailable`** aata hai.
3. **Step 3 (`features/core-workspace/notes-files/src/handler.mjs:119`):** `public.files` table mein row insert hoti hai (migration `0070` proposal-only hai -> agar table nahi hai to **`503`** aata hai).
4. **Client par chup kyon lagta tha (`Chat.tsx:241-244`):** P35g mein `uploadAttachment()` fail hone par `catch` block mein `setPendingFile(null)` nahi tha (chip wahi atka rehta tha), user ka text message bhi drop ho jaata tha (`return`), aur Bug A ki wajah se Chat page par `add('ai', err.message)` screen ke bahar chhup jaata tha.

### BUG C — Home widget ka typing box chhota tha
- Base `.chat-compose` sirf `58px` aur `textarea` `font-size: 13px` / `padding: 8px 0` tha.

---

## 2. Badli Hui Files (3 files, +114 / -74 lines — zero server/API changes)

1. **`app/src/App.tsx` (lines 75–100):**
   - `window.visualViewport?.height ?? window.innerHeight` ko `--app-vh` CSS variable par sync kiya (`window resize` + `visualViewport resize` + `visualViewport scroll` par live update).
   - Chat page khule hone par `document.documentElement` aur `document.body` par `chat-lock-body` class lagayi taaki Android Chrome address bar / keyboard ke saath exact visible height rahe.
2. **`app/src/components/Chat.tsx` (lines 226–254 & 395–445):**
   - Upload fail hone par `finally { setPendingFile(null); }` se chip hamesha saaf hota hai, aur chat mein **saaf error line** dikhti hai: `File upload nahi ho payi (<naam>): <asli wajah>`.
   - Agar Amit ne saath mein text likha hai to upload fail hone ke bawajood **text part normal bhej diya jaata hai** (kabhi chup nahi).
   - `cloudConfirm`, `pendingFile` chip (single-line), aur `.chat-compose` ko `.chat-bottom-dock` (sticky bottom) mein wrap kiya.
3. **`app/src/ui.css` (lines 176–215):**
   - `html.chat-lock-body, body.chat-lock-body`, `.app.chat-page-open`, aur `.sidebar` sab `var(--app-vh, 100dvh)` par locked.
   - `.chat-page-card` strict flex column: upar `.chat-page-bar` fixed (`flex: 0 0 auto`), beech mein `.chat-thread` (`flex: 1 1 0; min-height: 48px; overflow-y: auto` — kabhi gayab nahi hoga), neeche `.chat-bottom-dock` (`position: sticky; bottom: 0; padding-bottom: env(safe-area-inset-bottom, 0px)`).
   - Chat page compose `textarea`: `min-height: 60px; max-height: 140px; font-size: 16px` (compose `min-height: 76px`).
   - Home widget compose (BUG C): `.chat-compose` `min-height: 66px`, `textarea` `min-height: 44px; font-size: 15px` (mobile `16px`).

---

## 3. Checks, Build & Viewport Screenshots

- **`npm run register`:** ✅ PASS (`170 units, 0 agent office(s) created, 5 registry file(s) rewritten`)
- **`npm run check`:** ✅ PASS (`170 units, 40 containers`)
- **`npm run test:all`:** ✅ PASS (`ALL PASSED: 545 tests in 19 packages`, 0 failed; `packages/db/tests-real` NOT run)
- **`npm run build --prefix app` (`tsc --noEmit && vite build`):** ✅ PASS (`96 modules transformed`, `2.42s`; `Chat-Cec799MZ.js` `10.41 kB`, `index-DsJj4rNr.css` `51.44 kB`)
- **Local `vite preview` Playwright 390x740 & 390x660 unlocked Chat screenshots:** ⛔ **NOT RUN (BLOCKED — local `vite preview` has no `/api/auth/session.get` backend, so `OwnerLock` blocks unlocked Chat; auth not bypassed per rules).**
- **Live Preview 390px Browser Check:** ⛔ **NOT RUN (BLOCKED — Vercel Authentication SSO `HTTP 302`; bypass nahi kiya gaya).**
- **Secret scan:** ✅ PASS (`0 matches`)

---

## 4. Preview URL & Memory Status

- **Preview Branch (`p35h-chatlayout`, `cee5610`):** https://jarvis-git-p35h-chatlayout-shehamar70-9192s-projects.vercel.app
- **Vercel Inspect URL:** https://vercel.com/shehamar70-9192s-projects/jarvis/2u7PGXP5tLWVdFtpmtzjrA3tPmL4
- **Vercel Deploy Status (`cee5610`):** `success` (`Deployment has completed`)
- **HTTP Probe:** `HTTP 302` (`location: https://vercel.com/sso-api?...`, `time_total=1.205s`)
- **Memory updated:** `no` — sirf client Chat layout/CSS aur upload-error fallback badla gaya; koi DB/memory store update nahi hua.

---

## 5. Amit ka agla kaam

1. Android Chrome (~390px) par Preview URL kholo (Vercel SSO login karke):
   - https://jarvis-git-p35h-chatlayout-shehamar70-9192s-projects.vercel.app
2. **BUG A check (Chat page):**
   - Address bar dikhte hue check karo ki upar **`+ Naya chat`** bar, beech mein messages, aur neeche compose box poora visible hai (neeche nahi chhupta).
   - Typing box par tap karke keyboard kholo — compose keyboard ke upar rehna chahiye.
   - `+` dabakar file chuno — chip single-line mein compose ke upar aayega aur messages ka area gayab nahi hoga.
3. **BUG B check (Attach + Send on Home & Chat):**
   - Ek file attach karo + text likho (`"hello"`) aur Send dabao: agar backend storage bucket/power abhi ready nahi hai to chip hat jayega, saaf line aayegi **`File upload nahi ho payi (<naam>): <wajah>`**, aur aapka text `"hello"` phir bhi normal chala jayega.
4. **BUG C check (Home widget):** Home page par chat typing box ab pehle se bada aur aaramdeh dikhega.

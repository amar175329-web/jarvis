# REPORT — P35f (Chat UX Fixes: New Chat, Attachment Chip + Storage Upload, Cloud Confirm, Scroll Lock, Larger Input)

- **Date:** 2026-12-02
- **Base branch / commit:** `p35e-chatui` -> `b5d3f1bd169c2dbe4ce3793d135ff2a829e27225` (`b5d3f1b`)
- **Preview branch / commit:** `p35f-chatux` -> `0d8e782fa92ddd631e07af24c4b4aa97c9d0065e` (`0d8e782`)
- **Report branch:** `reports/p35f`
- **Guardrails honored:** Production/`main`/`jarvis-v2` untouched ✅ | No force push ✅ | Zero new `api/` files & zero server code changes ✅ | No DB/migration/tests-real/kill-switch ✅ | No secrets ✅

---

## 1. Asli Wajah (5 Fixes)

1. **New Chat:** `Chat.tsx` har mount par `threads.list` se purana `threads[0]` auto-load karta tha aur Chat page par koi "Naya chat" button nahi tha.
2. **Attach (+):** `Chat.tsx` ka `<input type="file">` turant `add('me', 'Attached: ' + f.name)` karke fake local bubble daal deta tha — na chip dikhta tha, na prompt likhne ka mauka milta tha, na asli Files/Storage upload hota tha.
3. **Private Attachment:** Files storage mein `private: true` hote hain aur Vercel Preview par `localHealthy: false` hai; bina Amit se poochhe cloud par bhejna galat tha, aur chat band hona kharab UX tha.
4. **Scroll / Phone Jump:** `.app` / `.main` viewport height par locked nahi the (`overscroll-behavior` nahi tha), isliye phone par upar/neeche kheenchne par poora page khisak/jump karta tha.
5. **Input Bada:** `.chat-compose` sirf `58px` aur `textarea` `rows=1` chhota tha, jo 390px phone par typing ke liye tight lagta tha.

---

## 2. Badli Hui Files (3 files, +231 / -22 lines — zero server/API changes)

1. **`app/src/components/Chat.tsx`:**
   - Added `startEmpty` & `onNewChat` props (Home widget defaults to `startEmpty = false` -> untouched).
   - Chat page opens empty when no `initialThreadId` is passed, and shows a **`+ Naya chat`** button bar at the top; clicking it resets thread/messages/attachment cleanly.
   - `+` file picker stores `pendingFile` (no auto-send), shows a removable **`[filename  ×]`** chip above `.chat-compose`, and lets Amit type a prompt before pressing Send.
   - On Send with an attachment, **before any upload or cloud request**, shows an inline prompt: **`Ise cloud model par bhejun? (haan/nahi)`** with **Haan** / **Nahi** buttons (also accepts typing `haan` / `nahi`).
     - **Nahi:** cancels cloud send, keeps chat open, zero bytes leave browser.
     - **Haan:** uploads the real file via existing `notesFilesApi` (`/api/notes-files/workspace.files.upload-url` -> `PUT` -> `SHA-256` -> `/api/notes-files/workspace.files.complete-upload`) and passes the uploaded `attachments` reference to existing `/api/chat/messages.send`.
2. **`app/src/App.tsx`:**
   - Adds `chat-page-open` class to `.app` only when `page === 'chat'`.
   - Sidebar -> Chat (`go('chat')`) clears `chatThreadId` so Chat page starts empty; History -> `"Isi chat ko jaari rakho"` sets `chatThreadId` and switches directly to Chat so that exact thread loads.
   - Passes `startEmpty={true}` and `onNewChat={() => setChatThreadId(null)}` to Chat page.
3. **`app/src/ui.css`:**
   - Locks `.app.chat-page-open` and `.main` to `100vh`/`100dvh` with `overflow: hidden; overscroll-behavior: none` so the page stays fixed and **only** `.chat-thread` scrolls (`overscroll-behavior: contain; -webkit-overflow-scrolling: touch`).
   - Pins `.chat-page-bar` ("+ Naya chat") at the top and `.chat-compose` at the bottom.
   - Enlarges `.chat-page-card .chat-compose` (`min-height: 68px` / `70px` mobile), `textarea` (`min-height: 44px; max-height: 150px; font-size: 16px`), and tap targets (`40px`–`46px`) for comfortable 390px phone typing.
   - Styles `.chat-attach-chip` and `.chat-cloud-confirm`.

---

## 3. Change Request Notes (No Server Code Touched)

1. **Storage Upload Preconditions (existing S09 pipeline):** Real file upload reuses existing `/api/notes-files/workspace.files.upload-url` + `complete-upload`, which requires the `files` table (migration `0070` / S09), the private Supabase Storage bucket, and the `workspace.files.upload` power to be active in the DB. If any of those are not yet applied in Supabase, `Chat.tsx` catches the error cleanly and does not send the message to cloud.
2. **Reading File Contents in Cloud Model (future CR):** Existing `api/chat/index.ts` accepts `attachments` metadata (`id, storage_ref, file_name, mime_type, size_bytes`) and logs a `chat.attachment.referenced` event, while `packages/chat/src/pipeline.ts:241` passes attachment metadata (not file bytes/vision pixels) to the model. If Amit wants the cloud model to actually read PDF/image contents after clicking "Haan", a separate server-side CR for `api/chat/index.ts` + `packages/chat/src/pipeline.ts` will be needed (not changed here per rules).

---

## 4. Checks & Build Results

- **`npm run register`:** ✅ PASS (`170 units, 0 agent office(s) created, 5 registry file(s) rewritten`)
- **`npm run check`:** ✅ PASS (`170 units, 40 containers`)
- **`npm run test:all`:** ✅ PASS (`ALL PASSED: 545 tests in 19 packages`, 0 failed; `packages/db/tests-real` NOT run)
- **`npm run build --prefix app` (`tsc --noEmit && vite build`):** ✅ PASS (`96 modules transformed`, `2.33s`; `Chat-CNZYkPIN.js` `9.94 kB`, `index-rTQslP5F.css` `50.84 kB`)
- **Live 390px Preview Browser Check:** ⛔ **NOT RUN (BLOCKED — Vercel Authentication SSO `HTTP 302`; bypass nahi kiya gaya).**
- **Secret scan:** ✅ PASS (`0 matches`)

---

## 5. Preview URL

- **Preview Branch (`p35f-chatux`, `0d8e782`):** https://jarvis-git-p35f-chatux-shehamar70-9192s-projects.vercel.app
- **Vercel Inspect URL:** https://vercel.com/shehamar70-9192s-projects/jarvis/6wCfMFm5TfhUCAE7UpLkwgDXATVn
- **Vercel Deploy Status (`0d8e782`):** `success` (`Deployment has completed`)
- **HTTP Probe:** `HTTP 302` (`location: https://vercel.com/sso-api?...`, `time_total=1.176s`)

---

## 6. Memory Status

- **Memory updated:** `no` — sirf client Chat UX/CSS badla gaya; koi DB/memory store ya MCP memory entry update nahi ki gayi.

---

## 7. Amit ka agla kaam

1. Phone browser (390px) par Preview URL kholo (Vercel SSO login karke):
   - https://jarvis-git-p35f-chatux-shehamar70-9192s-projects.vercel.app
2. **New Chat check:** Sidebar -> **Chat** tap karo -> naya khaali chat khulna chahiye aur upar **`+ Naya chat`** button dikhna chahiye. History -> `"Isi chat ko jaari rakho"` se purana thread kholo, phir `+ Naya chat` dabakar naya khaali chat test karo.
3. **Attach (+) & Cloud Confirm check:** `+` dabakar ek photo/file chuno -> turant send nahi hona chahiye, input ke upar **`[naam  ×]`** chip dikhega. Prompt likhkar Send dabao -> **`Ise cloud model par bhejun? (haan/nahi)`** aayega. Pehle **Nahi** check karo (chat open rahega, kuch cloud par nahi jayega), phir **Haan** check karo.
4. **Scroll & Input check:** Chat page par upar-neeche swipe karo — outer page fixed rahega aur sirf messages scroll honge. Input box aur buttons 390px phone par bade aur aaramdeh lagenge. Home ka chat widget pehle jaisa hi rahega.

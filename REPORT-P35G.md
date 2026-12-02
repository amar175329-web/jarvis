# REPORT — P35g (Private-Only Cloud Confirm, Honest Image Status & Vision Bytes Change Request)

- **Date:** 2026-12-02
- **Base branch / commit:** `p35f-chatux` -> `0d8e782fa92ddd631e07af24c4b4aa97c9d0065e` (`0d8e782`)
- **Preview branch / commit:** `p35g-attachfix` -> `afa20d27b7fb8bfebb30d2bdea133933966bf808` (`afa20d2`)
- **Report branch:** `reports/p35g`
- **Guardrails honored:** Production/`main`/`jarvis-v2` untouched ✅ | No force push ✅ | Zero new `api/` files & zero server code changes ✅ | No DB/migration/tests-real/kill-switch ✅ | No secrets ✅

---

## 1. Wajah & Sudhaar (Client-Only)

1. **Cloud-Confirm sirf private attachment par:** P35f mein `Chat.tsx` har attachment par `"Ise cloud model par bhejun? (haan/nahi)"` poochh raha tha. Ab `isPrivateAttachment(file, promptText)` shared `classifySensitivity()` (`features/core-workspace/task-manager/src/sensitivity.mjs`) + explicit `T2`/`T3`/`private`/`confidential`/`personal` marker check karta hai. Normal photo/file (jaise `photo.jpg` + `"yeh kya hai?"`) bina popup ke seedhe jaati hai; sirf private/sensitive attachment (jaise `blood_test.pdf`, `aadhaar.png`, ya dawai/bank/T2 prompt) par hi cloud-confirm poochha jaata hai.
2. **Honest Image Status:** Abhi server/gateway image ke bytes model ko nahi bhejta (sirf filename/metadata). Isliye jab koi `image/*` attachment upload hokar `/api/chat/messages.send` par jaati hai, blind text-only stream chalane ke bajaye chat mein seedhi aur imaandaar line dikhti hai:
   > `Mujhe image abhi dikh nahi rahi (sirf naam mila)`
   Koi andaza (hallucination) ya jhootha `"private"` jawab nahi aata.

---

## 2. Badli Hui Files (1 file, +18 / -2 lines — zero server/API changes)

1. **`app/src/components/Chat.tsx`:**
   - Line 4: Imported `classifySensitivity` from `../../../features/core-workspace/task-manager/src/sensitivity.mjs`.
   - Lines 23–30: Added `isPrivateAttachment(file, promptText)` checking explicit `T2`/`T3`/`private`/`confidential`/`personal` markers and `classifySensitivity()`.
   - Line 221: Changed cloud-confirm gate to `if (attachedFile && !cloudApproved && isPrivateAttachment(attachedFile, trimmed))`.
   - Lines 275–279: For `image/*` attachments, right after `/api/chat/messages.send` succeeds, emits `add('ai', 'Mujhe image abhi dikh nahi rahi (sirf naam mila)')` and returns instead of calling the blind text-only stream.

---

## 3. Diagnosis & CHANGE REQUEST: Vision Attachment Bytes -> Gemini (Read-Only Audit, Zero Server Code Changed)

### Why Gemini cannot see images today (exact files & lines)
1. **`api/chat/index.ts:419-428` (`messagesSendHandler`)**: Only emits a metadata event `chat.attachment.referenced` for `parsed.data.attachments`; attachment references are not persisted/linked for retrieval during `messagesStreamHandler`.
2. **`api/chat/index.ts:682-686` (`messagesStreamHandler`)**: Constructs `chatInput` with ONLY `{ threadId, messageId, text }` — `attachments` are not passed to `handleMessage()` at all, and no bytes are downloaded from Supabase Storage.
3. **`packages/chat/src/pipeline.ts:241-245` & `283-288`**: Even if `input.attachments` were passed, `pipeline.ts` only serializes `{ fileName, mimeType, sizeBytes }` as a text `<<DATA>>` block into `userContent` and builds `baseRequest.input = { system, user }` (text-only strings).
4. **`packages/model-gateway/src/types.ts:65, 71`**: `GatewayRequest.input` is already `unknown` (no breaking type change needed in gateway core, though adding an optional typed `media?: Array<{ mimeType: string; base64: string }>` field on prompt input is clean).
5. **`packages/chat/src/providers.ts:233-247` (`createGeminiProvider`)**: Hard-codes Gemini's `contents` payload to text-only:
   ```ts
   contents: [{ role: 'user', parts: [{ text: p.user ?? '' }] }]
   ```
   It never attaches Gemini `{ inlineData: { mimeType, data: base64 } }` parts.

### Proposed CHANGE REQUEST (`CR-VISION-ATTACHMENTS-01`)
To let a vision-capable cloud model (Gemini) see owner-approved image attachments without adding any new `api/` file:
1. **`api/chat/index.ts` (around lines 419–428 & 682–686):**
   - In `messagesSendHandler`: persist validated `attachments` metadata (or accept `attachments` in `messages.stream` / look up `chat_attachments` rows for `message_id` using owner JWT + `SUPABASE_ANON_KEY`, RLS-scoped).
   - In `messagesStreamHandler`: for `image/png` and `image/jpeg` attachments (capped at e.g. 4 MB per image, max 2 images per turn), fetch bytes from Supabase Storage using the owner's bearer JWT + `SUPABASE_ANON_KEY` (never service-role), base64-encode them in memory only (never log bytes/base64), and pass them on `chatInput.attachments` (with `inlineData: { mimeType, data }`).
   - Enforce privacy gate: if attachment/text is classified private (`T2`/`T3`) and `localHealthy === false`, require explicit per-turn `allow_cloud_attachment: true` confirmation from the owner before forwarding bytes to Gemini.
2. **`packages/chat/src/types.ts` & `packages/chat/src/pipeline.ts` (around lines 241–288):**
   - Extend `ChatInput.attachments` with optional `inlineData?: { mimeType: string; data: string }`.
   - Pass `images` alongside `{ system, user }` in `baseRequest.input` (and include image token estimate in `estIn` so budget accounting stays accurate).
3. **`packages/chat/src/providers.ts` (lines 236–247, `createGeminiProvider`):**
   - Read optional `images` from `args.input` and build Gemini `contents[0].parts` as:
     `[{ text: p.user ?? '' }, ...images.map((img) => ({ inlineData: { mimeType: img.mimeType, data: img.data } }))]`.
   - Ensure `estimateTokens(JSON.stringify(args.input))` on line 265 does NOT count raw base64 characters as text tokens (estimate fixed image token budget instead, e.g. 258 tokens/image for Gemini).
4. **`app/src/components/Chat.tsx` (lines 275–279):**
   - Once `CR-VISION-ATTACHMENTS-01` lands, remove the temporary honest-status early return (`Mujhe image abhi dikh nahi rahi (sirf naam mila)`) so image turns stream Gemini's vision reply.

---

## 4. Checks & Build Results

- **`npm run register`:** ✅ PASS (`170 units, 0 agent office(s) created, 5 registry file(s) rewritten`)
- **`npm run check`:** ✅ PASS (`170 units, 40 containers`)
- **`npm run test:all`:** ✅ PASS (`ALL PASSED: 545 tests in 19 packages`, 0 failed; `packages/db/tests-real` NOT run)
- **`npm run build --prefix app` (`tsc --noEmit && vite build`):** ✅ PASS (`96 modules transformed`, `2.47s`; `Chat-CKdyEm1U.js` `10.27 kB`, `sensitivity-C4FUqGRl.js` `4.22 kB`)
- **Live 390px Preview Browser Check:** ⛔ **NOT RUN (BLOCKED — Vercel Authentication SSO `HTTP 302`; bypass nahi kiya gaya).**
- **Secret scan:** ✅ PASS (`0 matches`)

---

## 5. Preview URL & Memory Status

- **Preview Branch (`p35g-attachfix`, `afa20d2`):** https://jarvis-git-p35g-attachfix-shehamar70-9192s-projects.vercel.app
- **Vercel Inspect URL:** https://vercel.com/shehamar70-9192s-projects/jarvis/29FQVCQM1Az5kxLXu1PVfuWmPXBj
- **Vercel Deploy Status (`afa20d2`):** `success` (`Deployment has completed`)
- **HTTP Probe:** `HTTP 302` (`location: https://vercel.com/sso-api?...`, `time_total=1.185s`)
- **Memory updated:** `no` — sirf client `Chat.tsx` aur read-only diagnosis/CR likha gaya; koi DB/memory store update nahi hua.

---

## 6. Amit ka agla kaam

1. Phone browser (390px) par Preview URL kholo (Vercel SSO login karke):
   - https://jarvis-git-p35g-attachfix-shehamar70-9192s-projects.vercel.app
2. **Normal photo test:** `+` se normal photo (`IMG_1234.jpg`) chuno + `"yeh kya hai?"` likhkar Send dabao -> koi cloud-confirm popup nahi aana chahiye, seedha upload hokar chat mein saaf line dikhegi: **`Mujhe image abhi dikh nahi rahi (sirf naam mila)`**.
3. **Private attachment test:** `+` se koi file chuno aur prompt mein `"meri dawai ka parcha"` ya `"private T2"` likhkar Send dabao -> **`Ise cloud model par bhejun? (haan/nahi)`** popup aana chahiye.
4. Agar aap chahein ki Gemini asli image pixels dekh kar jawab de, to Section 3 ka **`CR-VISION-ATTACHMENTS-01`** approve karke agle task mein chalwa sakte hain.

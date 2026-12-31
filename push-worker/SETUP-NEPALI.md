# Push Notification — तपाईंले गर्नुपर्ने १० मिनेटको Setup

यो file वेबसाइट repo को `push-worker/` folder मा छ।
Code तयार छ — तपाईंले Firebase र Cloudflare मा ३ वटा काम मात्र गर्नुपर्छ।

## क) Firebase (free) — ५ मिनेट

1. https://console.firebase.google.com खोल्नुहोस् → **Create a project**
   - Project name: `paudel-vansawali` (केही पनि नाम दिन सकिन्छ)
2. Project बनेपछि **Add app → Android** रोज्नुहोस्।
3. **Package name:** `com.paudel.vansawali` (ठीक यही लेख्नुहोस्)
4. **Register app** → `google-services.json` download हुनेछ।
5. त्यो file:
   - या त app repo (`paudel-vansawali`) को `android/app/google-services.json` मा राखेर commit गर्नुहोस्,
   - या GitHub → Settings → Secrets → Actions मा `GOOGLE_SERVICES_JSON_BASE64` secret मा
     file को base64 हाल्नुहोस् (दुवै मध्ये एउटा काफी हुन्छ)।
6. Project settings (⚙️) → **Service accounts** → **Generate new private key**
   → JSON download गर्नुहोस्। यही Worker को secret हुन्छ।

## ख) Cloudflare Worker — ५ मिनेट

1. https://dash.cloudflare.com → **Workers & Pages** → **Create** → **Worker**
2. नाम: `paudel-push` → **Deploy** (default code आउँछ)।
3. **Edit code** मा गएर यो repo को `push-worker/src/index.js` को पूरा code paste गर्नुहोस् → **Deploy**।
4. **Settings → Bindings → Add binding → KV namespace**
   - Variable name: `TOKENS`
   - **Create new namespace** → नाम `paudel-tokens` → Save
5. **Settings → Variables and Secrets → Add secret** (दुईवटा):
   - `ADMIN_SECRET` = तपाईंले रोजेको लामो गोप्य कोड (जस्तै `paudel-push-2026-x9k2`)
   - `FCM_SERVICE_ACCOUNT_JSON` = step क) ६ मा download गरेको service-account JSON को **पूरा text**
6. **Settings → Domains & Routes → Add custom domain** → `push.mpp.com.np` जोड्नुहोस्।
   (custom domain नजोडे पनि `*.workers.dev` URL वेबसाइट form मा हालेर चल्छ।)

## ग) Website बाट पठाउने

- Website → **Backup** tab → Super Admin login (🔓) → **📣 Push Notification** card
- Worker URL: `https://push.mpp.com.np` (वा workers.dev URL)
- Admin Secret: माथि रोजेको कोड
- शीर्षक + सन्देश लेखेर **सबैमा पठाउनुहोस्**

## घ) Users ले के गर्नुपर्छ?

- नयाँ app version (v0.6.37+) install गर्नुपर्छ
- पहिलो पटक app खोल्दा **notification permission** मा **Allow** दिनुपर्छ
- त्यसपछि तपाईंले पठाएको notification फोनको lock screen मा पनि देखिनेछ;
  tap गरे app को **News tab** खुल्नेछ।

## समस्या पर्दा

- “FCM not configured” आएमा → Worker मा `FCM_SERVICE_ACCOUNT_JSON` secret छ कि छैन हेर्नुहोस्।
- “unauthorized” आएमा → Admin Secret वेबसाइट form मा ठीकसँग हाल्नुभएको छ कि हेर्नुहोस्।
- फोनमा notification नआएमा → फोनको Settings → Apps → पौडेल वंशावली → Notifications **On** छ कि हेर्नुहोस्।

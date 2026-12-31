# Paudel Push Worker (Cloudflare)

Super Admin बाट Android app हरूमा direct push notification पठाउने Worker।

## १) Firebase project setup (एकपटक तपाईंले गर्नुपर्ने)

1. https://console.firebase.google.com मा गएर नयाँ project बनाउनुहोस् (जस्तै `paudel-vansawali`)।
2. Project settings → General → **Your apps → Add app → Android** रोज्नुहोस्।
3. Package name: `com.paudel.vansawali` (app को applicationId यही हो)।
4. App nickname (optional) राखेर **Register app** थिच्नुहोस्।
5. `google-services.json` download गर्नुहोस्।
6. यो file दुई ठाउँमा राख्नुहोस्:
   - App repo (private) को `android/app/google-services.json` मा commit गर्नुहोस्,
     **वा** GitHub Secret `GOOGLE_SERVICES_JSON_BASE64` मा base64 गरेर राख्नुहोस्
     (CI build ले आफैं decode गर्छ)। Repo मा राख्दा `.gitignore` ले रोक्दैन —
     यो config secret होइन, तर private repo मै राख्नु सुरक्षित हुन्छ।
7. Project settings → Service accounts → **Generate new private key** थिचेर
   service-account JSON download गर्नुहोस्। यो नै Worker को secret हो।

## २) Cloudflare Worker deploy

```bash
cd push-worker
npm i -g wrangler   # वा npx wrangler प्रयोग गर्नुहोस्
wrangler login
wrangler kv namespace create TOKENS
```

आएको `id` लाई `wrangler.toml` मा `REPLACE_WITH_KV_NAMESPACE_ID` को ठाउँमा राख्नुहोस्zel।

```bash
wrangler secret put ADMIN_SECRET
#   (तपाईंले रोजेको लामो गोप्य कोड — website admin form मा पनि यही दिनुपर्छ)
wrangler secret put FCM_SERVICE_ACCOUNT_JSON
#   (download गरेको service-account JSON को पूरा content paste गर्नुहोस्)
wrangler deploy
```

Deploy पछि Worker URL आउँछ (जस्तै `https://paudel-push.<account>.workers.dev`)।
चाहनुहुन्छ भने Cloudflare dashboard मा Custom Domain → `push.mpp.com.np` जोड्नुहोस्;
app को default URL `https://push.mpp.com.np` हो। अर्को URL प्रयोग गर्ने भए app build गर्दा
`--dart-define=PUSH_WORKER_URL=https://...` दिनुहोस्।

## ३) Website admin बाट पठाउने

Website → **Backup** tab → Super Admin login → “📣 Push Notification” card मा
**Admin Secret** (माथिको `ADMIN_SECRET` नै), शीर्षक र सन्देश लेखेर **Send** थिच्नुहोस्।

## ४) App behaviour

- Firebase config नभएको build मा push सेवा disable हुन्छ (app सामान्य चल्छ)।
- Users ले नयाँ version install गर्दा notification permission दिनुपर्छ (Android 13+)।
- Notification tap गरे app मा **News tab** खुल्छ।

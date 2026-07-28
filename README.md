# MyTeacher IELTS Web-app MVP

## Ishga tushirish

```bash
node server.js
```

So‘ng [http://127.0.0.1:4173](http://127.0.0.1:4173) ni oching.

## Hozir ishlaydigan qatlamlar

- Mobile-first WebView UX: dashboard, Reading drill, Writing, Speaking, SRS va mock pre-flight.
- `POST /api/auth/webview/exchange`, learning path, attempt create/autosave/submit, event va mock AI Writing endpointlari.
- `attemptVersion` optimistic-lock va JSON-file development persistence.

## Productionga o‘tishdan oldin

`server.js`dagi development bearer tokenini MyTeacher native bridge orqali uzatiladigan short-lived JWT exchange bilan almashtiring. JSON storage o‘rniga PostgreSQL/Redis, speaking audio uchun private object storage, AI requestlari uchun queue/worker qo‘llang. Productionda `dev-myteacher-token` ishlatilmasin.

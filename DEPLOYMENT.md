# OpenWave — 100% Free Cloud Deployment Guide

Target stack (₹0/month):
- **Frontend**: Vercel Hobby (`https://<project>.vercel.app`)
- **Backend**: Render Free Web Service (`https://<service>.onrender.com`, Docker Java 17)
- **Database**: Supabase Free PostgreSQL (Session Pooler `:5432` for IPv4 compatibility)

---

## 1. Supabase Free Setup

1. Create a free project at [supabase.com](https://supabase.com) (choose a region close to your Render region).
2. Open **Project Settings → Database → Connection string → Session pooler** (port `5432`, host `aws-0-<region>.pooler.supabase.com`).
   - *Why Session Pooler (`5432`)?* Supabase's direct host (`db.<ref>.supabase.co`) is IPv6-only by default, whereas Render Free outbound traffic is IPv4. Session Pooler supports IPv4, Flyway advisory locks, and prepared statements.
3. Never use or expose the Supabase `service_role` key anywhere in this repo or Vercel.

### Safe Data Migration (Local PostgreSQL → Supabase)
Do **not** overwrite an existing Supabase database. After Flyway (`V1`–`V6`) creates the schema on first backend boot (or after running Flyway), export your local data-only dump and import it safely:
```powershell
# 1. Export data-only from local musicapp-postgres (does not modify local DB)
docker exec musicapp-postgres pg_dump -U musicapp -d musicapp --data-only --column-inserts --exclude-table=flyway_schema_history > local_data.sql

# 2. Review local_data.sql, then import into Supabase Session Pooler (never commit local_data.sql)
psql "postgresql://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require" -f local_data.sql
```

---

## 2. Render Free Web Service Setup

1. In Render Dashboard: **New → Web Service → Connect GitHub repo**.
2. Settings:
   - **Root Directory**: `backend`
   - **Runtime**: `Docker` (uses `backend/Dockerfile`, Java 17)
   - **Instance Type**: `Free`
   - **Health Check Path**: `/actuator/health`
3. **Environment Variables** (enter in Render Dashboard; never commit secrets):

| Variable | Value |
|---|---|
| `SPRING_PROFILES_ACTIVE` | `prod` |
| `DB_URL` | `jdbc:postgresql://aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require` |
| `DB_USERNAME` | `postgres.<project-ref>` |
| `DB_PASSWORD` | `<your-supabase-db-password>` |
| `JWT_SECRET` | `<random-64-char-secret>` |
| `CORS_ALLOWED_ORIGINS` | `https://<your-vercel-app>.vercel.app` |
| `AUTH_COOKIE_SECURE` | `true` |
| `AUTH_COOKIE_SAME_SITE` | `None` |
| `OPENWAVE_INGESTION_RUN_ON_STARTUP` | `false` |
| `JAMENDO_ENABLED` | `true` (optional) |
| `JAMENDO_CLIENT_ID` | `<your-jamendo-client-id>` (optional) |

---

## 3. Vercel Hobby Setup

1. In Vercel Dashboard: **Add New → Project → Import GitHub repo**.
2. Settings (auto-detected from root `vercel.json`):
   - **Root Directory**: `.` (repo root)
   - **Install Command**: `corepack pnpm install --frozen-lockfile`
   - **Build Command**: `corepack pnpm --filter @music/web build`
   - **Output Directory**: `apps/web/dist`
3. **Environment Variables** (never put backend secrets or DB credentials here):

| Variable | Value |
|---|---|
| `VITE_API_BASE_URL` | `https://<your-render-service>.onrender.com/api/v1` |
| `VITE_WS_URL` | `https://<your-render-service>.onrender.com/ws` |
| `SPOTIFY_BETA_ENABLED` | `false` (or `true` to enable private beta) |
| `SPOTIFY_CLIENT_ID` | `<your-spotify-client-id>` (only if `SPOTIFY_BETA_ENABLED=true`) |

---

## 4. Spotify Developer Dashboard (If `SPOTIFY_BETA_ENABLED=true`)

1. Open your app in the Spotify Developer Dashboard (Development Mode: max 5 manually allowlisted Premium testers).
2. Under **Redirect URIs**, keep `http://127.0.0.1:5173/spotify/callback` and add:
   - `https://<your-vercel-app>.vercel.app/spotify/callback`
3. Mobile browsers will use **Search + Open in Spotify** (Spotify Web Playback SDK is desktop-only).

---

## 5. Free-Tier Limitations

- **Render Free Sleep**: Spins down after 15 minutes of inactivity; cold start takes ~30–60s.
- **In-Memory Jam State**: Active Jam rooms are stored in memory on a single backend instance and do not survive Render sleeps or restarts. Keep Render scaled to 1 instance.
- **Supabase Free**: 500 MB database limit; pauses after 7 days of zero DB activity.

---

## 6. Post-Deployment Verification Checklist

1. OpenWave homepage loads tracks (`MUSIC` only, no `SPOKEN_WORD` in home rows).
2. Search returns OpenWave tracks (and `Spoken Word` filter works).
3. Track playback streams directly from Jamendo / Internet Archive.
4. Queue add/remove/next/previous works.
5. Repeat (`off`/`all`/`one`) and shuffle work.
6. Register & Login succeed over HTTPS.
7. Page reload preserves session via `HttpOnly; Secure; SameSite=None` refresh cookie.
8. Playlists create/add/remove work.
9. Likes toggle and persist in Library.
10. Jam creation and joining from laptop + phone over HTTPS/WSS.
11. Jam playback & queue synchronization between laptop and phone.
12. Jam reconnect snapshot on tab switch / brief disconnect.
13. Spotify Connect, Search, and Play (desktop Premium tester) when `SPOTIFY_BETA_ENABLED=true`.
14. Spotify mobile fallback shows "Open in Spotify" cleanly on phone.
15. Mobile responsiveness at 360–430 px with zero horizontal overflow.

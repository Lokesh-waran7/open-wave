# Ad-Free Cross-Platform Music App (with Jam)

A free, ad-free, open-licensed music streaming app with guest listening and synchronized **Jam** sessions.

## Legal & Content Policy
- Only legally streamable open-licensed catalogs (Jamendo, Audius, Internet Archive, Free Music Archive) and direct artist uploads are supported.
- Every track stores `license_type`, `license_url`, `source`, and `external_id`, and displays artist, source, and license attribution.

## Phase 1: Running Locally (Foundation & Catalog)

### Prerequisites
- Java 21+ and Maven 3.9+
- PostgreSQL 16 (via `docker compose up -d` or a local PostgreSQL instance)
- Node.js 20+ & pnpm 9+ (for frontend packages)

### 1. Configure Environment
```bash
cp .env.example .env
```
Edit `.env` with your PostgreSQL credentials and optionally set `JAMENDO_ENABLED=true` and `JAMENDO_CLIENT_ID=<your-client-id>` (from https://developer.jamendo.com/).

### 2. Start PostgreSQL
```bash
docker compose up -d
```

### 3. Run the Backend
```bash
cd backend
mvn spring-boot:run
```
Flyway automatically applies `V1__init_schema.sql` and `V2__search_indexes.sql`.

### 4. Verify & Test
- **Unit tests**: `cd backend && mvn test`
- **Full verification (requires Docker for Testcontainers)**: `cd backend && mvn verify`
- **Swagger / OpenAPI UI**: http://localhost:8080/swagger-ui.html
- **Health check**: http://localhost:8080/actuator/health
- **Catalog endpoints**:
  - `GET /api/v1/home`
  - `GET /api/v1/tracks?genre=&page=0&size=20`
  - `GET /api/v1/tracks/{id}`
  - `GET /api/v1/search?q=ambient`
  - `GET /api/v1/artists/{id}`
  - `GET /api/v1/albums/{id}`

## Phase 2: Web Player MVP (Guest Mode)

### Run Backend + Web Together
1. Start PostgreSQL and the Spring Boot backend (with CORS enabled for `http://localhost:5173` via `CORS_ALLOWED_ORIGINS`):
   ```powershell
   Set-Location backend; mvn spring-boot:run
   ```
2. In a second terminal, install frontend dependencies and start the Vite dev server:
   ```powershell
   corepack pnpm install
   corepack pnpm --filter @music/web dev
   ```
3. Open `http://localhost:5173` in your browser.

### Frontend Checks & Tests
- Type-check: `corepack pnpm -r typecheck`
- Build (with PWA manifest & service worker): `corepack pnpm -r build`
- Unit & component tests (Vitest): `corepack pnpm -r test`
- E2E smoke test (Playwright): `corepack pnpm --filter @music/web exec playwright test`

## Phase 3: Accounts, Library & Sync

### Same-Origin Dev & Same-Site Production Setup
- **Development**: `apps/web/vite.config.ts` proxies `/api` to `http://localhost:8080`, so the web app and API share the `http://localhost:5173` origin. This lets the `HttpOnly; SameSite=Lax; Path=/api/v1/auth` refresh cookie work without cross-origin cookie issues.
- **Production**: Deploy behind a same-site reverse proxy/rewrite (for example Cloudflare Pages/Workers routing `/api/*` to the Spring Boot origin) or use sibling subdomains (`app.yourdomain.com` + `api.yourdomain.com` with `AUTH_COOKIE_SECURE=true`).
- **Required env var**: Set `JWT_SECRET` in `.env` (at least 32 random characters).

### Testing on a Phone Over Local Wi-Fi (Dev Only)
1. Ensure `.env` has `AUTH_COOKIE_SECURE=false` so the `HttpOnly` refresh cookie works over plain `http://` on your LAN.
2. Start the backend with the `dev` profile (which enables `openwave.dev.allow-private-lan-origins=true` for RFC1918 IPs `192.168.x.x`, `10.x.x.x`, `172.16-31.x.x` on ports `5173` and `4173` for both REST CORS/CSRF and Jam WebSockets; never enable `dev` in production):
   ```powershell
   cd backend
   mvn spring-boot:run "-Dspring-boot.run.profiles=dev"
   ```
   *(Alternatively, keep the default profile and explicitly list your PC's LAN URL in `CORS_ALLOWED_ORIGINS`, e.g. `CORS_ALLOWED_ORIGINS=http://localhost:5173,http://192.168.1.84:5173`.)*
3. Start Vite exposed on your LAN:
   ```powershell
   corepack pnpm --filter @music/web dev -- --host
   ```
4. Open `http://<YOUR-PC-LAN-IP>:5173` on your phone (on the same Wi-Fi).

## Spotify Private Beta (Optional, Disabled by Default)
- Controlled by `SPOTIFY_BETA_ENABLED=false` (default) and `SPOTIFY_CLIENT_ID` (no client secret is ever used or stored).
- Uses Spotify **Development Mode** (limited to up to 5 manually invited testers in the Spotify Developer Dashboard) with Authorization Code + PKCE in the browser and **in-memory-only** access tokens.
- Register `http://127.0.0.1:5173/spotify/callback` as the Redirect URI in the Spotify Developer Dashboard.
- **Important**: You must open OpenWave at `http://127.0.0.1:5173` to connect Spotify (`localhost` is rejected by Spotify's loopback rules, and connecting from a phone over LAN is unsupported).
- Enable locally when running Vite:
  ```powershell
  $env:SPOTIFY_BETA_ENABLED='true'; $env:SPOTIFY_CLIENT_ID='<your-client-id>'; corepack pnpm --filter @music/web dev -- --host 127.0.0.1
  ```

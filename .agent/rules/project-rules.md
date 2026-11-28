# Project rules: Ad-Free Music App

## Product
- Free, ad-free music streaming app. Guests can listen without an account.
- Platforms: Web/PWA, Android and iOS (Capacitor), Windows/Linux/macOS (Tauri). One React codebase.
- Features include a "Jam" mode: several people listen to the same song in sync.

## Content and legal (non-negotiable)
- Only use legally streamable music: Jamendo API, Audius API, Internet Archive, Free Music Archive, and artist uploads.
- NEVER scrape or use unofficial APIs of Spotify, JioSaavn, YouTube Music or any commercial service.
- NEVER add copyrighted songs, lyrics or cover art as sample data. Use only openly licensed or generated placeholder data.
- Every track stores license_type, license_url, source and external_id. The UI shows artist, source and license for each track.
- Do not modify audio files (some licenses forbid derivatives).

## Stack
- Frontend: React + TypeScript + Vite + Tailwind CSS, Zustand (player/jam state), TanStack Query (API data), Howler.js, Media Session API, @stomp/stompjs.
- Backend: Java 17+, Spring Boot 3, Spring Security (stateless JWT, BCrypt), Spring Data JPA, Flyway, Spring WebSocket (STOMP), springdoc-openapi.
- Database: PostgreSQL. Storage/CDN: Cloudflare R2 (S3 API).
- Wrappers: Capacitor (Android/iOS), Tauri (Windows/Linux/macOS).
- Tests: JUnit 5 + Mockito + Testcontainers (backend), Vitest + Testing Library (frontend), Playwright (end-to-end).

## Code standards
- TypeScript strict mode. No `any` unless justified in a comment.
- Backend layering: controller -> service -> repository. Use DTOs; never expose JPA entities.
- All API errors use one consistent error object. Paginate every list endpoint. Version the API under /api/v1.
- Never commit secrets. Use environment variables and provide a .env.example.
- Default audio format: MP3 or AAC for broadest support on Linux WebViews.
- Keep the app free-tier friendly: cache responses, rate-limit, compress images (WebP).

## Working style
- Before large changes, write a short implementation plan and wait for approval.
- Work in small steps. After each step, run the build and tests and fix failures.
- One git commit per logical step with a clear message.
- Ask me before adding a paid service or a new major dependency.
- Do not run destructive commands (deleting folders, dropping databases, force pushes) without asking.

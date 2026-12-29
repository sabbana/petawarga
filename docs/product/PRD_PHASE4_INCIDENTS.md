# PRD — Phase 4: Layer Kejadian & Bencana Publik

Status: **APPROVED DIRECTION (`D36`, 2026-12-29 — Product Owner Q&A)**
Target: Menambahkan layer **Kejadian & Darurat Warga** (banjir, jembatan ambruk, longsor, pohon tumbang, kebakaran, akses terputus) di dalam PetaWarga **tanpa mencampur atau membocorkan** data privat rumah/keluarga/catatan.

---

## 1. Keputusan Produk Terkunci (`D36`)
- **Positioning**: 1 aplikasi PetaWarga dengan layer terpisah: **Privat** (rumah, KK, catatan, status kenal) vs **Kejadian / Publik** (`incident_reports`).
- **Siapa yang melapor**: Hanya **anggota workspace yang login** (`OWNER`, `ADMIN`, `EDITOR`, `VIEWER`). Publik hanya dapat **melihat** via tautan read-only.
- **Alur verifikasi**:
  - Laporan dari **`OWNER` / `ADMIN`** otomatis berstatus **`VERIFIED`**.
  - Laporan dari **`EDITOR` / `VIEWER`** masuk antrean **`REPORTED`** dan **wajib diverifikasi** `OWNER`/`ADMIN` sebelum tampil di tautan publik.
- **Geometri yang didukung**:
  - **`Point`** (titik kejadian tunggal)
  - **`Polygon`** (area genangan banjir / area terdampak)
  - **`LineString`** (ruas jalan / jembatan terputus)
  - Semua geometri wajib valid WGS84 SRID 4326 (`ST_IsValid`, `NOT ST_IsEmpty`, maks `500` vertex).
- **Masa berlaku (TTL) per kategori** *(bisa diperpanjang atau diselesaikan manual)*:
  - `FIRE` (Kebakaran): **`24 jam`**
  - `FLOOD` (Banjir): **`48 jam`** *(field opsional: `waterDepthCm` / tinggi air)*
  - `FALLEN_TREE` (Pohon tumbang): **`72 jam`**
  - `ROAD_BLOCKED` (Akses terputus): **`72 jam`**
  - `LANDSLIDE` (Tanah longsor): **`7 hari`**
  - `BRIDGE_COLLAPSE` (Jembatan ambruk): **`30 hari`**
  - `OTHER` (Lainnya): **`72 jam`**
- **Riwayat**: Begitu status **`RESOLVED`**, **`REJECTED`**, atau **`expires_at <= now()`**, kejadian **otomatis hilang dari tautan publik**, tetapi **tetap tersimpan di riwayat internal workspace** untuk catatan titik rawan musiman.
- **Foto bukti publik**: Hanya boleh tampil di halaman publik jika **`OWNER`/`ADMIN` mencentang opt-in eksplisit** pada foto/laporan tsb; wajib lolos sanitasi `sharp` (JPEG/PNG/WebP, ≤4 MB, EXIF/GPS/XMP/IPTC dibuang) dan disajikan via proxy dengan `Cache-Control: private, no-store` / `X-Content-Type-Options: nosniff`.
- **Link publik peta kejadian**:
  - Diizinkan di **semua mode workspace** (`PRIVATE`, `SHARED`, `COMMUNITY`), **khusus `OWNER`** untuk membuat/mencabut.
  - **1 link = semua kejadian aktif & terverifikasi** di workspace (atau filter opsional 1 `areaId`).
  - Token acak 256-bit disimpan sebagai **SHA-256 hash**, pilihan TTL **`24 jam`**, **`7 hari`**, atau **`30 hari`**, dapat dicabut instan kapan saja.
  - **Anonim ketat**: tidak menampilkan nama/email pelapor maupun approver, tidak menampilkan `workspaceId`/`incidentId`/`userId`, header `X-Robots-Tag: noindex, nofollow` & `Referrer-Policy: no-referrer`.

## 2. Non-Goals (MVP Phase 4)
- Pelaporan anonim tanpa login.
- Peta publik nasional/lintas kota yang diindeks mesin pencari.
- Penandaan rumah warga tertentu sebagai "korban" di link publik.
- Penggabungan posko pengungsian, aduan rutin RT (lampu mati/sampah), atau direktori UMKM publik *(bisa menjadi Phase 4.2 / Phase 5 setelah MVP kejadian stabil)*.
- Notifikasi push/WA massal real-time atau antrean offline penuh.

## 3. Aturan Bisnis (`BR-18`–`BR-23`)
- **BR-18 (Strict Isolation)**: Tabel kejadian berdiri sendiri tanpa FK wajib ke `houses`/`households`. Link publik kejadian tidak pernah melakukan join ke `houses`, `households`, `family_members`, `house_notes`, `house_recognition`, atau `users`.
- **BR-19 (Verification Gate)**: Hanya laporan dengan `status IN ('VERIFIED', 'IN_PROGRESS') AND expires_at > now() AND archived_at IS NULL` yang boleh keluar pada endpoint publik.
- **BR-20 (Anonymous Output)**: Serializer publik hanya mengembalikan `workspaceName`, `areaName?`, `category`, `severity`, `title`, `description`, `waterDepthCm?`, `geometry`, `status`, `verifiedAt`, `expiresAt`, dan daftar URL foto opt-in (tanpa metadata EXIF, tanpa ID internal/user).
- **BR-21 (Opt-in Public Photos)**: Default `public_visible = false` pada setiap foto kejadian. Hanya `OWNER`/`ADMIN` yang dapat mengaktifkan `public_visible = true`, dan token publik hanya mengizinkan baca foto milik kejadian aktif & terverifikasi di scope link tersebut.
- **BR-22 (TTL & History)**: Laporan kedaluwarsa tidak dihapus otomatis; query publik memfilter `expires_at > now()`, sedangkan UI internal menampilkan tab **Aktif** dan **Riwayat**.
- **BR-23 (Audit & Anti-Abuse)**: Semua pembuatan, verifikasi, penolakan, penyelesaian, perpanjangan TTL, pembuatan/pencabutan link publik dicatat di `audit_events` tanpa PII/koordinat/token mentah.

## 4. Rancangan Teknis (Monorepo)
### Skema DB (`0017-incidents.ts`)
- **`incident_reports`**: `id`, `workspace_id`, `area_id` (nullable composite FK), `category`, `severity` (`LOW`|`MEDIUM`|`HIGH`|`CRITICAL`), `status` (`REPORTED`|`VERIFIED`|`IN_PROGRESS`|`RESOLVED`|`REJECTED`), `title` (≤120), `description` (≤400), `water_depth_cm` (nullable int 1..1000), `geometry geometry(Geometry, 4326)` + GiST index (valid `Point`/`Polygon`/`LineString`), `reported_by_user_id`, `verified_by_user_id`, `verified_at`, `expires_at`, `resolved_at`, `version`, `archived_at`, timestamps.
- **`incident_photos`**: `id`, `workspace_id`, `incident_id` (composite FK), `object_key`, `content_type`, `byte_size`, `width`, `height`, `public_visible` (default `false`), `created_at`.
- **`incident_share_links`**: `id`, `workspace_id`, `area_id` (nullable), `token_hash` (`UNIQUE`), `ttl_hours` (`24` | `168` | `720`), `expires_at`, `revoked_at`, `created_by_user_id`, `created_at`.

### API Endpoints (`/api/v1`)
- Internal (Session + WorkspaceAccess + Roles + CSRF):
  - `GET    /workspaces/:workspaceId/incidents?scope=active|history&areaId=&category=&status=`
  - `POST   /workspaces/:workspaceId/incidents` *(auto-`VERIFIED` for `OWNER`/`ADMIN`; `REPORTED` for `EDITOR`/`VIEWER`)*
  - `GET    /workspaces/:workspaceId/incidents/:id`
  - `PATCH  /workspaces/:workspaceId/incidents/:id` *(`If-Match`; update status/severity/title/desc/extend TTL)*
  - `POST   /workspaces/:workspaceId/incidents/:id/verify` *(`OWNER`/`ADMIN`)*
  - `POST   /workspaces/:workspaceId/incidents/:id/reject` *(`OWNER`/`ADMIN`)*
  - `POST   /workspaces/:workspaceId/incidents/:id/resolve` *(`OWNER`/`ADMIN`)*
  - `POST/GET /workspaces/:workspaceId/incidents/:id/photos` & `PATCH /incident-photos/:photoId/visibility` *(`OWNER`/`ADMIN`)*
  - `DELETE /incident-photos/:photoId`
  - `POST/GET /workspaces/:workspaceId/incident-shares` & `DELETE /workspaces/:workspaceId/incident-shares/:shareId` *(`OWNER` only)*
- Publik Anonim (Rate-limited, `noindex`, `no-store`, token redacted di log):
  - `GET /public/incidents/:token`
  - `GET /public/incidents/:token/photos/:photoId` *(hanya jika `public_visible = true` & kejadian aktif terverifikasi di scope token!)*

### UI Minimal (Bilingual `ID`/`EN`, Mobile-First)
- Toggle layer **`Bangunan | Kejadian`** di `/workspaces/[workspaceId]/map` (+ mode gambar `LineString` di Terra Draw untuk jalan/jembatan terputus!).
- Sheet **`IncidentDetailSheet`**: status, severity, TTL countdown, perpanjang/selesai/verifikasi/tolak, upload foto + toggle *"Tampilkan di link publik"* (`OWNER`/`ADMIN`).
- Panel **`Share Peta Kejadian`** (`OWNER` only, TTL `24 jam` / `7 hari` / `30 hari`, Salin, WhatsApp/Telegram/X, Cabut).
- Halaman publik **`/incidents/[token]`**: peta full-bleed interaktif (tanpa login, filter kategori, legenda warna severity, tombol Google Maps, daftar kejadian, foto opt-in, dynamic OG title/description + `1200×630` street-map thumbnail per `D37`, tetap `noindex, nofollow`).

## 5. Rencana Implementasi Bertahap (`PW-18`–`PW-21`)
- **`PW-18`**: Migration `0017-incidents.ts` + contracts + `IncidentsModule` (CRUD, Point/Polygon/LineString validation, category TTL, verify/reject/resolve lifecycle, audit).
- **`PW-19`**: `IncidentPhotos` (reuse `sharp` sanitizer & `ObjectStorageProvider` + `public_visible` opt-in gate) + `IncidentShareLinks` (token SHA-256, anonymous endpoints, zero-PII/leak negative tests, path redaction).
- **`PW-20`**: Web UI — layer toggle **`Bangunan | Kejadian`** di `/map` + Terra Draw `LineString` + `IncidentDetailSheet` + `IncidentSharePanel` + halaman publik `/incidents/[token]` + responsive `360px`/`393px` Playwright QA.
- **`PW-21`**: Phase 4 Release Gate — negative security/privacy matrix, full CI/CD + `ESM OK`, update harness *(catatan: wajib Cloudflare R2 aktif sebelum foto darurat dipakai di produksi nyata!)*.

## 6. Acceptance Criteria (`I01`–`I08`)
- `I01`: Laporan `EDITOR`/`VIEWER` berstatus `REPORTED` dan **tidak muncul** di endpoint publik sebelum `OWNER`/`ADMIN` memverifikasi.
- `I02`: Laporan `OWNER`/`ADMIN` otomatis `VERIFIED` dan langsung muncul di link publik aktif.
- `I03`: `Point`, `Polygon`, dan `LineString` valid diterima; geometri invalid/self-intersecting/out-of-bounds ditolak `422`.
- `I04`: TTL default mengikuti kategori; laporan kedaluwarsa (`expires_at <= now()`) dan `RESOLVED` **hilang dari publik** tapi **tetap ada di riwayat internal**.
- `I05`: Foto default `public_visible = false` → endpoint foto publik mengembalikan `404` sampai `OWNER`/`ADMIN` opt-in; EXIF/GPS selalu dibuang.
- `I06`: Endpoint publik **tidak pernah** mengandung `userId`, nama/email pelapor, `workspaceId`, `incidentId`, atau data rumah/keluarga/catatan.
- `I07`: Revoke/expire link publik langsung mengembalikan `404`; token mentah diredaksi dari log.
- `I08`: Cross-tenant `404` anti-enumeration pada semua endpoint kejadian, foto, dan link share.

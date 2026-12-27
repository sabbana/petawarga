# PetaWarga — Project Starter Pack
Baseline v0.1 · 27 Desember 2026 · Status: design approved in principle, implementation not started.

PetaWarga adalah personal neighborhood map untuk memetakan rumah, mengenali tetangga dan keluarga, serta mencatat perkembangan pengenalan lingkungan. Initial use case: RT 013 dan sekitarnya. Tidak ada data warga riil dalam paket ini.

## Mulai di repository baru
1. Ekstrak isi folder ini ke root repo Git yang masih kosong, atau review konflik jika repo sudah ada.
2. Baca AGENTS.md, docs/product/PRD.md, docs/product/BUSINESS_RULES.md, docs/architecture/ARCHITECTURE.md dan docs/DECISIONS.md.
3. Jalankan prompt Assessment di prompts/AGENT_PROMPTS.md. Assessment harus menghasilkan docs/ASSESSMENT.md berisi baseline dependency, POC data provider, risiko dan keputusan yang belum disetujui.
4. Review assessment bersama Product Owner. Jangan mulai task implementasi sebelum approval tercatat.
5. Jalankan task PW-01 dan berikutnya menurut docs/BACKLOG.md. Detail implementasi PW-01 ada di docs/superpowers/plans/2026-12-27-foundation.md. Turunkan plan per fitur berikutnya sebelum coding.
6. Update harness/STATUS.md dan harness/tasks.json setiap selesai task. Jalankan verifikasi, review, commit, lalu berhenti pada gate.

## Isi paket
- AGENTS.md: aturan AI agent dan human developer, source of truth, stop conditions.
- docs/product/: scope, UX, acceptance criteria, business rules.
- docs/architecture/: stack, module boundaries, model data, API contract.
- docs/engineering/: coding, testing, security dan deployment standards.
- docs/DECISIONS.md: keputusan hasil diskusi dan rekomendasi yang perlu divalidasi.
- docs/BACKLOG.md: task dependency, deliverable dan release gates.
- docs/superpowers/plans/: executable foundation implementation plan.
- harness/: state dan checklist evidence yang hidup bersama repo.
- prompts/: prompt assessment, execution, review dan session handoff.
- .github/: template pull request.

## Scope
Phase 1: private workspace, hybrid mapping + discovery, households, recognition, mobile-first PWA.
Phase 2: shared workspace, invitations, RBAC, data sharing.
Phase 3: closed community map, approval dan moderation. Tidak ada public resident directory.
Paket ini adalah fondasi dokumentasi dan harness, bukan aplikasi runnable; belum ada dependency yang diinstal atau provider yang ditetapkan.

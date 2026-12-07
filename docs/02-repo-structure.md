# 2. Repo structure

One repository (monorepo). Go code lives in `box/`; TypeScript code uses pnpm
workspaces.

```
cloud-box/
├── CLAUDE.md                 Instructions for Claude Code
├── README.md
├── Makefile                  dev, web, test, test-e2e, test-arm64, build-pi, reset-dev, lint, generate
├── package.json              Root scripts: lint, typecheck, test
├── pnpm-workspace.yaml
├── tsconfig.base.json        Strict TS settings shared by every package
├── eslint.config.js
├── .github/workflows/ci.yml  Lint, Go race tests (with and without -tags sim), Vitest,
│                             generated-client check, TS contract test, Playwright E2E
├── .claude/
│   ├── settings.json         Enabled plugins, attribution
│   └── skills/               Project skills (see docs/11-skills.md)
├── api/
│   └── openapi.yaml          Source of truth for the box API
├── box/                      Go module: github.com/Bouckley/cloud-box/box
│   ├── cmd/
│   │   ├── boxd/             Main server binary
│   │   └── boxctl/           Admin CLI (status, export, reset-dev)          [M4]
│   ├── internal/
│   │   ├── api/              HTTP handlers, middleware; devsim.go is the
│   │   │                     simulator's dev API (built only with -tags sim)
│   │   ├── boxcrypto/        Ed25519 verify + SHA-256 (the box's only crypto)
│   │   ├── config/           boxd flags
│   │   ├── devcert/          Self-signed TLS certificate apps pin
│   │   ├── server/           HTTPS listener, service wiring, graceful shutdown
│   │   ├── auth/             Setup, device login, sessions, pairing, revoke
│   │   ├── store/            SQLite access, migrations
│   │   ├── blobs/            Blob storage on disk, hashing, resumable uploads
│   │   ├── library/          Collections, items, sync by seq, dedupe lookup
│   │   ├── jobs/             Scheduled jobs: backup copy, purge, cleanup, light
│   │   ├── replica/          Backup-copy job (minimal in M1; full in M4)
│   │   ├── status/           Safety status and status light
│   │   ├── trash/            Trash, permanent delete and 30-day purge
│   │   ├── hal/              Hardware interfaces
│   │   │   ├── sim/          Laptop simulation (drives, clock, light, button)
│   │   │   └── pi/           Raspberry Pi 5: mounted drives, power button, RGB LED (ADR 0017)
│   │   └── update/           Signed update agent                             [M11]
│   ├── migrations/           SQL migration files (embedded)
│   └── web/                  go:embed of the built web app (dist/, made by `make web`)
├── packages/
│   ├── crypto/               @cloudbox/crypto (libsodium)
│   │   └── scripts/          gen-vectors.ts (run once; --force to regenerate)
│   ├── api-client/           @cloudbox/api-client (generated); test/contract/ runs
│   │                         a real boxd for the contract and zero-knowledge test
│   ├── core/                 @cloudbox/core: device keys, sessions, unlock, recovery,
│   │                         library sync, encrypted upload/download (web and phone)
│   └── testbox/              @cloudbox/testbox: starts a real sim boxd for tests
├── web/                      React + Vite web app (src/app shell, src/screens,
│                             src/dev/SimPage for /sim in dev only)
├── app/                      Expo phone app (iOS; EAS builds, ADR 0011)
│   ├── app.config.ts         Bundle id, permissions, native plugins
│   ├── eas.json              development, e2e (simulator), production profiles
│   ├── .eas/workflows/       journeys-ios.yml: the iOS journeys on EAS
│   ├── modules/
│   │   └── cloudbox-native/  Pinned HTTPS (trusts only the box's certificate)
│   └── src/
│       ├── app/              Expo Router routes (tabs, viewer, pairing, e2e/)
│       ├── screens/          Screens, tested with fixtures
│       ├── ui/               Shared controls, safety banner, a11y test
│       ├── backup/           Backup runner, local index, background task
│       ├── upload/           Photo picker uploads (ADR 0015)
│       ├── export/           Save to this iPhone or a drive on the box (ADR 0013)
│       ├── live/             Live Photo playback (ADR 0016)
│       ├── places/           Town and country names for a photo (ADR 0016)
│       ├── albums/, net/, theme/
│       └── session.tsx       Pairing, unlock, polling, the backup handle
├── relay/                    Remote-access relay                             [M8]
├── testdata/
│   └── crypto-vectors.json   Shared test vectors for Go and TS
├── deploy/
│   ├── docker/               test-arm64.sh (M0); Dockerfile, compose.yaml    [M5]
│   ├── systemd/              cloudbox.service
│   └── pi/                   install.sh, logind and watchdog drop-ins (make pi-bundle)
├── e2e/                      Playwright + axe web tests (tests/, helpers/)
├── e2e-phone/                Maestro phone flows (flows/), run.ts (sim box,
│                             pairing link, photo seeding), ios-ci.sh (EAS)
├── patches/                  pnpm patches: react-native-libsodium (ADR 0011),
│                             expo-image-picker Live Photos (ADR 0016)
└── docs/
    ├── decisions/            Architecture decision records
    └── plans/                One implementation plan per milestone
```

`[Mn]` marks folders that do not exist yet and the milestone that adds them.

The Go build tag `sim` adds the simulator's dev API (`/dev/sim/*`) to `boxd`.
`make dev` and the tests use it; `make build-pi` never does, so a Pi binary
cannot serve it.

## Conventions

- Go: standard layout, `internal/` for everything not meant to be imported.
- TypeScript: strict mode, ESLint + Prettier, Vitest for unit tests.
- API: change `api/openapi.yaml` first, then regenerate `packages/api-client`.
- Commits: small and focused; each milestone in `docs/10-roadmap.md` on its own branch.

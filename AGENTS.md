# AGENTS.md

## Project
- SolidJS (not React) + Vite 8 + TypeScript SPA/PWA for local document scanning/export. All document data stays in the browser (IndexedDB `docura-db`; preferences in localStorage).
- Package manager: `pnpm` (`pnpm-lock.yaml` present). `pnpm-workspace.yaml` contains pnpm settings only; this is a single-package repo (no workspace packages).

## Commands
- `pnpm install` — install deps.
- `pnpm dev` — Vite dev server (`server.host` is `0.0.0.0`).
- `pnpm build` — main verification command: runs `tsc -b` (project refs: `tsconfig.app.json` + `tsconfig.node.json`) then `vite build`.
- `pnpm test:run` — Vitest once (jsdom).
- `pnpm test:run -- src/features/wizard/wizardState.test.ts` — run a single test file (pass path after `--`).
- `pnpm test` — Vitest watch mode.
- `pnpm preview` — serve the built app. `pnpm cf:dev` / `pnpm cf:deploy` serve/deploy `dist/` via Cloudflare Pages (`wrangler.toml`, project `docura`).

No ESLint/Prettier scripts or CI workflow are checked in; use `pnpm build` and targeted `pnpm test:run` for verification.

## Code map
- Entry: `src/index.tsx` initializes theme/i18n/global error handlers and mounts `src/App.tsx` (`@solidjs/router`, single route `/`).
- Shell: `src/components/Layout.tsx` provides `WizardProvider`, renders `Topbar`, page content (`src/pages/LibraryPage.tsx`), footer "new document" action, `WizardModal`, and `PwaPrompts`.
- Domain/persistence: models in `src/models/*`; IndexedDB access in `src/services/db.ts`; higher-level document operations in `src/services/document-actions.ts`; in-memory document list in `src/features/document/documentStore.ts` (Solid signals).
- Core flow: wizard in `src/features/wizard/*`. `wizardContext.tsx` owns open/mode/source/state and loads edit data; `wizardState.ts` is the step/mode state machine; `WizardModal.tsx` composes step components and action hooks (`useWizard*Actions.ts`) for capture → detection → processing → document.
- Capture/detection/processing: `src/features/capture/*`, `src/features/detection/*` (uses `scanic` for document detection), `src/features/processing/*`.
- PWA: configured in `vite.config.ts` with `vite-plugin-pwa` (`registerType: 'prompt'`); update prompt UI is in `src/components/PwaPrompts.tsx`.

## Conventions / gotchas
- Use SolidJS primitives (`createSignal`, `createEffect`, `createResource`, `Show`, `For`, etc.); do not introduce React hooks/JSX patterns.
- TypeScript uses `verbatimModuleSyntax` and `erasableSyntaxOnly`: use `import type` for type-only imports and avoid TS runtime constructs like enums/namespaces/parameter properties. Source imports commonly include `.ts`/`.tsx` extensions (`allowImportingTsExtensions`).
- i18n is a small custom setup in `src/i18n/index.ts` (`@solid-primitives/i18n` + flat dictionaries in `en.ts`/`es.ts`). When adding/changing UI text, update both locales and keep keys consistent.
- Theme is stored as `docura.theme` (`light`/`dark`) and applied as `data-theme="snowberry"|"darkberry"` (`src/lib/theme.ts`); dark styling relies on the custom variant in `src/index.css`.
- localStorage access should go through `src/lib/storage.ts` safe helpers (storage may throw/be unavailable).
- Persisted image records omit `objectUrl`; object URLs are created when loading images/pages for display. Be mindful of object URL lifecycle when changing image/document loading flows.
- Tests are colocated `*.test.ts(x)`, run in jsdom, and use `src/test/setup.ts` for cleanup. Wizard behavior has many safety/regression tests (`src/features/wizard/WizardModal*.test.tsx`); when changing wizard flows, run the affected wizard suite, not just one happy-path test.
- Product/design context (when needed) lives in `idea.md`, `DESIGN.md`, and `docs/superpowers/specs|plans/`; prefer code/config as the source of truth for current behavior.

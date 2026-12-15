# Docura

Docura is a privacy-focused document scanner Progressive Web App (PWA). It lets you capture or import document photos, detect and adjust page boundaries, enhance pages, organize multi-page documents, and export the result as a PDF — all locally in your browser.

No backend, no account, no cloud upload: document processing and storage happen on your device.

| | | | |
| --- | --- | --- | --- |
| ![Docura screenshot 1](assets/docura_00.png) | ![Docura screenshot 2](assets/docura_01.png) | ![Docura screenshot 3](assets/docura_02.png) | ![Docura screenshot 4](assets/docura_03.png) |

## Features

- Scan documents with the camera or import images from your device
- Automatic document boundary detection with manual corner adjustment
- Perspective correction, rotation, and image enhancement
- Multi-page documents (reorder/delete pages)
- Local document library (IndexedDB)
- PDF export
- Installable PWA with offline support

## Getting started

### Prerequisites

- [Node.js](https://nodejs.org/)
- [pnpm](https://pnpm.io/)

### Install

```bash
pnpm install
```

### Run locally

```bash
pnpm dev
```

Vite starts the dev server (configured to listen on `0.0.0.0`).

### Build

```bash
pnpm build
```

This runs TypeScript project checks (`tsc -b`) and creates a production build in `dist/`.

### Preview the production build

```bash
pnpm preview
```

## Tests

```bash
pnpm test:run
```

Run a single test file:

```bash
pnpm test:run -- src/features/wizard/wizardState.test.ts
```

## Deploy

The app is configured for Cloudflare Pages (`wrangler.toml`, output: `dist/`):

```bash
pnpm build
pnpm cf:deploy
```

For a local Pages-style preview of the built output:

```bash
pnpm build
pnpm cf:dev
```

## Tech stack

- [SolidJS](https://www.solidjs.com/) + TypeScript
- [Vite](https://vite.dev/)
- [Tailwind CSS](https://tailwindcss.com/)
- PWA via `vite-plugin-pwa` / Workbox

## Credits

Docura is built with the help of these open-source projects:

- [pdf-lib](https://github.com/Hopding/pdf-lib) — PDF creation and manipulation
- [scanic](https://github.com/marquaye/scanic) — document boundary detection
- [Lucide](https://lucide.dev/icons) — icon set
- [flag-icons](https://flagicons.lipis.dev/) — language flag icons
- [Frutjam](https://frutjam.com/) — UI styling plugin/components

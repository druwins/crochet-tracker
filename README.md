# LoopLine — Crochet Round & Pattern Tracker PWA

An offline-first, local-storage Progressive Web App built for phones to track crochet rounds, multi-part projects (like amigurumi), and organize **PDF & EPUB pattern books and collections** right alongside your counter.

## Features

- **Shared Pattern Library (Built for Books & Collections)**:
  - Upload a crochet book or pattern bundle (EPUB or PDF) **once** from your phone's Files or Google Drive—no duplicate storage when you make multiple projects from the same book.
  - Browse any book's EPUB Table of Contents or PDF pages in the Library Reader and tap **Start Project Here** to create a project locked to that exact chapter or page range (with optional one-tap round & part auto-import).
  - While working on a project, flip to the book's abbreviations or stitch guide anytime and tap **Back to pattern** to snap straight back to your pattern's start.
- **100% Local & Offline**: All projects, round progress, bookmarks, and uploaded PDF/EPUB files are stored locally in IndexedDB, with a service worker precaching the app shell and PDF/EPUB engines.
- **PDF & EPUB Pattern Viewer**:
  - **PDF**: High-DPI canvas rendering, page jump, zoom, and multi-page text extraction.
  - **EPUB**: Built-in EPUB 2 & EPUB 3 parser with Table of Contents drawer, embedded stitch diagrams/photos, adjustable text size, and chapter text extraction.
  - **Saved Reading Position & Draggable Line Marker**: Automatically remembers your page/chapter, scroll offset, and optional horizontal highlighter bar—and lets you pin a specific page/chapter to each project part.
- **Interactive Round-by-Round Tracker**:
  - Spotlight card showing the current round, stitch count badge, previous round, and next round preview.
  - Smart pattern parser supporting `R1:`, `Rnd 1:`, `Round 1:`, `Row 1:`, `1.`, and automatic expansion of ranges like `R4-6:` into individual rounds.
  - Thumb-friendly docked counter bar with `+1 Next Round`, `-1`, jump-to-round, and mini stitch/repeat counter.
- **Multi-Part Projects**: Switch between Head, Body, Arms, etc., duplicate parts (e.g., for matching limbs), and mark parts complete.
- **Mobile Comforts**: Warm light & cozy dark themes, optional Screen Wake Lock toggle, and haptic tap feedback.

## Running Locally

```bash
npm install
npm run dev
```

Vite runs with `--host`, so you can open the printed network URL directly on your phone over Wi-Fi.

## Production Build & Installing on Your Phone

```bash
npm run build
npm run preview
```

To install LoopLine as a full-screen offline PWA on iOS or Android (**Add to Home Screen** / **Install App**), deploy the static `dist/` folder to any HTTPS host (such as Cloudflare Pages, Netlify, Vercel, or GitHub Pages).

# AGENTS.md

## Project Constraints

- **Static HTML and JS only:** Build all pages and tools using plain HTML and client-side JavaScript (with standard CSS for styling).
- **No custom servers:** Do not introduce server-side code, custom API servers, or backend frameworks. This repository is hosted statically on GitHub Pages.
- **Client-side persistence & optional managed Firebase:** Default to storing user data locally in the browser (e.g., `localStorage` or IndexedDB) with JSON/CSV export/import. When cross-device sync is explicitly requested (such as `puzzle-log/`), client-side Firebase Web SDK (Firebase Auth + Firestore with strict `firestore.rules` and `firebase-applet-config.json`) is permitted while keeping all pages purely static HTML/CSS/JS.
- **No build step required:** Keep files directly servable as static assets by GitHub Pages without requiring a bundler, compiler, or Node.js runtime in production.
- **Root index:** Keep the root [index.html](index.html) as a directory linking to each tool subdirectory.

## Git Commits

- **Co-author attribution:** Include the AI model name and version in the commit's `Co-authored-by:` trailer (for example, `Co-authored-by: <Model Name and Version> <email>`).

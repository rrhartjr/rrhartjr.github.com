# AGENTS.md

## Project Constraints

- **Static HTML and JS only:** Build all pages and tools using plain HTML and client-side JavaScript (with standard CSS for styling).
- **No backends:** Do not introduce server-side code, databases, API servers, authentication servers, or backend frameworks. This repository is hosted statically on GitHub Pages.
- **Client-side persistence:** Store user data locally in the browser (e.g., `localStorage`) and provide client-side export/import (such as JSON or CSV) when backups are helpful.
- **No build step required:** Keep files directly servable as static assets by GitHub Pages without requiring a bundler, compiler, or Node.js runtime in production.
- **Root index:** Keep the root [index.html](index.html) as a directory linking to each tool subdirectory.

## Git Commits

- **Co-author attribution:** Include the AI model name and version in the commit's `Co-authored-by:` trailer (for example, `Co-authored-by: <Model Name and Version> <email>`).


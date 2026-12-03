import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { execSync } from 'node:child_process';

// Kennung der Version (kurzer Git-Stand): im GitHub-Lauf aus GITHUB_SHA, lokal aus git. Sie steht in der App,
// damit man sieht, ob der Browser die neueste Version geladen hat.
const build =
  process.env.GITHUB_SHA?.slice(0, 7) ??
  (() => {
    try {
      return execSync('git rev-parse --short HEAD').toString().trim();
    } catch {
      return 'lokal';
    }
  })();

// base './' so the build works on GitHub Pages under /Popstop/ and locally.
export default defineConfig({
  base: './',
  plugins: [react()],
  define: { __BUILD__: JSON.stringify(build) },
});

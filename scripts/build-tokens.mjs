// Generates src/styles/tokens.css from design/tokens.json (the Popstop design system).
// Run: node scripts/build-tokens.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const t = JSON.parse(readFileSync(new URL('../design/tokens.json', import.meta.url), 'utf8'));
const themes = t.color.themes.map((x) => x.id);
const colorVars = (theme) =>
  t.color.tokens.map((c) => `  --${c.name}: ${typeof c.value === 'string' ? c.value : c.value[theme] ?? c.value[themes[0]]};`).join('\n');
const list = (fam) => (t[fam]?.tokens ?? []).map((x) => `  --${x.name}: ${x.value};`).join('\n');
const fams = Object.entries(t.type.families).map(([k, v]) => `  --font-${k}: ${v};`).join('\n');
const styles = t.type.groups
  .flatMap((g) =>
    g.styles.map(
      (s) =>
        `.t-${s.name} { font-family: var(--font-${g.family}); font-size: ${s.fontSize}; line-height: ${s.lineHeight}; font-weight: ${s.fontWeight};${
          s.letterSpacing ? ` letter-spacing: ${s.letterSpacing};` : ''
        }${g.family === 'numeric' ? ' font-variant-numeric: tabular-nums;' : ''} }`
    )
  )
  .join('\n');

const css = `/* ${t.name} — generated from design/tokens.json by scripts/build-tokens.mjs. Do not edit. */
:root {
  color-scheme: light dark;
${colorVars('light')}
${fams}
${list('spacing')}
${list('radius')}
${list('shadow')}
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]):not([data-theme="contrast"]) {
${colorVars('dark').replace(/^/gm, '  ')}
    --shadow-card: none;
  }
}
:root[data-theme="dark"] {
${colorVars('dark')}
  --shadow-card: none;
}
${styles}
`;
writeFileSync(new URL('../src/styles/tokens.css', import.meta.url), css);
console.log('tokens.css written');

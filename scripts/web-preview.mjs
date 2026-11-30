// Prépare l'export web (dist-demo/) pour être servi depuis n'importe quel sous-chemin
// (aperçu en ligne) :
//  1. chemins absolus /_expo et /assets -> relatifs ./_expo et ./assets
//  2. <base> figée sur le dossier de la page, puis l'URL est ramenée à « / »
//     pour qu'Expo Router démarre sur l'écran d'accueil
//  3. cadre « téléphone » centré sur grand écran
//  4. noms de fichiers « sûrs » : certains hébergeurs refusent les noms qui
//     commencent par « _ » ou contiennent [ ] (ex. _expo/, [tripId]-….js)
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

const dir = process.argv[2] ?? 'dist-demo';

function walk(d) {
  return readdirSync(d).flatMap((f) => {
    const p = join(d, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

// --- 4. renommage des fichiers aux noms problématiques ---
const safe = (name) => name.replace(/^_+/, '').replace(/[[\]]/g, '');
const renames = []; // [ancien chemin relatif, nouveau chemin relatif]
for (const file of walk(dir)) {
  const rel = relative(dir, file);
  const next = rel.split('/').map((seg) => (seg.startsWith('_') || /[[\]]/.test(seg) ? 'p-' + safe(seg) : seg)).join('/');
  if (next !== rel) renames.push([rel, next]);
}
for (const [from, to] of renames) {
  mkdirSync(dirname(join(dir, to)), { recursive: true });
  renameSync(join(dir, from), join(dir, to));
}
if (renames.length) rmSync(join(dir, '_expo'), { recursive: true, force: true });
// Les références dans le code : d'abord les noms de fichiers, puis le dossier _expo
const fileRenames = renames.map(([a, b]) => [a.split('/').pop(), b.split('/').pop()]).filter(([a, b]) => a !== b);
for (const file of walk(dir).filter((f) => /\.(js|css|html)$/.test(f))) {
  let src = readFileSync(file, 'utf8');
  const before = src;
  for (const [a, b] of fileRenames) src = src.split(a).join(b);
  src = src.replace(/\/_expo\//g, '/p-expo/');
  if (src !== before) writeFileSync(file, src);
}

for (const file of walk(dir).filter((f) => /\.(js|css|html)$/.test(f))) {
  const src = readFileSync(file, 'utf8');
  const out = src
    .replace(/(["'(])\/p-expo\//g, '$1./p-expo/')
    .replace(/(["'(])\/assets\//g, '$1./assets/')
    .replace(/href="\/favicon\.ico"/g, 'href="./favicon.ico"')
    // Le chargeur de morceaux (routes) résout les URL depuis location.pathname,
    // qu'on ramène à « / » : on lui donne le vrai dossier de la page.
    .replace(/url:location\.origin\+location\.pathname/g, 'url:(window.__PAGE_BASE__||location.origin+location.pathname)');
  if (out !== src) writeFileSync(file, out);
}

const indexPath = join(dir, 'index.html');
let html = readFileSync(indexPath, 'utf8');

const boot = `<script>
  (function () {
    var b = document.createElement('base');
    b.href = location.href.replace(/[#?].*$/, '').replace(/[^/]*$/, '');
    document.head.insertBefore(b, document.head.firstChild);
    window.__PAGE_BASE__ = b.href;
    try { history.replaceState(null, '', '/'); } catch (e) {}
  })();
</script>`;

const frame = `<style id="phone-frame">
  html, body { background: #E7EEEC; }
  @media (min-width: 640px) {
    body { display: flex; align-items: center; justify-content: center; }
    #root {
      flex: 0 0 auto !important;
      width: 400px; height: min(860px, calc(100vh - 32px)) !important;
      border-radius: 36px; overflow: hidden;
      box-shadow: 0 0 0 10px #16201F, 0 30px 60px rgba(0, 0, 0, 0.25);
    }
  }
</style>`;

html = html
  .replace('<head>', `<head>\n${boot}`)
  .replace('</head>', `${frame}\n</head>`)
  .replace('<html lang="en">', '<html lang="fr">');
writeFileSync(indexPath, html);
console.log('Aperçu web prêt dans', dir);

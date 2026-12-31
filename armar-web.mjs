// Arma la app Android (app/src/main/assets) y la versión web para iPhone (sitio).
import { readFileSync, writeFileSync, mkdirSync, cpSync } from 'node:fs';
import { build } from 'esbuild';

const apk = 'app/src/main/assets';
const sitio = 'sitio';
mkdirSync(apk, { recursive: true });
mkdirSync(sitio, { recursive: true });

// GitHub numera cada compilación; con ese número la app sabe si quedó atrasada.
const version = Number(process.env.GITHUB_RUN_NUMBER || 0);

const cambiar = (texto, de, a) => {
  if (!texto.includes(de)) throw new Error('No encontré en web/index.html: ' + de);
  return texto.replace(de, () => a);
};

const html = cambiar(readFileSync('web/index.html', 'utf8'), '<!-- ia -->', '<script src="ia.js"></script>');
writeFileSync(apk + '/index.html', html);

await build({
  entryPoints: ['web/ia.js'],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: ['chrome90', 'safari15.4'],
  external: ['node:*'],
  define: { __VERSION__: String(version), __REPO__: JSON.stringify(process.env.GITHUB_REPOSITORY || '') },
  outfile: apk + '/ia.js',
});

const cabecera = `<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Calorías">
<meta name="theme-color" content="#0f6b4f">
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<style>body{padding-bottom:calc(108px + env(safe-area-inset-bottom,0px));padding-top:env(safe-area-inset-top,0px)}#toast{bottom:calc(116px + env(safe-area-inset-bottom,0px))}</style>`;
// El estilo propio de iPhone va al final de la cabecera para que mande sobre el general.
const [meta, estilo] = cabecera.split(/\n(?=<style>)/);
let web = cambiar(html, '<meta name="viewport" content="width=device-width,initial-scale=1">', meta);
web = cambiar(web, '</head>', estilo + '\n</head>');
web = cambiar(web, '<script src="ia.js"></script>', `<script src="ia.js?v=${version}"></script>`);
writeFileSync(sitio + '/index.html', web);
writeFileSync(sitio + '/version.json', JSON.stringify({ version }));
cpSync(apk + '/ia.js', sitio + '/ia.js');
cpSync('web/publico', sitio, { recursive: true });

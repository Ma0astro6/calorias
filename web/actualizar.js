// Avisa cuando hay una versión más nueva que la que está abierta.
// armar-web.mjs reemplaza __VERSION__ (número de compilación) y __REPO__ (usuario/repositorio).
const VERSION = __VERSION__;
const REPO = __REPO__;
const EN_APK = location.hostname === 'appassets.androidplatform.net';
const CADA = 30 * 60 * 1000;
let revisado = 0;
let omitida = 0;

// El APK mira la última descarga publicada; la web, el archivo que se publica junto a ella.
async function ultima() {
  if (EN_APK) {
    const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { cache: 'no-store' });
    return r.ok ? Number((await r.json()).tag_name.slice(1)) : 0;
  }
  const r = await fetch('version.json', { cache: 'no-store' });
  return r.ok ? Number((await r.json()).version) : 0;
}

function avisar(n) {
  document.getElementById('nueva')?.remove();
  const caja = document.createElement('div');
  caja.id = 'nueva';
  caja.className = 'card';
  caja.setAttribute('role', 'alert');
  caja.style.cssText = 'position:fixed;left:12px;right:12px;top:calc(12px + env(safe-area-inset-top,0px));max-width:520px;margin:auto;z-index:10;border:1px solid var(--borde);box-shadow:0 10px 34px rgba(0,0,0,.3)';
  const como = EN_APK
    ? 'Se descarga el archivo: ábrelo e instálalo encima. No desinstales la app, o perderás tu diario.'
    : 'Se carga en un momento y tu diario se mantiene.';
  caja.innerHTML = `<b>Hay una versión nueva (1.${n})</b><p style="margin:6px 0 12px">${como}</p><button type="button" class="main" style="width:100%">Actualizar</button><button type="button" class="otra">Después</button>`;
  const [actualizar, despues] = caja.querySelectorAll('button');
  actualizar.onclick = () => {
    caja.remove();
    // En el APK la descarga se abre en el navegador del teléfono.
    if (EN_APK) location.href = `https://github.com/${REPO}/releases/latest/download/Calorias.apk`;
    else location.replace(`${location.pathname}?v=${n}`);
  };
  despues.onclick = () => { omitida = n; caja.remove(); };
  document.body.append(caja);
}

async function revisar() {
  if (!VERSION || !REPO || Date.now() - revisado < CADA) return;
  try {
    const n = await ultima();
    revisado = Date.now();
    if (n > VERSION && n !== omitida) avisar(n);
  } catch {
    // Sin conexión: se vuelve a intentar al volver a la app.
  }
}

revisar();
document.addEventListener('visibilitychange', () => { if (!document.hidden) revisar(); });

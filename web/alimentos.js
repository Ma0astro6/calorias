// Productos envasados: búsqueda por nombre y por código de barras en Open Food Facts
// (base de datos abierta, licencia ODbL), y lectura del código desde una foto.
import {
  BarcodeFormat, BinaryBitmap, DecodeHintType, HybridBinarizer, MultiFormatReader, RGBLuminanceSource,
} from '@zxing/library';

const OFF = 'https://world.openfoodfacts.org';
const CAMPOS = 'code,product_name,product_name_es,brands,nutriments,serving_quantity';
const fallo = (code) => ({ code });

async function pedir(url) {
  let r;
  try { r = await fetch(url); } catch { throw fallo('offline'); }
  if (r.status === 429 || r.status >= 500) throw fallo('off_busy');
  const cuerpo = await r.json().catch(() => null);
  if (!cuerpo) throw fallo('off_busy');
  return cuerpo;
}

// Deja el producto como lo usa la app: valores por 100 g y la porción sugerida.
function producto(p) {
  const n = p?.nutriments || {};
  const numero = (v) => (Number.isFinite(Number(v)) ? Number(v) : NaN);
  let kcal = numero(n['energy-kcal_100g']);
  if (Number.isNaN(kcal)) kcal = numero(n.energy_100g) / 4.184; // viene en kJ
  const nombre = String(p?.product_name_es || p?.product_name || '').trim();
  if (!nombre || Number.isNaN(kcal)) return null;
  const marca = String(p.brands || '').split(',')[0].trim();
  const porcion = Number(p.serving_quantity);
  return {
    n: marca && !nombre.toLowerCase().includes(marca.toLowerCase()) ? `${nombre} (${marca})` : nombre,
    g: porcion > 0 && porcion <= 2000 ? porcion : 100,
    k: kcal,
    p: Number(n.proteins_100g) || 0,
    c: Number(n.carbohydrates_100g) || 0,
    f: Number(n.fat_100g) || 0,
    b: Number(n.fiber_100g) || 0,
  };
}

// Primero lo que se vende en Chile; si no hay nada, en cualquier país.
async function buscar(texto) {
  const base = `${OFF}/cgi/search.pl?search_terms=${encodeURIComponent(texto)}&search_simple=1&action=process&json=1&page_size=20&sort_by=unique_scans_n&fields=${CAMPOS}`;
  for (const pais of ['&tagtype_0=countries&tag_contains_0=contains&tag_0=chile', '']) {
    const lista = ((await pedir(base + pais)).products || []).map(producto).filter(Boolean);
    if (lista.length) return lista.slice(0, 12);
  }
  return [];
}

async function codigo(numero) {
  const r = await pedir(`${OFF}/api/v2/product/${encodeURIComponent(numero)}.json?fields=${CAMPOS}`);
  if (!r.status || !r.product) throw fallo('off_none');
  const p = producto(r.product);
  if (!p) throw fallo('off_nodata');
  return p;
}

const lector = new MultiFormatReader();
const pistas = new Map([
  [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E]],
  [DecodeHintType.TRY_HARDER, true],
]);

function intentar(img, ancho, girada, recorte) {
  const sw = img.naturalWidth * recorte;
  const sh = img.naturalHeight * recorte;
  const escala = Math.min(1, ancho / Math.max(sw, sh));
  const w = Math.round(sw * escala);
  const h = Math.round(sh * escala);
  const lienzo = document.createElement('canvas');
  lienzo.width = girada ? h : w;
  lienzo.height = girada ? w : h;
  const x = lienzo.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#fff';
  x.fillRect(0, 0, lienzo.width, lienzo.height);
  x.translate(lienzo.width / 2, lienzo.height / 2);
  if (girada) x.rotate(Math.PI / 2);
  x.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, -w / 2, -h / 2, w, h);
  const d = x.getImageData(0, 0, lienzo.width, lienzo.height).data;
  const gris = new Uint8ClampedArray(lienzo.width * lienzo.height);
  for (let i = 0; i < gris.length; i++) gris[i] = (d[4 * i] * 299 + d[4 * i + 1] * 587 + d[4 * i + 2] * 114) / 1000;
  try {
    const fuente = new RGBLuminanceSource(gris, lienzo.width, lienzo.height);
    return lector.decode(new BinaryBitmap(new HybridBinarizer(fuente)), pistas).getText();
  } catch {
    return null;
  }
}

// Prueba la foto entera y recortada al centro, en dos tamaños y también girada.
async function leer(archivo) {
  const url = URL.createObjectURL(archivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    for (const recorte of [1, 0.6]) {
      for (const ancho of [1600, 900]) {
        for (const girada of [false, true]) {
          const texto = intentar(img, ancho, girada, recorte);
          if (texto) return texto;
        }
      }
    }
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

window.alimentos = { buscar, codigo, leer };

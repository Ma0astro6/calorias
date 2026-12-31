// Conexión con la IA (Gemini o Claude) para el APK y la web instalable. La versión dentro de Claude no usa este archivo.
import Anthropic from '@anthropic-ai/sdk';
import './actualizar.js';
import './alimentos.js';

const MODEL = 'claude-haiku-5-5';
// Si el primero está saturado o sin cupo, se usa el siguiente (ambos tienen plan gratis).
const GEMINI = ['gemini-3.8-flash', 'gemini-3.5-flash-lite'];
const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models/';
// Las claves de Claude empiezan con sk-ant-; cualquier otra se trata como de Google.
const isClaude = (k) => k.startsWith('sk-ant-');
const KEY = 'calorias-clave';
const read = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
const client = (apiKey) => new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
const fail = (code, text) => ({ code, text });

// Traduce los errores del SDK a los códigos que entiende la pantalla.
function explain(e, signal) {
  if (signal?.aborted) return fail('cancelled');
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return fail('bad_key');
  if (e instanceof Anthropic.RateLimitError) return fail('rate_limited');
  if (e instanceof Anthropic.APIConnectionError) return fail('offline');
  if (e instanceof Anthropic.APIError && /credit balance/i.test(e.message)) return fail('no_credit');
  return fail(e?.code || 'upstream_error');
}

const base64 = (blob) => new Promise((ok, no) => {
  const r = new FileReader();
  r.onload = () => ok(r.result.split(',')[1]);
  r.onerror = () => no(fail('image_rejected'));
  r.readAsDataURL(blob);
});

// Devuelve la respuesta de Google o lanza el código de error que entiende la pantalla.
async function google(url, apiKey, init = {}) {
  let res;
  try {
    res = await fetch(url, { ...init, headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey } });
  } catch {
    throw fail(init.signal?.aborted ? 'cancelled' : 'offline');
  }
  const body = await res.json().catch(() => null);
  if (res.ok && body) return body;
  if (res.status === 429) throw fail('rate_limited');
  if (res.status === 401 || (res.status === 400 && /api.?key/i.test(body?.error?.message))) throw fail('bad_key');
  if (res.status === 403) throw fail('denied');
  if (res.status >= 500) throw fail('busy');
  throw fail('upstream_error');
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

// Reintenta cuando Google está saturado y, si sigue igual, cambia de modelo.
async function generar(apiKey, init) {
  let ultimo;
  for (const modelo of GEMINI) {
    for (let intento = 0; intento < 2; intento++) {
      try {
        return await google(GEMINI_URL + modelo + ':generateContent', apiKey, init);
      } catch (e) {
        if (e.code !== 'busy' && e.code !== 'rate_limited') throw e;
        ultimo = e;
        if (e.code === 'rate_limited') break;
        if (!intento) await espera(1500);
        if (init.signal?.aborted) throw fail('cancelled');
      }
    }
  }
  throw ultimo;
}

async function runGemini(apiKey, messages, { images, signal, onText, schema }) {
  // Google llama "model" al asistente y espera los turnos alternados.
  const contents = [];
  for (const m of messages) {
    const role = m.role === 'assistant' ? 'model' : 'user';
    if (contents[contents.length - 1]?.role !== role) contents.push({ role, parts: [] });
    contents[contents.length - 1].parts.push({ text: m.content });
  }
  for (const img of images || []) {
    contents[contents.length - 1].parts.unshift({ inlineData: { mimeType: img.type || 'image/jpeg', data: await base64(img) } });
  }
  const body = await generar(apiKey, {
    method: 'POST',
    signal,
    body: JSON.stringify({
      contents,
      ...(schema ? { generationConfig: { responseMimeType: 'application/json', responseJsonSchema: schema } } : {}),
    }),
  });
  if (signal?.aborted) throw fail('cancelled');
  const answer = body.candidates?.[0];
  const reason = answer?.finishReason;
  if (body.promptFeedback?.blockReason || /SAFETY|PROHIBITED|BLOCKLIST|SPII|RECITATION/.test(reason || '')) throw fail('refused');
  const text = (answer?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || '').join('');
  if (!text || (schema && reason === 'MAX_TOKENS')) throw fail('invalid_json');
  onText?.({ text, delta: text });
  return text;
}

async function run(input, { images, signal, onText, schema } = {}) {
  const apiKey = read();
  if (!apiKey) throw fail('no_key');
  const messages = typeof input === 'string'
    ? [{ role: 'user', content: input }]
    : input.map((m) => ({ role: m.role, content: m.content }));
  if (!isClaude(apiKey)) return runGemini(apiKey, messages, { images, signal, onText, schema });
  if (images?.length) {
    const last = messages[messages.length - 1];
    const blocks = [];
    for (const img of images) {
      blocks.push({ type: 'image', source: { type: 'base64', media_type: img.type || 'image/jpeg', data: await base64(img) } });
    }
    last.content = [...blocks, { type: 'text', text: last.content }];
  }
  let message;
  try {
    // Haiku no admite modelos de respaldo: si rechaza, se avisa en pantalla.
    const stream = client(apiKey).messages.stream({
      model: MODEL,
      max_tokens: 16000,
      output_config: { effort: 'medium', ...(schema ? { format: { type: 'json_schema', schema } } : {}) },
      messages,
    }, { signal });
    if (onText) stream.on('text', (delta, text) => onText({ text, delta }));
    message = await stream.finalMessage();
  } catch (e) {
    throw explain(e, signal);
  }
  if (message.stop_reason === 'refusal') throw fail('refused');
  const text = message.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  if (message.stop_reason === 'schema_enforcement_failed' || (schema && message.stop_reason === 'max_tokens')) throw fail('invalid_json');
  return text;
}

const sample = async (input, opts) => ({ text: await run(input, opts) });
sample.json = async (input, opts) => {
  const text = await run(input, opts);
  try { return JSON.parse(text); } catch { throw fail('invalid_json', text); }
};
sample.limits = async () => ({ images: { maxCount: 1 } });

window.claude = { use: async (name) => (name === 'sample' ? sample : null) };
window.miIA = {
  hasKey: () => !!read(),
  // Comprueba la clave sin gastar créditos antes de guardarla.
  async save(key) {
    if (isClaude(key)) {
      try { await client(key).models.retrieve(MODEL); } catch (e) { throw explain(e); }
    } else {
      await google(GEMINI_URL + GEMINI[0], key);
    }
    localStorage.setItem(KEY, key);
  },
  clear: () => localStorage.removeItem(KEY),
};

// Conexión con Claude para la app Android. En la versión web de Claude este archivo no se usa.
import Anthropic from '@anthropic-ai/sdk';

const MODEL = 'claude-opus-5-6';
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

async function run(input, { images, signal, onText, schema } = {}) {
  const apiKey = read();
  if (!apiKey) throw fail('no_key');
  const messages = typeof input === 'string'
    ? [{ role: 'user', content: input }]
    : input.map((m) => ({ role: m.role, content: m.content }));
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
    const stream = client(apiKey).beta.messages.stream({
      model: MODEL,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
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
    try { await client(key).models.retrieve(MODEL); } catch (e) { throw explain(e); }
    localStorage.setItem(KEY, key);
  },
  clear: () => localStorage.removeItem(KEY),
};

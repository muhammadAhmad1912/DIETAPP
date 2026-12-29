import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  cleanImage,
  cleanItems,
  cleanText,
  INSTRUCTIONS,
  PHOTO_INSTRUCTIONS,
  replyJson,
  SCHEMA,
} from './parse.ts';

/**
 * "2 eggs and a paratha", or a photo of a plate → a list of foods with nutrition.
 * The Gemini key lives only here, as the GEMINI_API_KEY secret. Only the typed
 * sentence or the photo is sent to Google: no name, email or account id.
 * Nothing is stored or logged except how many times each person used it.
 */
const MODEL = 'gemini-3.5-flash-lite';
const URL_ = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;
const TIMEOUT_MS = { text: 20_000, photo: 45_000 };

function adminKey(): string {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (legacy) return legacy;
  return JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default ?? '';
}

/** The secret, even if its name was typed a little differently ("Gemini key"). */
function geminiKey(): string | null {
  const env = Deno.env.toObject();
  const exact = env.GEMINI_API_KEY?.trim();
  if (exact) return exact;
  const name = Object.keys(env).find((n) => /gemini/i.test(n) && env[n].trim());
  return name ? env[name].trim() : null;
}

// Names only, never values. A name that could itself be a pasted key is hidden.
if (!geminiKey()) {
  const names = Object.keys(Deno.env.toObject())
    .filter((n) => !/^(SUPABASE_|SB_|DENO_)/.test(n))
    .map((n) => (/^[A-Za-z_ ]{1,28}$/.test(n) ? n : `[hidden, ${n.length} letters]`));
  console.log('No Gemini key. Other names:', names.join(', ') || 'none');
}

const admin = createClient(Deno.env.get('SUPABASE_URL')!, adminKey(), {
  auth: { persistSession: false, autoRefreshToken: false },
});

const fail = (status: number, code: string, extra: Record<string, unknown> = {}) =>
  Response.json({ code, ...extra }, { status });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return fail(405, 'bad_request');

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: auth } = await admin.auth.getUser(token);
  const user = auth?.user;
  if (!user) return fail(401, 'signed_out');

  const body = await req.json().catch(() => null);
  const text = cleanText(body?.text);
  const image = body?.image == null ? null : cleanImage(body.image);
  if (body?.image != null && !image) return fail(400, 'bad_photo');
  const kind = image ? 'photo' : 'text';
  if (!image && !text) return fail(400, 'bad_request');

  const key = geminiKey();
  if (!key) return fail(503, 'not_ready');

  const { data: take, error } = await admin.rpc('ai_take', { p_user: user.id, p_kind: kind });
  if (error || !take) {
    console.error('ai_take failed', error?.message);
    return fail(500, 'failed');
  }
  if (!take.ok) return fail(429, take.code, { left: take.left, resets_at: take.resets_at });

  const giveBack = async (status: number, code: string) => {
    await admin.rpc('ai_give_back', { p_user: user.id, p_kind: kind });
    return fail(status, code, { left: take.left + 1 });
  };

  const parts = image
    ? [
        { inlineData: { mimeType: 'image/jpeg', data: image } },
        { text: text ? `Note: ${text}` : 'No note.' },
      ]
    : [{ text }];

  try {
    const res = await fetch(URL_, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      signal: AbortSignal.timeout(TIMEOUT_MS[kind]),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: image ? PHOTO_INSTRUCTIONS : INSTRUCTIONS }] },
        contents: [{ role: 'user', parts }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseJsonSchema: SCHEMA,
          maxOutputTokens: 8192,
          thinkingConfig: { thinkingLevel: image ? 'MEDIUM' : 'LOW' },
        },
      }),
    });
    if (!res.ok) {
      // The status and Google's reason only; never what the person typed.
      const why = await res.json().catch(() => null);
      console.error('gemini', res.status, why?.error?.status);
      if (res.status === 429 || res.status === 503) return await giveBack(503, 'busy');
      if (res.status === 401 || res.status === 403 || why?.error?.message?.includes('API key')) {
        return await giveBack(503, 'bad_key');
      }
      return await giveBack(502, 'failed');
    }
    const parsed = replyJson(await res.json());
    if (!parsed) return await giveBack(502, 'failed');
    const items = cleanItems(parsed);
    if (!items.length) return await giveBack(422, 'no_food');
    return Response.json({ items, left: take.left });
  } catch (e) {
    console.error('ai-meal', (e as Error)?.name);
    return await giveBack(504, 'failed');
  }
});

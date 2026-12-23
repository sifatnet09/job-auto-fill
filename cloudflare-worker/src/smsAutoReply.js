/**
 * SMS Auto-Reply (Twilio + OpenAI)
 *
 * Flow:  Customer SMS -> Twilio -> POST /api/sms/webhook
 *        1) Verify Twilio signature
 *        2) Match message against predefined FAQ answers (fast, free, exact)
 *        3) If no match -> ask OpenAI (grounded in the same business info)
 *        4) Reply with TwiML <Message>
 *
 * EDIT THE BUSINESS INFO + FAQ BELOW to match your real prices/hours.
 * Any value can also be overridden without code via env vars (see `businessInfo`).
 */

// ---------------------------------------------------------------------------
// 1. BUSINESS INFO (used in FAQ answers and in the OpenAI system prompt)
//    Override any of these in wrangler.toml [vars] e.g. SMS_DELIVERY_CHARGE = "..."
// ---------------------------------------------------------------------------
function businessInfo(env) {
  return {
    name: env.SMS_BUSINESS_NAME || 'Toya Telecom & Computer',
    phone: env.SMS_BUSINESS_PHONE || '',
    website: env.SMS_BUSINESS_WEBSITE || 'https://job.toyatelecom.online',
    hours: env.SMS_HOURS || 'Every day 9:00 AM - 9:00 PM',
    address: env.SMS_ADDRESS || '',
    deliveryCharge:
      env.SMS_DELIVERY_CHARGE ||
      'Delivery charge is 60 BDT inside the city and 120 BDT outside the city.',
    deliveryTime:
      env.SMS_DELIVERY_TIME || 'Delivery usually takes 1-2 days inside the city and 3-5 days outside.',
    payment:
      env.SMS_PAYMENT || 'We accept cash on delivery, bKash and Nagad.',
    services:
      env.SMS_SERVICES ||
      'Online job application (Teletalk, Army, Navy, Air Force), passport/stamp photo printing, NID card, mobile & computer services.',
    photoPrice:
      env.SMS_PHOTO_PRICE || 'Passport photo: 4 copies 50 BDT, 8 copies 80 BDT. Stamp size photo: 8 copies 40 BDT.'
  };
}

// ---------------------------------------------------------------------------
// 2. PREDEFINED FAQ  (keywords are matched case-insensitively; Bangla + English + Banglish)
//    `any`  : message matches if it contains ANY of these words/phrases
//    `all`  : (optional) ALSO must contain at least one word from EACH group listed
//    Higher `priority` wins when several entries match.
// ---------------------------------------------------------------------------
export function buildFaq(env) {
  const b = businessInfo(env);
  const contact = b.phone ? ` Call ${b.phone}.` : '';
  return [
    {
      id: 'delivery_charge',
      priority: 10,
      any: ['delivery charge', 'delivery fee', 'delivery cost', 'shipping', 'delivery koto', 'delivery charge koto', 'à¦¡à§‡à¦²à¦¿à¦­à¦¾à¦°à¦¿ à¦šà¦¾à¦°à§à¦œ', 'à¦¡à§‡à¦²à¦¿à¦­à¦¾à¦°à¦¿ à¦«à¦¿', 'à¦¡à§‡à¦²à¦¿à¦­à¦¾à¦°à¦¿ à¦–à¦°à¦š', 'à¦¡à§‡à¦²à¦¿à¦­à¦¾à¦°à¦¿ à¦•à¦¤'],
      answer: `${b.deliveryCharge}`
    },
    {
      id: 'delivery_time',
      priority: 9,
      any: ['how long', 'delivery time', 'kotodin', 'koto din', 'kobe pabo', 'when will', 'à¦•à¦¤à¦¦à¦¿à¦¨', 'à¦•à¦¤ à¦¦à¦¿à¦¨', 'à¦•à¦¬à§‡ à¦ªà¦¾à¦¬', 'à¦•à¦¬à§‡ à¦ªà¦¾à¦¬à§‹', 'à¦¡à§‡à¦²à¦¿à¦­à¦¾à¦°à¦¿ à¦Ÿà¦¾à¦‡à¦®'],
      all: [['deliver', 'à¦¡à§‡à¦²à¦¿à¦­à¦¾à¦°à¦¿', 'pabo', 'à¦ªà¦¾à¦¬', 'à¦ªà¦¾à¦¬à§‹', 'arrive', 'à¦ªà§Œà¦à¦›']],
      answer: `${b.deliveryTime}`
    },
    {
      id: 'payment',
      priority: 8,
      any: ['payment', 'bkash', 'nagad', 'cash on delivery', 'cod', 'pay kivabe', 'taka pathabo', 'à¦ªà§‡à¦®à§‡à¦¨à§à¦Ÿ', 'à¦¬à¦¿à¦•à¦¾à¦¶', 'à¦¨à¦—à¦¦', 'à¦Ÿà¦¾à¦•à¦¾ à¦ªà¦¾à¦ à¦¾'],
      answer: `${b.payment}`
    },
    {
      id: 'photo_price',
      priority: 8,
      any: ['photo price', 'photo rate', 'passport photo', 'stamp photo', 'stamp size', 'photo koto', 'photo er dam', 'à¦›à¦¬à¦¿à¦° à¦¦à¦¾à¦®', 'à¦›à¦¬à¦¿ à¦•à¦¤', 'à¦«à¦Ÿà§‹ à¦•à¦¤', 'à¦ªà¦¾à¦¸à¦ªà§‹à¦°à§à¦Ÿ à¦›à¦¬à¦¿', 'à¦¸à§à¦Ÿà§à¦¯à¦¾à¦®à§à¦ª à¦¸à¦¾à¦‡à¦œ'],
      answer: `${b.photoPrice}`
    },
    {
      id: 'hours',
      priority: 7,
      any: ['opening hour', 'open time', 'closing time', 'what time', 'business hour', 'shop open', 'kokhon khola', 'kokhon bondho', 'à¦•à¦–à¦¨ à¦–à§‹à¦²à¦¾', 'à¦•à¦–à¦¨ à¦¬à¦¨à§à¦§', 'à¦–à§‹à¦²à¦¾ à¦¥à¦¾à¦•à§‡', 'à¦¦à§‹à¦•à¦¾à¦¨ à¦–à§‹à¦²à¦¾'],
      answer: `We are open: ${b.hours}.`
    },
    {
      id: 'location',
      priority: 7,
      any: ['address', 'location', 'where are you', 'shop kothay', 'dokan kothay', 'à¦ à¦¿à¦•à¦¾à¦¨à¦¾', 'à¦•à§‹à¦¥à¦¾à¦¯à¦¼', 'à¦¦à§‹à¦•à¦¾à¦¨ à¦•à§‹à¦¥à¦¾à¦¯à¦¼'],
      answer: b.address ? `Our address: ${b.address}` : `Please visit ${b.website} or call us for our shop location.${contact}`
    },
    {
      id: 'services',
      priority: 6,
      any: ['what do you do', 'what services', 'services', 'sheba', 'ki ki kaj', 'à¦¸à§‡à¦¬à¦¾', 'à¦•à¦¿ à¦•à¦¿ à¦•à¦¾à¦œ', 'à¦•à§€ à¦•à§€ à¦¸à§‡à¦¬à¦¾'],
      answer: `${b.name} offers: ${b.services}`
    },
    {
      id: 'job_apply',
      priority: 6,
      any: ['job apply', 'apply job', 'teletalk', 'army job', 'navy job', 'air force', 'circular', 'à¦šà¦¾à¦•à¦°à¦¿à¦° à¦†à¦¬à§‡à¦¦à¦¨', 'à¦šà¦¾à¦•à¦°à¦¿ à¦†à¦¬à§‡à¦¦à¦¨', 'à¦†à¦¬à§‡à¦¦à¦¨ à¦•à¦°à¦¤à§‡', 'à¦Ÿà§‡à¦²à¦¿à¦Ÿà¦•'],
      answer: `Yes, we apply for govt jobs (Teletalk, Army, Navy, Air Force). Please bring your documents: photo, signature, NID, certificates.${contact}`
    },
    {
      id: 'contact',
      priority: 5,
      any: ['contact', 'phone number', 'call you', 'number dao', 'à¦¯à§‹à¦—à¦¾à¦¯à§‹à¦—', 'à¦«à§‹à¦¨ à¦¨à¦®à§à¦¬à¦°', 'à¦¨à¦¾à¦®à§à¦¬à¦¾à¦° à¦¦à¦¿à¦¨'],
      answer: b.phone ? `You can call us at ${b.phone}. Website: ${b.website}` : `Visit ${b.website} to contact us.`
    },
    {
      id: 'greeting',
      priority: 1,
      exact: ['hi', 'hello', 'hey', 'assalamu alaikum', 'salam', 'à¦¹à§à¦¯à¦¾à¦²à§‹', 'à¦¹à¦¾à¦‡', 'à¦†à¦¸à¦¸à¦¾à¦²à¦¾à¦®à§ à¦†à¦²à¦¾à¦‡à¦•à§à¦®', 'à¦¸à¦¾à¦²à¦¾à¦®'],
      answer: `Hello! Welcome to ${b.name}. Ask about delivery charges, photo prices, opening hours or our services.`
    },
    {
      id: 'thanks',
      priority: 1,
      exact: ['thanks', 'thank you', 'thx', 'ok thanks', 'à¦§à¦¨à§à¦¯à¦¬à¦¾à¦¦', 'à¦¥à§à¦¯à¦¾à¦‚à¦•à¦¸'],
      answer: `You're welcome! - ${b.name}`
    }
  ];
}

// ---------------------------------------------------------------------------
// 3. MATCHING
// ---------------------------------------------------------------------------
export function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[.,!?;:"'()\[\]{}\-_/\\|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Returns { entry, score } for the best FAQ match or null. */
export function matchFaq(message, faq) {
  const text = normalize(message);
  if (!text) return null;

  let best = null;
  for (const entry of faq) {
    let score = 0;

    if (entry.exact) {
      if (entry.exact.some((e) => normalize(e) === text)) score = entry.priority;
    } else {
      const hits = entry.any.filter((kw) => text.includes(normalize(kw)));
      if (hits.length === 0) continue;
      if (entry.all && !entry.all.every((group) => group.some((w) => text.includes(normalize(w))))) continue;
      // longer phrase hits and more hits = stronger match
      score = entry.priority * 10 + hits.length * 2 + Math.max(...hits.map((h) => h.length)) / 100;
    }

    if (score > 0 && (!best || score > best.score)) best = { entry, score };
  }
  return best;
}

// ---------------------------------------------------------------------------
// 4. OPENAI FALLBACK
// ---------------------------------------------------------------------------
export const NEED_OWNER = 'NEED_OWNER';

function buildSystemPrompt(env, faq, saved = [], notes = []) {
  const b = businessInfo(env);
  const knowledge = faq.map((f) => `- ${f.id}: ${f.answer}`).join('\n');
  const learned = saved.slice(0, 80).map((s) => `- Q: ${s.question}\n  A: ${s.answer}`).join('\n');
  const priceNotes = notes.map((n) => `[${n.label}]\n${n.text}`).join('\n\n').slice(0, 7000);
  return [
    `You are the SMS assistant for "${b.name}", a small shop in Bangladesh.`,
    'Reply to the customer in the SAME language they wrote in (Bangla, English or Banglish).',
    'Keep replies under 300 characters, plain text only (no markdown, no emojis).',
    'Use ONLY the business facts and the owner-approved Q&A below. Never invent prices, times, addresses or policies.',
    'If the customer asks something the facts/Q&A below clearly answer (even if worded differently), answer it well and politely.',
    `If the answer is NOT clearly in the facts/Q&A, or you are unsure, reply with exactly: ${NEED_OWNER}  (nothing else). The shop owner will answer personally.`,
    'Simple greetings/thanks are fine to answer. Unrelated requests: reply politely that you can only help with shop questions.',
    '',
    'Business facts:',
    `- Hours: ${b.hours}`,
    `- Services: ${b.services}`,
    knowledge,
    learned ? '\nOwner-approved Q&A:\n' + learned : '',
    priceNotes ? '\nOwner price list / info (taken from the owner\'s pictures - these prices are authoritative; when asked about a price, quote the exact price from here):\n' + priceNotes : ''
  ].join('\n');
}

export async function askOpenAI(message, env, faq, saved = [], notes = []) {
  if (!env.OPENAI_API_KEY) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000); // Twilio times out at ~15s
  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.OPENAI_API_KEY}`
      },
      body: JSON.stringify({
        model: env.OPENAI_MODEL || 'gpt-4o-mini',
        temperature: 0.3,
        max_tokens: 160,
        messages: [
          { role: 'system', content: buildSystemPrompt(env, faq, saved, notes) },
          { role: 'user', content: String(message).slice(0, 500) }
        ]
      })
    });
    if (!res.ok) {
      console.warn('OpenAI error', res.status, (await res.text()).slice(0, 200));
      return null;
    }
    const data = await res.json();
    const reply = data?.choices?.[0]?.message?.content?.trim();
    return reply ? reply.slice(0, 320) : null;
  } catch (err) {
    console.warn('OpenAI request failed:', err?.message || err);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------------
// 5. TWILIO HELPERS
// ---------------------------------------------------------------------------
const encoder = new TextEncoder();

function toBase64(bytes) {
  let s = '';
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s);
}

/** Twilio signature = base64( HMAC-SHA1( authToken, url + sortedParams(key+value...) ) ) */
export async function computeTwilioSignature(authToken, url, params) {
  const data = Object.keys(params)
    .sort()
    .reduce((acc, key) => acc + key + params[key], url);
  const key = await crypto.subtle.importKey('raw', encoder.encode(authToken), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  return toBase64(await crypto.subtle.sign('HMAC', key, encoder.encode(data)));
}

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function xmlEscape(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function twiml(message) {
  const body = message
    ? `<?xml version="1.0" encoding="UTF-8"?><Response><Message>${xmlEscape(message)}</Message></Response>`
    : `<?xml version="1.0" encoding="UTF-8"?><Response></Response>`;
  return new Response(body, { status: 200, headers: { 'Content-Type': 'text/xml; charset=utf-8' } });
}


// ---------------------------------------------------------------------------
// 6. STORAGE (R2 JSON):  saved answers + pending questions + recent chat log
// ---------------------------------------------------------------------------
const DATA_KEY = 'sms/data.json';

export async function loadSmsData(env) {
  const empty = { faq: [], pending: [], log: [], notes: [] };
  if (!env.STORAGE_BUCKET) return empty;
  try {
    const obj = await env.STORAGE_BUCKET.get(DATA_KEY);
    if (!obj) return empty;
    const d = await obj.json();
    return { faq: d.faq || [], pending: d.pending || [], log: d.log || [], notes: d.notes || [] };
  } catch {
    return empty;
  }
}

export async function saveSmsData(env, data) {
  if (!env.STORAGE_BUCKET) throw new Error('R2 storage not configured');
  data.log = (data.log || []).slice(0, 150);
  data.pending = (data.pending || []).slice(0, 300);
  await env.STORAGE_BUCKET.put(DATA_KEY, JSON.stringify(data), {
    httpMetadata: { contentType: 'application/json' }
  });
}

function newId(prefix) {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

// ---------------------------------------------------------------------------
// 7. MATCHING OWNER-SAVED ANSWERS
//    - any saved keyword/phrase contained in the message -> match
//    - otherwise word-overlap (Dice) with the saved question
// ---------------------------------------------------------------------------
function tokens(text) {
  return new Set(normalize(text).split(' ').filter((t) => t.length >= 2));
}

export function matchSaved(message, saved) {
  const text = normalize(message);
  if (!text) return null;
  const msgTokens = tokens(message);
  let best = null;

  for (const item of saved) {
    let score = 0;
    const kws = (item.keywords || []).map(normalize).filter(Boolean);
    const kwHit = kws.filter((k) => text.includes(k));
    if (kwHit.length) score = 1 + kwHit.length * 0.1;

    const qTokens = tokens(item.question);
    if (qTokens.size && msgTokens.size) {
      let inter = 0;
      for (const t of msgTokens) if (qTokens.has(t)) inter++;
      const dice = (2 * inter) / (msgTokens.size + qTokens.size);
      const enough = inter >= 2 || (qTokens.size === 1 && msgTokens.size === 1 && inter === 1);
      if (enough && dice >= 0.6) score = Math.max(score, dice);
    }
    if (score > 0 && (!best || score > best.score)) best = { item, score };
  }
  return best;
}

// ---------------------------------------------------------------------------
// 8. TWILIO REST (send SMS to customer / notify owner)
// ---------------------------------------------------------------------------
export function canSendSms(env) {
  return Boolean(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM);
}

export async function sendSms(env, to, body) {
  if (!canSendSms(env)) throw new Error('Twilio sending not configured (TWILIO_ACCOUNT_SID / TWILIO_FROM missing)');
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + btoa(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`),
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: new URLSearchParams({ To: to, From: env.TWILIO_FROM, Body: String(body).slice(0, 600) })
  });
  if (!res.ok) throw new Error(`Twilio send failed (${res.status}): ${(await res.text()).slice(0, 160)}`);
  return true;
}

async function notifyOwner(env, from, question) {
  if (!env.OWNER_PHONE || !canSendSms(env)) return false;
  const b = businessInfo(env);
  try {
    await sendSms(
      env,
      env.OWNER_PHONE,
      `[${b.name}] New customer question from ${from}: "${question.slice(0, 200)}". Please reply from the dashboard: ${b.website} (SMS Auto-Reply > Pending).`
    );
    return true;
  } catch (err) {
    console.warn('Owner notify failed:', err?.message || err);
    return false;
  }
}

function waitingMessage(env, question) {
  const b = businessInfo(env);
  const bangla = /[\u0980-\u09FF]/.test(question);
  return bangla
    ? `ধন্যবাদ! আপনার প্রশ্নটি ${b.name}-এর মালিকের কাছে পাঠানো হয়েছে। খুব শীঘ্রই আপনাকে উত্তর জানানো হবে।`
    : `Thanks for your message! We have passed your question to the owner of ${b.name}. We will reply to you very soon.`;
}

// ---------------------------------------------------------------------------
// 9. WEBHOOK HANDLER  (POST /api/sms/webhook)
//    saved answers -> built-in FAQ -> OpenAI (grounded) -> ask the owner
// ---------------------------------------------------------------------------
export async function handleSmsWebhook(request, env, ctx = null) {
  if (!env.TWILIO_AUTH_TOKEN) {
    return new Response('SMS auto-reply not configured (TWILIO_AUTH_TOKEN missing).', { status: 503 });
  }

  const form = await request.formData();
  const params = {};
  for (const [k, v] of form.entries()) params[k] = String(v);

  // Verify the request really came from Twilio
  const publicUrl = env.SMS_WEBHOOK_URL || request.url;
  const expected = await computeTwilioSignature(env.TWILIO_AUTH_TOKEN, publicUrl, params);
  const given = request.headers.get('X-Twilio-Signature') || '';
  if (!safeEqual(expected, given)) {
    return new Response('Invalid Twilio signature', { status: 403 });
  }

  const incoming = (params.Body || '').trim();
  const from = params.From || 'unknown';
  if (!incoming) return twiml('');

  const faq = buildFaq(env);
  const data = await loadSmsData(env);
  let reply = '';
  let source = '';
  let escalated = false;

  // 1) Owner-taught answers (highest priority)
  const savedHit = matchSaved(incoming, data.faq);
  if (savedHit) {
    reply = savedHit.item.answer;
    source = 'saved';
    savedHit.item.uses = (savedHit.item.uses || 0) + 1;
  }

  // 2) Prices/info taken from the owner's pictures
  if (!reply) {
    const nh = matchNotes(incoming, data.notes);
    if (nh) {
      reply = nh;
      source = 'price-pic';
    }
  }

  // 3) Built-in FAQ
  if (!reply) {
    const hit = matchFaq(incoming, faq);
    if (hit) {
      reply = hit.entry.answer;
      source = 'builtin';
    }
  }

  // 4) OpenAI (answers only when sure; otherwise returns NEED_OWNER)
  if (!reply) {
    const ai = await askOpenAI(incoming, env, faq, data.faq, data.notes);
    if (ai && !ai.toUpperCase().includes(NEED_OWNER)) {
      reply = ai;
      source = 'ai';
    }
  }

  // 5) Could not answer -> save as pending + notify the owner
  if (!reply) {
    escalated = true;
    source = 'pending';
    reply = waitingMessage(env, incoming);
    const key = normalize(incoming);
    const dup = data.pending.find((p) => p.status === 'open' && p.from === from && normalize(p.question) === key);
    if (!dup) {
      data.pending.unshift({
        id: newId('q'),
        from,
        question: incoming.slice(0, 500),
        status: 'open',
        createdAt: new Date().toISOString()
      });
      const notify = notifyOwner(env, from, incoming);
      if (ctx?.waitUntil) ctx.waitUntil(notify);
      else await notify;
    }
  }

  data.log.unshift({ at: new Date().toISOString(), from, question: incoming.slice(0, 300), reply: reply.slice(0, 300), source });
  try {
    await saveSmsData(env, data);
  } catch (err) {
    console.warn('SMS data save failed:', err?.message || err);
  }

  console.log(`SMS from ${from}: ${source}${escalated ? ' (owner notified)' : ''}`);
  return twiml(reply);
}

// ---------------------------------------------------------------------------
// 10. ADMIN API (called from the dashboard, JWT-protected in worker.js)
//     Returns a Response, or null if the path is not an SMS admin route.
// ---------------------------------------------------------------------------
export async function handleSmsAdmin(path, method, body, env) {
  const ok = (extra = {}) => ({ status: 200, data: { success: true, ...extra } });
  const fail = (message, status = 400) => ({ status, data: { success: false, message } });

  if (path === '/api/sms/data' && method === 'GET') {
    const d = await loadSmsData(env);
    return ok({
      faq: d.faq,
      notes: d.notes,
      pending: d.pending,
      log: d.log,
      config: {
        webhookReady: Boolean(env.TWILIO_AUTH_TOKEN),
        openaiReady: Boolean(env.OPENAI_API_KEY),
        canReplyBySms: canSendSms(env),
        ownerNotifyReady: Boolean(env.OWNER_PHONE && canSendSms(env))
      }
    });
  }

  if (path === '/api/sms/pending-count' && method === 'GET') {
    const d = await loadSmsData(env);
    return ok({ count: d.pending.filter((p) => p.status === 'open').length });
  }

  if (path === '/api/sms/faq' && method === 'POST') {
    const question = String(body.question || '').trim();
    const answer = String(body.answer || '').trim();
    if (!question || !answer) return fail('Question and answer are required');
    const d = await loadSmsData(env);
    const item = {
      id: newId('f'),
      question: question.slice(0, 300),
      answer: answer.slice(0, 600),
      keywords: parseKeywords(body.keywords),
      uses: 0,
      createdAt: new Date().toISOString()
    };
    d.faq.unshift(item);
    await saveSmsData(env, d);
    return ok({ item });
  }

  const faqMatch = path.match(/^\/api\/sms\/faq\/([^/]+)$/);
  if (faqMatch && (method === 'PUT' || method === 'DELETE')) {
    const d = await loadSmsData(env);
    const idx = d.faq.findIndex((f) => f.id === faqMatch[1]);
    if (idx < 0) return fail('Saved answer not found', 404);
    if (method === 'DELETE') {
      d.faq.splice(idx, 1);
    } else {
      const cur = d.faq[idx];
      if (body.question !== undefined) cur.question = String(body.question).trim().slice(0, 300);
      if (body.answer !== undefined) cur.answer = String(body.answer).trim().slice(0, 600);
      if (body.keywords !== undefined) cur.keywords = parseKeywords(body.keywords);
      if (!cur.question || !cur.answer) return fail('Question and answer are required');
    }
    await saveSmsData(env, d);
    return ok();
  }

  const ansMatch = path.match(/^\/api\/sms\/pending\/([^/]+)\/(answer|dismiss)$/);
  if (ansMatch && method === 'POST') {
    const d = await loadSmsData(env);
    const p = d.pending.find((x) => x.id === ansMatch[1]);
    if (!p) return fail('Question not found', 404);

    if (ansMatch[2] === 'dismiss') {
      p.status = 'dismissed';
      await saveSmsData(env, d);
      return ok();
    }

    const answer = String(body.answer || '').trim();
    if (!answer) return fail('Answer is required');

    let smsSent = false;
    let smsError = '';
    if (body.sendSms !== false) {
      try {
        smsSent = await sendSms(env, p.from, answer);
      } catch (err) {
        smsError = err?.message || String(err);
      }
    }
    // If sending failed, keep it OPEN so the owner can retry / call the customer manually
    if (body.sendSms !== false && !smsSent) {
      return fail(`Could not SMS the customer: ${smsError}. Your answer was NOT marked as sent.`, 502);
    }

    p.status = 'answered';
    p.answer = answer.slice(0, 600);
    p.answeredAt = new Date().toISOString();
    p.smsSent = smsSent;

    let saved = null;
    if (body.save !== false) {
      saved = {
        id: newId('f'),
        question: p.question,
        answer: answer.slice(0, 600),
        keywords: parseKeywords(body.keywords),
        uses: 0,
        createdAt: new Date().toISOString()
      };
      d.faq.unshift(saved);
    }
    d.log.unshift({ at: p.answeredAt, from: p.from, question: p.question.slice(0, 300), reply: answer.slice(0, 300), source: 'owner' });
    await saveSmsData(env, d);
    return ok({ smsSent, saved });
  }

  // ---- Price-list pictures: AI reads the picture, owner checks the text, then saves ----
  if (path === '/api/sms/price-image' && method === 'POST') {
    const imageDataUrl = String(body.imageDataUrl || '');
    if (!/^data:image\/(jpeg|png|webp);base64,/.test(imageDataUrl)) return fail('Please upload a JPG/PNG/WEBP picture');
    if (imageDataUrl.length > 3_500_000) return fail('Picture is too large (max ~2.5 MB)');
    if (!env.OPENAI_API_KEY) return fail('OPENAI_API_KEY is not set, so pictures cannot be read yet.', 503);
    try {
      const text = await extractTextFromImage(imageDataUrl, env);
      if (!text) return fail('Could not read any text/prices from this picture. Try a clearer picture.', 422);
      return ok({ text });
    } catch (err) {
      return fail(err?.message || 'Picture reading failed', 502);
    }
  }

  if (path === '/api/sms/notes' && method === 'POST') {
    const text = String(body.text || '').trim();
    if (!text) return fail('Price text is required');
    const d = await loadSmsData(env);
    const note = {
      id: newId('n'),
      label: String(body.label || 'Price list').trim().slice(0, 80) || 'Price list',
      text: text.slice(0, 4000),
      createdAt: new Date().toISOString()
    };
    d.notes.unshift(note);
    d.notes = d.notes.slice(0, 30);
    await saveSmsData(env, d);
    return ok({ note });
  }

  const noteMatch = path.match(/^\/api\/sms\/notes\/([^/]+)$/);
  if (noteMatch && (method === 'PUT' || method === 'DELETE')) {
    const d = await loadSmsData(env);
    const idx = d.notes.findIndex((n) => n.id === noteMatch[1]);
    if (idx < 0) return fail('Price list not found', 404);
    if (method === 'DELETE') {
      d.notes.splice(idx, 1);
    } else {
      if (body.label !== undefined) d.notes[idx].label = String(body.label).trim().slice(0, 80);
      if (body.text !== undefined) {
        const t = String(body.text).trim();
        if (!t) return fail('Price text is required');
        d.notes[idx].text = t.slice(0, 4000);
      }
    }
    await saveSmsData(env, d);
    return ok();
  }

  return null;
}

// Reads prices/text from a picture with OpenAI vision (exact text only, no guessing)
async function extractTextFromImage(imageDataUrl, env) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.OPENAI_API_KEY}` },
      body: JSON.stringify({
        model: env.OPENAI_VISION_MODEL || 'gpt-4o-mini',
        temperature: 0,
        max_tokens: 900,
        messages: [
          {
            role: 'system',
            content:
              'You read shop price lists/pictures. Extract EVERY item name and its price exactly as written in the picture (keep Bangla or English as written, keep numbers and currency exactly). Output plain text, one per line, format: "Item - Price". Include any notes like size/copies/conditions on the same line. Do NOT guess or invent anything that is not visible. If there is no readable text, output exactly: NO_TEXT'
          },
          {
            role: 'user',
            content: [
              { type: 'text', text: 'Extract all items and prices from this picture.' },
              { type: 'image_url', image_url: { url: imageDataUrl, detail: 'high' } }
            ]
          }
        ]
      })
    });
    if (!res.ok) throw new Error(`OpenAI could not read the picture (${res.status})`);
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content?.trim() || '';
    return !text || text.includes('NO_TEXT') ? '' : text;
  } catch (err) {
    if (err?.name === 'AbortError') throw new Error('Reading the picture took too long. Please try again.');
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

// Answers price questions straight from the owner's verified price-list text (no AI needed)
const PRICE_WORDS = ['price', 'rate', 'cost', 'charge', 'fee', 'koto', 'kotto', 'dam', 'taka', 'দাম', 'কত', 'টাকা', 'রেট', 'চার্জ', 'ফি', 'মূল্য'];
const STOP = new Set(['the', 'is', 'are', 'a', 'an', 'of', 'for', 'what', 'how', 'much', 'does', 'do', 'you', 'your', 'er', 'ta', 'te', 'ki', 'kto', 'আপনার', 'এর', 'কি', 'কী', 'আমার', 'please', 'plz', 'tell', 'me', 'to', 'in', 'and', 'with', 'hobe', 'lagbe', 'লাগবে', 'হবে', ...PRICE_WORDS]);

export function matchNotes(message, notes) {
  if (!notes?.length) return null;
  const text = normalize(message);
  if (!PRICE_WORDS.some((w) => text.includes(normalize(w)))) return null;
  const msgTokens = [...tokens(message)].filter((t) => !STOP.has(t));
  if (!msgTokens.length) return null;

  const scored = [];
  for (const n of notes) {
    for (const line of String(n.text).split('\n').map((l) => l.trim()).filter(Boolean)) {
      const lineNorm = normalize(line);
      const hits = msgTokens.filter((t) => lineNorm.includes(t)).length;
      if (hits > 0 && /\d/.test(line)) scored.push({ line, hits });
    }
  }
  if (!scored.length) return null;
  scored.sort((a, b) => b.hits - a.hits);
  const top = scored[0].hits;
  if (top < Math.min(2, msgTokens.length)) return null; // need real overlap, otherwise let AI / owner handle it
  const lines = [...new Set(scored.filter((s) => s.hits === top).map((s) => s.line))].slice(0, 4);
  return lines.join('\n').slice(0, 320);
}

function parseKeywords(v) {
  const arr = Array.isArray(v) ? v : String(v || '').split(',');
  return arr.map((s) => String(s).trim()).filter(Boolean).slice(0, 12);
}

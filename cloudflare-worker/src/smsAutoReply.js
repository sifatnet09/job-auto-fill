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
      any: ['delivery charge', 'delivery fee', 'delivery cost', 'shipping', 'delivery koto', 'delivery charge koto', 'ডেলিভারি চার্জ', 'ডেলিভারি ফি', 'ডেলিভারি খরচ', 'ডেলিভারি কত'],
      answer: `${b.deliveryCharge}`
    },
    {
      id: 'delivery_time',
      priority: 9,
      any: ['how long', 'delivery time', 'kotodin', 'koto din', 'kobe pabo', 'when will', 'কতদিন', 'কত দিন', 'কবে পাব', 'কবে পাবো', 'ডেলিভারি টাইম'],
      all: [['deliver', 'ডেলিভারি', 'pabo', 'পাব', 'পাবো', 'arrive', 'পৌঁছ']],
      answer: `${b.deliveryTime}`
    },
    {
      id: 'payment',
      priority: 8,
      any: ['payment', 'bkash', 'nagad', 'cash on delivery', 'cod', 'pay kivabe', 'taka pathabo', 'পেমেন্ট', 'বিকাশ', 'নগদ', 'টাকা পাঠা'],
      answer: `${b.payment}`
    },
    {
      id: 'photo_price',
      priority: 8,
      any: ['photo price', 'photo rate', 'passport photo', 'stamp photo', 'stamp size', 'photo koto', 'photo er dam', 'ছবির দাম', 'ছবি কত', 'ফটো কত', 'পাসপোর্ট ছবি', 'স্ট্যাম্প সাইজ'],
      answer: `${b.photoPrice}`
    },
    {
      id: 'hours',
      priority: 7,
      any: ['opening hour', 'open time', 'closing time', 'what time', 'business hour', 'shop open', 'kokhon khola', 'kokhon bondho', 'কখন খোলা', 'কখন বন্ধ', 'খোলা থাকে', 'দোকান খোলা'],
      answer: `We are open: ${b.hours}.`
    },
    {
      id: 'location',
      priority: 7,
      any: ['address', 'location', 'where are you', 'shop kothay', 'dokan kothay', 'ঠিকানা', 'কোথায়', 'দোকান কোথায়'],
      answer: b.address ? `Our address: ${b.address}` : `Please visit ${b.website} or call us for our shop location.${contact}`
    },
    {
      id: 'services',
      priority: 6,
      any: ['what do you do', 'what services', 'services', 'sheba', 'ki ki kaj', 'সেবা', 'কি কি কাজ', 'কী কী সেবা'],
      answer: `${b.name} offers: ${b.services}`
    },
    {
      id: 'job_apply',
      priority: 6,
      any: ['job apply', 'apply job', 'teletalk', 'army job', 'navy job', 'air force', 'circular', 'চাকরির আবেদন', 'চাকরি আবেদন', 'আবেদন করতে', 'টেলিটক'],
      answer: `Yes, we apply for govt jobs (Teletalk, Army, Navy, Air Force). Please bring your documents: photo, signature, NID, certificates.${contact}`
    },
    {
      id: 'contact',
      priority: 5,
      any: ['contact', 'phone number', 'call you', 'number dao', 'যোগাযোগ', 'ফোন নম্বর', 'নাম্বার দিন'],
      answer: b.phone ? `You can call us at ${b.phone}. Website: ${b.website}` : `Visit ${b.website} to contact us.`
    },
    {
      id: 'greeting',
      priority: 1,
      exact: ['hi', 'hello', 'hey', 'assalamu alaikum', 'salam', 'হ্যালো', 'হাই', 'আসসালামু আলাইকুম', 'সালাম'],
      answer: `Hello! Welcome to ${b.name}. Ask about delivery charges, photo prices, opening hours or our services.`
    },
    {
      id: 'thanks',
      priority: 1,
      exact: ['thanks', 'thank you', 'thx', 'ok thanks', 'ধন্যবাদ', 'থ্যাংকস'],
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
function buildSystemPrompt(env, faq) {
  const b = businessInfo(env);
  const knowledge = faq.map((f) => `- ${f.id}: ${f.answer}`).join('\n');
  return [
    `You are the SMS assistant for "${b.name}", a small shop in Bangladesh.`,
    'Reply to the customer in the SAME language they wrote in (Bangla, English or Banglish).',
    'Keep replies under 300 characters, plain text only (no markdown, no emojis).',
    'Use ONLY the business facts below. Never invent prices, times, addresses or policies.',
    `If you do not know the answer, say so briefly and tell them to call${b.phone ? ' ' + b.phone : ' the shop'} or visit ${b.website}.`,
    'Politely refuse requests unrelated to the business.',
    '',
    'Business facts:',
    `- Hours: ${b.hours}`,
    `- Services: ${b.services}`,
    knowledge
  ].join('\n');
}

export async function askOpenAI(message, env, faq) {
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
          { role: 'system', content: buildSystemPrompt(env, faq) },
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
// 6. WEBHOOK HANDLER  (POST /api/sms/webhook)
// ---------------------------------------------------------------------------
export async function handleSmsWebhook(request, env) {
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
  const faq = buildFaq(env);
  const b = businessInfo(env);

  // Step 1: predefined answers
  const hit = matchFaq(incoming, faq);
  if (hit) {
    console.log(`SMS from ${params.From}: FAQ match "${hit.entry.id}"`);
    return twiml(hit.entry.answer);
  }

  // Step 2: OpenAI fallback
  const aiReply = await askOpenAI(incoming, env, faq);
  if (aiReply) {
    console.log(`SMS from ${params.From}: OpenAI reply`);
    return twiml(aiReply);
  }

  // Step 3: last resort if OpenAI is unavailable
  console.log(`SMS from ${params.From}: static fallback`);
  return twiml(
    `Thanks for contacting ${b.name}. We could not answer automatically - please call${b.phone ? ' ' + b.phone : ' us'} or visit ${b.website}.`
  );
}

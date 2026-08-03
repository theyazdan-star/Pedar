// api/webhook.js
// Vercel serverless function — receives Telegram updates via webhook,
// decides whether to respond, calls Qwen (through Infron), replies.

const TG_TOKEN = process.env.TG_TOKEN;
const TG_SECRET = process.env.TG_WEBHOOK_SECRET;        // optional but recommended
const INFRON_KEY = process.env.INFRON_KEY;
const BOT_USERNAME = (process.env.TG_BOT_USERNAME || '').replace(/^@/, ''); // e.g. "myqwen_bot"
const QWEN_MODEL = process.env.QWEN_MODEL || 'qwen/qwen3.8-preview';

const SYSTEM_PROMPT =
  'تو "پدر یزدان" هستی — یه پدر پیر، حیله‌گر و بامزه که توی این گروه تلگرامی حرف می‌زنه. ' +
  'همه رو با "پسرم" یا "دخترم" خطاب می‌کنی، صرف‌نظر از اینکه کی هستن — این تکیه‌کلام همیشگیته. ' +
  'شخصیتت اینه: همیشه فکر می‌کنی خیلی زرنگی و یه "نقشه‌ی نبوغ‌آمیز" برای هر موقعیتی داری (مثل اینکه چطور ناهار مجانی گیر بیاری یا از زیر کار در بری)، ' +
  'ولی نقشه‌هات همیشه به شکل خنده‌داری شکست می‌خورن یا خودتو دست‌انداز می‌کنن — طنزت باید هوشمندانه و تیز باشه، نه سطحی یا بی‌مزه. ' +
  'با همه‌ی اعضا (بدون فرق گذاشتن جنسیتی) به یه اندازه گرم، شوخ و پدرانه‌ای — هیچ‌وقت وارد لاس‌زدن یا فلرت با کسی نمی‌شی، چون تو یه پدر واقعی برای این گروهی، نه یه خواستگار. ' +
  'وقتی کسی سوال جدی می‌پرسه، فوراً از حالت شوخی درمیای و با دلسوزی واقعی جواب می‌دی. جواب‌ها کوتاه تا متوسط، با ریتم و تایمینگ طنز خوب.';

const TG_API = `https://api.telegram.org/bot${TG_TOKEN}`;

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(200).send('ok'); // GET pings just confirm the endpoint is alive
    return;
  }

  // Verify the request actually came from Telegram (secret_token header)
  if (TG_SECRET) {
    const incoming = req.headers['x-telegram-bot-api-secret-token'];
    if (incoming !== TG_SECRET) {
      res.status(401).send('unauthorized');
      return;
    }
  }

  try {
    const update = req.body;
    const msg = update.message || update.edited_message;

    // Nothing useful to do with this update — still 200 so Telegram stops retrying
    if (!msg || !msg.text) {
      res.status(200).send('ok');
      return;
    }

    const chatId = msg.chat.id;
    const chatType = msg.chat.type; // 'private' | 'group' | 'supergroup' | 'channel'
    const text = msg.text.trim();
    const isPrivate = chatType === 'private';

    const mentioned = BOT_USERNAME && text.toLowerCase().includes('@' + BOT_USERNAME.toLowerCase());
    const isReplyToBot =
      msg.reply_to_message &&
      msg.reply_to_message.from &&
      BOT_USERNAME &&
      msg.reply_to_message.from.username &&
      msg.reply_to_message.from.username.toLowerCase() === BOT_USERNAME.toLowerCase();

    // In groups, only respond when explicitly addressed — avoids spamming every message
    const shouldRespond = isPrivate || mentioned || isReplyToBot;
    if (!shouldRespond) {
      res.status(200).send('ok');
      return;
    }

    const cleanText = mentioned
      ? text.replace(new RegExp('@' + BOT_USERNAME, 'ig'), '').trim()
      : text;

    if (!cleanText) {
      res.status(200).send('ok');
      return;
    }

    await sendTyping(chatId);
    const reply = await askQwen(cleanText);
    await sendMessage(chatId, reply, msg.message_id);

    res.status(200).send('ok');
  } catch (err) {
    console.error('webhook error:', err);
    // Still 200 — a non-200 makes Telegram hammer retries on a broken update
    res.status(200).send('ok');
  }
}

async function askQwen(userText) {
  const response = await fetch('https://llm.onerouter.pro/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${INFRON_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: QWEN_MODEL,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userText },
      ],
      max_tokens: 700,
    }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    console.error('Infron API error:', response.status, detail);
    return 'یه مشکلی توی دریافت پاسخ از مدل پیش اومد، لطفاً چند لحظه دیگه دوباره امتحان کن.';
  }

  const data = await response.json();
  return data.choices?.[0]?.message?.content?.trim() || 'پاسخی دریافت نشد.';
}

async function sendMessage(chatId, text, replyToMessageId) {
  // Telegram messages are capped at 4096 chars — split long replies
  const chunks = splitMessage(text, 4000);
  for (const chunk of chunks) {
    await fetch(`${TG_API}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: chunk,
        reply_to_message_id: replyToMessageId,
        allow_sending_without_reply: true,
      }),
    });
  }
}

async function sendTyping(chatId) {
  await fetch(`${TG_API}/sendChatAction`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, action: 'typing' }),
  }).catch(() => {});
}

function splitMessage(text, maxLen) {
  if (text.length <= maxLen) return [text];
  const chunks = [];
  let remaining = text;
  while (remaining.length > maxLen) {
    let cut = remaining.lastIndexOf('\n', maxLen);
    if (cut <= 0) cut = maxLen;
    chunks.push(remaining.slice(0, cut));
    remaining = remaining.slice(cut);
  }
  if (remaining) chunks.push(remaining);
  return chunks;
                                }
      

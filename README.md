# ربات تلگرامی Qwen (روی Vercel)

بات یه فانکشن سرورلسه که فقط وقتی توی گروه بهش mention بشه یا روی پیامش reply بشه جواب می‌ده (توی چت خصوصی همیشه جواب می‌ده). این کار جلوی اسپم‌شدن گروه رو می‌گیره.

## مرحله ۱: ساخت بات تلگرام
۱. با [@BotFather](https://t.me/BotFather) گفتگو کن و `/newbot` بزن
۲. یه اسم و یوزرنیم بده (یوزرنیم باید به `_bot` ختم بشه، مثلاً `myqwen_bot`)
۳. توکنی که می‌ده رو جایی کپی کن (چیزی شبیه `123456:ABC-DEF...`)

## مرحله ۲: دیپلوی روی Vercel
۱. این پوشه رو به یه ریپازیتوری گیت‌هاب push کن
۲. توی Vercel، پروژه رو از همون ریپو import کن
۳. توی تنظیمات پروژه (Settings → Environment Variables) این متغیرها رو اضافه کن:

| نام | مقدار |
|---|---|
| `TG_TOKEN` | توکنی که از BotFather گرفتی |
| `INFRON_KEY` | کلید API که از Infron گرفتی |
| `TG_BOT_USERNAME` | یوزرنیم بات بدون @ (مثلاً `myqwen_bot`) |
| `QWEN_MODEL` | اختیاری، پیش‌فرض `qwen/qwen3.8-preview` |
| `TG_WEBHOOK_SECRET` | یه رشته‌ی رندوم دلخواه، برای امنیت (مثلاً از یه رمزساز آنلاین بگیر) |

۴. دیپلوی کن. آدرس نهایی چیزی شبیه این می‌شه:
`https://your-project.vercel.app`

## مرحله ۳: وصل‌کردن وبهوک تلگرام به آدرس Vercel
این دستور رو یه بار (از ترمینال گوشی هم با Termux یا از یه سایت مثل reqbin.com) اجرا کن:

```
https://api.telegram.org/bot<TG_TOKEN>/setWebhook?url=https://your-project.vercel.app/api/webhook&secret_token=<TG_WEBHOOK_SECRET>
```

جای `<TG_TOKEN>`، `<TG_WEBHOOK_SECRET>` و آدرس Vercel رو با مقادیر واقعی خودت جایگزین کن. اگه پاسخ `{"ok":true,"result":true}` گرفتی یعنی وصل شد.

## مرحله ۴: اضافه‌کردن به گروه
۱. بات رو به گروه تلگرامی اضافه کن
۲. توصیه می‌شه توی BotFather از مسیر `/mybots → انتخاب بات → Bot Settings → Group Privacy` حالت **Disable** رو انتخاب کنی — این‌طوری بات همه‌ی پیام‌های گروه رو می‌بینه (نه فقط mentionها)، ولی طبق منطق کد فقط به mention و reply جواب می‌ده
۳. توی گروه بنویس: `سلام @myqwen_bot`

## تست کردن
برای مطمئن‌شدن که وبهوک درست تنظیم شده:
```
https://api.telegram.org/bot<TG_TOKEN>/getWebhookInfo
```

## نکات
- کدها هیچ حافظه‌ای بین پیام‌ها نگه نمی‌دارن (هر پیام مستقل پردازش می‌شه). اگه بخوای بات context گفتگوهای قبلی رو هم به یاد داشته باشه، باید یه دیتابیس ساده (مثل Vercel KV) اضافه کنیم.
- اگه پاسخ‌ها کند بودن، `max_tokens` رو توی `api/webhook.js` کم‌تر کن.
- توکن‌ها رو هیچ‌وقت مستقیم توی کد ننویس — همیشه از Environment Variables استفاده کن.

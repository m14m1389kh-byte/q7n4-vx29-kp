# Site theme customization

The public site theme is stored in the private `SECURITY_KV` namespace and served through the Worker API.

## Administrator permissions

- `site:theme`: open the theme editor and publish color changes.
- `assistant:knowledge`: view the knowledge status and upload a replacement Markdown knowledge file.

These permissions are independent of portfolio permissions. The Worker checks them server-side. The primary administrator retains all permissions and can grant or revoke them for other administrators.

## Color tokens

The theme editor stores separate palettes for light and dark modes. Each light/dark palette contains the core colors plus independently configurable visual layers and component behavior:

| Field | Purpose |
| --- | --- |
| `primary` | Main accent and primary buttons |
| `primaryHover` | Hover state for primary actions |
| `primarySoft` | Soft accent surfaces |
| `bg` | Page background |
| `surface` | Cards and elevated surfaces |
| `subtle` | Low-emphasis surfaces |
| `border` | Dividers and outlines |
| `text` | Main text |
| `muted` | Secondary text |
| `gradientStart`, `gradientMid`, `gradientEnd` | Three stops of the primary button gradient |
| `glow` and `glowOpacity` | Shadow and glow color/intensity |
| `bgGlow1`, `bgGlow2` and their opacity fields | Independent radial background layers |
| `glassStart`, `glassEnd` and opacity fields | Glass surface gradient layers |
| `edge`, `edgeOpacity` | Translucent glass/card outlines |
| `buttonText` | Primary button label color |
| `ctaSheen`, `ctaSheenOpacity` | Highlight layer on the call-to-action band |
| `ctaButtonBg`, `ctaButtonText` | Call-to-action button colors |
| `buttonRadius`, `cardRadius` | Button and card corner radii in pixels |
| `headerBlur` | Header backdrop blur in pixels |
| `buttonLift`, `cardLift` | Hover elevation in pixels |
| `buttonHoverBrightness` | Button hover brightness percentage |

Color fields must be six-digit hexadecimal colors. Opacity fields are integers from 0–100; radius, blur, and lift values are bounded pixel integers; hover brightness is 100–150. Older nine-color palettes remain compatible and receive defaults for newly introduced fields. Invalid palettes are rejected by the Worker.

## تم‌های سریع

در ابتدای ویرایشگر تم پنل مدیریت، گالری ۵۰ تم آماده قرار دارد. هر گزینه یک رنگ شاخص یکتا دارد و با انتخاب آن، Worker-facing theme payload کامل برای هر دو حالت روشن و تاریک ساخته می‌شود؛ شامل رنگ‌های پایه، سطوح و حاشیه‌ها، گرادیان دکمه، هاله‌های پس‌زمینه، سطوح شیشه‌ای، CTA و تنظیمات هندسی.

- هر تم سریع همهٔ فیلدهای فعلی `THEME_FIELDS` و `THEME_RANGE_FIELDS` را مقداردهی می‌کند.
- انتخاب یک گزینه بلافاصله از همان API امن ذخیره تم استفاده می‌کند و نتیجه را دوباره از Worker می‌خواند و تأیید می‌کند.
- جست‌وجوی نام یا کد HEX برای پیدا کردن سریع گزینه‌ها در دسترس است.
- تم سریع فقط مقادیر تم را تغییر می‌دهد؛ ساختار سایت، محتوای آثار، حساب‌ها و تنظیمات ورود را دست‌کاری نمی‌کند.
- انتخاب رنگ، تنظیمات دستی قبلی را جایگزین می‌کند؛ برای بازگشت می‌توان از بازگردانی مقادیر پیش‌فرض یا ویرایشگر جزئی استفاده کرد.

## هماهنگی همهٔ کنترل‌ها با تم

تمام کنترل‌های اصلی سایت از گرادیان تم جاری (`--grad`) استفاده می‌کنند؛ از جمله دکمهٔ شناور دستیار، دکمه‌های اصلی و CTA، دسته‌بندی‌های فعال نمونه‌کارها، دکمه‌های شبکه‌های اجتماعی، پیوندهای ناوبری فعال و کنترل بازگشت به بالا. لایهٔ شیشه‌ای دکمه‌ها فقط جلوهٔ سطحی است و رنگ پایهٔ آن از گرادیان تم می‌آید. هالهٔ گالری ورودی، حلقهٔ فوکوس جست‌وجو و درخشش تزئینی پس‌زمینه نیز به رنگ اصلی تم متصل‌اند. نشانگر آنلاین و وضعیت‌های موفقیت/خطا عمداً رنگ معنایی خود را حفظ می‌کنند.

## API

- `GET /api/site/theme`: public, read-only endpoint used by the site to load the current palette.
- `PUT /api/site/theme`: requires an authenticated administrator with `site:theme`; validates and stores both palettes in KV.

The public site applies all palette fields through CSS custom properties, including independent radial background layers, glass gradients, button gradients, glow/edge strength, CTA colors, radii, blur, and hover behavior. The existing light/dark mode switch remains a visitor preference and selects the corresponding saved palette.

## Publishing

In the management panel, open **شخصی‌سازی تم**, adjust the light and dark colors, review the live preview, and select **ذخیره و انتشار تم**. **بازگردانی مقادیر پیش‌فرض** only resets the editor preview; it does not publish until the save action is used.


## رگه‌های متحرک و شبکهٔ نقطه‌ای

هر دو حالت روشن و تاریک اکنون کنترل‌های مستقل برای پس‌زمینهٔ متحرک دارند:

| فیلد | کاربرد |
| --- | --- |
| `ribbonStart`, `ribbonMid`, `ribbonAccent`, `ribbonEnd` | چهار رنگ گرادیان رگه‌های هولوگرامی متحرک |
| `ribbonOpacity` | شدت و شفافیت رگه‌های متحرک |
| `networkColor` | رنگ نقاط و خطوط متصل‌کنندهٔ شبکه |
| `networkOpacity` | شدت نمایش نقاط و خطوط شبکه |

این شش کنترل در ویرایشگر جزئی تم و در هر ۵۰ تم سریع مقداردهی می‌شوند. انتخاب تم سریع برای هر دو حالت روشن و تاریک، رنگ‌های هماهنگ رگه‌ها و شبکه را از رنگ شاخص تولید می‌کند. پیش‌نمایش زنده نیز حرکت و بافت نقطه‌ای را نمایش می‌دهد. تغییر تم در صفحهٔ عمومی بدون بارگذاری مجدد، به لایهٔ Canvas پس‌زمینه ارسال می‌شود.

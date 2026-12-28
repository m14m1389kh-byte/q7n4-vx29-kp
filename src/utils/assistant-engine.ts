// موتور پاسخ‌گویی دستیار: بدون سرور؛ فقط سؤال‌های data/assistant.json را تطبیق می‌دهد.
// ترتیب: ۱) خود سؤال یا عبارت جایگزین ۲) شباهت واژه‌ها (با تحمل غلط تایپی) ۳) پیشنهاد یا «نمی‌دانم»
export type Entry = { id: string; phrases: string[] };
export type Match =
  | { type: 'answer'; id: string }
  | { type: 'suggest'; ids: string[] }
  | { type: 'none' };

const ANSWER = 0.65; // پاسخ مستقیم فقط با پوشش کافی و برتری روشن نسبت به گزینه‌ی بعدی
const SUGGEST = 0.45; // کمتر از این حتی پیشنهاد هم داده نمی‌شود

export const normalize = (text: string) =>
  text
    .toLowerCase()
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[أإآ]/g, 'ا')
    .replace(/[ؤ]/g, 'و')
    .replace(/[ۀة]/g, 'ه')
    .replace(/[\u064b-\u065f\u0670\u0640]/g, '') // اعراب و کشیده
    .replace(/\u200c/g, '') // نیم‌فاصله: «می‌سازید» = «میسازید»
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/اب\s+میخوره/gu, 'ابمیخوره') // «آب» پس از یکسان‌سازی الف به «اب» تبدیل شده است
    .replace(/چند\s+روزه/gu, 'چندروزه')
    .replace(/باها(?:تون|تان|شون|شان)/gu, 'شما') // ضمایر پیوسته محاوره‌ای
    .replace(/حرف\s+بزنم/gu, 'تماس') // «حرف بزنم» به‌معنای برقراری ارتباط
    .replace(/کی\s+(?:کارو|کار\s+را)\s+تحویل\s+(?:میدین|می\s+دین|میدهید)/gu, 'زمان تحویل') // پرسش محاوره‌ای درباره زمان تحویل
    .replace(/می\s+([\p{L}]+)/gu, 'می$1') // «می خوام» و «می سازید»
    .replace(/نمی\s+([\p{L}]+)/gu, 'نمی$1')
    .replace(/میخوام|میخام/gu, 'میخواهم')
    .replace(/میخای|میخوای/gu, 'میخواهی')
    .replace(/میخواد|میخاد/gu, 'میخواهد')
    .replace(/میشه|می شه/gu, 'میشود')
    .replace(/نمیشه|نمی شه/gu, 'نمیشود')
    .replace(/رو\b/gu, 'را')
    .replace(/تونو\b/gu, 'تان را')
    .replace(/([\p{L}])\1{2,}/gu, '$1$1') // کشیدن حروف در گفتار
    .trim();

// واژه‌های پرتکرار که موضوع سؤال را مشخص نمی‌کنند
const STOP = new Set(
  normalize(
    'و یا در به از که را رو با برای تا هم یک این ان آن است هست هستید هستیم دارید دارم داره ایا آیا چه چی چیه چیست چطور چگونه کدام کجا میشه می شود شود کنم کنید کنیم میکنم میکنید میکنیم بدهم بدم دهید میدهید میدید خواهم میخواهم میخوام شما تان تون من ما لطفا ' +
      'the a an is are am do does did you your i me my we of to in on for and or can could would please what how where which with about it much',
  ).split(' '),
);
STOP.add('چجوری').add('میتونین').add('میتونید').add('برامون').add('واسه').add('واسم').add('چقدر').add('چقدره').add('چنده').add('کی').add('کار').add('انجام').add('امروز').add('کجاست').add('چیه');
// پسوندهای رایج گفتاری: «آدرستون»، «کارهاتون»، «قیمتش»
const SUFFIX = /(هایتان|هایتون|هاتون|هاتان|های|ها|تون|تان|مون|مان|شون|شان|ش)$/;
const stem = (w: string) => (w.replace(SUFFIX, '').length >= 3 ? w.replace(SUFFIX, '') : w);

// واژه‌نامه‌ی مفهومی دو‌زبانه: پرسش‌های هم‌معنا را حتی با واژه‌های متفاوت به یک مفهوم وصل می‌کند.
// گروه‌ها عمداً محدود و موضوع‌محورند تا شباهت تصادفی باعث پاسخ اشتباه نشود.
const CONCEPT_GROUPS = [
  ['قیمت', 'هزینه', 'مبلغ', 'تعرفه', 'بها', 'نرخ', 'پرداخت', 'پرداختی', 'price', 'cost', 'pricing', 'fee', 'rate', 'pay', 'payment', 'paid', 'خرج', 'خرجش', 'درمیاد', 'آبمیخوره', 'پول', 'بودجه', 'expense', 'budget'],
  ['ویدیو', 'ویدئو', 'فیلم', 'کلیپ', 'تیزر', 'ریلز', 'video', 'clip', 'teaser', 'reel'],
  ['پوستر', 'poster'],
  ['ساخت', 'ساختن', 'تولید', 'ایجاد', 'تهیه', 'درست', 'درستکردن', 'بساز', 'بسازم', 'بسازید', 'بسازین', 'میسازم', 'میسازید', 'میسازین', 'میکنید', 'میکنی', 'میکنین', 'کنین', 'کنید', 'انجاممیدید', 'create', 'make', 'produce'],
  ['زمان', 'مدت', 'وقت', 'زمانبندی', 'time', 'duration', 'turnaround', 'طول', 'میکشه', 'چقدرطولمیکشه', 'چندروزه', 'howlong'],
  ['تحویل', 'آماده', 'آمادهشدن', 'delivery', 'ready', 'تحویلش'],
  ['تماس', 'ارتباط', 'contact', 'reach'],
  ['نمونه', 'مثال', 'نمونهکار', 'portfolio', 'example', 'sample'],
  ['دیدن', 'مشاهده', 'ببینم', 'ببینید', 'view', 'see'],
  ['سایز', 'ابعاد', 'اندازه', 'فرمت', 'قالب', 'size', 'dimension', 'format'],
  ['شبکه', 'network'],
  ['اجتماعی', 'مجازی', 'social'],
  ['شروع', 'آغاز', 'تأسیس', 'تاسیس', 'start', 'begin', 'founded'],
  ['سفارش', 'order'],
  ['درخواست', 'request'],
  ['گروه', 'مجموعه', 'تیم', 'group', 'team'],
  ['علاقهمندی', 'پسند', 'favorite', 'bookmark'],
  ['ذخیره', 'save', 'store'],
  ['آدرس', 'نشانی', 'address', 'location'],
  ['شماره', 'تلفن', 'phone', 'telephone'],
  ['طراحی', 'طرح', 'گرافیک', 'دیزاین', 'طراح', 'طراحی کردن', 'design', 'designer', 'graphic'],
  ['برند', 'هویت بصری', 'نشان تجاری', 'لوگو', 'برندسازی', 'brand', 'branding', 'identity', 'logo'],
  ['مشتری', 'کارفرما', 'سفارش دهنده', 'مخاطب', 'client', 'customer', 'buyer'],
  ['فایل', 'مدرک', 'سند', 'پی دی اف', 'عکس', 'تصویر', 'document', 'file', 'pdf', 'image', 'photo'],
  ['ارسال', 'فرستادن', 'آپلود', 'بارگذاری', 'بفرستم', 'بفرستید', 'send', 'upload', 'submit'],
  ['اصلاح', 'تغییر', 'ویرایش', 'بازبینی', 'ادیت', 'دوباره کاری', 'revision', 'edit', 'change', 'modify'],
  ['کیفیت', 'وضوح', 'رزولوشن', 'شفافیت', 'quality', 'resolution'],
  ['محتوا', 'متن', 'نوشته', 'کپشن', 'سناریو', 'content', 'copy', 'caption', 'script'],
  ['رایگان', 'مجانی', 'بدون هزینه', 'free', 'complimentary'],
  ['پشتیبانی', 'تیکت', 'پیگیری', 'شکایت', 'مشکل', 'راهنمایی', 'support', 'ticket', 'help', 'issue'],
  ['ورود', 'لاگین', 'وارد شدن', 'ثبت نام', 'عضویت', 'حساب کاربری', 'login', 'sign in', 'register', 'account'],
  ['حذف', 'پاک کردن', 'برداشتن', 'delete', 'remove'],
  ['اضافه', 'افزودن', 'ثبت کردن', 'add', 'new'],
  ['مقایسه', 'فرق', 'تفاوت', 'فرقش', 'difference', 'compare'],
  ['مناسب', 'به درد', 'کاربرد', 'استفاده', 'suitable', 'use', 'usage'],
  ['عمودی', 'پرتره', 'ایستاده', 'vertical', 'portrait'],
  ['افقی', 'لندسکیپ', 'خوابیده', 'horizontal', 'landscape'],
  ['اینستاگرام', 'اینستا', 'پیج', 'پست', 'استوری', 'instagram', 'post', 'story'],
  ['تلگرام', 'کانال', 'گروه تلگرامی', 'telegram', 'channel'],
  ['هوش مصنوعی', 'ای آی', 'ai', 'artificial intelligence'],
];
const CONCEPT = new Map<string, string>();
for (const group of CONCEPT_GROUPS) {
  const canonical = normalize(group[0]).replaceAll(' ', '');
  for (const value of group) CONCEPT.set(normalize(value).replaceAll(' ', ''), canonical);
}
const concept = (word: string) => CONCEPT.get(word) ?? word;
const words = (text: string) =>
  normalize(text).split(' ').filter((w) => w && !STOP.has(w)).map(stem).filter((w) => !STOP.has(w));

// فاصله‌ی ویرایشی؛ برای تحمل یک غلط تایپی در واژه‌های بلند (دو غلط در خیلی بلندها)
function distance(a: string, b: string) {
  if (a.length === b.length) {
    const differences: number[] = [];
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) differences.push(i);
    if (differences.length === 2 && differences[1] === differences[0] + 1 &&
        a[differences[0]] === b[differences[1]] && a[differences[1]] === b[differences[0]]) return 1;
  }
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
function characterSimilarity(a: string, b: string) {
  // Dice روی دوتایی‌های نویسه‌ای؛ برای خطای تایپی و شکل‌های نزدیک نوشتاری
  const grams = (value: string) => {
    const out = new Map<string, number>();
    const padded = ` ${value} `;
    for (let i = 0; i < padded.length - 1; i++) {
      const gram = padded.slice(i, i + 2);
      out.set(gram, (out.get(gram) ?? 0) + 1);
    }
    return out;
  };
  const x = grams(a), y = grams(b);
  let overlap = 0, total = 0;
  for (const [gram, count] of x) overlap += Math.min(count, y.get(gram) ?? 0);
  for (const count of x.values()) total += count;
  for (const count of y.values()) total += count;
  return total ? (2 * overlap) / total : 0;
}

function alike(a: string, b: string) {
  if (a === b) return 1;
  // مترادف‌های شناخته‌شده امتیاز بالا می‌گیرند، اما معادل کامل محسوب نمی‌شوند.
  if (concept(a) === concept(b)) return 0.9;
  const short = Math.min(a.length, b.length);
  if (short < 3) return 0;
  // پسوندهای صرفی و جمع، بدون پذیرش تطبیق‌های خیلی کوتاه
  if ((a.startsWith(b) && a.length - b.length <= 4) ||
      (b.startsWith(a) && b.length - a.length <= 4)) return 0.92;
  const d = distance(a, b);
  if (d <= (short >= 9 ? 2 : short >= 5 ? 1 : 0)) return 0.84;
  // برای واژه‌های بلند، یک جابه‌جایی/حذف/افزودن و خطای مجاور را بهتر پوشش می‌دهد
  const dice = characterSimilarity(a, b);
  if (short >= 5 && dice >= 0.72) return 0.76;
  return 0;
}

export function createMatcher(entries: Entry[]) {
  const list = entries.flatMap((e) => e.phrases.map((p) => ({ id: e.id, text: normalize(p), words: words(p) })));
  // واژه‌ای که در موضوع‌های زیادی هست (مثل «ویدیو») وزن کمتری دارد
  const topics = new Map<string, Set<string>>();
  list.forEach((p) => p.words.forEach((w) => (topics.get(w) ?? topics.set(w, new Set()).get(w)!).add(p.id)));
  const weight = (w: string) => 1 / Math.sqrt(topics.get(w)?.size || 1);

  // سهم واژه‌های from که جفتی در to دارند
  const cover = (from: string[], to: string[]) => {
    let hit = 0, total = 0;
    for (const w of from) {
      let best = 0, key = w;
      for (const o of to) {
        const s = alike(w, o);
        if (s > best) (best = s), (key = o);
      }
      const value = weight(key);
      total += value;
      hit += value * best;
    }
    return total ? hit / total : 0;
  };

  return (question: string): Match => {
    const text = normalize(question);
    if (!text) return { type: 'none' };
    const exact = list.find((p) => p.text === text || p.text.replaceAll(' ', '') === text.replaceAll(' ', ''));
    if (exact) return { type: 'answer', id: exact.id };

    const asked = words(question);
    const scores = new Map<string, number>();
    for (const p of list) {
      const forward = cover(asked, p.words), back = cover(p.words, asked);
      // هر دو طرف مهم است: سؤال بلند و نامربوط با یک واژه‌ی مشترک امتیاز نمی‌گیرد
      const score = forward + back ? (2 * forward * back) / (forward + back) : 0;
      // اگر بیشتر سؤال درباره‌ی چیز دیگری است، حتی پیشنهاد هم نمی‌شود
      if (forward < 0.45) continue;
      if (score > (scores.get(p.id) ?? 0)) scores.set(p.id, score);
    }
    const ranked = [...scores].sort((a, b) => b[1] - a[1]);
    const [first, second] = ranked;
    if (!first || first[1] < SUGGEST) return { type: 'none' };
    // دو موضوع نزدیک به هم: به‌جای حدس زدن، پرسیده می‌شود
    if (first[1] >= ANSWER && (!second || first[1] - second[1] > 0.06)) return { type: 'answer', id: first[0] };
    return { type: 'suggest', ids: ranked.filter(([, s]) => s >= SUGGEST).slice(0, 3).map(([id]) => id) };
  };
}

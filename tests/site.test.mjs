import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import test from 'node:test';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const css = await readFile(new URL('../styles.css', import.meta.url), 'utf8');
const script = await readFile(new URL('../script.js', import.meta.url), 'utf8');
const reviews = JSON.parse(await readFile(new URL('../reviews.json', import.meta.url), 'utf8'));
const scheduleEvents = [...html.matchAll(/<article class="date-row" data-schedule-event data-event-date="([^"]+)">([\s\S]*?)<\/article>/g)]
  .map(([, date, markup]) => ({ date, markup }));
const scheduleMarkup = scheduleEvents.map(({ markup }) => markup).join('\n');
const expectedDates = [
  '2026-08-22', '2026-08-28', '2026-08-29', '2026-09-06', '2026-09-18',
  '2026-10-01', '2026-10-02', '2026-10-03', '2026-10-10', '2026-10-17', '2026-10-22', '2026-10-23',
  '2026-10-28', '2026-10-30', '2026-10-31', '2026-11-05', '2026-11-06', '2026-11-07', '2026-11-08',
  '2026-11-12', '2026-11-14', '2026-11-15', '2026-11-21', '2026-11-30', '2026-12-03', '2026-12-04', '2026-12-04', '2026-12-05', '2026-12-05', '2026-12-12', '2026-12-15', '2026-12-30', '2026-12-31'
];
const videoTags = [...html.matchAll(/<video\b[^>]*>/g)].map(([tag]) => tag);
const visibleText = html
  .replace(/<script[\s\S]*?<\/script>/g, ' ')
  .replace(/<style[\s\S]*?<\/style>/g, ' ')
  .replace(/<[^>]+>/g, ' ');
const plainText = (markup) => markup.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const reviewTexts = [...html.matchAll(/<blockquote>([\s\S]*?)<\/blockquote>/g)].map(([, quote]) => plainText(quote));
const priceCards = [...html.matchAll(/<article class="price-card[^"]*"[^>]*data-price-card>([\s\S]*?)<\/article>/g)].map(([, card]) => plainText(card));
const heroImages = ['hero-booth-tall-640', 'hero-booth-tall-960', 'hero-booth-wide-800', 'hero-booth-wide-1180']
  .flatMap((name) => [`assets/media/${name}.jpg`, `assets/media/${name}.webp`]);

test('uses one apex canonical and truthful Morgantown positioning', () => {
  assert.match(html, /rel="canonical" href="https:\/\/djvato\.com\/"/);
  assert.match(html, /Morgantown, West Virginia/);
  assert.match(html, /based in Morgantown/i);
  assert.match(html, /not a North Carolina base/i);
});

test('shows his approved starting prices (Nov 17 price sheet) and no private floor', () => {
  assert.equal(priceCards.length, 3);
  const [custom, parties, weddings] = priceCards;   // Vince 12-08: "reorder it to start with clubs and bars instead of weddings"
  assert.match(parties, /^Parties & formals From \$300 Up to 3 hours/);   // Vince 12-08: "Let's do parties and formals 300" + "Parties get up to 3 hours for 300"
  assert.match(parties, /Birthdays, grad parties and house parties/);
  assert.match(parties, /College and Greek formals and date parties/);
  assert.match(parties, /School dances, clean versions only/);
  assert.match(weddings, /^Weddings From \$1,000 Reception From \$1,500 Full wedding: ceremony, cocktail hour and reception/);
  assert.match(custom, /^Clubs, bars & big events Custom quote/);
  assert.match(html, /<p class="hero-lede">Clubs, bars, parties, formals and weddings\./);
  assert.match(html, /<select id="event-type"[^>]*><option value="">Choose one<\/option><option>Bar \/ club night<\/option>/);
  assert.match(html, /Holiday dates, travel and larger productions are quoted with the event\./);
  const prices = [...new Set([...visibleText.matchAll(/\$\d[\d,]*/g)].map(([price]) => price))].sort();
  assert.deepEqual(prices, ['$1,000', '$1,500', '$300']);
  assert.doesNotMatch(html, /\$400/);
  assert.doesNotMatch(html, /\$600|\$900/);
});

test('orders the page: where I am playing, prices, in the booth, then the wedding reviews (Vince 12-08)', () => {
  // Vince 12-08 later: "Actually where im playing then prices for sections then its good to make live"
  // Vince 12-08: "Move where I'm playing ahead of in the booth then our weddings after in the booth"
  const at = (id) => html.indexOf(`<section id="${id}"`);
  for (const id of ['pricing', 'dates', 'booth', 'reviews', 'faq', 'booking']) assert.ok(at(id) > 0, `missing section ${id}`);
  assert.ok(at('dates') < at('pricing') && at('pricing') < at('booth') && at('booth') < at('reviews') && at('reviews') < at('faq'));
});

test('provides mobile, reduced-motion, and keyboard gallery behavior', () => {
  assert.match(css, /@media \(max-width: 560px\)/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(script, /ArrowLeft/);
  assert.match(script, /ArrowRight/);
  assert.match(html, /<dialog class="lightbox"/);
});

test('publishes exactly the verified public dates in chronological order', () => {
  assert.equal(scheduleEvents.length, expectedDates.length);
  assert.deepEqual(scheduleEvents.map(({ date }) => date), expectedDates);
  assert.equal((scheduleMarkup.match(/Ivy Nightclub/g) || []).length, 13);
  assert.equal((scheduleMarkup.match(/Joe Mama's/g) || []).length, 12);
  assert.equal((scheduleMarkup.match(/WVU Volleyball/g) || []).length, 2);
  assert.equal((scheduleMarkup.match(/WVU Women&rsquo;s Basketball/g) || []).length, 4);
  assert.equal((scheduleMarkup.match(/123 Pleasant Street|Yellow Banana/g) || []).length, 2);
  assert.doesNotMatch(scheduleMarkup, /Dick(?:'|&rsquo;)s Sporting Goods/i);
  assert.doesNotMatch(scheduleMarkup, /private/i);
  const timed = scheduleEvents.filter(({ markup }) => /\b(?:[01]?\d|2[0-3]):[0-5]\d\b|\b(?:a\.?m\.?|p\.?m\.?)\b/i.test(markup));
  assert.deepEqual(timed.map(({ date }) => date), ['2026-11-07', '2026-11-08', '2026-11-14', '2026-11-15', '2026-11-21', '2026-11-30', '2026-12-03', '2026-12-04', '2026-12-04', '2026-12-05', '2026-12-05', '2026-12-15', '2026-12-30']);   // only the times Vince gave (11-06) + Ivy 9 PM he gave and the WVU official 12:30 PM (11-11) and 7 PM (11-24) + his 12-01 week: WVU 12-03 7 PM (official), Joe's 8 PM + Ivy 11 PM 12-04, Joe's 8 PM + Ivy 1 AM 12-05 + WVU 12-15 and 12-30 7 PM (official; he said add them 12-08)
});

test('progressively enhances the schedule without hiding dates from source HTML', () => {
  assert.match(html, /href="#dates">Dates<\/a>/);
  assert.match(html, /aria-controls="dates-upcoming-list" aria-expanded="false" data-dates-toggle hidden/);
  assert.match(html, /View all dates/);
  assert.match(html, /Show fewer dates|data-dates-toggle-label/);
  assert.match(html, /New public dates will be posted here as they are confirmed\./);
  assert.equal((html.match(/data-recent-event/g) || []).length, 3);
  assert.match(script, /event\.dataset\.eventDate < todayKey/);
  assert.match(script, /event\.dataset\.eventDate === todayKey/);
  assert.match(script, /index >= 3/);
  assert.match(script, /dates_schedule_toggle/);
  assert.match(script, /setAttribute\('aria-expanded'/);
  for (const { markup } of scheduleEvents) assert.match(markup, /<span class="date-tonight" data-tonight hidden>Tonight<\/span>/);
});

test('opens on his booth photo (his 12-08 pick), with no video, audio or embeds on the page', () => {
  assert.equal(videoTags.length, 0, 'the 12-08 redesign opens on the photo, not a clip');
  assert.doesNotMatch(html, /data-hero-video|hero-vato-(?:tall|desktop)/);
  assert.match(html, /<section id="top" class="hero"[\s\S]*?hero-booth-tall-960\.jpg[\s\S]*?<\/section>/);
  assert.match(html, /media="\(min-width: 900px\) and \(orientation: landscape\)"[^>]*hero-booth-wide-1180\.webp/);
  assert.match(html, /fetchpriority="high"/);
  assert.match(html, /<section id="top" class="hero"[\s\S]*?href="#booking"[^>]*>Check availability<\/a>/, 'the landing keeps one clear booking button');
  assert.doesNotMatch(html, /<audio\b|<iframe\b|soundcloud|spotify|youtube\.com\/embed/i);
  assert.doesNotMatch(html, /reel-|class="reels|data-reel/);
  assert.doesNotMatch(script, /\.play\(|heroVideo/);
});

test('ships small, phone-ready hero crops in JPEG and WebP', async () => {
  for (const path of heroImages) {
    const { size } = await stat(new URL(`../${path}`, import.meta.url));
    assert.ok(size > 10 * 1024 && size <= 160 * 1024, `${path} is ${Math.round(size / 1024)} KB (expected 10-160 KB)`);
  }
});

test('keeps WVU colors out of the branding and never says AI', () => {
  assert.doesNotMatch(css, /#eaaa00|#002855|#ffc600|#1c2b39/i);
  assert.doesNotMatch(css, /#d7ff38|215\s*,\s*255\s*,\s*56/i);
  assert.doesNotMatch(visibleText, /\bAI\b|artificial intelligence/i);
  assert.doesNotMatch(html, /alt="[^"]*\bAI\b/);
  assert.doesNotMatch(html, /Flying WV|wvu-logo|wvu\.png/i);
});

test('uses curated responsive media without exposing source or blocked files', () => {
  assert.match(html, /assets\/media\/ivy-live-mixing-clean-1024\.jpg/);
  assert.match(html, /assets\/media\/mebane-room-1152\.jpg/);
  assert.match(html, /assets\/media\/mebane-booth-1152\.jpg/);
  assert.match(html, /assets\/media\/hero-booth-tall-960\.jpg/);
  assert.doesNotMatch(html, /media-input\//);
  for (const blockedId of ['1E7C5999', '83ACB0C2', 'E4EC9E30']) {
    assert.doesNotMatch(`${html}\n${script}`, new RegExp(blockedId, 'i'));
  }
});

test('routes booking through the existing inquiry form without publishing an unapproved email', () => {
  assert.match(html, /action="https:\/\/formspree\.io\/f\/xlgyeqkq"/);
  assert.match(html, /method="post"/);
  for (const field of ['name="_subject" value="New Booking Inquiry — VATO"', 'name="_next" value="https://djvato.com/?submitted=1#booking"', 'name="_gotcha"',
    'name="name"', 'name="email"', 'name="phone"', 'name="event_type"', 'name="event_date"', 'name="venue_city"', 'name="message"']) {
    assert.ok(html.includes(field), `booking form lost ${field}`);
  }
  for (const name of ['name', 'email', 'event_type', 'event_date', 'venue_city']) {
    assert.match(html, new RegExp(`name="${name}"[^>]*required`), `${name} must stay required`);
  }
  assert.doesNotMatch(html, /name="message"[^>]*required/, 'details stay optional so the form is quicker');
  assert.match(html, /An inquiry does not reserve the date\./);
  assert.doesNotMatch(html, /mailto:/i);
  assert.doesNotMatch(html, /bookings@djvato\.com/i);
});

test('retains production analytics, media, and public trust routes', () => {
  assert.match(html, /G-1SQVER0811/);
  assert.match(html, /https:\/\/g\.page\/r\/CR0kMmEMyEyyEBM\/review/);
  assert.match(html, /https:\/\/instagram\.com\/vince\.w_/);
  assert.match(html, /https:\/\/www\.tiktok\.com\/@vato\.official/);
  assert.match(html, /sms:\+13362794506/);
});

test('renders only available review records, word for word, with no unchecked rating or count', () => {
  assert.equal(reviews.length, 4);
  assert.equal(reviewTexts.length, 4, 'no review on the page that is not in reviews.json');
  for (const review of reviews) {
    assert.ok(review.name);
    assert.ok(review.excerpt);
    assert.ok(review.source);
    assert.ok(Number.isInteger(review.rating));
    assert.ok(reviewTexts.includes(review.excerpt), `review by ${review.name} is not shown word for word`);
    assert.ok(html.includes(`<b>${review.name}</b>`), `review by ${review.name} has no name line`);
  }
  assert.doesNotMatch(visibleText, /\d(?:\.\d)?\s*(?:out of 5|stars?)\s+(?:on|from)\s+Google|\b\d+\s+(?:Google\s+)?reviews\b/i);
});

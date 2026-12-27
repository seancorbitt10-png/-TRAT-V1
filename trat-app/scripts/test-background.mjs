// The background picker: what may be saved, how dark a photo gets, and who may see it. Run: node scripts/test-background.mjs
// The browser side (adding, removing, signing out) is in e2e/signed-in.spec.ts.
import { readFileSync } from 'node:fs';
import { BACKGROUNDS, BRIGHTEST, cellsOf, cleanBackground, cleanPhoto, DEFAULT_BACKGROUND, MAX_PHOTOS, meanColor, PHOTO_CHARS, photoIdOf, shadeFor, topStrip } from '../src/lib/background.ts';
let n = 0;
const fails = [];
const ok = (c, m) => { n++; if (!c) fails.push(m); };
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

ok(DEFAULT_BACKGROUND === 'lines' && BACKGROUNDS[0].id === 'lines', 'the mountain lines are the default and come first');
for (const b of BACKGROUNDS) ok(cleanBackground(b.id) === b.id, `${b.id} can be saved`);
ok(cleanBackground('photo:abcd1234ef') === 'photo:abcd1234ef' && photoIdOf('photo:abcd1234ef') === 'abcd1234ef' && photoIdOf('lines') === '', 'an own photo can be saved');
for (const v of [undefined, null, 5, {}, '', 'red', 'photo:', 'photo:../../x', 'photo:a b', 'photo:<script>', "photo:x');"]) ok(cleanBackground(v) === 'lines', `${JSON.stringify(v)} becomes the default`);

// However bright the photo, no more than BRIGHTEST shows through. test-contrast.mjs checks the words on top of that.
for (let v = 0; v <= 255; v += 5) ok(v * (1 - shadeFor([10, v, 3])) <= BRIGHTEST + 1e-9, `brightness ${v} is shaded enough`);
ok(shadeFor([255]) > shadeFor([120]) && shadeFor([]) === shadeFor([0]) && shadeFor([NaN]) === shadeFor([0]) && shadeFor([0]) > 0, 'a bright photo gets more shade than a dark one, and every photo gets some');
ok(String(cellsOf([1, 9, 3, 255, 200, 4, 5, 255])) === '9,200', 'the brightest channel of each pixel counts');

// The colour for the phone browser's own bar: the strip of the photo that really shows at the top, under its shade.
ok(String(topStrip(1000, 2000, 500, 1000)) === '0,0,1000,60', 'a photo of the same shape shows its whole upper edge');
ok(String(topStrip(3000, 1000, 500, 1000)) === '1250,0,500,30', 'a wide photo on a phone shows the middle of its upper edge');
ok(String(topStrip(1000, 3000, 1000, 1000)) === '0,1000,1000,30', 'a tall photo on a wide screen starts further down');
ok(meanColor([255, 255, 255, 255, 255, 255, 255, 255], 0.7) === '#4d4d4d' && meanColor([200, 0, 0, 255, 0, 100, 0, 255], 0) === '#643200' && meanColor([], 0.5) === '#000000', 'the average colour, shaded');
ok(BACKGROUNDS.every((b) => /^#[0-9a-f]{6}$/.test(b.top)), 'every built-in look has a colour for the bar');

const good = { id: 'abcd1234ef', image: 'data:image/jpeg;base64,/9j/4AAQ', shade: 0.5 };
ok(JSON.stringify(cleanPhoto({ ...good, extra: 1 })) === JSON.stringify(good), 'a saved photo comes back as it was');
ok(cleanPhoto({ ...good, shade: 0 }).shade === shadeFor([255]) && cleanPhoto({ ...good, shade: 'x' }).shade === shadeFor([255]), 'a shade that makes no sense becomes the darkest');
for (const bad of [null, {}, { ...good, id: '../x' }, { ...good, image: 'https://example.test/a.jpg' }, { ...good, image: 'data:image/svg+xml;base64,AAAA' }, { ...good, image: "data:image/jpeg;base64,AA');}" }, { ...good, image: 'data:image/jpeg;base64,' + 'A'.repeat(PHOTO_CHARS) }]) ok(cleanPhoto(bad) === null, 'refused: ' + JSON.stringify(bad)?.slice(0, 60));

// The database holds the same limits, and lets nobody but the owner near a photo.
const sql = read('../supabase/schema.sql');
const table = /create table if not exists public\.user_photos \(([\s\S]*?)\n\);/.exec(sql)?.[1] ?? '';
ok(/references auth\.users\s*\(id\)\s*on delete cascade/.test(table), 'photos go when the account goes');
ok(table.includes(String(PHOTO_CHARS)), 'the database holds the same longest photo');
ok(new RegExp(`from public\\.user_photos where user_id = new\\.user_id\\) >= ${MAX_PHOTOS} then`).test(sql), 'the database holds the same number of photos');
ok(/alter table public\.user_photos enable row level security/.test(sql) && /revoke all on public\.user_photos from anon, authenticated/.test(sql), 'photos are closed to everyone first');
const policies = [...sql.matchAll(/create policy "[^"]+" on public\.user_photos ([^;]+);/g)].map((m) => m[1]);
ok(policies.length === 3 && policies.every((x) => x.includes('auth.uid() = user_id')), 'every rule on photos asks for the owner');
ok(!/grant[^;]*on public\.user_photos to[^;]*anon/.test(sql), 'visitors never see photos');

// Signing out and deleting the account clear the photos from the device.
ok(/clearLocal/.test(read('../src/lib/backgroundctx.tsx')) && /clearLocal/.test(read('../src/components/DeleteAccount.tsx')), 'photos leave the device with the person');

if (fails.length) { console.error(fails.map((m) => '  x ' + m).join('\n')); process.exit(1); }
console.log(`backgrounds ok: ${n} checks`);

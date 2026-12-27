// Fills the empty Malayalam and Hindi boxes of each message. Run by .github/workflows/translate.yml after every save.
// The translations stay off the website until Mathew ticks "Translations checked" (see build.mjs).
//
// What it never does: change the English, or change a translation that a person has edited or checked.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { isDeepStrictEqual } from 'util';
import yaml from 'js-yaml';
import Anthropic from '@anthropic-ai/sdk';
import { findRefs, refLabel, loadBible, lookUp, VERSION } from './bible.mjs';

const ROOT = process.env.CONTENT_ROOT || path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const BIBLES = process.env.BIBLES_DIR || path.join(ROOT, '.bibles');
const STATE_FILE = path.join(ROOT, 'translate/state.json');
const SECTIONS = ['guided-by-god', 'rooted-in-promise', 'renewed-in-covenant', 'guest-voice'];
const TARGETS = [
  { lang: 'ml', box: 'malayalam', name: 'Malayalam' },
  { lang: 'hi', box: 'hindi', name: 'Hindi' },
];
const MODEL = 'claude-opus-5-6';
const MAX_TRIES = 3;      // per message and language, until its English changes
const MAX_PER_RUN = 24;   // translations in one run; the next run continues

const str = v => (v === null || v === undefined) ? '' : String(v).trim();
// Spacing is ignored, because the editor may rewrap text when it saves
const hash = o => crypto.createHash('sha256').update(JSON.stringify(Object.values(o).map(v => v.replace(/\s+/g, ' ')))).digest('hex').slice(0, 16);
const say = (level, text) => console.log(process.env.GITHUB_ACTIONS ? `::${level}::${text.replace(/\r?\n/g, ' ')}` : `${level}: ${text}`);

/* ---------- reading and writing messages ---------- */
function read(file) {
  const s = fs.readFileSync(file, 'utf8');
  const m = s.match(/^---\r?\n([\s\S]*?)\r?\n---([\s\S]*)$/);
  return m ? { data: yaml.load(m[1], { schema: yaml.CORE_SCHEMA }) || {}, rest: m[2] } : null;
}
function save(file, data, rest) {
  const front = yaml.dump(data, { schema: yaml.CORE_SCHEMA, lineWidth: -1 });
  if (!isDeepStrictEqual(yaml.load(front, { schema: yaml.CORE_SCHEMA }), data)) throw new Error('the file could not be written back safely');
  fs.writeFileSync(file, `---\n${front}---${rest}`);
}
const english = (d, guest) => {
  const o = { title: str(d.title), verse: str(d.verse), reference: str(d.reference), message: str(d.message), prayer: str(d.prayer) };
  if (guest) o.summary = str(d.summary);
  o.video_title = str(d.video && d.video.link) ? str(d.video.title) : '';
  return o;
};
const boxText = (d, t) => {
  const b = d[t.box] || {};
  return { title: str(b.title), verse: str(b.verse), reference: str(b.reference), message: str(b.message), prayer: str(b.prayer), summary: str(b.summary) };
};
const isEmpty = o => Object.values(o).every(v => !v);

/* ---------- asking for a translation ---------- */
const SYSTEM = `You translate short Christian devotional messages from English for the website "Reflect with Thayyil", written by Mathew K Thayyil, a Bible teacher in Thiruvananthapuram, Kerala, and his guests. Readers are Malayalam- and Hindi-speaking Christians, many of them older.

Translate as a native speaker who writes devotionals would: natural, warm, reverent and easy to read aloud. Carry the meaning and tone of each sentence, not its English word order. Use the everyday church vocabulary of Protestant and Mar Thoma believers in that language, and address readers respectfully.

Rules:
- Translate everything and add nothing. Do not explain, shorten, or correct the teaching. Silently read past small typing mistakes in the English.
- Keep the Markdown exactly: paragraphs, line breaks, **bold**, *italics*, lists, links and <br> tags.
- Keep the name "Reflect with Thayyil" in English letters. In Malayalam write Mathew K Thayyil as മാത്യു കെ. തയ്യിൽ, in Hindi as मैथ्यू के. तय्यिल. Write other people's names, places and organisations in the target script by sound.
- If a field is empty in English, return an empty string for it.

Bible verses:
- You are given the published translation of each passage the message refers to. When the English quotes one of those passages, use the published wording exactly, character for character, and never your own translation. If the English quotes only part of a verse, use only the matching part of the published wording, provided it says the same thing and makes sense on its own. Word order differs between languages, so when the matching words are spread out, join them with … (for example the first and last words of the verse) or use the whole verse. This applies to the "verse" field and to quotations inside the message.
- Verse numbers occasionally differ by one between Bibles, so the neighbouring verses are included. Choose the verse that says what the English says.
- When the English only alludes to a passage or paraphrases it, translate normally.
- If a verse is quoted but its published text is not given, translate it plainly.
- Write references in the message with the book names given to you, without an English version name such as KJV or NIV.`;

const schemaFor = fields => ({
  type: 'object',
  properties: Object.fromEntries(fields.map(f => [f, { type: 'string' }])),
  required: fields,
  additionalProperties: false,
});

async function translate(client, en, t, bible) {
  const mainRef = findRefs(en.reference)[0];
  const passages = findRefs(Object.values(en).join('\n')).map(r => ({ r, found: lookUp(bible, r) }));
  const passageText = passages.map(({ r, found }) => [
    `${r.book.en[0]} ${r.chapter}:${r.from}${r.to > r.from ? '-' + r.to : ''} is written "${refLabel(r, t.lang)}" in ${t.name}. Published text:`,
    ...(found.around.length ? found.around.map(v => `[${v.n}] ${v.text}`) : ['(not available)']),
  ].join('\n')).join('\n\n');
  const fields = Object.keys(en).filter(f => f !== 'reference');
  const input = Object.fromEntries(fields.map(f => [f, en[f]]));

  const res = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 20000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: SYSTEM,
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: schemaFor(fields) } },
    messages: [{ role: 'user', content: `Translate this message from English to ${t.name}.\n\n<passages>\n${passageText || '(none)'}\n</passages>\n\n<message>\n${JSON.stringify(input, null, 1)}\n</message>` }],
  }, { timeout: 9 * 60 * 1000 });
  if (res.stop_reason !== 'end_turn') throw new Error(`no usable translation came back (${res.stop_reason})`);
  const block = res.content.filter(b => b.type === 'text').pop();
  const out = JSON.parse(block ? block.text : 'null');

  // Check the reply before it goes anywhere near a file
  const script = t.lang === 'ml' ? /\p{Script=Malayalam}/u : /\p{Script=Devanagari}/u;
  for (const f of fields) {
    if (typeof out?.[f] !== 'string') throw new Error(`the "${f}" part is missing`);
    out[f] = en[f] ? out[f].trim() : '';
    if (en[f] && !out[f]) throw new Error(`the "${f}" part came back empty`);
    if (out[f] && !script.test(out[f])) throw new Error(`the "${f}" part is not in ${t.name}`);
  }

  // The verse must be the published wording. If it isn't, use the published verse itself.
  out.reference = en.reference;
  if (mainRef) {
    const { found } = passages.find(p => p.r.book === mainRef.book && p.r.chapter === mainRef.chapter && p.r.from === mainRef.from && p.r.to === mainRef.to);
    const same = s => s.replace(/[\s"“”'‘’.,;:!?।…–—-]+/g, '');
    const source = same(found.around.map(v => v.text).join(' '));
    const parts = out.verse.split('…').map(same).filter(Boolean);
    const published = parts.length > 0 && parts.every(p => source.includes(p));
    const plain = en.verse && !published && !found.complete;
    if (en.verse && !published && found.complete) out.verse = found.text;
    out.reference = refLabel(mainRef, t.lang) + (plain ? '' : ` · ${VERSION[t.lang]}`);
    if (plain) say('warning', `${en.title}: the published ${t.name} text of ${en.reference} was not found, so the verse is a plain translation. Please check it.`);
  }
  return { out, usage: res.usage };
}

/* ---------- deciding what needs doing ---------- */
// The state file remembers what this script wrote, so an edit by a person can be told apart from its own text.
const state = fs.existsSync(STATE_FILE) ? JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) : {};
const jobs = [];
const present = new Set();
for (const section of SECTIONS) {
  const dir = path.join(ROOT, 'content', section);
  for (const name of fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.md')).sort() : []) {
    const key = `${section}/${name}`, file = path.join(dir, name);
    present.add(key);
    let msg;
    try { msg = read(file); } catch (e) { say('warning', `${key} could not be read: ${e.message}`); continue; }
    if (!msg) continue;
    const en = english(msg.data, section === 'guest-voice');
    if (!en.title || !en.message) continue;
    const checked = msg.data.translations_checked === true;
    for (const t of TARGETS) {
      const now = boxText(msg.data, t), was = state[key]?.[t.lang] || {};
      const outOfDate = !checked && was.wrote === hash(now) && was.english !== hash(en);
      if (!isEmpty(now) && !outOfDate) continue;
      if (was.failed === hash(en) && was.tries >= MAX_TRIES) { say('warning', `${key}: ${t.name} failed ${MAX_TRIES} times and will be tried again when the English is changed.`); continue; }
      jobs.push({ key, file, t, en });
    }
  }
}
for (const key of Object.keys(state)) if (!present.has(key)) delete state[key];

/* ---------- doing it ---------- */
let failed = false;
if (!jobs.length) {
  console.log('No message is waiting for a translation.');
} else if (!process.env.ANTHROPIC_API_KEY) {
  say('warning', `${jobs.length} translations are waiting, but the ANTHROPIC_API_KEY secret has not been added yet.`);
} else {
  const client = new Anthropic();
  const bibles = Object.fromEntries(TARGETS.map(t => [t.lang, loadBible(path.join(BIBLES, `${t.lang}.txt`))]));
  for (const { key, file, t, en } of jobs.slice(0, MAX_PER_RUN)) {
    try {
      const { out, usage } = await translate(client, en, t, bibles[t.lang]);
      const { data, rest } = read(file);
      const { video_title, ...texts } = out;
      const old = data[t.box] && typeof data[t.box] === 'object' ? data[t.box] : {};
      data[t.box] = { ...old, ...texts };
      if (video_title && !str(data.video[`title_${t.lang}`])) data.video[`title_${t.lang}`] = video_title;
      data.translations_checked = false;
      save(file, data, rest);
      state[key] = { ...state[key], [t.lang]: { english: hash(en), wrote: hash(boxText(data, t)) } };
      console.log(`${key}: ${t.name} added (${usage.input_tokens} tokens in, ${usage.output_tokens} out)`);
    } catch (e) {
      failed = true;
      // A problem with the account, the credit or the connection affects every message, so stop and don't count it as a try.
      if (e instanceof Anthropic.APIError) { say('error', `Translation stopped: ${e.message}`); break; }
      const was = state[key]?.[t.lang] || {};
      state[key] = { ...state[key], [t.lang]: { ...was, failed: hash(en), tries: was.failed === hash(en) ? was.tries + 1 : 1 } };
      say('error', `${key}: ${t.name} was not added: ${e.message}`);
    }
  }
}
fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 1) + '\n');
if (failed) process.exitCode = 1;

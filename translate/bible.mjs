// Finds Bible references in English text and looks the verses up in the published Malayalam and Hindi Bibles.
// The Bibles are downloaded from ebible.org by the translate workflow (one verse per line: "GEN 1:1 text").
import fs from 'fs';

// [codes used in the Bible files], English names, Malayalam name, Hindi name
const BOOKS = [
  ['GEN', 'Genesis|Gen', 'ഉല്പത്തി', 'उत्पत्ति'],
  ['EXO', 'Exodus|Exod|Ex', 'പുറപ്പാട്', 'निर्गमन'],
  ['LEV', 'Leviticus|Lev', 'ലേവ്യപുസ്തകം', 'लैव्यव्यवस्था'],
  ['NUM', 'Numbers|Num', 'സംഖ്യാപുസ്തകം', 'गिनती'],
  ['DEU', 'Deuteronomy|Deut', 'ആവർത്തനപുസ്തകം', 'व्यवस्थाविवरण'],
  ['JOS', 'Joshua|Josh', 'യോശുവ', 'यहोशू'],
  ['JDG', 'Judges|Judg', 'ന്യായാധിപന്മാർ', 'न्यायियों'],
  ['RUT', 'Ruth', 'രൂത്ത്', 'रूत'],
  ['1SA', '1 Samuel|1 Sam', '1 ശമൂവേൽ', '1 शमूएल'],
  ['2SA', '2 Samuel|2 Sam', '2 ശമൂവേൽ', '2 शमूएल'],
  ['1KI', '1 Kings', '1 രാജാക്കന്മാർ', '1 राजाओं'],
  ['2KI', '2 Kings', '2 രാജാക്കന്മാർ', '2 राजाओं'],
  ['1CH', '1 Chronicles|1 Chron|1 Chr', '1 ദിനവൃത്താന്തം', '1 इतिहास'],
  ['2CH', '2 Chronicles|2 Chron|2 Chr', '2 ദിനവൃത്താന്തം', '2 इतिहास'],
  ['EZR', 'Ezra', 'എസ്രാ', 'एज्रा'],
  ['NEH', 'Nehemiah|Neh', 'നെഹെമ്യാവ്', 'नहेम्याह'],
  ['EST', 'Esther|Esth', 'എസ്ഥേർ', 'एस्तेर'],
  ['JOB', 'Job', 'ഇയ്യോബ്', 'अय्यूब'],
  ['PSA', 'Psalms|Psalm|Psa|Ps', 'സങ്കീർത്തനങ്ങൾ', 'भजन संहिता'],
  ['PRO', 'Proverbs|Prov', 'സദൃശവാക്യങ്ങൾ', 'नीतिवचन'],
  ['ECC', 'Ecclesiastes|Eccl|Ecc', 'സഭാപ്രസംഗി', 'सभोपदेशक'],
  ['SNG|SOL|SOS', 'Song of Solomon|Song of Songs|Song', 'ഉത്തമഗീതം', 'श्रेष्ठगीत'],
  ['ISA', 'Isaiah|Isa', 'യെശയ്യാവ്', 'यशायाह'],
  ['JER', 'Jeremiah|Jer', 'യിരെമ്യാവ്', 'यिर्मयाह'],
  ['LAM', 'Lamentations|Lam', 'വിലാപങ്ങൾ', 'विलापगीत'],
  ['EZK|EZE', 'Ezekiel|Ezek', 'യെഹെസ്കേൽ', 'यहेजकेल'],
  ['DAN', 'Daniel|Dan', 'ദാനീയേൽ', 'दानिय्येल'],
  ['HOS', 'Hosea|Hos', 'ഹോശേയ', 'होशे'],
  ['JOL|JOE', 'Joel', 'യോവേൽ', 'योएल'],
  ['AMO', 'Amos', 'ആമോസ്', 'आमोस'],
  ['OBA', 'Obadiah|Obad', 'ഓബദ്യാവ്', 'ओबद्याह'],
  ['JON', 'Jonah', 'യോനാ', 'योना'],
  ['MIC', 'Micah|Mic', 'മീഖാ', 'मीका'],
  ['NAM|NAH', 'Nahum|Nah', 'നഹൂം', 'नहूम'],
  ['HAB', 'Habakkuk|Hab', 'ഹബക്കൂക്ക്', 'हबक्कूक'],
  ['ZEP', 'Zephaniah|Zeph', 'സെഫന്യാവ്', 'सपन्याह'],
  ['HAG', 'Haggai|Hag', 'ഹഗ്ഗായി', 'हाग्गै'],
  ['ZEC', 'Zechariah|Zech', 'സെഖര്യാവ്', 'जकर्याह'],
  ['MAL', 'Malachi|Mal', 'മലാഖി', 'मलाकी'],
  ['MAT', 'Matthew|Matt|Mt', 'മത്തായി', 'मत्ती'],
  ['MRK|MAR', 'Mark|Mk', 'മർക്കൊസ്', 'मरकुस'],
  ['LUK', 'Luke|Lk', 'ലൂക്കൊസ്', 'लूका'],
  ['JHN|JOH', 'John|Jn', 'യോഹന്നാൻ', 'यूहन्ना'],
  ['ACT', 'Acts', 'പ്രവൃത്തികൾ', 'प्रेरितों के काम'],
  ['ROM', 'Romans|Rom', 'റോമർ', 'रोमियों'],
  ['1CO', '1 Corinthians|1 Cor', '1 കൊരിന്ത്യർ', '1 कुरिन्थियों'],
  ['2CO', '2 Corinthians|2 Cor', '2 കൊരിന്ത്യർ', '2 कुरिन्थियों'],
  ['GAL', 'Galatians|Gal', 'ഗലാത്യർ', 'गलातियों'],
  ['EPH', 'Ephesians|Eph', 'എഫെസ്യർ', 'इफिसियों'],
  ['PHP|PHI', 'Philippians|Phil', 'ഫിലിപ്പിയർ', 'फिलिप्पियों'],
  ['COL', 'Colossians|Col', 'കൊലൊസ്സ്യർ', 'कुलुस्सियों'],
  ['1TH', '1 Thessalonians|1 Thess', '1 തെസ്സലൊനീക്യർ', '1 थिस्सलुनीकियों'],
  ['2TH', '2 Thessalonians|2 Thess', '2 തെസ്സലൊനീക്യർ', '2 थिस्सलुनीकियों'],
  ['1TI', '1 Timothy|1 Tim', '1 തിമൊഥെയൊസ്', '1 तीमुथियुस'],
  ['2TI', '2 Timothy|2 Tim', '2 തിമൊഥെയൊസ്', '2 तीमुथियुस'],
  ['TIT', 'Titus', 'തീത്തൊസ്', 'तीतुस'],
  ['PHM', 'Philemon|Phlm', 'ഫിലേമോൻ', 'फिलेमोन'],
  ['HEB', 'Hebrews|Heb', 'എബ്രായർ', 'इब्रानियों'],
  ['JAS|JAM', 'James|Jas', 'യാക്കോബ്', 'याकूब'],
  ['1PE', '1 Peter|1 Pet', '1 പത്രൊസ്', '1 पतरस'],
  ['2PE', '2 Peter|2 Pet', '2 പത്രൊസ്', '2 पतरस'],
  ['1JN|1JO', '1 John|1 Jn', '1 യോഹന്നാൻ', '1 यूहन्ना'],
  ['2JN|2JO', '2 John|2 Jn', '2 യോഹന്നാൻ', '2 यूहन्ना'],
  ['3JN|3JO', '3 John|3 Jn', '3 യോഹന്നാൻ', '3 यूहन्ना'],
  ['JUD', 'Jude', 'യൂദാ', 'यहूदा'],
  ['REV', 'Revelation|Revelations|Rev', 'വെളിപ്പാട്', 'प्रकाशितवाक्य'],
].map(([codes, en, ml, hi]) => ({ code: codes.split('|')[0], codes: codes.split('|'), en: en.split('|'), ml, hi }));

const CODE = Object.fromEntries(BOOKS.flatMap(b => b.codes.map(c => [c, b.code])));
const BY_NAME = Object.fromEntries(BOOKS.flatMap(b => b.en.map(n => [n.toLowerCase(), b])));
export const VERSION = { ml: 'സത്യവേദപുസ്തകം', hi: 'IRV हिंदी' };

const NAMES = BOOKS.flatMap(b => b.en).sort((a, b) => b.length - a.length)
  .map(n => n.replace(/^(\d) /, '$1\\s*').replace(/ /g, '\\s+')).join('|');
const REF = new RegExp(`(?<![\\p{L}\\d])(${NAMES})\\.?\\s+(\\d{1,3})\\s*:\\s*(\\d{1,3})(?:\\s*[-–—]\\s*(\\d{1,3})(?!\\s*:|\\d))?`, 'giu');

export function findRefs(text) {
  const out = [], seen = new Set();
  for (const m of String(text || '').matchAll(REF)) {
    const book = BY_NAME[m[1].toLowerCase().replace(/^(\d)\s*/, '$1 ').replace(/\s+/g, ' ')];
    const from = +m[3], to = m[4] && +m[4] > from ? +m[4] : from;
    const key = `${book.code} ${m[2]}:${from}-${to}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ book, chapter: +m[2], from, to });
  }
  return out;
}

export const refLabel = (r, lang) => `${r.book[lang]} ${r.chapter}:${r.from}${r.to > r.from ? '–' + r.to : ''}`;

export function loadBible(file) {
  const verses = new Map();
  for (const line of fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const m = line.match(/^(\w{3})\s+(\d+):(\d+)\s+(.+)$/);
    if (m && CODE[m[1].toUpperCase()]) verses.set(`${CODE[m[1].toUpperCase()]} ${+m[2]}:${+m[3]}`, m[4].replace(/¶/g, '').replace(/\s+/g, ' ').trim());
  }
  if (verses.size < 30000) throw new Error(`The Bible file ${file} looks incomplete: only ${verses.size} verses were read.`);
  const missing = BOOKS.filter(b => !verses.has(`${b.code} 1:1`)).map(b => b.en[0]);
  if (missing.length) throw new Error(`The Bible file ${file} has no text for: ${missing.join(', ')}`);
  return verses;
}

// The verses themselves, plus one on each side, because verse numbers sometimes differ by one between Bibles.
export function lookUp(bible, r) {
  const at = n => bible.get(`${r.book.code} ${r.chapter}:${n}`);
  const range = (a, b) => { const v = []; for (let n = a; n <= b; n++) if (at(n)) v.push({ n, text: at(n) }); return v; };
  const main = range(r.from, r.to);
  return { complete: main.length === r.to - r.from + 1, text: main.map(v => v.text).join(' '), around: range(r.from - 1, r.to + 1) };
}

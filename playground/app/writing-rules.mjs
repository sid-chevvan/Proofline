// High-precision grammar and plain-language checks. Everything runs on the
// text of one block at a time, so a suggestion can never escape its paragraph.

import { SOFT_PHRASES, STRONG_PHRASES } from './slop.mjs';

const cleanPhrase = (phrase) => phrase.toLowerCase().replaceAll('’', "'").replace(/\s+/g, ' ').trim();
const wordCount = (text) => (text.match(/[\p{L}\p{N}][\p{L}\p{N}'’\-]*/gu) || []).length;
const sentenceAt = (text, from, to) => {
  let start = 0;
  let end = text.length;
  for (let i = from - 1; i >= 0; i--) {
    if (/[.!?…]/.test(text[i]) && (!text[i + 1] || /\s/.test(text[i + 1]))) { start = i + 1; break; }
  }
  for (let i = to; i < text.length; i++) {
    if (/[.!?…]/.test(text[i]) && (!text[i + 1] || /\s/.test(text[i + 1]))) { end = i + 1; break; }
  }
  return text.slice(start, end);
};

const ALLOWED_DUPLICATES = new Set(['had', 'that', 'very', 'really', 'no', 'so', 'bye', 'ha', 'yay']);
const COUNT_NOUNS = 'people|persons|items|things|reasons|ways|options|tools|words|sentences|examples|questions|answers|problems|solutions|steps|tasks|files|drafts|errors|issues|changes|features|users|customers|students|teachers|books|pages|lines|rules|ideas|projects|teams|members|places|countries|cities|schools|jobs|days|weeks|months|years|times|hours|minutes|seconds';
const PLURAL_AFTER_THERE = 'many|several|few|both|multiple|numerous|two|three|four|five|six|seven|eight|nine|ten|a few|a number of';
const PARTICIPLES = {
  went: 'gone', saw: 'seen', came: 'come', became: 'become', ran: 'run',
  did: 'done', ate: 'eaten', wrote: 'written', took: 'taken', gave: 'given',
  spoke: 'spoken', broke: 'broken', chose: 'chosen', drove: 'driven',
  rode: 'ridden', rose: 'risen', fell: 'fallen', knew: 'known',
  threw: 'thrown', flew: 'flown', grew: 'grown', drew: 'drawn',
  blew: 'blown', shook: 'shaken', stole: 'stolen', woke: 'woken',
  wore: 'worn', tore: 'torn', swore: 'sworn', hid: 'hidden', bit: 'bitten',
  forbade: 'forbidden', forgave: 'forgiven', forgot: 'forgotten',
  drank: 'drunk', sang: 'sung', sank: 'sunk', rang: 'rung', swam: 'swum',
  began: 'begun',
};
const CONTRACTIONS = {
  im: 'I’m',
  cant: 'can’t', wont: 'won’t', dont: 'don’t', isnt: 'isn’t', arent: 'aren’t',
  wasnt: 'wasn’t', werent: 'weren’t', hasnt: 'hasn’t', havent: 'haven’t',
  hadnt: 'hadn’t', doesnt: 'doesn’t', didnt: 'didn’t', couldnt: 'couldn’t',
  shouldnt: 'shouldn’t', wouldnt: 'wouldn’t', mustnt: 'mustn’t', neednt: 'needn’t',
  aint: 'ain’t',
};
const VOWEL_SOUND_CONSONANT = /^(hour|honest|honor|honour|heir|herb|homage)/i;
const CONSONANT_SOUND_VOWEL = /^(uni|use|usu|uti|ure|ura|one|once|eu|ewe)/i;
const UN_PREFIX_EXCEPTION = /^un(identif|intend|interest|import|inform|invit|install|insur|interrupt|impress|imagin|intellig|improved)/i;

function keepCase(original, replacement) {
  if (!replacement) return replacement;
  if (original.length > 1 && original === original.toUpperCase()) return replacement.toUpperCase();
  if (original[0] === original[0].toUpperCase()) return replacement[0].toUpperCase() + replacement.slice(1);
  return replacement;
}

function articleFor(word) {
  if (!/^[A-Za-z]/.test(word)) return null;
  if (word.length > 1 && word === word.toUpperCase()) return null;
  if (VOWEL_SOUND_CONSONANT.test(word)) return 'an';
  if (UN_PREFIX_EXCEPTION.test(word)) return 'an';
  if (CONSONANT_SOUND_VOWEL.test(word)) return 'a';
  return /^[aeiou]/i.test(word) ? 'an' : 'a';
}

function add(issues, text, from, to, kind, title, message, replacements = [], remove = false) {
  if (from >= to) return;
  const raw = text.slice(from, to);
  if (!raw.trim()) return;
  issues.push({ from, to, kind, title, message, replacements, remove, text: raw });
}

function each(text, re, fn) {
  for (const match of text.matchAll(re)) fn(match);
}

function plain(issues, text, re, message, replacement) {
  each(text, re, (match) => {
    const value = typeof replacement === 'function' ? replacement(match) : replacement;
    if (value == null) return;
    if (value.toLowerCase() === match[0].toLowerCase()) return;
    const from = match.index;
    const to = from + match[0].length;
    if (!value) {
      add(issues, text, from, to, 'style', 'Plain wording', message(match[0], ''), [], true);
    } else {
      add(issues, text, from, to, 'style', 'Plain wording', message(match[0], value), [keepCase(match[0], value)]);
    }
  });
}

const plainMessage = (before, after) => after
  ? `“${before}” → “${after}”. Shorter and plainer.`
  : `Cut “${before}”. It rarely adds meaning.`;

function grammar(issues, text, re, title, message, replacement) {
  each(text, re, (match) => {
    const value = typeof replacement === 'function' ? replacement(match) : replacement;
    if (!value) return;
    const next = keepCase(match[0], value);
    if (next.toLowerCase() === match[0].toLowerCase()) return;
    add(issues, text, match.index, match.index + match[0].length, 'grammar', title, message, [next]);
  });
}

// Look-alike (homoglyph) and invisible characters attackers hide behind.
// Normalized forms restore the real letters; meaning and tone are unchanged.
const CONFUSABLES = new Map(Object.entries({
  'а': 'a', 'е': 'e', 'о': 'o', 'р': 'p', 'с': 'c', 'х': 'x', 'у': 'y', 'і': 'i',
  'ј': 'j', 'ѕ': 's', 'һ': 'h', 'ԁ': 'd',
  'А': 'A', 'В': 'B', 'Е': 'E', 'К': 'K', 'М': 'M', 'Н': 'H', 'О': 'O', 'Р': 'P',
  'С': 'C', 'Т': 'T', 'Х': 'X', 'І': 'I', 'Ј': 'J', 'Ѕ': 'S',
  'ο': 'o', 'ν': 'v', 'ρ': 'p', 'α': 'a', 'ε': 'e', 'ι': 'i', 'κ': 'k', 'χ': 'x',
  'ﬀ': 'ff', 'ﬁ': 'fi', 'ﬂ': 'fl', 'ﬃ': 'ffi', 'ﬄ': 'ffl',
}));
const DISGUISED = /[\u200B-\u200F\uFEFF\u00AD\u0430\u0435\u043E\u0456\u0440\u0441\u0445\u0443\u0458\u0455\u04BB\u0501\u0410\u0412\u0415\u041A\u041C\u041D\u041E\u0420\u0421\u0422\u0425\u0406\u0408\u0405\u03BF\u03BD\u03C1\u03B1\u03B5\u03B9\u03BA\u03C7\uFB00\uFB01\uFB02\uFB03\uFB04]/;
function undisguise(word) {
  return [...word].map((c) => { const n = c.codePointAt(0); return (n >= 0x200B && n <= 0x200F) || n === 0xFEFF || n === 0x00AD ? "" : CONFUSABLES.get(c) ?? c; }).join("");
}

function rules(text) {
  const issues = [];

  each(text, new RegExp(`\\S*${DISGUISED.source}\\S*`, 'g'), (match) => {
    // Genuine look-alike evasion hides inside otherwise-Latin words. A wholly
    // non-Latin word (e.g. a Russian name in a wiki article) is real language,
    // not a disguise — unless it carries an invisible character.
    const chars = [...match[0]];
    const letters = chars.filter((c) => /\p{L}/u.test(c));
    const latin = chars.filter((c) => /[A-Za-z]/.test(c)).length;
    const invisible = chars.some((c) => { const n = c.codePointAt(0); return (n >= 0x200B && n <= 0x200F) || n === 0xFEFF || n === 0x00AD; });
    if (!invisible && (latin === 0 || latin / Math.max(1, letters.length) <= 0.5)) return;
    const replacement = undisguise(match[0]);
    if (replacement === match[0]) return;
    add(issues, text, match.index, match.index + match[0].length, 'style', 'Disguised characters',
      'This word contains look-alike or invisible characters. Use the real letters.', [replacement]);
  });

  // Autocorrect-grade rules: one obvious fix, safe to apply while typing.
  each(text, /(^|[.!?]+["'’”\]]?[ \t]+)([a-z])/g, (match) => {
    if (match.index === 0 && /^[a-z]\.[a-z]\./.test(text)) return;
    const punct = match[1].match(/[.!?]+/)?.[0] || '';
    if (/^\.+$/.test(punct) && punct.length > 1) return;
    const before = text.slice(Math.max(0, match.index - 32), match.index);
    if (/\b(e\.g|i\.e|etc|vs|mr|mrs|ms|dr|prof|fig|approx|dept|est)\.?$/i.test(before)) return;
    if (/\b[A-Za-z]\.?$/.test(before)) return; // initial, e.g. "J. smith"
    const at = match.index + match[1].length;
    add(issues, text, at, at + 1, 'grammar', 'Capitalization',
      'Capitalize the first letter of a sentence.', [match[2].toUpperCase()]);
  });

  each(text, /\bi('m|'ve|'ll|'d|’m|’ve|’ll|’d)\b/gi, (match) => {
    if (match[0][0] === 'I') return;
    add(issues, text, match.index, match.index + match[0].length, 'grammar', 'Pronoun I',
      'Write “I” for yourself.', [`I${match[1]}`]);
  });
  each(text, /\bi\b(?!\.)/g, (match) => {
    add(issues, text, match.index, match.index + 1, 'grammar', 'Pronoun I',
      'Write “I” for yourself.', ['I']);
  });

  each(text, /\b([A-Za-z][A-Za-z'’\-]*)[ \t]+\1\b/gi, (match) => {
    if (ALLOWED_DUPLICATES.has(match[1].toLowerCase())) return;
    if (/^[A-Z]/.test(match[1])) return;
    add(issues, text, match.index, match.index + match[0].length, 'grammar', 'Repeated word',
      `“${match[0]}” repeats a word.`, [match[1]]);
  });

  each(text, /\b(a|an)[ \t]+([A-Za-z][A-Za-z'’\-]*)/gi, (match) => {
    const want = articleFor(match[2]);
    if (!want || want.toLowerCase() === match[1].toLowerCase()) return;
    const replacement = keepCase(match[1], want) + match[0].slice(match[1].length);
    add(issues, text, match.index, match.index + match[0].length, 'grammar', 'A or an',
      want === 'an' ? 'Use “an” before a vowel sound.' : 'Use “a” before a consonant sound.', [replacement]);
  });

  grammar(issues, text, /\b(could|should|would|must|might|may)[ \t]+of\b/gi, 'Could of',
    'Write “’ve,” not “of.”', (match) => `${match[1]}’ve`);

  each(text, /\bthere[ \t]+(is|was)[ \t]+(many|several|few|both|multiple|numerous|two|three|four|five|six|seven|eight|nine|ten|a few|a number of)\b/gi, (match) => {
    const verb = match[1].toLowerCase() === 'is' ? 'are' : 'were';
    add(issues, text, match.index, match.index + match[0].length, 'grammar', 'There is / there are',
      `Use “there ${verb}” with a plural.`, [`${match[0][0] === 'T' ? 'There' : 'there'} ${verb} ${match[2]}`]);
  });

  const agreement = [
    [/\b(he|she|it)[ \t]+(don['’]?t|do not)\b/gi, (m) => `${m[1]} ${/^don['’]?t$/i.test(m[2]) ? 'doesn’t' : 'does not'}`],
    [/\b(he|she|it)[ \t]+(aren['’]?t|are not)\b/gi, (m) => `${m[1]} ${/^aren['’]?t$/i.test(m[2]) ? 'isn’t' : 'is not'}`],
    [/\b(he|she|it)[ \t]+(weren['’]?t|were not)\b/gi, (m) => `${m[1]} ${/^weren['’]?t$/i.test(m[2]) ? 'wasn’t' : 'was not'}`],
    [/\b(he|she|it)[ \t]+(haven['’]?t|have not)\b/gi, (m) => `${m[1]} ${/^haven['’]?t$/i.test(m[2]) ? 'hasn’t' : 'has not'}`],
    [/\b(he|she|it)[ \t]+(are|were|have)\b/gi, (m) => {
      if (m[2].toLowerCase() === 'were') {
        const before = m.input.slice(Math.max(0, m.index - 18), m.index);
        if (/\b(if|if only|as if|as though|wish|suppose|supposing|unless|whether|even if)\s+$/i.test(before)) return m[0];
      }
      return `${m[1]} ${({ are: 'is', were: 'was', have: 'has' })[m[2].toLowerCase()]}`;
    }],
    [/\b(he|she|it)[ \t]+do\b/gi, (m) => `${m[1]} does`],
    [/\b(i)[ \t]+(is|are|am)\b/gi, (m) => `${m[1]} am`],
    [/\b(i)[ \t]+has\b/gi, (m) => `${m[1]} have`],
    [/\b(i)[ \t]+does\b/gi, (m) => `${m[1]} do`],
    [/\b(you|we|they)[ \t]+(is|was|has|does|doesn['’]?t|isn['’]?t)\b/gi, (m) => {
      const verb = m[2].toLowerCase().replaceAll('’', "'");
      const map = { is: 'are', was: 'were', has: 'have', does: 'do', "doesn't": 'don’t', "isn't": 'aren’t' };
      return `${m[1]} ${map[verb]}`;
    }],
  ];
  for (const [re, replacement] of agreement) {
    grammar(issues, text, re, 'Subject and verb',
      'The subject and verb don’t agree.', replacement);
  }

  grammar(issues, text, /\b(have|has|had)[ \t]+(went|saw|came|became|ran|did|ate|wrote|took|gave|spoke|broke|chose|drove|rode|rose|fell|knew|threw|flew|grew|drew|blew|shook|stole|woke|wore|tore|swore|hid|bit|forbade|forgave|forgot|drank|sang|sank|rang|swam|began)\b/gi,
    'Past participle', 'Use the past participle after “have.”',
    (m) => `${m[1]} ${PARTICIPLES[m[2].toLowerCase()]}`);

  grammar(issues, text, /\b(more|less|rather|other|sooner|better|worse|greater|fewer)[ \t]+then\b/gi,
    'Then or than', 'Use “than” for comparisons.', (m) => `${m[1]} than`);

  // Grammarly-style confusion pairs and agreement.
  each(text, /\bits[ \t]+(a|an|the)\b/gi, (match) => {
    add(issues, text, match.index, match.index + match[0].length, 'grammar', 'Its or it’s',
      'Use “it’s” (it is) before an article.', [keepCase(match[0], `it’s ${match[1]}`)]);
  });

  // Only unambiguous verb forms here: "your working/thinking/looking …" is
  // usually possessive ("your working hours"), so those need a following
  // "to"/"on" and are handled by the narrower rules below.
  grammar(issues, text, /\byour[ \t]+(being|having)\b/gi,
    'Your or you’re', 'Use “you’re” (you are) before a verb.', (m) => `${m[0][0] === 'Y' ? 'You’re' : 'you’re'} ${m[1]}`);

  grammar(issues, text, /\btheir[ \t]+(is|are|was|were)\b/gi, 'Their or there',
    'Use “there” for existence, “their” for belonging.', (m) => `${m[0][0] === 'T' ? 'There' : 'there'} ${m[1]}`);

  grammar(issues, text, /\b(everyone|everybody|someone|somebody|anyone|anybody|nobody)[ \t]+(are|were|have|do)\b/gi,
    'Subject and verb', 'These indefinite pronouns take a singular verb.',
    (m) => `${m[1]} ${({ are: 'is', were: 'was', have: 'has', do: 'does' })[m[2].toLowerCase()]}`);

  grammar(issues, text, /\b(can|could|will|would|did|does|do|never|to)[ \t]+loose\b/gi,
    'Loose or lose', '“Lose” is the verb; “loose” means not tight.', (m) => `${m[1]} lose`);
  grammar(issues, text, /\bloose[ \t]+(your|my|his|her|their|our)\b/gi,
    'Loose or lose', '“Lose” is the verb; “loose” means not tight.', (m) => `lose ${m[1]}`);

  each(text, /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|april|june|july|august|september|october|november|december)\b/gi, (match) => {
    if (/^[A-Z]/.test(match[0])) return;
    add(issues, text, match.index, match.index + match[0].length, 'grammar', 'Capitalization',
      'Capitalize days and months.', [match[0][0].toUpperCase() + match[0].slice(1)]);
  });

  grammar(issues, text, /\bfor all intensive purposes\b/gi, 'Intensive purposes',
    'The phrase is “for all intents and purposes.”', () => 'for all intents and purposes');

  grammar(issues, text, /\bcould care less\b/gi, 'Couldn’t care less',
    'The phrase is “couldn’t care less.”', () => 'couldn’t care less');

  grammar(issues, text, /\bbetween you and I\b/gi, 'Between you and me',
    'Use “me” after “between.”', () => 'between you and me');

  grammar(issues, text, /\balot\b/gi, 'A lot', 'Write “a lot” as two words.', () => 'a lot');

  each(text, /\b(im|cant|wont|dont|isnt|arent|wasnt|werent|hasnt|havent|hadnt|doesnt|didnt|couldnt|shouldnt|wouldnt|mustnt|neednt|aint)\b/gi, (match) => {
    const replacement = keepCase(match[1], CONTRACTIONS[match[1].toLowerCase()]);
    add(issues, text, match.index, match.index + match[0].length, 'grammar', 'Apostrophe',
      'Add the apostrophe.', [replacement]);
  });

  grammar(issues, text, /\birregardless\b/gi, 'Common word',
    'Use “regardless.”', () => 'regardless');
  grammar(issues, text, /\bsupposably\b/gi, 'Common word',
    'Use “supposedly.”', () => 'supposedly');
  grammar(issues, text, /\bexpresso\b/gi, 'Common word',
    'Use “espresso.”', () => 'espresso');
  grammar(issues, text, /\bconversate\b/gi, 'Common word',
    'Use “converse.”', () => 'converse');
  grammar(issues, text, /\borientate\b/gi, 'Common word',
    'Use “orient.”', () => 'orient');
  grammar(issues, text, /\bon accident\b/gi, 'Common word',
    'Use “by accident.”', () => 'by accident');
  grammar(issues, text, /\byour[ \t]+(the|a)\b/gi,
    'Your or you’re', 'Use “you’re” for “you are.”',
    (m) => `you’re ${m[1]}`);
  // "welcome"/"right" are nouns in most contexts ("your welcome mat", "your
  // right hand") — only flag the you-are sense, by what follows.
  grammar(issues, text, /\byour[ \t]+welcome(?=[,.!?:]|$|[ \t]+(?:anytime|very|so)\b)/gi,
    'Your or you’re', 'Use “you’re” for “you are.”', () => 'you’re welcome');
  grammar(issues, text, /\byour[ \t]+right(?=[,.!?:]|$|[ \t]+(?:never|about|now)\b)/gi,
    'Your or you’re', 'Use “you’re” for “you are.”', () => 'you’re right');
  grammar(issues, text, /\byour[ \t]+(going|coming|trying|planning|looking)[ \t]+to\b/gi,
    'Your or you’re', 'Use “you’re” for “you are.”',
    (m) => `you’re ${m[1]} to`);
  grammar(issues, text, /\byour[ \t]+working[ \t]+on\b/gi,
    'Your or you’re', 'Use “you’re” for “you are.”',
    () => 'you’re working on');
  grammar(issues, text, /\b(there|their)[ \t]+(going|coming|trying|planning|looking)[ \t]+to\b/gi,
    'There or they’re', 'Use “they’re” for “they are.”',
    (m) => `they’re ${m[2]} to`);
  grammar(issues, text, /\b(there|their)[ \t]+working[ \t]+on\b/gi,
    'There or they’re', 'Use “they’re” for “they are.”',
    () => 'they’re working on');
  grammar(issues, text, new RegExp(`\\b(there|here)(['’]s| is)[ \\t]+(${PLURAL_AFTER_THERE})\\b`, 'gi'),
    'There is / there are', 'Use “there are” with a plural.',
    (m) => `${m[1]} are ${m[3]}`);
  grammar(issues, text, /\b(these|those)[ \t]+kind[ \t]+of\b/gi, 'These kind of',
    'Use “kinds” with “these” or “those.”', (m) => `${m[1]} kinds of`);
  grammar(issues, text, new RegExp(`\\bless[ \\t]+(${COUNT_NOUNS})\\b`, 'gi'), 'Fewer / less',
    'Use “fewer” with countable nouns.', (m) => `fewer ${m[1]}`);
  grammar(issues, text, new RegExp(`\\bamount of[ \\t]+(${COUNT_NOUNS})\\b`, 'gi'), 'Amount or number',
    'Use “number of” with countable nouns.', (m) => `number of ${m[1]}`);

  plain(issues, text, /\bin regards to\b/gi, plainMessage, 'regarding');
  plain(issues, text, /\bwith regards to\b/gi, plainMessage, 'regarding');
  plain(issues, text, /\bbased off of\b/gi, plainMessage, 'based on');
  plain(issues, text, /\bcase and point\b/gi, plainMessage, 'case in point');
  plain(issues, text, /\bfirst come first serve\b/gi, plainMessage, 'first come, first served');
  plain(issues, text, /\btry and\b/gi, plainMessage, 'try to');
  plain(issues, text, /\bdifferent than\b/gi, plainMessage, 'different from');
  plain(issues, text, /\bthe reason (?:is|was) because\b/gi, plainMessage,
    (m) => m[0].replace(/because$/i, 'that'));
  plain(issues, text, /\bthe reason why\b/gi, plainMessage, 'the reason');
  plain(issues, text, /\bfirstly\b/gi, plainMessage, 'first');
  plain(issues, text, /\bsecondly\b/gi, plainMessage, 'second');
  plain(issues, text, /\bthirdly\b/gi, plainMessage, 'third');
  plain(issues, text, /\balright\b/gi, plainMessage, 'all right');

  each(text, /[ \t]+([,.;:!?])/g, (match) => {
    add(issues, text, match.index, match.index + match[0].length, 'grammar', 'Spacing',
      'Remove the space before punctuation.', [match[1]]);
  });

  each(text, /(,)([A-Za-z])/g, (match) => {
    add(issues, text, match.index, match.index + match[0].length, 'grammar', 'Spacing',
      'Add a space after the comma.', [`${match[1]} ${match[2]}`]);
  });

  each(text, /([,;:])\1+/g, (match) => {
    add(issues, text, match.index, match.index + match[0].length, 'grammar', 'Extra punctuation',
      'Remove the extra punctuation.', [match[1]]);
  });

  plain(issues, text, /\bin order to\b/gi, plainMessage, 'to');
  plain(issues, text, /\bdue to the fact that\b/gi, plainMessage, 'because');
  plain(issues, text, /\bat this point in time\b/gi, plainMessage, 'now');
  plain(issues, text, /\bat the present time\b/gi, plainMessage, 'now');
  plain(issues, text, /\bin the near future\b/gi, plainMessage, 'soon');
  plain(issues, text, /\bon a daily basis\b/gi, plainMessage, 'daily');
  plain(issues, text, /\bin the event that\b/gi, plainMessage, 'if');
  plain(issues, text, /\bprior to\b/gi, plainMessage, 'before');
  plain(issues, text, /\bsubsequent to\b/gi, plainMessage, 'after');
  plain(issues, text, /\butiliz(e|es|ed|ing)\b/gi, plainMessage, (m) => ({ e: 'use', es: 'uses', ed: 'used', ing: 'using' })[m[1]]);
  plain(issues, text, /\bleverag(e|es|ed|ing)\b/gi, plainMessage, (m) => ({ e: 'use', es: 'uses', ed: 'used', ing: 'using' })[m[1]]);
  plain(issues, text, /\bfacilitat(e|es|ed|ing)\b/gi, plainMessage, (m) => ({ e: 'help', es: 'helps', ed: 'helped', ing: 'helping' })[m[1]]);
  plain(issues, text, /\bcommenc(e|es|ed|ing)\b/gi, plainMessage, (m) => ({ e: 'start', es: 'starts', ed: 'started', ing: 'starting' })[m[1]]);
  plain(issues, text, /\bterminat(e|es|ed|ing)\b/gi, plainMessage, (m) => ({ e: 'end', es: 'ends', ed: 'ended', ing: 'ending' })[m[1]]);
  plain(issues, text, /\bascertain\b/gi, plainMessage, 'find out');
  plain(issues, text, /\ba large number of\b/gi, plainMessage, 'many');
  plain(issues, text, /\ba great deal of\b/gi, plainMessage, 'much');
  plain(issues, text, /\ba majority of\b/gi, plainMessage, 'most');
  plain(issues, text, /\b(a plethora of|a myriad of)\b/gi, plainMessage, 'many');
  plain(issues, text, /\bin close proximity to\b/gi, plainMessage, 'near');
  plain(issues, text, /\b(has|have|had) the ability to\b/gi, plainMessage, (m) => ({ has: 'can', have: 'can', had: 'could' })[m[1].toLowerCase()]);
  plain(issues, text, /\b(is|are|was|were) able to\b/gi, plainMessage, (m) => ({ is: 'can', are: 'can', was: 'could', were: 'could' })[m[1].toLowerCase()]);
  plain(issues, text, /\b(make|makes|made|making) a decision\b/gi, plainMessage, (m) => ({ make: 'decide', makes: 'decides', made: 'decided', making: 'deciding' })[m[1].toLowerCase()]);
  plain(issues, text, /\b(provide|provides|provided|providing) assistance\b/gi, plainMessage, (m) => ({ provide: 'help', provides: 'helps', provided: 'helped', providing: 'helping' })[m[1].toLowerCase()]);
  plain(issues, text, /\bgive consideration to\b/gi, plainMessage, 'consider');
  plain(issues, text, /\btake into consideration\b/gi, plainMessage, 'consider');
  plain(issues, text, /\bin spite of the fact that\b/gi, plainMessage, 'although');
  plain(issues, text, /\bdespite the fact that\b/gi, plainMessage, 'although');
  plain(issues, text, /\bfor the purpose of\b/gi, plainMessage, 'to');
  plain(issues, text, /\bwith regard to\b/gi, plainMessage, 'about');
  plain(issues, text, /\bin relation to\b/gi, plainMessage, 'about');
  plain(issues, text, /\bas a matter of fact\b/gi, plainMessage, 'in fact');
  plain(issues, text, /\bwhether or not\b/gi, plainMessage, 'whether');
  plain(issues, text, /\beach and every\b/gi, plainMessage, 'every');
  plain(issues, text, /\bfirst and foremost\b/gi, plainMessage, 'first');
  plain(issues, text, /\bend result\b/gi, plainMessage, 'result');
  plain(issues, text, /\bpast history\b/gi, plainMessage, 'history');
  plain(issues, text, /\bfuture plans\b/gi, plainMessage, 'plans');
  plain(issues, text, /\bclose proximity\b/gi, plainMessage, 'proximity');
  plain(issues, text, /\badvance planning\b/gi, plainMessage, 'planning');
  plain(issues, text, /\bfree gift\b/gi, plainMessage, 'gift');
  plain(issues, text, /\badded bonus\b/gi, plainMessage, 'bonus');
  plain(issues, text, /\bbrief summary\b/gi, plainMessage, 'summary');
  plain(issues, text, /\bgeneral consensus\b/gi, plainMessage, 'consensus');
  plain(issues, text, /\bnew innovation\b/gi, plainMessage, 'innovation');
  plain(issues, text, /\bexact replica\b/gi, plainMessage, 'replica');
  plain(issues, text, /\bunexpected surprise\b/gi, plainMessage, 'surprise');
  plain(issues, text, /\bsad tragedy\b/gi, plainMessage, 'tragedy');
  plain(issues, text, /\brepeat again\b/gi, plainMessage, 'repeat');
  plain(issues, text, /\brevert back\b/gi, plainMessage, 'revert');
  plain(issues, text, /\brefer back\b/gi, plainMessage, 'refer');
  plain(issues, text, /\bcombine together\b/gi, plainMessage, 'combine');
  plain(issues, text, /\bjoin together\b/gi, plainMessage, 'join');
  plain(issues, text, /\bplan ahead\b/gi, plainMessage, 'plan');
  plain(issues, text, /\bopen up\b/gi, plainMessage, 'open');
  plain(issues, text, /\bvery unique\b/gi, plainMessage, 'unique');
  plain(issues, text, /\bcompletely unique\b/gi, plainMessage, 'unique');
  plain(issues, text, /\babsolutely essential\b/gi, plainMessage, 'essential');
  plain(issues, text, /\bbasic fundamentals\b/gi, plainMessage, 'fundamentals');
  plain(issues, text, /\bit is important to note that\b/gi, plainMessage, 'note that');
  plain(issues, text, /\bit should be noted that\b/gi, plainMessage, 'note that');
  plain(issues, text, /\bit is worth noting that\b/gi, plainMessage, 'note that');
  plain(issues, text, /\bneedless to say\b/gi, plainMessage, 'Clearly');
  plain(issues, text, /\bat the end of the day\b/gi, plainMessage, 'Ultimately');
  plain(issues, text, /\bin today['’]s fast-paced world\b/gi, plainMessage, 'Today');
  plain(issues, text, /\bin today['’]s digital age\b/gi, plainMessage, 'Today');
  plain(issues, text, /\bin the realm of\b/gi, plainMessage, 'in');
  plain(issues, text, /\b(is|are|was|were) a testament to\b/gi, plainMessage, (m) => ({ is: 'shows', are: 'show', was: 'showed', were: 'showed' })[m[1].toLowerCase()]);
  plain(issues, text, /\b(serves|serve|served) as a testament to\b/gi, plainMessage, (m) => ({ serves: 'shows', serve: 'show', served: 'showed' })[m[1].toLowerCase()]);
  plain(issues, text, /\ba testament to\b/gi, plainMessage, 'shows');
  plain(issues, text, /\bplay(s|ed|ing)? a pivotal role in\b/gi, plainMessage, (m) => {
    const form = m[1] || '';
    return { '': 'is central to', s: 'is central to', ed: 'was central to', ing: 'being central to' }[form];
  });
  plain(issues, text, /\ba game-changer\b/gi, plainMessage, 'a big change');
  plain(issues, text, /\bgame-changing\b/gi, plainMessage, 'important');
  plain(issues, text, /\bcutting-edge\b/gi, plainMessage, 'new');
  plain(issues, text, /\bstate-of-the-art\b/gi, plainMessage, 'new');
  plain(issues, text, /\bbest-in-class\b/gi, plainMessage, 'best');
  plain(issues, text, /\bworld-class\b/gi, plainMessage, 'excellent');
  plain(issues, text, /\bseamless(ly)?\b/gi, plainMessage, (m) => (m[1] ? 'smoothly' : 'smooth'));
  plain(issues, text, /\binnovative\b/gi, plainMessage, 'new');
  plain(issues, text, /\btransformative\b/gi, plainMessage, 'major');
  plain(issues, text, /\bimpactful\b/gi, plainMessage, 'effective');
  plain(issues, text, /\bactionable\b/gi, plainMessage, 'practical');
  plain(issues, text, /\bholistic\b/gi, plainMessage, 'complete');
  plain(issues, text, /\bpivotal\b/gi, plainMessage, 'key');
  plain(issues, text, /\bcrucial\b/gi, plainMessage, 'important');
  plain(issues, text, /\bvital\b/gi, plainMessage, 'important');
  plain(issues, text, /\bdelv(e|es|ed|ing) into\b/gi, plainMessage, (m) => ({ e: 'explore', es: 'explores', ed: 'explored', ing: 'exploring' })[m[1]]);
  plain(issues, text, /\bnavigate the complexities of\b/gi, plainMessage, 'deal with');
  plain(issues, text, /\bunlock the (full )?potential of\b/gi, plainMessage, 'help');
  plain(issues, text, /\bfoster(s|ed|ing)?\b/gi, plainMessage, (m) => ({ '': 'encourage', s: 'encourages', ed: 'encouraged', ing: 'encouraging' })[m[1] || '']);
  plain(issues, text, /\bempower(s|ed|ing)?\b/gi, plainMessage, (m) => ({ '': 'help', s: 'helps', ed: 'helped', ing: 'helping' })[m[1] || '']);
  plain(issues, text, /\bstreamlin(e|es|ed|ing)\b/gi, plainMessage, (m) => ({ e: 'simplify', es: 'simplifies', ed: 'simplified', ing: 'simplifying' })[m[1]]);
  plain(issues, text, /\boptimiz(e|es|ed|ing)\b/gi, plainMessage, (m) => ({ e: 'improve', es: 'improves', ed: 'improved', ing: 'improving' })[m[1]]);
  plain(issues, text, /\belevat(e|es|ed|ing)\b/gi, plainMessage, (m) => ({ e: 'improve', es: 'improves', ed: 'improved', ing: 'improving' })[m[1]]);
  plain(issues, text, /\bsupercharg(e|es|ed|ing)\b/gi, plainMessage, (m) => ({ e: 'improve', es: 'improves', ed: 'improved', ing: 'improving' })[m[1]]);
  plain(issues, text, /\bharness(es|ed|ing)?\b/gi, plainMessage, (m) => ({ '': 'use', es: 'uses', ed: 'used', ing: 'using' })[m[1] || '']);
  plain(issues, text, /\bunleash(es|ed|ing)?\b/gi, plainMessage, (m) => ({ '': 'release', es: 'releases', ed: 'released', ing: 'releasing' })[m[1] || '']);
  plain(issues, text, /\brevolutioniz(e|es|ed|ing)\b/gi, plainMessage, (m) => ({ e: 'change', es: 'changes', ed: 'changed', ing: 'changing' })[m[1]]);
  plain(issues, text, /\bparadigm shift\b/gi, plainMessage, 'major change');
  plain(issues, text, /\bsynerg(y|ies)\b/gi, plainMessage, 'cooperation');

  // Clarity: wordy phrases and nominalizations -> plain verbs or cuts.
  plain(issues, text, /\bin light of the fact that\b/gi, plainMessage, 'because');
  plain(issues, text, /\bwith reference to\b/gi, plainMessage, 'about');
  plain(issues, text, /\bwith respect to\b/gi, plainMessage, 'about');
  plain(issues, text, /\bin the case of\b/gi, plainMessage, 'for');
  plain(issues, text, /\bfor the most part\b/gi, plainMessage, 'mostly');
  plain(issues, text, /\bin spite of\b/gi, plainMessage, 'despite');
  plain(issues, text, /\bon account of\b/gi, plainMessage, 'because of');
  plain(issues, text, /\bas a result of\b/gi, plainMessage, 'because of');
  plain(issues, text, /\b(has|have|had) an effect on\b/gi, plainMessage, (m) => ({ has: 'affects', have: 'affect', had: 'affected' })[m[1].toLowerCase()]);
  plain(issues, text, /\bmake an effort to\b/gi, plainMessage, 'try to');
  plain(issues, text, /\btake advantage of\b/gi, plainMessage, 'use');
  plain(issues, text, /\btake into account\b/gi, plainMessage, 'consider');
  plain(issues, text, /\b(reach|reached|reaches) a conclusion\b/gi, plainMessage, (m) => ({ reach: 'conclude', reached: 'concluded', reaches: 'concludes' })[m[1].toLowerCase()]);
  plain(issues, text, /\b(conduct|conducts|conducted|conducting) (an?|the) (investigation|analysis|review|study|test|experiment)\b/gi, plainMessage,
    (m) => ({ conduct: 'do', conducts: 'does', conducted: 'did', conducting: 'doing' })[m[1].toLowerCase()] + ' ' + m[2] + ' ' + m[3]);
  plain(issues, text, /\bpurchas(e|es|ed|ing)\b/gi, plainMessage, (m) => ({ e: 'buy', es: 'buys', ed: 'bought', ing: 'buying' })[m[1]]);
  plain(issues, text, /\battempt(s|ed|ing)?\b/gi, plainMessage, (m) => ({ '': 'try', s: 'tries', ed: 'tried', ing: 'trying' })[m[1] || '']);
  plain(issues, text, /\bassit(s|ed|ing)?\b/gi, plainMessage, (m) => ({ '': 'help', s: 'helps', ed: 'helped', ing: 'helping' })[m[1] || '']);
  plain(issues, text, /\binquir(e|es|ed|ing)\b/gi, plainMessage, (m) => ({ e: 'ask', es: 'asks', ed: 'asked', ing: 'asking' })[m[1]]);
  plain(issues, text, /\bnumerous\b/gi, plainMessage, 'many');
  plain(issues, text, /\bsufficient\b/gi, plainMessage, 'enough');
  plain(issues, text, /\bapproximately\b/gi, plainMessage, 'about');
  plain(issues, text, /\bcurrently\b/gi, plainMessage, 'now');
  plain(issues, text, /\bpreviously\b/gi, plainMessage, 'before');
  plain(issues, text, /\bsubsequently\b/gi, plainMessage, 'then');
  plain(issues, text, /\bindicate(s|d)?\b/gi, plainMessage, (m) => ({ '': 'show', s: 'shows', d: 'showed' })[m[1] || '']);
  plain(issues, text, /\bdemonstrat(e|es|ed|ing)\b/gi, plainMessage, (m) => ({ e: 'show', es: 'shows', ed: 'showed', ing: 'showing' })[m[1]]);
  plain(issues, text, /\bvarious\b/gi, plainMessage, 'many');

  // Model-generated plain rewrites, validated for substitutability and tone.
  plain(issues, text, /\ba sufficient number of\b/gi, plainMessage, 'enough');
  plain(issues, text, /\ba smaller number of\b/gi, plainMessage, 'fewer');
  plain(issues, text, /\bin reference to\b/gi, plainMessage, 'regarding');
  plain(issues, text, /\bin the neighborhood of\b/gi, plainMessage, 'around');
  plain(issues, text, /\bfor a period of\b/gi, plainMessage, 'for');
  plain(issues, text, /\bin the process of\b/gi, plainMessage, '');
  plain(issues, text, /\b(carry|carries|carried|carrying) out\b/gi, plainMessage,
    (m) => ({ carry: 'do', carries: 'does', carried: 'did', carrying: 'doing' })[m[1].toLowerCase()]);
  plain(issues, text, /\bon the basis of\b/gi, plainMessage, 'based on');
  plain(issues, text, /\bin light of\b/gi, plainMessage, 'given');
  plain(issues, text, /\bin the affirmative\b/gi, plainMessage, 'yes');
  plain(issues, text, /\bin the negative\b/gi, plainMessage, 'no');
  each(text, /\b(make|makes|made|making) a purchase(?: of)?\b/gi, (match) => {
    const value = keepCase(match[0], ({ make: 'buy', makes: 'buys', made: 'bought', making: 'buying' })[match[1].toLowerCase()]);
    add(issues, text, match.index, match.index + match[0].length, 'style', 'Plain wording',
      plainMessage(match[0], value), [value]);
  });

  // Filler adverbs: usually cuttable without loss — except when they carry
  // real feeling (“I really love this”), where cutting flattens the tone.
  // "very"/"really" were removed 2026-12-30: on the untouched RAID holdout
  // they fired 3x more on human text than machine text (0.72/0.53 vs
  // 0.23/<0.20 per 1000w) — normal intensifiers, not slop signals.
  const emotionWords = new Set(['love', 'hate', 'want', 'need', 'hope', 'wish', 'enjoy', 'appreciate', 'glad', 'happy', 'sad', 'miss', 'thank', 'like', 'prefer', 'worry', 'fear', 'care', 'mean', 'best', 'greatest', 'worst', 'favourite', 'favorite', 'amazing', 'incredible', 'screaming', 'crying', 'died', 'dead', 'laughing', 'laugh', 'terrified', 'wonderful', 'fantastic', 'perfect', 'awful', 'terrible', 'exhausted', 'starving', 'insane', 'ridiculous', 'unbelievable']);
  for (const weak of ['literally', 'basically']) {
    plain(issues, text, new RegExp(`\\b${weak}\\b`, 'gi'), (before) => `Cut “${before}”. It rarely adds meaning.`, (m) => {
      const ahead = text.slice(m.index + m[0].length).trimStart().split(/\s+/).slice(0, 4)
        .map((w) => w.toLowerCase().replace(/[^a-z]/g, ''));
      return ahead.some((w) => emotionWords.has(w)) ? null : '';
    });
  }
  plain(issues, text, /\bi (think|believe|feel|guess) that\b/gi,
    (before) => `Cut “${before}”. Say it straight.`, '');

  // Passive voice: be-verb + participle. Suggestion only, no replacement.
  const passiveRe = /\b(am|is|are|was|were|be|been|being|gets|got|get)(?:[ \t]+\w+ly)?[ \t]+([a-z]+)\b/gi;
  const participles = new Set(('written done given taken made known shown seen built created found held kept sent told won paid met left read set put run broken chosen driven eaten forgotten hidden spoken stolen thrown brought bought caught taught thought understood designed approved decided developed published released announced reported produced required considered described defined measured calculated tested used located named called awarded granted offered provided given taken held found made known shown seen done written built created').split(' '));
  const adjectives = new Set(['interested', 'excited', 'worried', 'surprised', 'pleased', 'satisfied', 'convinced', 'based', 'located', 'situated', 'married', 'divorced', 'concerned', 'confused', 'amazed', 'delighted', 'disappointed', 'embarrassed', 'frightened', 'scared', 'tired', 'bored', 'relaxed', 'prepared', 'ready', 'available', 'visible', 'possible', 'responsible', 'aware', 'sure', 'certain', 'happy', 'glad', 'sorry', 'afraid', 'alive', 'alone']);
  each(text, passiveRe, (match) => {
    const part = match[2].toLowerCase();
    if (!participles.has(part) || adjectives.has(part)) return;
    add(issues, text, match.index, match.index + match[0].length, 'style', 'Passive voice',
      `Passive voice (“${match[0]}”). Name who did it, if you can.`, []);
  });

  // Long sentences.
  for (const match of text.matchAll(/[^.!?\n]+[.!?]*/g)) {
    const sentence = match[0];
    const words = sentence.trim().split(/\s+/).filter(Boolean).length;
    if (words > 40) {
      const from = match.index + (sentence.length - sentence.trimStart().length);
      add(issues, text, from, from + sentence.trim().length, 'style', 'Long sentence',
        `Long sentence (${words} words). Consider splitting it.`, []);
    }
  }

  return issues;
}

function prune(issues) {
  issues.sort((a, b) => a.from - b.from
    || (b.to - b.from) - (a.to - a.from)
    || (a.kind === 'grammar' ? -1 : 1));
  const out = [];
  let end = -1;
  for (const issue of issues) {
    if (issue.from < end) continue;
    out.push(issue);
    end = issue.to;
  }
  return out;
}

// Plain rewrites for common clichés. '' means the phrase is filler: cut it.
// Phrases not listed keep the generic cut suggestion.
export const SLOP_REPLACEMENTS = {
  // Hand-verified meaning-preserving rewrites (2026-12-30 dictionary audit:
  // generated versions inverted meaning or deleted the speaker's stance).
  'one-size-fits-all': 'standard',
  'remains a stark contrast': 'is a clear contrast',
  'sorry for any inconvenience': 'sorry about the inconvenience',
  'please accept my sincere apologies': 'please accept my apologies',
  'cannot be overstated': 'is very important',
  "can't be overstated": 'is hard to overstate',
  'more than ever before': 'now',
  'how are you leveraging ai in your daily workflow': 'how are you using ai at work',
  'please let me know if this works for you': 'please tell me if this works for you',
  'should you have any questions': 'if you have any questions',
  'why?': '',
  'exploring potential collaboration': 'looking at possible teamwork',
  'comment below': 'add a comment below',
  'fueling real impact': 'making a real difference',
  'raised concerns about': 'expressed concerns about',
  'create a meaningful impact': 'make a real difference',
  'is a powerful reminder': 'is a strong reminder',
  'i am excited to announce': 'i am announcing',
  'let that sink in': 'consider that',
  'let that sink in for a moment': 'consider that',
  'let that sink in for a second': 'consider that',
  'in the grand scheme of things': '',
  'the bottom line': 'the main point',
  'the bottom line is': 'the main point is',
  'bottom line': 'main point',
  'the future is now': 'this is happening now',
  'the future is here': 'this is happening now',
  'in case you needed to hear this': '',
  "it's a marathon, not a sprint": '',
  'done is better than perfect': '',
  'first things first': '',
  'one thing to keep in mind': '',
  'a double-edged sword': 'a trade-off',
  'a stark reminder': 'a clear sign',
  'at the forefront of': 'leading',
  'a new era of': 'a new stage of',
  'a significant leap forward': 'a major step forward',
  'a world of possibilities': 'many possibilities',
  'level up your': 'improve your',
  'a win-win situation': 'a good outcome for everyone',
  'a treasure trove of': 'a rich source of',
  'hidden gem': 'lesser-known place',
  'a hidden gem': 'a lesser-known place',
  'bustling metropolis': 'busy city',
  'nestled in the heart of': 'in the middle of',
  'more than happy to': 'glad to',
  'take things to the next level': 'do better',
  'take it to the next level': 'do better',
  'the key takeaway': 'the main point',
  'as a rule of thumb': 'usually',
  'make all the difference': 'matter a lot',
  'a solid foundation for': 'a strong basis for',
  'drive meaningful results': 'get measurable results',
  'tailored to your specific needs': 'built for your needs',
  'bring your vision to life': 'build your vision',
  'dedication and hard work': 'steady effort',
  'particularly impressed by': 'impressed by',
  'ruffle some feathers': 'cause upset',
  'completely changed the way': 'changed the way',
  'the real magic happens when': 'things work best when',
  'the possibility of working together': 'working together',
  "unpack what's happening": "look at what's happening",
  'off the beaten path': 'away from the usual route',
  'only scratching the surface': 'just getting started',
  'the challenge lies in': 'the difficulty is',
  'a hub for innovation': 'a center for new ideas',
  'complex and multifaceted': 'complex',
  'a welcome respite': 'a welcome break',
  'strikes a balance between': 'balances',
  'a breeze to': 'easy to',
  'a game-changer': 'a big change',
  'game-changer': 'big change',
  'game-changing': 'important',
  'a testament to': 'a sign of',
  'in the midst of': 'during',
  'without a doubt': 'clearly',
  'at first glance': 'at first',
  'a closer look at': 'look at',
  'in a nutshell': 'in short',
  'a wide range of': 'many',
  'a multitude of': 'many',
  'a wealth of': 'a lot of',
  'more than just a': 'not just a',
  'highlight the importance of': 'show the importance of',
  'highlights the importance of': 'shows the importance of',
  'highlighting the importance of': 'showing the importance of',
  'underscore the importance of': 'show the importance of',
  'underscores the importance of': 'shows the importance of',
  'underscoring the importance of': 'showing the importance of',
  "we're excited to announce": "we're announcing",
  "we're thrilled to announce": "we're announcing",
  "we're delighted to announce": "we're announcing",
  'excited to announce': 'announcing',
  'thrilled to announce': 'announcing',
  'delighted to announce': 'announcing',
  "let's dive in": "let's start",
  "let's dive into": "let's look at",
  "let's delve into": "let's look at",
};

// General transforms for phrase families not in either dictionary yet, so
// newly added clichés still get a tone-preserving rewrite.
export function patternReplacement(phrase) {
  const announced = phrase.replace(/\b(excited|thrilled|delighted) to announce$/i, 'announcing');
  if (announced !== phrase) return announced;
  if (/^let's (dive|delve) into$/i.test(phrase)) return "let's look at";
  if (/^let's (dive|delve) in$/i.test(phrase)) return "let's start";
  // Template families whose members differ only in the slot words.
  let m = phrase.match(/^(i|we)((?:'m|'re| am| are))?(?: (?:incredibly|beyond|so|very|really))? (?:excited|thrilled|delighted|pleased|proud) to (share|introduce|announce|invite you|unveil|present|launch)$/i);
  if (m) return `${m[1]}${m[2] || (m[1].toLowerCase() === 'we' ? "'re" : "'m")} ${m[3].toLowerCase() === 'invite you' ? 'inviting you' : 'announcing'}`;
  m = phrase.match(/^(i|we) couldn't be more (?:\w+ )*(?:excited|thrilled|delighted|pleased|proud) to (share|introduce|announce|invite you|unveil|present|launch)$/i);
  if (m) return `${m[1]}${m[1].toLowerCase() === 'we' ? "'re" : "'m"} ${m[2].toLowerCase() === 'invite you' ? 'inviting you' : 'announcing'}`;
  if (/^it(?:'s| is) (?:also )?(?:crucial|vital|essential|important|worth)(?: to (?:note|remember|acknowledge|keep in mind)| noting| worth noting)?(?: that)?$/i.test(phrase)) return '';
  if (/^here's the (?:kicker|twist|reality|playbook|surprising part)$/i.test(phrase)) return '';
  if (/^no [a-z]+\. no$/i.test(phrase)) return '';
  if (/^all things considered$/i.test(phrase)) return 'overall';
  if (/^the reality is$/i.test(phrase)) return 'actually';
  if (/^in the world of$/i.test(phrase)) return 'in';
  m = phrase.match(/^in today's (.+)$/i);
  if (m) return `today, in the ${m[1]
    .replace(/\b(?:fast-paced|ever-changing|rapidly changing|rapidly evolving|ever-evolving|increasingly|highly competitive|constantly evolving|constantly changing|always-changing)\s+/i, '')
    .replace(/\blandscape\b/i, 'world')}`;
  if (/^please don't hesitate to reach out$/i.test(phrase)) return 'please reach out';
  if (/^(i|we) trust this \w+ finds you well$/i.test(phrase)) return '';
  if (/^i hope this \w+ finds you in great health$/i.test(phrase)) return '';
  m = phrase.match(/^(in this (?:article|blog post)), we'll (?:delve into|dive deep into|embark on a journey|take a deep dive into|explore the intricacies of|uncover the secrets)$/i);
  if (m) return `${m[1]} covers`;
  m = phrase.match(/^let's (?:dive|delve) into (.+)$/i);
  if (m) return `let's look at ${m[1].replace(/game-changer/gi, 'big change')}`;
  m = phrase.match(/^let's explore how (.+)$/i);
  if (m) return `let's see how ${m[1]}`;
  if (/^let's talk about the elephant in the room when it comes to$/i.test(phrase)) return "let's discuss";
  if (/^let's address the elephant$/i.test(phrase)) return "let's address this";
  if (/^as (your|our) (project|team) scales$/i.test(phrase)) return '';
  if (/^to recap,$/i.test(phrase)) return '';
  if (/^i'd be happy to help$/i.test(phrase)) return 'i can help';
  m = phrase.match(/^if there('s| is) anything else i can$/i);
  if (m) return `if there${m[1]} anything else`;
  if (/^i am reaching out to share my excitement$/i.test(phrase)) return 'sharing this';
  if (/share my excitement$/i.test(phrase)) return phrase.replace(/share my excitement$/i, 'share this');
  m = phrase.match(/\brevolutioniz\w+ the way (we|you)$/i);
  if (m) return phrase.replace(/\brevolutioniz\w+ the way (we|you)$/i, `changing how ${m[1]}`);
  if (/leveraging$/i.test(phrase)) return phrase.replace(/leveraging$/i, 'using');
  if (/leverage this$/i.test(phrase)) return phrase.replace(/leverage this$/i, 'use this');
  if (/actionable insights/i.test(phrase)) return phrase.replace(/actionable insights/i, 'useful tips');
  if (/^tag someone who needs to hear this today$/i.test(phrase)) return 'share this';
  if (/^what's your biggest takeaway from this post$/i.test(phrase)) return 'what did you learn from this post';
  if (/^what if the secret to success isn't$/i.test(phrase)) return "what if success isn't";
  // Last audit-confirmed fallbacks (2026-12-30): truncated template fragments,
  // each replacement shaped to stay grammatical before the following text.
  m = phrase.match(/^in the realm of (.+)$/i);
  if (m) return `in ${m[1]}`;
  if (/^in the (?:fast-paced )?realm of$/i.test(phrase)) return 'in';
  m = phrase.match(/^i am reaching out to extend (my (?:sincere|heartfelt)|a warm)$/i);
  if (m) return `i am reaching out with ${m[1]}`;
  if (/^i['’]m reaching out to extend$/i.test(phrase)) return "i'm sharing";
  if (/^here['’]s what didn['’]t$/i.test(phrase)) return '';
  if (/^here['’]s what i discovered$/i.test(phrase)) return '';
  if (/^by the end of this comprehensive guide$/i.test(phrase)) return 'by the end of this guide';
  if (/^by the end of this post, you['’]ll be (?:well-)?equipped(?: with the knowledge)?$/i.test(phrase)) return '';
  if (/^by the end of this post, you['’]ll have a solid understanding$/i.test(phrase)) return '';
  if (/^couldn['’]t agree more, especially when it comes to$/i.test(phrase)) return 'agree completely, especially on';
  if (/^here['’]s how you can start implementing this today$/i.test(phrase)) return "here's how to start";
  if (/^here['’]s how you can turn this into a competitive advantage$/i.test(phrase)) return "here's how to gain an advantage";
  if (/^hit the link in bio to discover how$/i.test(phrase)) return 'see the link in bio to learn how';
  if (/^if this resonated with you, i['’]d love to hear$/i.test(phrase)) return 'if this helped you, tell me';
  if (/^in conclusion, understanding the$/i.test(phrase)) return 'in short, considering the';
  m = phrase.match(/^(in this (?:article|blog post)), we will (?:delve into|dive deep into|embark on a journey|take a deep dive into|explore the intricacies of|uncover the secrets)$/i);
  if (m) return `${m[1]} covers`;
  if (/^please don['’]t hesitate to reach out should you$/i.test(phrase)) return 'please reach out if you';
  if (/^ready to elevate your online presence$/i.test(phrase)) return 'ready to boost your visibility';
  m = phrase.match(/^ready to elevate your (.+)$/i);
  if (m) return `ready to improve your ${m[1]}`;
  if (/^remember, it['’]s not just about$/i.test(phrase)) return "remember, it's about more than";
  if (/^share your insights in the comments and let['’]s$/i.test(phrase)) return "share your thoughts in the comments and let's";
  if (/^the future is here, and it['’]s powered by$/i.test(phrase)) return "it's here, powered by";
  if (/^the question isn['’]t if, but when and how$/i.test(phrase)) return 'the question is when and how';
  if (/^turn clicks into customers and customers into$/i.test(phrase)) return 'turn visitors into customers, customers into';
  if (/^what['’]s one lesson you['’]ve learned on your journey$/i.test(phrase)) return "what's one lesson you've learned";
  if (/^you don['’]t need more motivation, you need$/i.test(phrase)) return 'you need';
  if (/^as an ai language$/i.test(phrase)) return 'as a language';
  if (/^is there anything else i$/i.test(phrase)) return 'something else I can do';
  // Dictionary-audit families (2026-12-30): generated entries for these were
  // deleted for invented words; plain pattern forms take over.
  m = phrase.match(/^an? (?:robust|scalable|efficient) and (?:robust|scalable) (.+)$/i);
  if (m) return `a strong ${m[1]}`;
  m = phrase.match(/^empower (\w+) to (.+)$/i);
  if (m) return `help ${m[1]} ${m[2]}`;
  m = phrase.match(/^empowers (\w+) to (.+)$/i);
  if (m) return `helps ${m[1]} ${m[2].replace(/make (?:informed|data-driven) decisions/i, 'decide with confidence')}`;
  m = phrase.match(/^empowering (\w+) to (.+)$/i);
  if (m) return `helping ${m[1]} ${m[2].replace(/make (?:informed|data-driven) decisions/i, 'decide with confidence')}`;
  m = phrase.match(/^enabling (\w+) to (.+)$/i);
  if (m) return `letting ${m[1]} ${m[2].replace(/make (?:informed|data-driven) decisions/i, 'decide with confidence')}`;
  if (/^i hope this \w+ finds you well$/i.test(phrase)) return '';
  if (/^game changer$/i.test(phrase)) return 'big change';
  if (/^as an ai language model$/i.test(phrase)) return 'as a model';
  if (/^i am reaching out to express my (?:sincere |heartfelt )?(?:gratitude|appreciation)$/i.test(phrase)) return 'i am writing to thank you';
  m = phrase.match(/^i am reaching out to express my (.+)$/i);
  if (m) return `i am writing to share my ${m[1]}`;
  m = phrase.match(/^whether you are a seasoned (\w+) or a complete beginner$/i);
  if (m) return `whether you are an experienced ${m[1]} or a beginner`;
  if (/^in our fast-paced$/i.test(phrase)) return 'in our busy';
  // Clean-v2 families (2026-12-30): plain swaps with common words only.
  m = phrase.match(/^(leverages|leveraging|leverage|utilizes|utilize|utilizing|harnesses|harnessing|combines|integrates) (artificial intelligence|state-of-the-art)( to)?$/i);
  if (m) {
    const V = { leverages: 'uses', leveraging: 'using', leverage: 'use', utilizes: 'uses', utilize: 'use', utilizing: 'using', harnesses: 'uses', harnessing: 'using', combines: 'joins', integrates: 'adds' };
    const verb = V[m[1].toLowerCase()];
    if (verb) return m[2].toLowerCase() === 'state-of-the-art' ? verb : `${verb} ${m[2]}${m[3] || ''}`;
  }
  m = phrase.match(/^harnessing state-of-the-art (.+)$/i);
  if (m) return `using the latest ${m[1]}`;
  m = phrase.match(/^state-of-the-art (.+)$/i);
  if (m) return `the latest ${m[1]}`;
  if (/^now more than ever$/i.test(phrase)) return 'now';
  if (/^hope this \w+ finds you well$/i.test(phrase)) return '';
  if (/^hope you are doing well$/i.test(phrase)) return '';
  if (/^elevate business business$/i.test(phrase)) return 'improve business';
  m = phrase.match(/^elevate (.+)$/i);
  if (m) return `improve ${m[1]}`;
  if (/^continues to empower$/i.test(phrase)) return 'keeps helping';
  m = phrase.match(/^the power of (.+)$/i);
  if (m) return `the strength of ${m[1]}`;
  m = phrase.match(/^i['’]m reaching out to extend (my (?:sincere|heartfelt)|a warm)$/i);
  if (m) return `i'm reaching out with ${m[1]}`;
  m = phrase.match(/^(i(?:'m| am)) reaching out to (?:sincerely |personally )?thank you$/i);
  if (m) return `${m[1]} writing to thank you`;
  if (/^i am reaching out to bring to your attention$/i.test(phrase)) return 'i am writing about';
  if (/^i am reaching out to inquire about$/i.test(phrase)) return 'i am writing about';
  m = phrase.match(/^i am reaching out to (\w+)$/i);
  if (m) return 'i am writing about';
  m = phrase.match(/^discussing (.+)$/i);
  if (m) return `talking about ${m[1].replace(/synerg\w+/i, 'teamwork').replace(/collaborat\w+/i, 'teamwork')}`;
  if (/^let me say that again$/i.test(phrase)) return 'let me restate that';
  if (/^the future isn['’]t coming, it['’]s already here$/i.test(phrase)) return 'that day has arrived';
  if (/^couldn['’]t be more excited$/i.test(phrase)) return "i'm very excited";
  m = phrase.match(/^empowering (\w+) to$/i);
  if (m) return `helping ${m[1]} to`;
  if (/^i['’]m excited about the possibility$/i.test(phrase)) return "i'm excited about";
  if (/^success isn['’]t about$/i.test(phrase)) return "success is more than";
  m = phrase.match(/^in an? (?:era|age) of artificial intelligence$/i);
  if (m) return 'today, with artificial intelligence';
  if (/^in a world of artificial intelligence$/i.test(phrase)) return 'today, with artificial intelligence';
  if (/^so, what are you waiting for$/i.test(phrase)) return 'so why wait';
  if (/^what are you waiting for$/i.test(phrase)) return 'why wait';
  if (/^let['’]s keep the conversation going in the comments$/i.test(phrase)) return "let's continue in the comments";
  if (/^let['’]s keep the conversation going$/i.test(phrase)) return "let's continue";
  if (/^as (your|our) (business|company|project|team) (grows|scales|evolves)$/i.test(phrase)) return '';
  if (/^i (?:want|wanted) to take a moment to$/i.test(phrase)) return 'let me';
  if (/^we would like to take a moment to$/i.test(phrase)) return 'let us';
  if (/^this code snippet shows you how to$/i.test(phrase)) return 'this example shows how to';
  if (/^about the possibility of working together$/i.test(phrase)) return 'about working together';
  if (/^edge of your seat$/i.test(phrase)) return 'edge of the action';
  if (/^here['’]s what this means for you and your business$/i.test(phrase)) return "here's what this means for you";
  if (/^i imagine you['’]re always looking for ways to$/i.test(phrase)) return "you're probably looking for ways to";
  if (/^if the timing isn['’]t quite right, no worries at all$/i.test(phrase)) return '';
  if (/^if this isn['’]t a priority right now, i completely understand$/i.test(phrase)) return '';
  if (/^if this isn['’]t in your wheelhouse, i['’]d appreciate$/i.test(phrase)) return 'if this is outside your area, thank you for';
  if (/^isn['’]t just a buzzword$/i.test(phrase)) return 'is more than a buzzword';
  if (/^sustainability isn['’]t just a buzzword, it['’]s$/i.test(phrase)) return "sustainability is more than a buzzword, it's";
  if (/^thank you for sparking such an important conversation$/i.test(phrase)) return 'thank you for starting this conversation';
  if (/^the good news is, it doesn['’]t have to be this way$/i.test(phrase)) return 'the good news is, there is another way';
  if (/^the question isn['’]t whether you should, it['’]s how$/i.test(phrase)) return 'the real question is how';
  if (/^what was once the stuff of science fiction$/i.test(phrase)) return 'what once seemed impossible';
  if (/^whether you['’]re a small business owner or$/i.test(phrase)) return 'whether you run a small business or';
  if (/^not only does it$/i.test(phrase)) return 'it does more than';
  m = phrase.match(/^(i(?:'m| am)) writing to (?:sincerely |personally )?thank you$/i);
  if (m) return `${m[1]} writing to thank you`;
  if (/^in the age of artificial intelligence$/i.test(phrase)) return 'today, with artificial intelligence';
  if (/^i am reaching out to explore potential synergies$/i.test(phrase)) return 'i am writing about possible teamwork';
  const ORG = {
    'as organizations navigate the': 'as organizations face',
    'as organizations continue to navigate': 'as organizations continue to operate in',
    'as organizations look to the future': 'as organizations plan ahead',
    'as organizations look towards the future': 'as organizations plan ahead',
    'as organizations move forward': 'as organizations grow',
    'as organizations stand on the brink': 'as organizations are close to',
    'as organizations embrace the': 'as organizations welcome',
    'as organizations embark on': 'as organizations start',
    'as organizations venture into': 'as organizations enter',
    'as organizations delve into': 'as organizations examine',
    'as organizations explore the': 'as organizations examine the',
    'as organizations step into': 'as organizations enter',
  };
  return ORG[phrase.toLowerCase()] || undefined;
}

export function findIssues(text, slop) {
  if (!text || !text.trim()) return [];
  const issues = rules(text);
  if (slop) {
    for (const match of slop.match(text)) {
      const covered = issues.some((issue) => issue.from < match.to && issue.to > match.from);
      if (covered) continue;
      const phrase = text.slice(match.from, match.to).trim();
      if (!phrase) continue;
      const key = cleanPhrase(phrase);
      // "Here's the thing I bought…" is literal; the rhetorical use is
      // followed by punctuation or a capitalised clause, not a lowercase one.
      if (key === "here's the thing" && /^[A-Za-z]/.test(text.slice(match.to).trimStart())) continue;
      // Judge the sentence, not the whole paragraph: short sentences are
      // noisy, while a long sentence gives a stock phrase room to stand out.
      const words = wordCount(sentenceAt(text, match.from, match.to));
      if (words <= 7 && SOFT_PHRASES.has(key)) continue;
      if (words <= 5 && (match.depth || 1) <= 2 && !STRONG_PHRASES.has(key)) continue;
      // Lookup order: hand-curated dict, generated replacements for the whole
      // phrase list, general pattern transforms, then the generic cut.
      const value = key in SLOP_REPLACEMENTS ? SLOP_REPLACEMENTS[key]
        : slop.replacements?.[key] ?? patternReplacement(phrase);
      if (value !== undefined && value !== null) {
        issues.push({
          from: match.from, to: match.to, kind: 'slop', title: 'AI cliché',
          message: value
            ? `“${phrase}” is a cliché. Try “${keepCase(phrase, value)}” instead.`
            : `“${phrase}” is a cliché and adds nothing. Cut it.`,
          replacements: value ? [keepCase(phrase, value)] : [],
          remove: !value, text: text.slice(match.from, match.to),
        });
      } else {
        issues.push({
          from: match.from, to: match.to, kind: 'slop', title: 'AI cliché',
          message: `“${phrase}” is on the Proofline cliché list. Rewrite the sentence or choose your own wording.`,
          replacements: [], remove: true, text: text.slice(match.from, match.to),
        });
      }
    }
  }
  return prune(issues);
}

import nspell from 'nspell';

const TOTAL = 554848;
let gotBytes = 0;
async function read(ext) {
  const result = await fetch('/english.' + ext);
  if (!result.ok || !result.body) throw new Error('Dictionary unavailable');
  const total = Number(result.headers.get('content-length')) || TOTAL;
  const reader = result.body.getReader();
  const chunks = [];
  let got = 0;
  for (;;) {
    const {done, value} = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.length;
    gotBytes += value.length;
    self.postMessage({engineProgress: Math.min(1, gotBytes / TOTAL)});
  }
  const bytes = new Uint8Array(got);
  let at = 0;
  for (const chunk of chunks) { bytes.set(chunk, at); at += chunk.length; }
  return new TextDecoder().decode(bytes);
}
const dictionary = Promise.all([read('aff'), read('dic')]).then(([aff,dic]) => {
  self.postMessage({engineProgress: 1});
  return nspell(aff,dic);
});
const common = {
  teh:'the', ths:'this', taht:'that', dont:"don't", isnt:"isn't", wontt:"won't", alot:'a lot',
  adn:'and', becuase:'because', abotu:'about', wich:'which', tehre:'there', recieve:'receive',
  woudl:'would', coudl:'could', shoudl:'should', youre:"you're", yuo:'you', im:"I'm",
  thier:'their', sned:'send', fotn:'font', definately:'definitely', seperate:'separate', occured:'occurred',
  untill:'until', wierd:'weird', freind:'friend', beleive:'believe', tommorow:'tomorrow', accomodate:'accommodate',
  adress:'address', goverment:'government', enviroment:'environment', embarass:'embarrass', neccessary:'necessary',
  succesful:'successful', publically:'publicly', refered:'referred', existance:'existence', occurence:'occurrence',
  independant:'independent', maintainance:'maintenance', calender:'calendar', wich:'which', whihc:'which',
  waht:'what', hte:'the', jsut:'just', realy:'really', probly:'probably', diffrent:'different', intresting:'interesting',
  comming:'coming', writting:'writing', writen:'written', grammer:'grammar', exelent:'excellent',
  recieved:'received', harras:'harass', amongstt:'amongst', colourr:'colour',
  organisaion:'organisation', enviorment:'environment',
};
// The bundled dictionary is en-US: British spellings (colour, organisation,
// amongst…) are missing and get flagged with nonsense suggestions. Accept a
// word when a British→US variant, or a known extra word, is correct.
const EXTRA = new Set([
  'amongst', 'amidst', 'whilst', 'grey', 'learnt', 'spelt', 'dreamt', 'pyjamas', 'pyjama',
  'aluminium', 'aeroplane', 'cheque', 'cheques', 'kerb', 'kerbs', 'storey', 'storeys',
  'mould', 'moulds', 'moulded', 'moulding', 'plough', 'ploughs', 'ploughed', 'ploughing',
  'draught', 'draughts', 'manoeuvre', 'manoeuvres', 'manoeuvred', 'manoeuvring',
  'ageing', 'queueing', 'mum', 'mums',
  'defence', 'licence', 'offence', 'practise', 'sceptical', 'whisky', 'leant', 'spilt',
  'spoilt', 'misspelt', 'manoeuvrable', 'greyed', 'greying', 'greyish', 'greys',
  'fulfil', 'enrol', 'distil', 'instil', 'marvellous',
]);
function correct(spell, word) {
  const w = word.replaceAll('’', "'");
  if (spell.correct(w)) return true;
  const lower = w.toLowerCase();
  if (EXTRA.has(lower)) return true;
  if (lower.endsWith("'ve") && spell.correct(lower.slice(0, -3))) return true;
  const variants = [
    lower.replace(/our/g, 'or'),
    lower.replace(/isations/g, 'izations').replace(/isation/g, 'ization'),
    lower.replace(/ise/g, 'ize'),
    lower.replace(/yse/g, 'yze'),
    lower.replace(/ae/g, 'e'),
    lower.replace(/oe/g, 'e'),
    lower.replace(/re$/, 'er'),
    lower.replace(/logue$/, 'log'),
    lower.replace(/ll(?=[aeiou])/g, 'l'),
    lower.replace(/ll(ed|ing|er|est|ment|y)/g, 'l$1'),
    lower.replace(/l$/, 'll'),
    lower.replace(/ce$/, 'se'),
    lower.replace(/se$/, 'ce'),
    lower.replace(/^scept/, 'skept'),
  ];
  return variants.some((v) => v !== lower && spell.correct(v));
}
const letters = "abcdefghijklmnopqrstuvwxyz'";
// Every string one edit away (delete, swap, replace, insert), checked against the dictionary.
function near(word, spell) {
  const out = new Set();
  const w = word.toLowerCase();
  const test = (s) => { if (s && s !== w && spell.correct(s)) out.add(s); };
  for (let i = 0; i <= w.length; i++) {
    const l = w.slice(0, i), r = w.slice(i);
    if (r) test(l + r.slice(1));
    if (r.length > 1) test(l + r[1] + r[0] + r.slice(2));
    for (const c of letters) { if (r) test(l + c + r.slice(1)); test(l + c + r); }
  }
  return out;
}
function distance(a, b) {
  const d = Array.from({length: a.length + 1}, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i-1][j] + 1, d[i][j-1] + 1, d[i-1][j-1] + (a[i-1] === b[j-1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i-1] === b[j-2] && a[i-2] === b[j-1]) d[i][j] = Math.min(d[i][j], d[i-2][j-2] + 1);
  }
  return d[a.length][b.length];
}
function best(spell, word) {
  const lower = word.toLowerCase();
  const plain = word.replaceAll('’', "'");
  const known = Object.hasOwn(common, lower) ? [common[lower]] : [];
  const pool = new Set([...known, ...near(plain, spell), ...spell.suggest(plain)]);
  // Trailing-stem candidates ("amongst" -> "among") outrank distant words.
  for (let k = 1; k <= 3 && plain.length > k; k++) {
    const stem = plain.slice(0, -k);
    if (spell.correct(stem)) pool.add(stem);
  }
  // British forms of candidates + near EXTRA words, so a British typo can
  // land on a British spelling ("colourr" -> "colour", not "color").
  const britVariants = (s) => [
    s.replace(/or(?=[aeiou]|$)/g, 'our'),
    s.replace(/ization/g, 'isation').replace(/ize/g, 'ise'),
    s.replace(/er$/, 're'),
    s.replace(/gray/g, 'grey'),
  ];
  for (const s of [...pool]) for (const v of britVariants(s.toLowerCase())) if (v !== s) pool.add(v);
  for (const extra of EXTRA) if (distance(lower, extra) <= 2) pool.add(extra);
  const key = plain.toLowerCase();
  const scored = [...pool].map((s) => {
    const t = s.toLowerCase();
    // Cheapest edits first; a kept first letter, same sound-alike length and an exact common-typo hit all help.
    let score = distance(key, t) * 10 + Math.abs(t.length - key.length);
    if (t[0] !== key[0]) score += 6;
    if (known.includes(s)) score -= 40;
    if (/^[A-Z]/.test(s) && !/^[A-Z]/.test(word)) score += 4;
    return [s, score];
  }).sort((x, y) => x[1] - y[1]).map(([s]) => s);
  const cased = (s) => /^[A-Z][a-z]/.test(word) && /^[a-z]/.test(s) ? s[0].toUpperCase() + s.slice(1) :
    /^[A-Z]+$/.test(word) && word.length > 1 ? s.toUpperCase() : s;
  return [...new Set(scored.map(cased))];
}
self.onmessage = async ({data}) => {
  try {
    const spell = await dictionary;
    const {words, word, fix, id} = data;
    if (words) {
      const errors = words.filter((w) => !correct(spell, w));
      self.postMessage({errors, id});
    } else if (fix) {
      // Fix-all safety gate: only auto-apply a top suggestion that is a known
      // common typo, or within one edit with the same first letter — and
      // never a capitalised proper noun for a lowercase word.
      const DENY_FIX = new Set(['cumming']);
      const fixes = Object.fromEntries(fix.map((w) => {
        if (correct(spell, w)) return [w, null];
        const top = best(spell, w)[0] || null;
        if (!top || DENY_FIX.has(top.toLowerCase())) return [w, null];
        const known = Object.hasOwn(common, w.toLowerCase());
        const safe = known || (distance(w.toLowerCase(), top.toLowerCase()) <= 1
          && top[0].toLowerCase() === w[0].toLowerCase()
          && !(/^[A-Z]/.test(top) && !/^[A-Z]/.test(w)));
        return [w, safe ? top : null];
      }));
      self.postMessage({fixes, id});
    } else {
      self.postMessage({suggestions: best(spell, word).slice(0, 5), id});
    }
  } catch {
    self.postMessage({error:true});
  }
};

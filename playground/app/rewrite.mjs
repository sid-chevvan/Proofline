const PHRASES = [
  [/\bin today[’']s (?:[\w-]+ )*(?:world|age|landscape|era|environment|marketplace|economy),?\s*/gi,
    (match, offset, whole) => String(whole).trim().toLowerCase() === match.trim().toLowerCase() ? 'Today' : ''],
  [/\bfast-paced\s+/gi, ''],
  [/\bit (?:is|’s|'s) (?:important|worth) (?:to note|noting) that\s*/gi, ''],
  [/\bneedless to say,?\s*/gi, ''],
  [/\bat the end of the day\b/gi, 'in the end'],
  [/\bdue to the fact that\b/gi, 'because'],
  [/\bin order to\b/gi, 'to'],
  [/\bat (?:this|the present) (?:point in time|time)\b/gi, 'now'],
  [/\bin the near future\b/gi, 'soon'],
  [/\bin the realm of\b/gi, 'in'],
  [/\ba (?:myriad|plethora) of\b/gi, 'many'],
  [/\b(?:myriad|plethora) of\b/gi, 'many'],
  [/\bmyriad\b/gi, 'many'],
  [/\bplethora\b/gi, 'many'],
  [/\ba variety of\b/gi, 'many'],
  [/\bthe implementation of\b/gi, ''],
  [/\bthe utilization of\b/gi, 'using'],
  [/\butilization of\b/gi, 'using'],
  [/\butiliz(e|es|ed|ing)\b/gi, (m, suffix) => ({ e: 'use', es: 'uses', ed: 'used', ing: 'using' })[suffix]],
  [/\bthe optimization of\b/gi, 'optimizing'],
  [/\bfacilitate a reduction in\b/gi, 'reduce'],
  [/\bfacilitate\b/gi, 'help'],
  [/\boperational inefficiencies\b/gi, 'waste'],
  [/\b(is|are) passionate about (?:leveraging|using)\b/gi, (m, verb) => verb.toLowerCase() === 'is' ? 'wants to use' : 'want to use'],
  [/\bunprecedented value\b/gi, 'value'],
  [/\bfor stakeholders\b/gi, 'for the people involved'],
  [/\bstakeholders\b/gi, 'people involved'],
  [/\bcutting-edge\b/gi, 'new'],
  [/\bunlock\b/gi, 'create'],
  [/\bseamless\b/gi, 'smooth'],
  [/\bleveraging\b/gi, 'using'],
  [/\bleveraged\b/gi, 'used'],
  [/\bleverages\b/gi, 'uses'],
  [/\bleverage\b/gi, 'use'],
  [/\bour synergies\b/gi, 'teamwork'],
  [/\bsynergies\b/gi, 'teamwork'],
  [/\bsynergy\b/gi, 'teamwork'],
  [/\bfoster innovation\b/gi, 'support new ideas'],
  [/\bdrive innovation\b/gi, 'support new ideas'],
  [/\bfoster\b/gi, 'support'],
  [/\belevate\b/gi, 'improve'],
  [/\bcrucial\b/gi, 'important'],
  [/\bpivotal\b/gi, 'key'],
  [/\brobust\b/gi, 'strong'],
  [/\bnavigate\b/gi, 'handle'],
  [/\bdelve into\b/gi, 'explore'],
  [/\btapestry of\b/gi, 'mix of'],
  [/\btestament to\b/gi, 'sign of'],
  [/\bgame-changer\b/gi, 'big change'],
  [/\bparadigm shift\b/gi, 'major change'],
  [/\bcomprehensive\b/gi, 'complete'],
  [/\bmultifaceted\b/gi, 'complex'],
  [/\bholistic\b/gi, 'complete'],
  [/\bempower\b/gi, 'help'],
  [/\boverall (user experience|experience)\b/gi, '$1'],
  [/\btheir going to\b/gi, 'they’re going to'],
  [/\btheir (coming|trying|planning|looking) to\b/gi, 'they’re $1 to'],
  [/\btheir working on\b/gi, 'they’re working on'],
  [/\byour (welcome|right|the|a)\b/gi, 'you’re $1'],
  [/\byour (going|coming|trying|planning|looking) to\b/gi, 'you’re $1 to'],
  [/\byour working on\b/gi, 'you’re working on'],
];

const STOP = new Set([
  'the', 'and', 'but', 'for', 'nor', 'yet', 'with', 'from', 'into', 'over', 'under',
  'this', 'that', 'these', 'those', 'there', 'their', 'they', 'them', 'our', 'ours',
  'you', 'your', 'yours', 'his', 'her', 'hers', 'its', 'who', 'whom', 'whose', 'what',
  'when', 'where', 'why', 'how', 'all', 'any', 'both', 'each', 'few', 'more', 'most',
  'other', 'some', 'such', 'only', 'own', 'same', 'than', 'too', 'very', 'can', 'will',
  'just', 'should', 'would', 'could', 'must', 'may', 'might', 'shall', 'have', 'has',
  'had', 'having', 'does', 'did', 'doing', 'been', 'being', 'was', 'were', 'are', 'is',
  'am', 'not', 'out', 'off', 'again', 'once', 'here', 'now', 'then', 'also', 'about',
  'after', 'before', 'because', 'while', 'during', 'through', 'between', 'within',
]);

const SLOP = new Set([
  'leverage', 'leveraging', 'synergy', 'synergies', 'seamless', 'crucial', 'pivotal',
  'tapestry', 'delve', 'testament', 'realm', 'myriad', 'plethora', 'foster', 'elevate',
  'unlock', 'cutting-edge', 'fast-paced', 'robust', 'holistic', 'comprehensive',
  'multifaceted', 'game-changer', 'paradigm', 'navigate', 'empower', 'stakeholder',
  'stakeholders', 'transformative', 'innovative', 'revolutionize', 'unprecedented',
]);

function keepCase(match, replacement) {
  if (!replacement) return replacement;
  if (match.length > 1 && match === match.toUpperCase()) return replacement.toUpperCase();
  if (match[0] === match[0].toUpperCase()) return replacement[0].toUpperCase() + replacement.slice(1);
  return replacement;
}

export function cleanRewrite(raw) {
  let text = String(raw || '').trim()
    .replace(/^```(?:\w+)?\s*|\s*```$/g, '')
    .replace(/^(?:(?:sure|certainly|of course)[,!.\s-]+)?here(?:'s| is)\s+[^:\n]{0,80}:\s*/i, '')
    .replace(/^(?:rewritten|revised|shortened|simplified)(?:\s+(?:version|sentence))?\s*[:\-]\s*/i, '')
    .replace(/^(?:rewrite|revised|output|answer)\s*:\s*/i, '');
  text = text.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean)[0] || text;
  text = text.split('\n').map((part) => part.trim()).filter(Boolean)[0] || text;
  text = text
    .replace(/^["“”'‘’]+|["“”'‘’]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  for (const [re, replacement] of PHRASES) {
    text = text.replace(re, (...args) => {
      const match = args[0];
      const value = typeof replacement === 'function' ? replacement(...args) : match.replace(re, replacement);
      return value ? keepCase(match, value) : '';
    });
  }
  text = text.replace(/\b(a|an)\s+([a-z][a-z’'-]*)/gi, (match, article, word) => {
    const vowel = /^[aeiou]/i.test(word) && !/^(uni|use|user|usual|one|eu|uk)/i.test(word);
    const silent = /^(hour|honest|honor|heir)/i.test(word);
    const spoken = /^(NASA|NATO|UNESCO|UNICEF|SCUBA|LASER|RADAR|FAQ)$/i.test(word);
    const acronym = !spoken && /^[A-Z]{2,}/.test(word) && /^[AEFHILMNORSX]/.test(word);
    return (vowel || silent || acronym ? 'an ' : 'a ') + word;
  });
  text = text
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/^[,;:\s]+/, '')
    .replace(/\s+$/g, '')
    .trim();
  if (text && /[a-z]/.test(text[0])) text = text[0].toUpperCase() + text.slice(1);
  return text;
}

function contentWords(text) {
  return new Set((String(text || '').toLowerCase().match(/[a-z][a-z’'-]*/g) || [])
    .filter((word) => word.length > 2 && !STOP.has(word)));
}

function overlap(before, after) {
  const a = contentWords(cleanRewrite(before));
  const b = contentWords(cleanRewrite(after));
  if (!a.size || !b.size) return 1;
  let shared = 0;
  for (const word of a) if (b.has(word)) shared++;
  return shared / (a.size + b.size - shared);
}

export function validateRewrite(original, rewrite) {
  const text = String(rewrite || '').trim();
  if (!text) return { ok: false, reason: 'The model returned an empty sentence. Try again.' };
  if (/^(original|rewrite|revised|paraphrase)\s*:/i.test(text) || /\n\s*(original|rewrite|revised)\s*:/i.test(text)) {
    return { ok: false, reason: 'The model repeated the prompt. Try again.' };
  }
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length < 2) return { ok: false, reason: 'The rewrite is too short. Try again.' };
  const ratio = text.length / Math.max(1, original.length);
  if (ratio > 2) return { ok: false, reason: 'The rewrite is much longer than the original. Try again.' };
  if (contentWords(cleanRewrite(original)).size > 2 && overlap(original, text) < 0.35) {
    return { ok: false, reason: 'The model changed the meaning. Try again.' };
  }
  const numbers = new Set((original.match(/\b\d[\d.,%/:-]*\b/g) || []));
  const missing = [...numbers].filter((n) => !text.includes(n));
  const first = original.trim().split(/\s+/)[0] || '';
  const names = [...new Set((original.match(/\b[A-Z][a-z]{2,}\b/g) || []))].filter((name) => name !== first);
  const lostNames = names.filter((name) => !text.includes(name));
  const warnings = [];
  if (missing.length) warnings.push(`Keep the number${missing.length === 1 ? '' : 's'}: ${missing.join(', ')}`);
  if (lostNames.length) warnings.push(`Check the name${lostNames.length === 1 ? '' : 's'}: ${lostNames.join(', ')}`);
  const articles = (value) => (cleanRewrite(value).match(/\b(the|a|an)\b/gi) || []).map((word) => word.toLowerCase());
  const beforeArticles = articles(original);
  const afterArticles = articles(text);
  if (beforeArticles.filter((word) => word === 'the').length !== afterArticles.filter((word) => word === 'the').length) {
    warnings.push('Check the articles: “the” changed.');
  }
  return {
    ok: true,
    unchanged: text.toLowerCase() === original.toLowerCase(),
    warnings,
    hits: slopHits(text),
  };
}

export function chooseRewrite(original, generated, mode = 'rewrite') {
  const candidates = [];
  for (const [source, raw] of [['model', generated], ['rules', original]]) {
    if (source === 'model' && /^(original|rewrite|revised|paraphrase)\s*:/i.test(String(raw || ''))) continue;
    const text = cleanRewrite(raw);
    if (!text) continue;
    const check = validateRewrite(original, text);
    if (!check.ok) continue;
    candidates.push({ ...check, text, source });
  }
  if (!candidates.length) return null;
  const changed = candidates.filter((candidate) => !candidate.unchanged);
  // No changed candidate is a failure, not a response: never present an
  // unchanged echo (model copy or no-op rules) as a rewrite.
  if (!changed.length) return null;
  const safe = changed.filter((candidate) => !candidate.hits.length && !candidate.warnings.length);
  if (safe.length) {
    if (mode === 'shorter') safe.sort((a, b) => a.text.length - b.text.length);
    return safe[0];
  }
  const clean = changed.filter((candidate) => !candidate.hits.length);
  if (clean.length) {
    if (mode === 'shorter') clean.sort((a, b) => a.text.length - b.text.length);
    return clean[0];
  }
  changed.sort((a, b) => a.hits.length - b.hits.length || a.text.length - b.text.length);
  return changed[0];
}

export function slopHits(text) {
  return [...new Set((String(text || '').toLowerCase().match(/\b[a-z][a-z-]*\b/g) || []).filter((w) => SLOP.has(w)))];
}

export function diffWords(before, after) {
  const a = String(before || '').match(/\s+|[^\s]+/g) || [];
  const b = String(after || '').match(/\s+|[^\s]+/g) || [];
  if (a.length > 240 || b.length > 240) return [{ type: 'same', text: after }];
  const rows = a.length + 1;
  const cols = b.length + 1;
  const table = Array.from({ length: rows }, () => new Uint16Array(cols));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }
  const out = [];
  const push = (type, text) => {
    const last = out[out.length - 1];
    if (last && last.type === type) last.text += text;
    else out.push({ type, text });
  };
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { push('same', a[i]); i++; j++; }
    else if (table[i + 1][j] >= table[i][j + 1]) { push('del', a[i]); i++; }
    else { push('add', b[j]); j++; }
  }
  while (i < a.length) push('del', a[i++]);
  while (j < b.length) push('add', b[j++]);
  return out;
}

export function sentenceRange(doc, pos) {
  const size = doc.content.size;
  const at = Math.max(0, Math.min(Number(pos) || 0, size));
  const $pos = doc.resolve(at);
  const parent = $pos.parent;
  if (!parent.isTextblock) return null;
  const start = $pos.start();
  const text = parent.textBetween(0, parent.content.size, '\n', '\ufffc');
  if (!text.trim()) return null;
  const offset = Math.max(0, Math.min(text.length, at - start));
  let from = 0;
  let i = Math.min(offset, text.length) - 1;
  if (i >= 0 && /[.!?…]/.test(text[i])) i--;
  for (; i >= 0; i--) {
    if (/[.!?…]/.test(text[i]) && (!text[i + 1] || /\s/.test(text[i + 1]))) {
      from = i + 1;
      break;
    }
  }
  let to = text.length;
  if (offset > 0 && /[.!?…]/.test(text[offset - 1])) {
    to = offset;
  } else {
    for (let j = Math.max(0, offset); j < text.length; j++) {
      if (/[.!?…]/.test(text[j]) && (!text[j + 1] || /\s/.test(text[j + 1]))) {
        to = j + 1;
        break;
      }
    }
  }
  while (from < to && /\s/.test(text[from])) from++;
  while (to > from && /\s/.test(text[to - 1])) to--;
  if (to - from < 2) return null;
  return { from: start + from, to: start + to, text: text.slice(from, to) };
}

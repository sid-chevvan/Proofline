// The cliché list behind the Proofline font. The font embeds these phrases as
// contextual alternates; here we expand the templates and match them in plain
// text so autofill can avoid them and the proofreader can point at them.

const TOKEN = /\p{L}[\p{L}\p{N}]*(?:['’]\p{L}[\p{L}\p{N}]*)*|\p{N}+|[\p{P}\p{S}]/gu;
const TEMPLATE = /\{([^{}]*)\}/g;
const MAX_EXPANSIONS = 50000;

const norm = (s) => s.replaceAll('’', "'").toLowerCase();

function expand(line) {
  let parts = [''];
  let index = 0;
  for (const match of line.matchAll(TEMPLATE)) {
    const literal = line.slice(index, match.index);
    const choices = match[1].split('|').map((s) => s.trim()).filter(Boolean);
    parts = parts.flatMap((part) => choices.map((choice) => part + literal + choice));
    index = match.index + match[0].length;
    if (parts.length > MAX_EXPANSIONS) return parts.slice(0, MAX_EXPANSIONS);
  }
  const tail = line.slice(index);
  return parts.map((part) => part + tail);
}

export function tokenize(text) {
  const tokens = [];
  for (const match of text.matchAll(TOKEN)) {
    tokens.push({ text: norm(match[0]), from: match.index, to: match.index + match[0].length });
  }
  return tokens;
}

export function phrasesFrom(lines) {
  const phrases = new Set();
  for (const line of lines) {
    if (!line.trim()) continue;
    for (const phrase of expand(line.trim())) {
      const clean = phrase.replace(/\s+/g, ' ').trim();
      if (clean) phrases.add(clean);
    }
  }
  return [...phrases];
}

// Cues the font flags in its demo and a few close variants that are not in
// the mined lists yet. Keep this short and high-signal.
export const EXTRA_PHRASES = [
  'let that sink in',
  'let that sink in for a moment',
  'let that sink in for a second',
  'highlight the importance of',
  'highlights the importance of',
  'highlighting the importance of',
  'underscore the importance of',
  'underscores the importance of',
  'underscoring the importance of',
  'emphasize the importance of',
  'emphasizes the importance of',
  'reinforce the importance of',
  'reinforces the importance of',
  'illustrate the importance of',
  'illustrates the importance of',
  'a double-edged sword',
  'a stark reminder',
  'the bottom line',
  'at the end of the day',
  'in the grand scheme of things',
  'more than just a',
  'at the forefront of',
  'a new era of',
  'a significant leap forward',
  'a world of possibilities',
  'the future is now',
  'the future is here',
  'level up your',
  'a win-win situation',
  'a treasure trove of',
  'hidden gem',
  'bustling metropolis',
  'nestled in the heart of',
];

// Phrases whose literal use is at least as common as the rhetorical one.
// The font keeps them (its contextual rules are stricter); the editor drops
// them so plain literal prose is not flagged.
const EDITOR_EXCLUDE = new Set(['buckle up', 'read that again', 'the best part', 'the takeaway',
  'moreover', 'moreover,', 'furthermore', 'furthermore,', 'additionally', 'additionally,']);

const cleanPhrase = (phrase) => norm(phrase).replace(/\s+/g, ' ').trim();

// Normal English that also appears in the mined lists. These are only worth a
// note in a longer sentence, where the context makes the stock phrase clear.
export const SOFT_PHRASES = new Set([
  'in the midst of', 'amidst the', 'at first glance', 'without a doubt',
  'a closer look at', 'the question remains', 'one thing is clear',
  'a sense of belonging', 'the intersection of', 'at the intersection of',
  'at the crossroads of', 'the beauty of', 'is no exception',
  'in stark contrast', 'more than ever', 'now more than ever', 'here to stay',
  'in a nutshell', 'the short answer', 'the long answer', 'short answer',
  'long answer', 'the truth is', 'the reality is', 'the problem is',
  'the answer is', 'the key is', 'the takeaway', 'the key takeaway',
  'the best part', 'the good news', 'the bad news', 'the bottom line',
  'bottom line', 'the key is to', 'a wide range of', 'a multitude of',
  'a wealth of', 'a large number of', 'a great deal of', 'a majority of',
].map(cleanPhrase));

// High-signal phrases that are still worth flagging in a short sentence.
export const STRONG_PHRASES = new Set([
  ...EXTRA_PHRASES,
  'a game-changer', 'game-changer', 'game-changing', 'a double-edged sword',
  'a stark reminder', 'a testament to', 'a myriad of', 'a plethora of',
  "in today's fast-paced world", "in today's digital age",
  'it is important to note that', "it's important to note that",
  'it is worth noting that', 'needless to say', 'at the end of the day',
  'unlock the power', 'unlock the potential', 'let that sink in',
].map(cleanPhrase));

// Aho-Corasick over tokens, so a few thousand phrases match in microseconds.
// `replacements` maps normalized phrase -> plain rewrite (generated offline
// for the whole phrase list; hand-curated entries in writing-rules win).
export function buildMatcher(lines, replacements = null) {
  const replacementMap = {};
  if (replacements) {
    for (const [phrase, value] of Object.entries(replacements)) {
      // Load-time guard: never offer a non-Latin-script "replacement".
      if (typeof value === 'string' && value && !/[^\x00-\xFF’‘“”–—…]/.test(value)) {
        replacementMap[norm(phrase)] = value;
      }
    }
  }
  const phrases = phrasesFrom([...lines, ...EXTRA_PHRASES])
    .filter((phrase) => !EDITOR_EXCLUDE.has(norm(phrase)));
  const root = { next: new Map(), out: null, depth: 0, fail: null };
  for (const phrase of phrases) {
    const tokens = tokenize(phrase);
    if (!tokens.length) continue;
    let node = root;
    for (const token of tokens) {
      let child = node.next.get(token.text);
      if (!child) {
        child = { next: new Map(), out: null, depth: node.depth + 1, fail: null };
        node.next.set(token.text, child);
      }
      node = child;
    }
    (node.out ||= []).push(phrase);
  }
  const queue = [...root.next.values()];
  for (const node of queue) node.fail = root;
  for (let i = 0; i < queue.length; i++) {
    const node = queue[i];
    for (const [token, child] of node.next) {
      let fail = node.fail;
      while (fail && !fail.next.has(token)) fail = fail.fail;
      child.fail = fail ? fail.next.get(token) : root;
      if (child.fail === child) child.fail = root;
      queue.push(child);
    }
  }

  function scan(text, firstOnly) {
    const tokens = tokenize(text);
    const found = [];
    let node = root;
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i].text;
      while (node !== root && !node.next.has(token)) node = node.fail;
      node = node.next.get(token) || root;
      for (let hit = node; hit && hit !== root; hit = hit.fail) {
        if (!hit.out) continue;
        for (const phrase of hit.out) {
          found.push({ from: tokens[i - hit.depth + 1].from, to: tokens[i].to, phrase, depth: hit.depth });
          if (firstOnly) return found;
        }
      }
    }
    return found;
  }

  return {
    phrases,
    replacements: replacementMap,
    has: (text) => scan(text, true).length > 0,
    match(text) {
      const found = scan(text, false);
      found.sort((a, b) => a.from - b.from || b.to - a.to);
      const out = [];
      let end = -1;
      for (const hit of found) {
        if (hit.from < end) continue;
        out.push(hit);
        end = hit.to;
      }
      return out;
    },
  };
}

// Strong single-word cues. The phrase matcher covers the rest.
export const SLOP_WORDS = new Set([
  'delve', 'delves', 'delved', 'delving', 'tapestry', 'leverage', 'leverages',
  'leveraged', 'leveraging', 'seamless', 'seamlessly', 'pivotal', 'myriad',
  'plethora', 'realm', 'unleash', 'unleashing', 'revolutionize', 'revolutionizing',
  'transformative', 'game-changer', 'synergy', 'synergies', 'holistic',
  'actionable', 'impactful', 'nestled', 'bustling', 'multifaceted', 'streamline',
  'streamlines', 'streamlined', 'streamlining', 'empower', 'empowers', 'empowered',
  'empowering', 'supercharge', 'turbocharge', 'elevate', 'elevates', 'elevated',
  'elevating', 'foster', 'fosters', 'fostered', 'fostering', 'harness',
  'harnesses', 'harnessed', 'harnessing', 'unlock', 'unlocks', 'unlocked',
  'unlocking', 'paradigm', 'cutting-edge', 'state-of-the-art', 'best-in-class',
]);

async function readJson(response, onFrac) {
  if (!response.ok || !response.body) throw new Error('Style model unavailable');
  const total = Number(response.headers.get('content-length')) || 0;
  const reader = response.body.getReader();
  const chunks = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.length;
    if (total) onFrac(got / total);
  }
  const bytes = new Uint8Array(got);
  let at = 0;
  for (const chunk of chunks) { bytes.set(chunk, at); at += chunk.length; }
  return { data: JSON.parse(new TextDecoder().decode(bytes)), bytes: got, total: total || got };
}

let loaded;
export function loadSlop() {
  if (loaded) return loaded;
  loaded = (async () => {
    const { setEnginePart, failEngine } = await import('./engine.mjs');
    try {
      const modelRes = await fetch('/slop-model.json');
      const replRes = await fetch('/replacements.json').catch(() => null);
      const modelTotal = Number(modelRes.headers.get('content-length')) || 105490;
      const replTotal = replRes ? (Number(replRes.headers.get('content-length')) || 484616) : 0;
      const allTotal = modelTotal + replTotal;
      let gotAll = 0;
      const model = await readJson(modelRes, (frac) => setEnginePart('slop', (gotAll + frac * modelTotal) / allTotal));
      gotAll += model.bytes;
      let replacements = null;
      if (replRes) {
        try {
          replacements = (await readJson(replRes, (frac) => setEnginePart('slop', (gotAll + frac * replTotal) / allTotal))).data;
        } catch { replacements = null; }
      }
      setEnginePart('slop', 1);
      return buildMatcher(model.data.phrases || [], replacements);
    } catch {
      failEngine('slop');
      return buildMatcher([]);
    }
  })();
  return loaded;
}

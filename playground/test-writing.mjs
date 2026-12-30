import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildMatcher } from './app/slop.mjs';
import { findIssues } from './app/writing-rules.mjs';
import { buildModel, complete, textFromJson } from './app/autofill.mjs';
import { chooseRewrite, cleanRewrite, diffWords, sentenceRange, slopHits, validateRewrite } from './app/rewrite.mjs';
import { messagesFor, promptFor } from './app/rewrite-prompt.mjs';

const lines = [];
for (const name of ['phrases.txt', 'cues.txt', 'mined.txt']) {
  for (const line of readFileSync(new URL('../source/' + name, import.meta.url), 'utf8').split('\n')) {
    if (line.trim()) lines.push(line.trim());
  }
}
const slop = buildMatcher(lines);
const fixes = (text) => findIssues(text, slop).map((issue) => [issue.text, issue.replacements, issue.remove]);
const grammarOnly = (text) => findIssues(text, null).map((issue) => [issue.text, issue.replacements, issue.remove]);

test('cliché matcher finds the font cues and leaves plain prose alone', () => {
  assert.equal(slop.has('Let that sink in.'), true);
  assert.equal(slop.has("In today's fast-paced world, teams need to move."), true);
  assert.equal(slop.has('The cat sat on the mat.'), false);
  assert.ok(slop.match("we must delve into the intricacies of the problem").length > 0);
});

test('grammar rules are precise and preserve sentence case', () => {
  assert.deepEqual(fixes('He dont know the the answer.'), [
    ['He dont', ['He doesn’t'], false],
    ['the the', ['the'], false],
  ]);
  assert.deepEqual(fixes('a apple and an user'), [
    ['a apple', ['an apple'], false],
    ['an user', ['a user'], false],
  ]);
  assert.deepEqual(fixes('could of gone'), [['could of', ['could’ve'], false]]);
  // Tone is preserved: contractions stay contractions, formal stays formal.
  assert.deepEqual(grammarOnly('She wasnt there.'), [['wasnt', ['wasn’t'], false]]);
  assert.deepEqual(grammarOnly('He do not know.'), [['He do not', ['He does not'], false]]);
  assert.deepEqual(grammarOnly("I'm gonna wanna kinda go"), []);
  assert.deepEqual(fixes('There is many reasons.'), [['There is many', ['There are many'], false]]);
  assert.deepEqual(fixes('more then that'), [['more then', ['more than'], false]]);
  assert.deepEqual(fixes('I am here and it is correct.'), []);
  assert.deepEqual(fixes('A university and an hour'), []);
  assert.deepEqual(grammarOnly('There are a few reasons.'), []);
  assert.deepEqual(grammarOnly('If he were here, we would start.'), []);
  assert.deepEqual(grammarOnly('A NASA dataset is ready.'), []);
  assert.deepEqual(grammarOnly('A university and an hour'), []);
  assert.deepEqual(grammarOnly('A historic result.'), []);
  assert.deepEqual(grammarOnly('An historic result.'), [['An historic', ['A historic'], false]]);
  assert.deepEqual(grammarOnly('He were happy.'), [['He were', ['He was'], false]]);
  // Noun uses of welcome/right are not autocorrected into you're.
  assert.deepEqual(grammarOnly('Your welcome mat is by the door.'), []);
  assert.deepEqual(grammarOnly('Your right hand hurts and your right to vote matters.'), []);
  assert.deepEqual(grammarOnly('Your welcome.'), [['Your welcome', ['You’re welcome'], false]]);
  // Reduplicated proper names are not "repeated words".
  assert.deepEqual(grammarOnly('Walla Walla is in Washington.'), []);
  assert.deepEqual(grammarOnly('the the cat'), [['the the', ['the'], false]]);
  // Emotional intensifiers survive the filler cut.
  assert.equal(findIssues('She is literally my favourite person in the whole world.', null)
    .some((i) => i.text.toLowerCase().includes('literally')), false);
  // Loose as verb before possessive object.
  assert.deepEqual(grammarOnly('Loose your keys again?'), [['Loose your', ['Lose your'], false]]);
  // No capitalization after ellipses.
  assert.deepEqual(grammarOnly('I want to play... at the same time today.'), []);
});

test('grammar additions are high precision', () => {
  assert.deepEqual(grammarOnly('Irregardless, your welcome.'), [
    ['Irregardless', ['Regardless'], false],
    ['your welcome', ['you’re welcome'], false],
  ]);
  assert.deepEqual(grammarOnly('There going to try and fix it.'), [
    ['There going to', ['They’re going to'], false],
    ['try and', ['try to'], false],
  ]);
  assert.deepEqual(grammarOnly("There's many reasons and less people."), [
    ["There's many", ['There are many'], false],
    ['less people', ['fewer people'], false],
  ]);
  assert.deepEqual(grammarOnly('The amount of people is high.'), [
    ['amount of people', ['number of people'], false],
  ]);
  assert.deepEqual(grammarOnly('These kind of tools are useful.'), [
    ['These kind of', ['These kinds of'], false],
  ]);
  assert.deepEqual(grammarOnly('We met Maya at the office.'), []);
  assert.deepEqual(grammarOnly('The cat sat on the mat.'), []);
  assert.deepEqual(grammarOnly('Their planning process is slow.'), []);
  assert.deepEqual(grammarOnly('Your working hours are long.'), []);
  assert.deepEqual(grammarOnly('Their going to win.'), [['Their going to', ['They’re going to'], false]]);
});

test('plain-language rules and the cliché list meet in one pass', () => {
  assert.deepEqual(fixes("In today's fast-paced world, we leverage tools."), [
    ["In today's fast-paced world", ['Today'], false],
    ['leverage', ['use'], false],
  ]);
  const slopOnly = findIssues('Let that sink in. The cat sat on the mat.', slop);
  assert.equal(slopOnly.length, 1);
  assert.equal(slopOnly[0].kind, 'slop');
  assert.equal(slopOnly[0].text, 'Let that sink in');
});

test('confusion pairs, agreement, and clarity rewrites', () => {
  assert.deepEqual(grammarOnly('its a cat'), [['its a', ['it’s a'], false]]);
  assert.deepEqual(grammarOnly('Your welcome.'), [['Your welcome', ['You’re welcome'], false]]);
  assert.deepEqual(grammarOnly('Their is a problem.'), [['Their is', ['There is'], false]]);
  assert.deepEqual(grammarOnly('Everyone are here.'), [['Everyone are', ['Everyone is'], false]]);
  assert.deepEqual(grammarOnly('We march on monday.'), [['monday', ['Monday'], false]]);
  assert.deepEqual(grammarOnly('We conducted an investigation.'), [
    ['conducted an investigation', ['did an investigation'], false],
  ]);
  assert.deepEqual(grammarOnly('In light of the fact that it rained, we stayed.'), [
    ['In light of the fact that', ['Because'], false],
  ]);
  assert.deepEqual(grammarOnly('It was a very good result.'), []);
  assert.deepEqual(grammarOnly('I really love this result very much.'), []);
  assert.deepEqual(grammarOnly('A sufficient number of tickets remain.'), [
    ['A sufficient number of', ['Enough'], false],
  ]);
  assert.deepEqual(grammarOnly('She made a purchase of tickets yesterday.'), [
    ['made a purchase of', ['bought'], false],
  ]);
  assert.deepEqual(grammarOnly('The bridge is in the process of being repaired.'), [
    ['in the process of', [], true],
  ]);
  const passive = findIssues('The report was written by the committee.', null);
  assert.equal(passive.length, 1);
  assert.equal(passive[0].title, 'Passive voice');
  assert.equal(passive[0].text, 'was written');
  const long = findIssues('This sentence keeps going with example after example and clause followed by clause until it finally reaches a point far beyond what most readers can hold in mind at once in the middle of a paragraph that refuses to end anywhere soon.', null);
  assert.ok(long.some((i) => i.title === 'Long sentence'));
});

test('disguised characters are offered their real letters', () => {
  const cyrillic = findIssues('Th\u0435 cat sat down.', null);
  assert.equal(cyrillic[0].title, 'Disguised characters');
  assert.deepEqual(cyrillic[0].replacements, ['The']);
  const zwsp = findIssues('a\u200bb testing', null);
  assert.equal(zwsp[0].title, 'Disguised characters');
  assert.deepEqual(zwsp[0].replacements, ['ab']);
  assert.deepEqual(grammarOnly('The cat sat.'), []);
  // A wholly non-Latin word is real language, not a disguise.
  assert.equal(findIssues('\u0410\u043B\u0435\u043A\u0441\u0435\u0439 wrote this.', null)
    .some((i) => i.title === 'Disguised characters'), false);
});

test('autocorrect rules: sentence capitalization and pronoun I', () => {
  assert.deepEqual(grammarOnly('the cat sat. then it slept.'), [
    ['t', ['T'], false],
    ['t', ['T'], false],
  ]);
  assert.deepEqual(grammarOnly('i think i\'m ready'), [
    ['i', ['I'], false],
    ["i'm", ["I'm"], false],
  ]);
  assert.deepEqual(grammarOnly('Use e.g. this one.'), []);
  assert.deepEqual(grammarOnly('Put it (i.e. the red one) here.'), []);
  assert.deepEqual(grammarOnly('Dr. smith agreed.'), []);
});

test('clichés carry plain replacements or a cut suggestion', () => {
  const found = findIssues('It was a hidden gem. As a rule of thumb, keep it simple.', slop);
  const byText = Object.fromEntries(found.map((i) => [i.text, i]));
  assert.deepEqual(byText['a hidden gem']?.replacements, ['a lesser-known place']);
  assert.deepEqual(byText['As a rule of thumb']?.replacements, ['Usually']);
  const cut = findIssues('Let that sink in.', slop);
  assert.equal(cut[0].remove, false);
  assert.deepEqual(cut[0].replacements, ['Consider that']);
  assert.equal(findIssues('Buckle up before I start the engine.', slop).some((i) => i.kind === 'slop'), false);
  assert.equal(findIssues("Here's the thing I bought yesterday.", slop).some((i) => i.kind === 'slop'), false);
  assert.ok(findIssues("Here's the thing: nobody tells you this.", slop).some((i) => i.kind === 'slop'));
  const announce = findIssues("We're excited to announce the greatest thing.", slop).find((i) => i.kind === 'slop');
  assert.deepEqual(announce?.replacements, ["We're announcing"]);
  // Pattern families: announce/share variants, filler-note cuts, today's
  // openers, and "we'll delve into" article openers keep their contraction.
  const share = findIssues("We're thrilled to share our news with everyone today.", slop).find((i) => i.kind === 'slop');
  assert.deepEqual(share?.replacements, ["We're announcing"]);
  const crucial = findIssues("It's worth noting that the bridge is closed today.", slop).find((i) => i.kind === 'slop');
  assert.deepEqual(crucial?.replacements, []);
  assert.equal(crucial?.remove, true);
  const today = findIssues("In today's digital world, teams ship software every day now.", slop).find((i) => i.kind === 'slop');
  assert.deepEqual(today?.replacements, ['Today, in the digital world']);
  const article = findIssues("In this blog post, we'll embark on a journey into the topic of bees.", slop).find((i) => i.kind === 'slop');
  assert.deepEqual(article?.replacements, ['In this blog post covers']);
  const anythingElse = findIssues('Is there anything else I can help with today?', slop).find((i) => i.kind === 'slop');
  assert.deepEqual(anythingElse?.replacements, ['Something else I can do']);
  assert.ok(slop.has('This wouldn’t have been possible without you.'));
  // Generated replacement map fills phrases the hand dictionary does not cover.
  const withGenerated = buildMatcher(lines, { 'move the needle': 'change anything' });
  const generated = findIssues('We need to move the needle today.', withGenerated).find((i) => i.kind === 'slop');
  assert.deepEqual(generated?.replacements, ['change anything']);
  assert.ok(slop.has('We take things to the next level.'));
  assert.ok(slop.has('The challenge lies in scaling this.'));
});

test('short sentences do not flag ordinary stock phrases as slop', () => {
  assert.deepEqual(findIssues('In the midst of change.', slop), []);
  assert.deepEqual(findIssues('Without a doubt this works.', slop), []);
  assert.deepEqual(findIssues('The report covers 3 areas in 2024.', slop), []);
  assert.equal(findIssues('This is a game-changer.', slop).length, 1);
  assert.equal(findIssues('Let that sink in.', slop).length, 1);
  assert.deepEqual(findIssues('This is fine. In the midst of change.', slop), []);
  assert.deepEqual(findIssues('This is fine. Without a doubt this works.', slop), []);
  assert.equal(findIssues('This is fine. This is a game-changer.', slop).length, 1);
  const game = findIssues('This is a game-changer.', slop)[0];
  assert.deepEqual(game.replacements, ['a big change']);
  assert.equal(game.remove, false);
  const cliche = findIssues('A hidden gem.', slop)[0];
  assert.deepEqual(cliche.replacements, ['A lesser-known place']);
  assert.equal(cliche.remove, false);
  const sink = findIssues('Let that sink in.', slop)[0];
  assert.deepEqual(sink.replacements, ['Consider that']);
  assert.equal(sink.remove, false);
  assert.equal(findIssues('An unheard phrase that is not in the list.', slop).length, 0);
});

const corpus = [
  'We show that the matrix is invertible exactly when the determinant is nonzero.',
  'The determinant is the signed volume scaling of the linear map.',
  'For a diagonal matrix the eigenvalues sit on the diagonal.',
  'The characteristic polynomial is det(lambda I - A).',
].join(' ');
const model = buildModel([corpus]);
const ask = (before, after = '') => complete({
  before, after, docText: corpus, docCaret: corpus.length, models: [model], slop,
});

test('completion uses the phrase bank, the page, and word endings', () => {
  assert.equal(ask('We').text, ' show that');
  assert.equal(ask('in ').text, 'the');
  assert.equal(ask('let x').text, ' be');
  assert.equal(ask('the determinant is').text, ' nonzero');
  assert.equal(ask('repre'), null);
});

test('completion disappears mid-block and after a sentence', () => {
  assert.equal(ask('We show', ' that the matrix is'), null);
  assert.equal(ask('Done. '), null);
});

test('completion follows the user intent, even into a cliché the checker then flags', () => {
  const mixed = 'We must delve into the intricacies of innovation. We must examine the data carefully.';
  const mixedModel = buildModel([mixed]);
  const result = complete({
    before: 'We must ', after: '', docText: mixed, docCaret: mixed.length,
    models: [mixedModel], slop,
  });
  assert.ok(result.text.startsWith('delve'));
  // The screenshot case: "Let that sink" completes to "in" (the idiom),
  // not steered to "into"; findIssues then flags the cliché with a fix.
  const sinkText = 'Let that sink in for a moment. Let that sink into the water slowly.';
  const sinkModel = buildModel([sinkText]);
  const sink = complete({
    before: 'Let that sink ', after: '', docText: sinkText, docCaret: sinkText.length,
    models: [sinkModel], slop,
  });
  assert.ok(sink.text.startsWith('in'));
  assert.deepEqual(findIssues('Let that sink in.', slop)[0].replacements, ['Consider that']);
});

test('word completion learns repeated terms and rejects clichés', () => {
  const repeated = 'The representation is useful. Another representation is also useful.';
  const repeatedModel = buildModel([repeated]);
  const result = complete({
    before: 'repre', after: '', docText: repeated, docCaret: repeated.length,
    models: [repeatedModel], slop,
  });
  assert.equal(result.text, 'sentation');
});

test('completion draws on preceding sentences', () => {
  const precedingText = 'The eigenvalues sit on the diagonal. The flux capacitor hums loudly.';
  const precedingModel = buildModel([precedingText]);
  const mid = complete({
    before: 'The eigenvalues sit on the ', after: '', docText: precedingText,
    docCaret: precedingText.length, preceding: precedingText, models: [precedingModel], slop,
  });
  assert.ok(mid.text.startsWith('diagonal'));
  // Short current sentence: context borrows the preceding tail, so the doc
  // continuation can match across the sentence boundary.
  const repeatText = 'The eigenvalues sit on the diagonal. The eigenvalues sit on the ';
  const start = complete({
    before: 'The ', after: '', docText: repeatText,
    docCaret: repeatText.length, preceding: repeatText,
    models: [buildModel([repeatText])], slop,
  });
  assert.ok(start.text.startsWith('eigenvalues'));
});

test('textFromJson keeps paragraphs readable', () => {
  const text = textFromJson({
    type: 'doc',
    content: [
      { type: 'paragraph', content: [{ type: 'text', text: 'Hello ' }, { type: 'text', text: 'world' }] },
      { type: 'paragraph', content: [{ type: 'text', text: 'Second' }] },
    ],
  });
  assert.equal(text, 'Hello world\nSecond\n');
});

test('rewrite cleanup removes the usual corporate slop', () => {
  assert.equal(
    cleanRewrite('In today’s fast-paced world, it is important to note that we must leverage our synergies in order to deliver a seamless experience.'),
    'We must use teamwork to deliver a smooth experience.',
  );
  assert.equal(
    cleanRewrite('Their going to utilize a plethora of tools to elevate the overall user experience.'),
    'They’re going to use many tools to improve the user experience.',
  );
  assert.equal(
    cleanRewrite('Our team is passionate about leveraging cutting-edge solutions to unlock unprecedented value for stakeholders.'),
    'Our team wants to use new solutions to create value for the people involved.',
  );
  assert.equal(
    cleanRewrite('The implementation of the new policy will facilitate a reduction in operational inefficiencies.'),
    'The new policy will reduce waste.',
  );
  assert.equal(cleanRewrite('“A short, plain sentence.”'), 'A short, plain sentence.');
  assert.equal(cleanRewrite('a apple and an user'), 'An apple and a user');
  assert.equal(cleanRewrite('a MBA and an NASA team'), 'An MBA and a NASA team');
  assert.equal(cleanRewrite("Sure, here's a revised version of your sentence:\n\nWe can."), 'We can.');
  assert.equal(cleanRewrite('Sure, we can.'), 'Sure, we can.');
  // The reported case: adjective-stacked opener the old pattern missed, so
  // rules echoed the input and the panel showed an unchanged "rewrite".
  assert.equal(
    cleanRewrite('In today’s fast-paced digital landscape, teams must adapt quickly.'),
    'Teams must adapt quickly.',
  );
  assert.equal(cleanRewrite('In today’s fast-paced digital landscape'), 'Today');
  assert.equal(cleanRewrite('Our fast-paced office needs quiet rooms.'), 'Our office needs quiet rooms.');
});

test('rewrite validation catches lost numbers and prompt echoes', () => {
  assert.deepEqual(validateRewrite('The 2024 report covers 3 areas.', 'The report covers several areas.').warnings, ['Keep the numbers: 2024, 3']);
  assert.equal(validateRewrite('A sentence.', 'Original: A sentence.').ok, false);
  assert.equal(validateRewrite('A sentence.', '').ok, false);
  assert.equal(validateRewrite('A sentence.', 'A sentence.').unchanged, true);
  assert.deepEqual(slopHits('A seamless, robust solution.'), ['seamless', 'robust']);
  assert.equal(
    validateRewrite('We must leverage a apple to improve the seamless experience.', 'Apple is a good example of how to use a product.').ok,
    false,
  );
});

test('rewrite diff marks only changed words', () => {
  assert.deepEqual(diffWords('We must use teamwork.', 'We should use teamwork.'), [
    { type: 'same', text: 'We ' },
    { type: 'del', text: 'must' },
    { type: 'add', text: 'should' },
    { type: 'same', text: ' use teamwork.' },
  ]);
});

test('rewrite prompts stay short and task-specific', () => {
  assert.match(promptFor('A sentence.'), /clear, plain English/);
  assert.match(promptFor('A sentence.', 'shorter'), /Shorten/);
  assert.match(promptFor('A sentence.', 'simpler'), /easier, common words/);
  assert.deepEqual(messagesFor('A sentence.').map((message) => message.role), ['system', 'user']);
});

test('rewrite selection prefers clean output and falls back to rules', () => {
  const original = 'In today’s fast-paced world, we must leverage our synergies in order to deliver a seamless experience.';
  const sloppy = 'A seamless experience is achieved when we combine our strengths for customers.';
  assert.equal(chooseRewrite(original, sloppy).text, 'We must use teamwork to deliver a smooth experience.');
  assert.equal(chooseRewrite(original, "Here's a revised version of your sentence:").text, 'We must use teamwork to deliver a smooth experience.');
  assert.equal(chooseRewrite('The cat sat on the mat.', 'A cat sat on a mat.').text, 'A cat sat on a mat.');
  // Model echoes the input verbatim: the rules candidate must win, not the copy.
  const echoed = chooseRewrite('In today’s fast-paced digital landscape, teams must adapt quickly.', 'In today’s fast-paced digital landscape, teams must adapt quickly.');
  assert.equal(echoed.text, 'Teams must adapt quickly.');
  assert.equal(echoed.unchanged, false);
  // Nothing changed anywhere: failure (null), never an echoed "rewrite".
  assert.equal(chooseRewrite('The cat sat on the mat.', 'The cat sat on the mat.'), null);
});

test('sentence range expands from the caret and keeps the sentence at the end', () => {
  const text = 'One. Two. Three.';
  const doc = {
    content: { size: text.length },
    resolve: () => ({
      start: () => 0,
      parent: { isTextblock: true, content: { size: text.length }, textBetween: () => text },
    }),
  };
  assert.equal(sentenceRange(doc, 5).text, 'Two.');
  assert.equal(sentenceRange(doc, 3).text, 'One.');
  assert.equal(sentenceRange(doc, 4).text, 'One.');
  assert.equal(sentenceRange(doc, text.length).text, 'Three.');
  assert.equal(sentenceRange(doc, 0).text, 'One.');
});

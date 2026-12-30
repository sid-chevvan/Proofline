import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildMatcher } from './app/slop.mjs';
import { findIssues } from './app/writing-rules.mjs';
import { buildModel, complete, textFromJson } from './app/autofill.mjs';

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
  assert.deepEqual(grammarOnly('An historic result.'), []);
  assert.deepEqual(grammarOnly('He were happy.'), [['He were', ['He was'], false]]);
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
  assert.deepEqual(grammarOnly('It was a very good result.'), [['very', [], true]]);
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
  assert.deepEqual(grammarOnly('Dr. smith agreed.'), []);
});

test('clichés carry plain replacements or a cut suggestion', () => {
  const found = findIssues('It was a hidden gem. As a rule of thumb, keep it simple.', slop);
  const byText = Object.fromEntries(found.map((i) => [i.text, i]));
  assert.deepEqual(byText['a hidden gem']?.replacements, ['a lesser-known place']);
  assert.deepEqual(byText['As a rule of thumb']?.replacements, ['Usually']);
  const cut = findIssues('Let that sink in.', slop);
  assert.equal(cut[0].remove, true);
  assert.deepEqual(cut[0].replacements, []);
  assert.equal(findIssues('Buckle up before I start the engine.', slop).some((i) => i.kind === 'slop'), false);
  assert.equal(findIssues("Here's the thing I bought yesterday.", slop).some((i) => i.kind === 'slop'), false);
  assert.ok(findIssues("Here's the thing: nobody tells you this.", slop).some((i) => i.kind === 'slop'));
  const announce = findIssues("We're excited to announce the greatest thing.", slop).find((i) => i.kind === 'slop');
  assert.deepEqual(announce?.replacements, ["We're announcing"]);
  assert.ok(slop.has('This wouldn’t have been possible without you.'));
  // Generated replacement map fills phrases the hand dictionary does not cover.
  const withGenerated = buildMatcher(lines, { 'move the needle': 'change anything' });
  const generated = findIssues('We need to move the needle today.', withGenerated).find((i) => i.kind === 'slop');
  assert.deepEqual(generated?.replacements, ['change anything']);
  assert.ok(slop.has('We take things to the next level.'));
  assert.ok(slop.has('The challenge lies in scaling this.'));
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

test('completion disappears mid-block, after a sentence, and on clichés', () => {
  assert.equal(ask('We show', ' that the matrix is'), null);
  assert.equal(ask('Done. '), null);
  assert.equal(ask("in today's "), null);
});

test('anti-slop ranking skips the cliché and takes the next candidate', () => {
  const mixed = 'We must delve into the intricacies of innovation. We must examine the data carefully.';
  const mixedModel = buildModel([mixed]);
  const result = complete({
    before: 'We must ', after: '', docText: mixed, docCaret: mixed.length,
    models: [mixedModel], slop,
  });
  assert.equal(result.text, 'examine');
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

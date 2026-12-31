# Proofline — knowledge base for agents

Maintained by agents. **Update this file whenever code, models, or data change, and fix
anything here that stops being true.** Numbers below are measured, not aspirational;
re-measure before quoting them elsewhere. Companion: `AGENTS.md` (human rules + changelog).

## Purpose and maintenance contract

This file is the project's long-term memory. It exists so knowledge survives context
compaction and agent handovers: how the whole app works, what was tried and why it
shipped or didn't, what the traps are, and what to do next. It is written for a fresh
agent with zero context — stable section headings, concrete numbers, named commands.

Anti-clutter rules (this doc must not become slop):

- **One fact, one place.** If it is stated here, don't restate it in `DESIGN.md` prose
  or comments; link to the section instead.
- **Distill, don't diary.** Record decisions and durable facts, not session narratives.
  The dated history lives in `AGENTS.md`'s changelog; this file keeps what is still true.
- **Numbers carry provenance.** Every metric names its set, date, and how to recompute
  it. Undated or unverifiable numbers get deleted, not kept.
- **Prune on update.** When a fact is superseded, replace it — don't append a competing
  version. When a section stops being load-bearing, shrink it.
- **Verify before writing.** Claims come from gates/commands named in §5, not memory.
  Mark anything unmeasured as a hypothesis.
- **Fix contradictions immediately** and note the correction in the changelog.

Update protocol, every turn that changes behaviour, models, or data:

1. Read the relevant section before changing code.
2. Make the change; run its gates (§5).
3. Update this file (facts, decisions log, pitfalls/plans) and the `AGENTS.md`
   changelog in the same commit. If nothing durable was learned, say so there
   instead of inventing an entry.

## System overview

Proofline is a local AI-free writing app (Next.js editor in `playground/`, Windows
desktop shell in `desktop/`, offline demo in `dist/index.html`). Detection has four layers:

1. **Font cliché underlines (GSUB `calt` + COLR)** — `build.py`. Instant, no JS needed.
2. **Three GPOS scorers in the font** (`ss01` probability student, `ss02` conservative
   v2, `ss03` rank): enabling a feature changes glyph advances by learned integer
   weights per character n-gram; the app measures the summed advance delta.
3. **Combined tree classifier** (`dist/combined.js`, 55 small trees over ss01+ss02
   widths + lengths), fitted on the calibration/dev split against teacher probabilities.
4. **Editor stacks** (browser): grammar/plain-language rules + cliché matcher +
   spelling worker (`playground/app/`), plus the optional MiniLM neural model
   (`dist/neural.js`, loaded only when selected in the offline editor).

## 1. Font phrase model (`build.py`, `positioning.py`, `typography.py`)

Pipeline (`build.py:262-309`): load `source/inter-regular.ttf` → apply typography
design → build character classes (case-insensitive letters, curly/straight apostrophe
equivalence) → paint `.flag` glyphs (COLR v0, red wavy rule, metrically identical to
base glyphs) → emit `Paint`+`calt` feature string → dictionary lookup spliced into
`calt` after `Paint` → restore original kerning/layout (cloning rows for `.flag`
twins) → compile ss01/ss02/ss03 GPOS → rewrite thresholds in `dist/index.html` →
save TTF + WOFF2.

Phrase sources (9,039 dictionary phrases + 389 learned pairs at last build):

| File | Format | Count |
|---|---|---|
| `source/phrases.txt` | lowercase lines, `{a\|b}` templates expand by cross-product | 159 lines → ~7.5k expansions |
| `source/cues.txt` | plain lowercase phrases | 1,322 |
| `source/mined.txt` | plain lowercase phrases, many prefix variants | 213 |
| `source/training.txt` | blocks of `(+|-) left right` two-token rows; Naive Bayes scores every left×right pair, threshold ≥1.1 | 2 blocks (43 + 107 rows) → 389 pairs |

Gotchas that matter:

- Source phrases must be lowercase and use only class-covered characters
  (`a-z`, space, `,.-?!—:0123456789`, `'`) or the build raises `KeyError`.
- Word boundaries are letter-class guards (before/after glyph must not be a letter
  or its `.flag` twin) — this is what stops `game changersaurus` matching.
- 17 hard-coded CUES in `build.py:166-184` are *subtracted* from the dictionary and
  matched by feature-string rules instead (incl. “it's not just …, it's …” gap
  patterns). Editing `phrases.txt` does not affect CUES; several have trailing-letter
  guards, so sentence-position variants can miss.
- Longest-first ordering within batches of 95: adding a short generic phrase can
  shadow longer ones. Template expansion is multiplicative — beware accidental blow-up.
- `.flag` glyphs must stay metrically identical; `eval/check.py` and
  `eval/typography.py` assert calt on/off shaping equality (glyphs + advances).
- Scorer thresholds live *outside* the font (JSONs only rewrite demo cutoffs);
  changing weights requires `build.py`, changing only a threshold changes nothing.
- Literal-sense traps live in `eval/contract.txt` / `eval/context.txt` (exact bracket
  spans must match): e.g. `unlock the front door`, `a decade`, `rich tapestry of
  wool`. New phrases must not flag these.

Current gate status (last full run): blind 59/60 FA 2/60 · validation 57/60 FA 0 ·
final 98/100 FA 0 · release 95/100 FA 0 · unseen 115/120 FA 0 · **extra 93/100 FA 2/100**
(gate: ≥75% coverage, ≤5% FA per set; extra was 55/100 before the 2026-12 rounds).

## 2. Scorers, training data, and provenance

Shared pipeline: `encode()` (`training/train.py:15-19`: digits→`0`, strip to
`[a-zA-Z0 ,.'?!:;-]`, collapse spaces, pad with spaces) → char n-grams 1–6, case kept →
CountVectorizer vocabulary of **256,311** features (`min_df=80`, fit on train only;
`.cache/distill.npz` 119,144×256,311, `.cache/validation.npz` 7,424×256,311).

| Scorer | Labels | Fit | Budget → shipped weights |
|---|---|---|---|
| ss01 probability (`source/model.json`) | Teacher soft probs (DualDet-v3-9B), target `2·ai−1` | SGDRegressor (see §7 for current RAID-trained values) | 80,000 |
| ss02 conservative (`training/v2.json`) | True authorship | LinearSVC C=3 | 15,999, threshold only (no temperature) |
| ss03 rank (`source/rank.json`) | True authorship, teacher-confidence weighted; paraphrase pairs weighted 4/2 | LinearSVC two-stage (C=0.125 select 48k → C=1 refit, idf scaling) | 47,533, threshold 1292 |
| Combined trees (`dist/combined.js`) | Teacher soft probs on dev split | HistGradientBoosting (55 trees, ≤8 leaves) over [ss02, ss01, chars, words] | refit **after** ss01 changes |

### Data provenance (real vs synthetic — read before training anything new)

| Corpus | Text | Labels | Role |
|---|---|---|---|
| HC3 | Real human + ChatGPT answers | True (dataset) | train/dev |
| MAGE train/valid | Real human + GPT-3.5-Turbo | True | train/dev |
| HAPC parallel | Real human docs + GPT-4o/mini, Llama-3-70B continuations | True (generator identity) | train/dev by document groups |
| Research abstracts | Real + ChatGPT abstracts | True | train/dev |
| COAI + MAGE-OOD GPT-4 | Real human + AI | True | **held-out eval only** |
| HAPC reserve (490 pairs) | Same generators | True | **eval only**, shingle-overlap screened |
| Teacher probs (`training/ecogpt-probabilities.json`) | — | **Synthetic labels**: DualDet-v3-9B scored all train+dev passages | ss01/neural targets; rank confidence weights |
| Paraphrase augment | **Synthetic text**: Qwen3-4B rewrites of human train passages | by construction (human=0) | rank training only — see quality warning below |
| RAID train (`liamdugan/raid`) | Real human + 11 published generators, 8 English domains | **True** | external eval + (from 2026-12-30) training rows |

Split discipline: HC3 sorted by question hash (first 500 pairs are also the held-out
`slop-docs` eval), document-group splits for HAPC, normalized-text dedup everywhere,
and `training/supervision.py` asserts sha256 of the serialized `[dev, train]` split
(`1b2456aa…`) — if corpus downloads don't reproduce it exactly, stop and investigate
rather than regenerating teacher labels casually. Sizes: dev 7,424 texts (3,712 pairs),
train 119,144 (59,572 pairs). Windows gotcha: run Python with `PYTHONUTF8=1` or
`corpus.py` dies on cp1252 decoding.

Paraphrase quality warning (measured 2026-12-30): 25.4% of locally generated rewrites
contained a listed cliché. Since rewrites are of *human* passages labelled human,
that teaches “cliché = human”. Filtering rewrites through the matcher improved the
rank candidate (reserve 88.0%→89.2%) but it still lost to shipped (91.4%) — see §7.

Reproduction order (local CPU except where marked):
`corpus.py → transfer.py → supervision.py → reserve.py` (downloads pinned HF
revisions) → teacher scoring is Modal/GPU-only and saved probs are reused by default →
`distill.py → fit_student.py → cp student.json source/model.json → build.py` →
paraphrase generation (GPU) → `refit.py → cp rank.json source/rank.json → build.py` →
`combine.py → eval/combined.py`. Full text: `DESIGN.md:44-116`.

## 3. Neural MiniLM (`training/neural.py`, `dist/neural.js`)

- Backbone pinned: `sentence-transformers/all-MiniLM-L6-v2` rev `1110a243…`
  (6 layers, hidden 384, 12×32 heads); current shipped uses
  `all-MiniLM-L12-v2` (12 layers, same hidden/vocab, snapshot
  `a50ef001…`). Reference recipe (Modal H100): soft labels
  `1 − teacher-human`, ≤320 tokens, BCE, AdamW 3e-5→OneCycle peak 4e-5, batch 96,
  length-bucketed batching, 3 epochs, checkpoint selected by
  `agreement − 0.3·MAE` on dev.
- Export is a **hand-built ONNX graph** (`training/export_neural.py`): literals
  `range(layers)` (argv; default 6), `[−1,12,32]`, 384, erf-GELU; row-wise int8 weights, FP32 arithmetic;
  single unpadded `ids` input → sigmoid output. Changing backbone shape means
  editing the graph builder (L12 = change the range).
- Packaging (`training/package_neural.py`): onnxruntime-web JS + wasm + base64
  network + vocab + `training/neural-browser.js` (hand-rolled WordPiece) →
  `dist/neural.js` (~46MB). Loads lazily only when “MiniLM” is selected in the
  offline editor; never affects underlines.
- Gates: `eval/neural.py` browser agreement vs GPU scores >0.98 and MAE <0.02;
  `eval/fidelity.py` MiniLM rows measure teacher agreement (see §5).
- Local GPU retrains (RTX 5090, Windows venv): scripts live in
  `%TEMP%\opencode\` (`train_neural_local.py` 5-epoch, `train_neural_ema.py`
  3-epoch+EMA, `train_neural_raid.py` RAID fine-tune). Copy the winner to
  `.cache/neural/model.safetensors`, then `export_neural.py` +
  `package_neural.py`, regenerate `eval/neural-scores.json` from the float
  checkpoint, and re-run `eval/neural.py`.
- Gotchas: scripts using multiprocessing spawn need a `__main__` guard (vLLM
  crashed without one); on this laptop vLLM must use `VLLM_ATTENTION_BACKEND=
  TRITON_ATTN` + `enforce_eager=True` (FlashAttention 2 dies silently on Blackwell
  sm_120 during profiling). Training itself runs fine natively on Windows.

Current shipped checkpoint: **MiniLM-L12** RAID fine-tune
(`.cache/neural-l12raid`, init from `.cache/neural-l12base` EMA winner),
exported with `export_neural.py <path> 12` to `dist/neural.js` (60.5 MB).
L12 base dev merit 0.8679 (float, agreement 0.8970); after RAID fine-tune,
int8 dev agreement 0.8838 / merit 0.8509, RAID holdout AUC 0.9795, recall@1%
0.742, human flag@0.5 40.5% — all true-label metrics beat shipped L6
(0.9638 / 0.7120 / 45.8%; dev int8 reference 0.8572), so L12 shipped under
the true-label gate despite the small dev-merit dip (same pattern as the
L6 RAID swap). Browser export gate: agreement 0.9965, MAE 0.0029.
Previous shipped L6 (`.cache/neural-raid` init `.cache/neural-local2`,
60→46 MB bundle) backed up at `.cache/student-l6.onnx` +
`.cache/neural.js.l6-backup`; scores backed up as
`.cache/neural-scores.l6.json` / `.cache/offline-scores.l6.json`.

## 4. Editor behaviour (`playground/app/`)

Detection stack per paragraph (`writing-rules.mjs:findIssues`): grammar rules →
plain-language rewrites → slop-matcher clichés → prune (sort by start, longest
first, grammar wins ties; overlapping later issues dropped). Issue kinds:
`grammar`, `style` (Plain wording / Passive voice / Long sentence), `slop`
(AI cliché, with `SLOP_REPLACEMENTS`: phrase→plain rewrite, or `''` = cut).

Autocorrect-while-typing (`Grammar.js`): only `AUTO_TITLES` grammar issues with
exactly one replacement, applied on the debounced scan when the caret is within
2 chars after the issue — or, for `Capitalization`/`Pronoun I` only, still inside
the immediately following word with no sentence boundary crossed. Toggle persists
in `localStorage['slop.grammar.auto']`.

**Tone preservation is a hard rule** (see AGENTS.md): contractions stay contractions
(`wasnt`→`wasn’t`, `could of`→`could’ve`, never “…not” expansions of contractions);
formal input keeps formal corrections; slang (`gonna, wanna, kinda, dunno, gimme…`)
is never flagged — the speller's excluded set (`Spelling.js`) and the absence of
grammar rules for slang enforce this. Filler cuts (`very/really/literally/basically`)
are suggestion-only and exempt when the next two words indicate emotion
(love/want/best/…) so “I really love this” is untouched. Verified by
`audit_tone` runs on slang/formal/emotional sentences + RAID human texts
(human issue rate 11.1/1000w vs machine 26.4/1000w after tuning).

Web analytics (`layout.js`): Vercel Web Analytics + Speed Insights
(`@vercel/analytics`, `@vercel/speed-insights`) render **only** when
`NEXT_PUBLIC_VERCEL_ENV` is set and not `development` (Vercel deployments).
Local builds and the desktop app never beacon — required by the on-device
privacy promise. They still need the toggles enabled in the Vercel dashboard;
the components no-op until then.

Generated replacements (`source/replacements.json`): a plain rewrite for every
matcher phrase, generated offline with Qwen3-4B (WSL vLLM) and validated before
shipping — replacement must not itself match the cliché matcher, must preserve
numbers and contraction-tone, must not exceed 1.3× phrase length. Coverage
path: 7,508 (round 1) → 7,701 (round 2, temp 0.7, +200) → 8,572/8,700 (98.5%)
after rounds 3–4 on the still-uncovered phrases (round 3: 4 candidates,
temp 0.9, anti-cliché prompt, +720; round 4: 8 candidates, temp 1.0,
contraction-explicit prompt, +151 — tone-lost was round 3's biggest reject
class after slop-inside; round 5 on the final 33 added +3). Deterministic
audit 2026-12-30 (`.cache/audit_coverage.mjs`, through the exact lookup
chain; `SLOP_REPLACEMENTS`/`patternReplacement` are exported for it):
**8,698/8,698 phrases covered, generic-cut fallback 0** (2026-12-30 flag
inspection removed neutral “by combining”/“by understanding” from the
phrase list) — hand dict 72 replace + 6 cut, generated map 8,495, pattern
transforms 101 replace + 24 cut.
Dictionary audit (2026-12-30, owner spotting “in today's rushy digital
world”): auditing every generated replacement against `dictionary-en`
found 225 entries with invented/abbreviated/dialect tokens (bizs, orgs,
collab, msg, stealthing, reachin'…); those were deleted and regenerated
(rounds 6–8) under a standard-words-only prompt with a dictionary gate in
the merge validator (309 candidates rejected by the gate in round 6).
“Rushy” itself is dictionary-valid but register-wrong, so it is denylisted
in the round-7/8 merges. Final breakdown after cleanup: hand 72+6,
generated 8,430, patterns 166+24, none 0. Verified in Chrome: hover on
“fast-paced digital landscape” now previews “Today, in the digital world”.
Swarm re-audit (2026-12-30, later same day): clean-v2 (`clean_replacements2.mjs`)
extended gates — non-Latin rejection (2 CJK values had shipped), denylist
(biz/orgs/ya/wanna/stoked/msg/lang/collab/rushy…), apostrophe-stem unknowns,
SLOP_WORDS carriers, len≥2 unknowns, non-Latin load filter in `slop.mjs` —
deleted 322 more entries; regenerated 190 (round 9, same gates in the merge
validator) and hand-wrote the 19 semantic-inversion keys in
`SLOP_REPLACEMENTS` (one-size-fits-all→standard, apologies kept, why?→cut…)
because regeneration re-inverted them. Pattern branches producing listed
phrases verbatim were reworked (48→21 subphrase containments remain, all in
prefix position where any replacement keeping the subject contains a listed
subphrase; exact loops gone — `audit_coverage.mjs` now reports both counts).
Final: hand 89+7, generated 8,297, patterns 251+54, none 0; clean-v2 re-run
deletes 0. Bare moreover/furthermore/additionally moved to EDITOR_EXCLUDE
(frequency on human academic text, font unchanged). The last 128 phrases were template families (announce/share
variants, “it's crucial/worth noting…”, “in today's …”, “in this article,
we'll delve into…”, greeting formulas, truncated fragments), closed with
truncation-aware pattern branches. Caveat: a few pattern branches are
shadowed at runtime because a plain-wording rule claims the span first
(“crucial”→“important” wins over the “it's crucial to note” cut; “In the
realm of” plain rule wins over the realm pattern) — those phrases still
get a plain replacement, just from the plain rule. Editor matcher coverage on the RAID
holdout (2026-12-30): 37.0% of machine texts contain ≥1 listed cliché vs 9.7%
of human texts (was 31.3% vs 9.4% before the mined-template round).
Mining caveat (measured): bare “{delve…} into” and “{must|they|we} navigate
the” templates were rejected — the first breaks font-contract negatives
(“We delve into the cave at noon”) and the second steals the span from
“navigate the complexities of” in the font. Both stay out of `phrases.txt`;
longer forms (“delve deeper into”, “navigate the complexities of”) remain.
Lookup order in `findIssues`: hand dict `SLOP_REPLACEMENTS` → generated map →
pattern rules (`patternReplacement`) → generic cut. Regenerate via
`.cache/gen_replacements.py` (WSL) + node validation; `assets.mjs` copies the
file to `public/replacements.json`. Same generation+validation produced the
plain-wording additions in `writing-rules.mjs` (each reviewed for
substitutability; “with the intention of”→“to” was rejected — breaks gerunds).

Rewrite engine (integrated 2026-12-30 from `proofline-rebrand` `da9b3e3` as
`47f020c`): on-demand SmolLM2-360M rewrite panel (`Rewrite.js`, worker in
`playground/rewrite/`, `transformers.js` runtime copied by `assets.mjs` to
`public/rewrite/`) with rewrite/shorter/simpler modes, rule-based cleanup in
`rewrite.mjs`, and sentence-length severity gating (SOFT/STRONG phrase sets in
`slop.mjs`). It layers under the generated-replacement map, which still wins
in `findIssues`. The 365 MB model downloads only when the panel is used.
Fallback-gap fix (2026-12-30): the rule for “in today's fast-paced world”
missed adjective-stacked openers (“…fast-paced digital landscape”), so rules
echoed the input and the panel presented the model's verbatim copy as the
rewrite. The opener pattern now covers stacked adjectives + landscape/era/
environment etc., “fast-paced” alone is cut, a fragment-only opener becomes
“Today”. Failure policy (owner direction, same day): if no candidate actually
changes the text, `chooseRewrite` returns null and the panel fails honestly
(error phase, resample-on-Try-again, no result shown) — an unchanged echo is
never presented as a response, and the earlier “Kept as-is” disabled-button
state is gone. Also fixed in the same browser pass: primary-button labels
rendered ink-on-ink in light themes (higher-specificity rules at the end of
`writing.css`). Verified in Chrome: AFTER reads “Teams must adapt quickly.”
Background pre-generation (2026-12-30): Grammar scans dispatch
`slop-pregenerate` once per unique flagged (slop) sentence; Rewrite queues
them and, only once the model is already loaded (never auto-downloads),
generates up to 2 at a time in the background, caches per mode+sentence, and
fires `slop-rewrite-ready`. The Grammar card then shows a “Rewrite ready:
<preview>” option that opens the panel instantly from cache. Foreground
results also populate the cache. Verified in Chrome via
`.cache/shot_pregen.py`.
Pool + all-modes pre-generation (2026-12-31, owner direction): on first flag
the workers start loading in the background (one-time 365 MB download; the
panel never opens unprompted) and every flagged sentence pre-generates in
all three modes (rewrite/shorter/simpler), so tabbing between modes is
instant from cache and only explicit Try-again resamples. Generation runs
on a 2-worker pool (1 on <4-core machines; each worker its own pipeline,
least-busy routing, WASM threads ≤4 where available), per-slot crash
recovery, queue cap 60 jobs / cache cap 200 entries, transient failures
retry once on re-flag. Background IDs live in a separate ≥1,000,000 space
so they can never invalidate a foreground request.
Panel presentation (2026-12-30, owner request): the result is a single
inline redline — deletions struck through in red, insertions highlighted in
place (`Diff` in `Rewrite.js` renders all `diffWords` parts incl. `del`;
it previously filtered deletions out) — with no Before/After blocks and no
footer note (“Runs on this device…” removed; the loading phase still states
the one-time download size).

Suggestion UI (Grammarly-style, 2026-12-30): hovering any underlined span
(grammar, style, or slop — everything `Grammar.js` paints) shows a preview
bubble anchored at that span in the text: exact spanned text struck through
→ first replacement (`Remove this` for cuts; edge spaces shown as ␣ so
spacing fixes are visible) + “Tab to apply/remove”. Moving away, scrolling,
or opening the card clears it. The click/F8 card keeps only the category
title chip (e.g. “Spacing”, “AI cliché”), the one-sentence explanation
(`issue.message`), the action buttons, and the Tab hint — the change row
moved out of the card into the hover preview. Tab applies the first
replacement when the caret is inside the span (`applyAtCaret`); verified in
Chrome via `.cache/shot_hover_preview.py` (preview appears at the span,
clears on move-away, card has no change row, Tab rewrites the text).
Spelling's wavy underlines keep their own click menu (separate component).
Icons (`Icons.js`): arrows, chevrons, and X are stroke morphs on the same
3-rod spring system as menu/plus/check/send (states arrowUp/Down/Left/Right,
chevDown/Up/Right, close); dropdown toggles (Select, Sidebar New-draft) wire
the open state so the chevron springs between chevDown/chevUp on one mounted
instance. Other icons remain hover-animated heroicons or precise Lucide
glyphs in the same `.glyph` slot. Verified in Chrome: Select chevron rod
endpoints change on open and spring back on close.

Completion intent (fixed 2026-12-30): ghost completion predicts what the user
is writing and is *not* slop-censored — the anti-slop skip that steered
“Let that sink ” to “into” instead of “in” is removed from all phrase paths
(doc/bank/model continuations + final guard in `autofill.mjs`); the checker
flags the completed cliché afterwards with its replacement. Word-level
completion still avoids single slop words (`SLOP_WORDS`). Verified in Chrome:
ghost after “Let that sink ” is “in”, Tab accepts it, hover preview then
shows “Let that sink in → Consider that”.
Preceding-sentence context (2026-12-30): the per-keystroke model is built
from text *before* the caret only (`preceding.slice(-9000)` in
`Autofill.js` — previously the whole document slice, which leaked
after-caret text), and `complete()` borrows the preceding tail as context
when the current sentence has <3 words, so doc/model continuations match
across sentence boundaries. Verified in Chrome: after two sentences ending
“…sit on the diagonal. … hums loudly.”, typing “The eigenvalues sit on the ”
ghosts “diagonal”.

Engine loading (`engine.mjs`): byte-weighted progress across slop model
(105,490 B phrases + 484,616 B replacements = 590,106 B, streamed fetch in
`slop.mjs`) and spelling dictionary (554,848 B, streamed in the
worker with progress messages). Footer shows spinner + “Engine downloading — NN%”
+ bar while loading, “Engine unavailable — reload to retry” on failure, nothing
when ready (hidden in TeX mode). Font underlines work immediately regardless.

Spelling dictionary is en-US only (`dictionary-en`), which lacks British
forms — “amongst” was flagged with the nonsense suggestion “monist”
(2026-12-30). `spelling.worker.js` now accepts a word if a British→US variant
(our→or, ise→ize, isation→ization, yse→yze, ae/oe→e, trailing re→er,
logue→log) or a small EXTRA set (amongst, amidst, whilst, grey, learnt,
spelt, dreamt, pyjamas, aluminium, aeroplane, cheque, kerb, storey, mould,
plough, draught, manoeuvre, ageing, queueing, mum…) is correct, and the
suggestion pool includes trailing-stem candidates (“amongst”→“among”) so
distant words no longer win by default. Verified in Chrome: “amongst /
colour / grey” unflagged, no “monist” chip.
Context awareness across subsystems (2026-12-30): completion uses preceding
sentences (above); autocorrect fires only near the caret with abbreviation/
ellipsis/initial guards and context-narrowed your/they're rules; slop flags
are sentence-length gated (SOFT/STRONG) with literal-use guards; spelling
tokenisation masks URLs/emails/code/link marks, skips slang and contractions
without apostrophes (grammar's job), and skips mid-sentence capitalised
words as proper nouns (sentence-initial capitalised words are still checked
— “Teh”→“The” verified, “Kwame” mid-sentence no longer flagged; a name at
sentence start remains indistinguishable from a typo, as in every speller).
Month-name capitalization deliberately excludes may/march (modal/verb
ambiguity).
While-typing autocorrect (2026-12-31, owner direction): safe grammar titles
(AUTO_TITLES incl. Loose or lose, Disguised characters) and gated spelling
fixes apply immediately as words complete — via a caret-local pass on each
typed transaction per block (`tryAutoFixNow` in Grammar.js; the scan-based
autoFix remains as backstop) and a space/punctuation-gated typed-word check
in Spelling (never mid-word: fixing partial "airpor" corrupted words in the
first version; the worker's fix path also refuses already-correct words).
Every auto-applied fix is marked with a persistent grey wavy underline
only (`autocorrected-grammar`/`autocorrected-spelling` CSS highlights; no
canvas box — owner preference, the transient sky-blue correction flash
already signals the moment of the fix), positions are mapped through later edits and
dropped when the text is edited away, and Tab with the caret inside a grey
span reverts that one fix (shadowed from re-firing by a transaction meta
guard). Sentence-phrasing suggestions (slop, passive, long sentence) are
never auto-applied. Verified in Chrome: typing “I cant go to the the airport
tomarrow morning.” yields “I can't go to the airport tomorrow morning.” with
3 grey marks; Tab in “tomorrow” restores “tomarrow”.
Reload persistence (verified): drafts restore from localStorage and both
scans re-run on load (grammar via loadSlop→scan, spelling via mount scan),
so slop/style/misspelling flags reappear untouched; autocorrect history is
persisted per draft (`slop.autoundo.g.<docId>` / `.s.<docId>`, validated
against current doc text on load, positions mapped through edits), so grey
marks and Tab-undo also survive refresh — highlight counts identical
before/after reload in `.cache/shot_reload_flags.py`. Swarm spelling/grammar pass (2026-12-30): British `-ll-` forms (travelled,
cancelling, enrolment, fulfil…) now accepted via consonant-dedup variants
(plus defence/licence/sceptical/whisky/leant/spilt… in EXTRA and ce↔se,
scept→skept transforms); double contractions (couldn't've) accepted via
trailing-'ve retry; suggestion pool includes British forms of candidates +
near EXTRA words; Fix-all is gated in the worker (distance≤1, same first
letter, no capitalised proper noun for a lowercase word, known-typo map
extended) so it can no longer insert nonsense en masse. Grammar fixes:
“your welcome/right” narrowed by following-word lookahead (welcome mat /
right hand no longer autocorrected), repeated-word skips capitalised
reduplications (Walla Walla), filler-cut emotion window widened to 4 words
with a bigger emotion set, “historic” removed from the an-set (a historic),
no capitalization after ellipses, loose+possessive covered.
UI swarm fixes: Autofill Tab uses stopImmediatePropagation (was double-firing
with Grammar's Tab); rewrite worker onerror unwedges ready/pending/queue;
hover preview covers no-fix issues (title+message) with height-estimated
flip and coarse-pointer gate; writing-menu max-height+scroll and batu clamp
extended to writing-menu/rewrite-card; ghost-at-edge clears the pending
suggestion (no invisible Tab insertion); inline-code marks suppress ghost;
engine footer marks spelling complete when disabled/unsupported (no stuck
bar); rewrite download progress aggregates across files; background queue
capped (20 queued / 200 cached) and transient failures retry once.
Models: all gates re-run by swarm — font sets, contract, fidelity and
typography byte-identical to baselines, no regressions.

## 5. Evaluation gates — what to run, what “pass” means

| Gate | Command (repo root) | Pass condition |
|---|---|---|
| Phrase sets | `.\.venv\Scripts\python.exe eval\check.py dist\Proofline.ttf --extra` (×6 sets) | contract exact-match **and** coverage ≥75%, FA ≤5% per set |
| Typography | `eval\typography.py` (+ `dist\Proofline.woff2`) | all asserts (kern signs, flag transparency, scorer/kern independence, Chrome font check) |
| Fidelity | `eval\fidelity.py` | prints table; exit is **nonzero by design** unless max(Font, Font+classifier, MiniLM offline) agreement ≥0.99 (never yet met — compare rows, don't chase the exit code) |
| Combined | `eval\combined.py` | browser scores match sklearn `.cache/combined.npy` to <1e-10 |
| Neural browser | `eval\neural.py` | agreement >0.98 and MAE <0.02 vs GPU float scores |
| Ranking | `eval\ranking.py` | 1%-FPR recall comparisons (heavy: font shaping + browser) |
| Editor tests | `npm --prefix playground test` | all `node:test` cases in `playground/test-writing.mjs` |
| App build | `npm --prefix playground run build` | static build incl. `assets.mjs` regenerating `slop-model.json` |

Current fidelity headline (`eval/fidelity.json`, “all”): Font agreement 0.8619 /
AUC 0.8833 · Font+classifier 0.8662 / 0.9084 · MiniLM GPU 0.8708 / 0.9338 ·
MiniLM offline 0.8727 / 0.9338. (Teacher-agreement metrics — see §7 for why
true-label metrics moved the other way.)

## 6. External validation: RAID (never tune on the holdout)

`liamdugan/raid` train split, `attack="none"`, English domains, first 160 words,
≥40 words. External holdout = first 110 eligible rows per (domain × model) bucket
= **5,280 texts** (`.cache/raid-sample.json`), reproduction-verified 5280/5280.
Training rows = next 490 per bucket (`.cache/raid-train.json`, 23,520 rows).
**Never train on the holdout.** Shipped-model scores on it (pre-RAID-training):
ss01 AUC 0.8192 / recall@1% 0.1155 · rank AUC 0.8902 / 0.5541 ·
MiniLM AUC 0.9280 / 0.5127. RAID generators are older (GPT-4 era and earlier);
treat it as a generalization floor, not the ceiling of current generators.

## 7. Model decisions log (2026-12-29/30 session — measured, gated)

Dev = teacher-labelled validation (7,424 texts). “Merit” = agreement − 0.3·MAE vs teacher.

| Model | Candidate | Dev merit / origin AUC | RAID holdout AUC / recall@1% | Decision |
|---|---|---|---|---|
| ss01 | shipped original (30k, soft) | 0.7855 / 0.9218 | 0.8192 / 0.1155 | — |
| ss01 | sweep-1 (48k, 20ep) | 0.8016 / 0.9255 | — | superseded |
| ss01 | sweep-2 (80k, 30ep) | 0.8105 / 0.9260 | — | superseded |
| ss01 | **RAID true-label mix (80k, 30ep, RAID×3)** | 0.7962 / **0.9420** | **0.9506 / 0.5557** | **SHIPPED** (`source/model.json`, thr −5, temp 3911.2445) |
| MiniLM | shipped (Modal 3ep) | int8 score 0.8592 | 0.9280 / 0.5127 | — |
| MiniLM | local 5-epoch | float 0.8572 | — | rejected (below shipped) |
| MiniLM | local 3ep+EMA raw ep1 | int8 **0.8668** | 0.9280 / 0.5127 | superseded |
| MiniLM | **RAID fine-tune (EMA ckpt)** | int8 0.8572 / origin AUC 0.9818 | **0.9638 / 0.7120** | **SHIPPED** (`dist/neural.js`) |
| Rank ss03 | shipped (Modal paraphrases) | pooled 0.62803, reserve 0.91429 | 0.8902 / 0.5541 | **kept** |
| Rank ss03 | local regen, unfiltered paraphrases | pooled 0.60216, reserve 0.87959 | — | rejected |
| Rank ss03 | local regen, cliché-filtered paraphrases | pooled 0.60863, reserve 0.89184 | — | rejected (both < shipped) |
| Rank ss03 | v3: clean augment + RAID clean rows (×2) + paraphrase/synonym attack rows (×2) | pooled 0.5752, reserve 0.90408 | paraphrase-attack AUC 0.9709 (shipped 0.81) | rejected: paraphrase blindness cured, original domains regressed |
| Rank ss03 | v4: clean augment + attack rows only (×2) | pooled 0.51644, reserve 0.87959 | — | rejected (both < shipped) |

Rank trade-off (measured, unresolved): local paraphrase regenerations and
RAID-domain rows shift the distribution away from the original HC3/MAGE/HAPC/COAI
domains. Paraphrase-attack robustness (v3: AUC 0.81→0.971) trades against pooled/
reserve performance. No candidate has beaten shipped on both, so shipped stays.
Revisit only with Modal-identical paraphrase generation or a gate that weights
adversarial robustness explicitly.

Why ss01/MiniLM shipped despite lower teacher-merit: teacher agreement is a proxy;
on *true* authorship they improved everywhere measured (dev origin AUC, RAID AUC,
RAID recall@1%, fidelity-table AUCs). Combined classifier refit after the ss01 swap
(held-out agreement 0.8662, AUC 0.9084).

Backups for every shipped generation live in `.cache/` (`model-shipped-backup.json`
30k original, `model-sweep1-backup.json`, `model-sweep2-backup.json`,
`student-shipped.onnx`, `rank.json`/`rank-clean.json`/`rank-noaug.json` candidates).

## 8. Environment notes (this laptop)

- GPU: RTX 5090 Laptop, 24GB. Windows venv `.venv` (Python 3.12) has
  torch 2.10.0+cu128 — training MiniLM natively on Windows works.
- WSL2 Ubuntu has its own venv (`.cache/wslvenv`) used only for vLLM paraphrase
  generation: needs `VLLM_ATTENTION_BACKEND=TRITON_ATTN` + `enforce_eager=True`
  (FlashAttention 2 segfaults silently on sm_120 during profiling; torch.compile/
  CUDA-graph capture also wedged — eager avoids both). vLLM rate measured
  ~81s per 1,024 paraphrases vs ~900s for HF `generate` on Windows.
- HF datasets streaming (`datasets` package) works for RAID; first buckets fill
  domain-by-domain (sorted), so full-domain coverage needs a long scan.
- `uv pip install` inside non-login WSL shells can miss `uv` on PATH — use login
  shells or absolute paths.

## 9. Pitfalls & gaps (verified 2026-12-30)

### Pitfalls — traps that look like bugs but are design, or easy to break

- `fidelity.py` exits nonzero by design (99% teacher-agreement target never met by
  any shipped model; EcoGPT itself is excluded from that max). Compare rows.
- Checker heuristics (itsbatu skill scripts) still flag: role=group/listbox
  containers whose focus is managed by inner controls; the suggestion panel's
  Tab-apply handler (intentional, non-modal); sync localStorage handlers as
  “pending buttons”; CodeMirror `outline:none` on the editor container (caret is
  the indicator by design); `Blocks.js` internal `line.remove()`. Do not "fix"
  these without reading the surrounding code first.
- Editor matcher deliberately excludes literal-prone phrases the font keeps
  (`EDITOR_EXCLUDE` in `slop.mjs`); editor coverage is therefore slightly below
  font coverage on those phrases by design.
- README benchmark prose (432-sentence aggregate) predates the per-set JSON
  reports; trust `eval/Proofline-*.json` + `eval/fidelity.json` for current numbers.
- Teacher-agreement metrics (dev merit, fidelity rows) measure agreement with
  DualDet, not truth. A true-label-trained model *should* dip there while rising
  on origin AUC / RAID holdout. Judge ship decisions on true-label metrics.
- RAID generators are GPT-4-era and older; RAID numbers are a generalization
  floor for modern generators (GPT-4o/Claude-class), not a ceiling.

### Gaps — known weaknesses, in rough priority order

- **Rank scorer augmentation quality.** Shipped rank relies on Modal-generated
  paraphrases of unknown quality; local regenerations (filtered or not) scored
  worse on reserve. No high-quality paraphrase source has been integrated yet.
- **ss01 OOD behaviour on adversarial text** (homoglyphs, misspellings, synonym
  attacks in RAID are unevaluated — eval used `attack="none"` only).
- **Editor literal-use false positives** remain for metaphor-capable phrases
  (e.g. “a double-edged sword” as an actual sword, “more than just a hammer”):
  the matcher is context-free by design; the font's GSUB guards are stricter.
- **Full human-dataset test (2026-12-30, untouched RAID holdout, 880 human /
  4,400 machine)**: ss01 AUC 0.9506 but flags 32.4% of whole human documents at
  its shipped threshold (abstracts 86%, wiki 50%, books 47%, poetry 44%) —
  threshold −5 is span-oriented, not document-oriented; ss02 flags 1.5% and
  ss03 rank 2.2% of human docs (AUC 0.8775/0.8902). MiniLM shows the same
  document-level trap worse: AUC 0.9638 / recall@1% 0.7120 but 45.8% of human
  docs ≥0.5 (abstracts 99.1%, wiki 51.8%, poetry 53.6%, books 49.1%; reviews
  12.7% least). All shipped thresholds are span/passage-oriented; none is a
  safe whole-document verdict on human academic or literary text. Editor rules on human text:
  10.8 issues/1000w, of which slop only 0.6/1000w (machine 3.2/1000w) — slop
  separation is good; the human noise is style (plain-wording “currently”,
  long-sentence and passive flags on academic abstracts) and a few grammar
  edges. Two fixed that day: Pronoun-I matched the “i” in “i.e.” (116→104 human
  flags), and Disguised-characters flagged wholly Cyrillic/Greek words such as
  Russian names (now requires Latin majority or an invisible character).
- **Span-level flag inspection (2026-12-30)**: the font's user-visible
  underlines are *not* the document scores above — identical across
  ss01/ss02/ss03 features (the features carry scores; the dictionary lookup
  carries flags). On human texts: 9.3% of texts have ≥1 underlined span,
  0.17% of characters flagged (machine: 39.5% / 1.20%); abstracts worst at
  35.5% of texts, but sampled flags there are mostly genuine stock phrases
  (“plays a significant role”, “paves the way for”, “Moreover,”). Two fixes
  from inspection: “very”/“really” filler-cut rules removed from the editor
  (fired 0.72/0.53 per 1000w on human vs 0.23/<0.20 on machine — anti-signal);
  neutral “by combining”/“by understanding” removed from the phrase list.
  Editor human noise after fixes: 9.6 issues/1000w (was 10.8), slop 0.6/1000w
  unchanged. Remaining human editor noise is mostly style-kind (long
  sentence, passive voice on abstracts), which is advice, not error flags.
- **Font CUES case/coverage edges**: a few final-set targets still miss in font
  position (e.g. sentence-initial “Read that again” is excluded editor-side for
  precision; font handling is separate — check `build.py` CUES guards before
  touching).
- **Neural capacity**: L6 (22M) with a hardcoded 6-layer export graph; no L12 or
  larger-backbone candidate has been tried. Bundle is 46MB; L12 int8 ≈ +15MB.
- **Selection reuse**: ss01 sweeps and neural checkpoints were selected on the
  same dev split repeatedly — gains at the margin (<0.5pt) should be treated as
  noise unless confirmed on RAID holdout or reserve.

## 10. Future plans (ranked by expected value)

1. **RAID adversarial slice** — score shipped models on RAID `attack != "none"`
   rows (paraphrase/synonym/misspelling attacks). Cheap, no training; tells us
   whether robustness training is worth it. Use the same holdout discipline.
2. **Rank augment from real paraphrase corpora** (PAWS/MRPC) instead of generated
   rewrites; gate on pooled + reserve exactly as before. Attack-row variants
   (RAID paraphrase/synonym, v3/v4) were tried 2026-12-30: they cure paraphrase
   blindness (AUC 0.81→0.971) but regress pooled/reserve — see §7 trade-off note.
   PAWS/MRPC remain untried; expect the same domain-shift tension.
3. **MiniLM-L12 candidate** — DONE 2026-12-31: shipped (see §3). RAID holdout
   0.9795/0.7420 beat L6 gates; bundle 46→60.5 MB. Next neural step would be a
   DeBERTa/ModernBERT-base-sized student, gated the same way.
4. **M4GT-Bench external check** (GPT-4o generations; dataset via Google Drive —
   programmatic access is the annoying part) as a second never-tuned benchmark,
   to confirm RAID gains aren't generator-era-specific.
5. **ss01 round 2 with RAID attack rows as training data** (true labels) if (1)
   shows a robustness hole; keep the same no-holdout-training rule.

Not planned: refreshing teacher labels (DualDet ceiling is understood and true-label
training now dominates it), larger phrase-template expansions without a measured
miss class (extra set is at 93/100; remaining misses are partials/coverage edges).

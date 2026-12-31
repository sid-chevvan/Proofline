# Notes for AI agents

## Releases

- Every release needs a `CHANGELOG.md` entry. Add a `## <version>` section (for example `## 0.0.3`) in the same commit that bumps `version` in `playground/package.json`, grouped under headings like "LaTeX editor", "Writing", "App feel" and "Fixes". Write in plain language for users, not commit messages.
- The release workflow (`.github/workflows/release.yml`) copies that section into the GitHub release notes, so the changelog shows on the release page. Never ship a version bump without its changelog section.
- Publishing or pushing needs the owner's explicit OK each time. `main` is protected; the owner can bypass it, others open a pull request.

## Human rules (standing instructions from the owner)

- **Do not overfit.** Never tune on a test set. Keep at least one untouched external
  holdout (currently the RAID sample in `.cache/raid-sample.json` — never train on it)
  and report it separately from the sets used for selection.
- **Prefer high-quality real data over synthetic data of unknown quality.** Published
  corpora and true authorship labels beat generated text and teacher opinions. When
  synthetic data is unavoidable (teacher probabilities, generated paraphrases),
  measure its contamination (e.g. cliché rate) and gate on held-out truth.
- **Ship only gated winners.** A candidate replaces a shipped model only if it does
  not regress the original gates *and* improves true-label metrics. Quarantined
  candidates stay in `.cache/` with numbers recorded in `knowledge.md`.
- **Preserve voice and tone.** Never flag slang as an error (gonna, wanna, kinda,
  contractions without apostrophes are grammar's apostrophe job only). Rewrites keep
  register: contractions stay contractions (`wasnt` → `wasn’t`, never `was not`),
  formal stays formal, and emotional intensifiers (“really love”, “literally the
  best”) are not cut. Verify replacements against real human writing before shipping.
- **Watch that our own output is not slop.** Run the detectors over text we generate
  (paraphrases, UI strings, docs) and fix hits that aren't intentional mentions.
- **When done, commit and push** (owner bypasses protected `main`). State plainly what
  is *not* done; never claim completion while a gated item is still outstanding.
- **Never change the version number unless the owner says so.** Do not bump
  `playground/package.json`, tag a release, or add changelog release sections on
  your own initiative. When a release feels due, prompt the owner and ask — with
  the proposed number and why — and wait for their answer.
- **Explain in plain English alongside the technical detail.** Every summary to
  the owner leads with a short plain-language block ("in plain English: …") that
  a non-specialist can follow, with technical specifics after it. No jargon in
  the plain block; no bare jargon walls anywhere.
- The laptop GPU/CPU may be used at full capacity; parallelise independent work
  (CPU training/fits alongside GPU training/generation).

## Document maintenance (every turn)

Two living documents, updated on **every turn** where anything changes, the user
prompts a correction, or new information arrives. Their purpose is to survive
context compaction: a fresh agent should be able to reconstruct how everything
works, what was decided and why, and what to do next, from these files alone.

- **`knowledge.md`** — the durable memory: how the system actually works,
  architecture, data provenance (real vs synthetic), model recipes, gates,
  measured numbers *with provenance*, decisions log, pitfalls, gaps, future
  plans. Agents read the relevant section before changing behaviour, learn from
  each change, and write back distilled facts only — **no diaries, no duplicated
  facts, no undated numbers, no speculation unmarked**. Prune superseded material
  instead of appending competing versions; fix any inaccuracy in the same change.
- **This changelog** (below) — one dated entry per meaningful change: what
  changed, why, and the measured result. Append; never rewrite history. If a
  claim here or in `knowledge.md` is contradicted by evidence, correct it and
  note the correction.

## Changelog of changes

### 2026-12-29 — Batu UI system + second-branch audit

- Audited `0fd06a4` ("Center and square icons"): hand-tuned fractional paddings
  replaced by formula geometry in `playground/app/batu.css` — equal end-slots,
  square icon buttons (gap = (size−glyph)/2), nested padding R(outer)−r(inner),
  viewport-clamped popups. Itsbatu skills applied across the app (UX writing
  glossary + casing rules, responsive em/range queries, icon morphs, native-dialog
  focus return, skip link, hover-intent tooltips, blended strokes, tonette sounds
  in `Sound.js` with an Appearance toggle). Verified in Chrome at desktop/390px.

### 2026-12-29 — Model retrains (local RTX 5090)

- Reproduced the pinned corpus exactly (supervision sha256 assert passed;
  dev 7,424 / train 119,144). ss01 sweeps: 30k→48k→80k features improved dev
  teacher-merit 0.7855→0.8105 (sweep-2 briefly shipped). MiniLM local retrains:
  5-epoch (0.8572, rejected) and 3-epoch+EMA (int8 0.8668, shipped at the time).
  Rank refit with locally generated paraphrases lost on both gates
  (pooled 0.628→0.602, reserve 0.914→0.880) — shipped rank unchanged.

### 2026-12-29 — Slop detection, replacements, autocorrect

- 32 new cliché templates: font extra set 55→83/100, false alarms unchanged.
  Slop issues gained plain replacements (`SLOP_REPLACEMENTS`); sentence
  capitalization + pronoun-I autocorrect added. Committed `4c606bb`, pushed.

### 2026-12-30 — True-label (RAID) training round

- External RAID holdout (5,280 texts, never trained on): shipped ss01 AUC 0.8192 /
  recall@1% 0.1155, rank 0.8902 / 0.5541, MiniLM 0.9280 / 0.5127 — a real
  generalization gap vs in-domain numbers.
- ss01 retrained with 23,520 RAID true-label rows (×3 weight) mixed into teacher
  training: dev origin AUC 0.9260→0.9420, RAID holdout AUC 0.9506, recall@1%
  0.5557; teacher-merit dipped 0.8105→0.7962 (expected: disagrees with teacher
  where teacher is wrong). **Shipped**; fidelity Font AUC 0.8485→0.8833.
- MiniLM fine-tuned on RAID true labels + teacher replay: int8 dev 0.8572,
  dev origin AUC 0.9818, RAID holdout AUC 0.9638 / recall@1% 0.7120.
  **Shipped** in `dist/neural.js`; browser export gate passed (0.9965).
- Rank refit on cliché-filtered paraphrases (25.4% of rewrites contained listed
  clichés and were dropped): pooled 0.60863, reserve 0.89184 — still below
  shipped 0.62803 / 0.91429. **Not shipped.**
- Tone fixes: `wasnt`→`wasn't` (never “was not”), `could of`→`could’ve`, slang
  exempt in grammar + speller, emotion-intensifier exemption for filler cuts,
  long-sentence threshold 28→40 words (human-text noise 330→58 flags/300 texts).
- Engine loading state: footer shows “Engine downloading — NN%” + progress bar
  (byte-weighted across cliché model + spelling dictionary) until both load;
  “Engine unavailable” on failure. Verified in browser with delayed downloads.
- Detection round 3: last templates added; extra 92→93/100, final 96→98/100,
  false alarms back to baseline after narrowing bare “out of the box” to its
  adverbial/adjectival forms. Editor precision: literal-use phrases excluded
  from editor matcher, “here's the thing” punctuation guard.
- This `AGENTS.md` restructuring + `knowledge.md` initialization (deep swarm:
  font, scorers/data, MiniLM, editor behaviour maps).
- Generative replacements for every cliché (owner direction: stop hand-adding
  entries one by one): Qwen3-4B generated a plain rewrite for all 8,671 matcher
  phrases on the RTX 5090 via WSL+vLLM; validated map (7,508 kept — rejects:
  replacement itself cliché 971, tone lost 133) shipped as
  `source/replacements.json`, loaded with the slop model. Hand dict still wins;
  pattern transforms cover future phrases. Same pipeline added 12 validated
  plain-wording rules. Announce-family panel now offers “We're announcing”.
- Knowledge-doc contract clarified by owner: `knowledge.md` is compaction-proof
  long-term memory (how everything works, decisions, pitfalls, gaps, future
  plans), kept sparse and verified — one fact in one place, dated numbers,
  prune superseded material, no session diaries. Maintenance rule above updated
  to match; `knowledge.md` §9/§10 restructured into pitfalls/gaps + ranked
  future plans.
- Tone-preserving rewrites: `wasnt`→`wasn’t` (never “was not”), `could of`→
  `could’ve`, slang exempt in grammar + speller, emotion intensifiers exempt
  from filler cuts, long-sentence threshold 40 words. Verified against slang/
  formal/emotional sentences and RAID human texts (human noise 15.1→11.1/1000w).
- Vercel Web Analytics + Speed Insights added to the web layout, gated to
  Vercel deployments only (`NEXT_PUBLIC_VERCEL_ENV`); local/desktop builds
  never beacon, preserving the on-device privacy promise. Requires enabling
  both in the Vercel dashboard to collect data.
- **0.1.1 release bump (owner-directed):** `playground/package.json` 0.1.0→0.1.1
  with `CHANGELOG.md` `## 0.1.1` section in the same commit, per release rules.
  New standing human rules added same day: never change version numbers without
  owner say-so (prompt and ask first), and lead summaries with a plain-English
  block alongside technical detail.
- Adversarial evaluation (RAID attack rows vs shipped models): homoglyph and
  zero-width attacks totally evaded ss01 (AUC 0.007/0.002) and homoglyph hurt
  MiniLM (0.41). Fixed by confusable/invisible-character normalization before
  scoring (`dist/index.html` cleanPassage + editor “Disguised characters” rule):
  ss01 homoglyph AUC 0.994, zero-width 0.998; MiniLM homoglyph 0.996.
- Rank v3/v4 (RAID clean + paraphrase/synonym attack rows, cliché-filtered
  augment): paraphrase-attack AUC 0.81→0.971 but pooled/reserve regressed
  (0.575/0.904 and 0.516/0.880 vs shipped 0.628/0.914). Both rejected; shipped
  rank unchanged. Trade-off recorded in `knowledge.md` §7.

### 2026-12-30 — Rewrite engine integration + coverage round

- Integrated the unmerged `proofline-rebrand` rewrite commit (`da9b3e3`) onto
  `main` as `47f020c`: SmolLM2-360M on-demand rewrite panel (rewrite/shorter/
  simpler), rule-based cleanup, SOFT/STRONG sentence-length severity gating,
  and extra grammar rules. Conflicts resolved in favour of both systems: the
  generated-replacement map and tone rules still win; “your working hours”
  style possessives are no longer flagged (your/they're rules narrowed to
  unambiguous verb forms + to/on patterns). Tests 20/20, production build passes.
- Removed the local `upstream` remote signposts from this clone (Context.dev
  branches cluttered GitHub Desktop); `proofline-rebrand` itself was kept and
  integrated, not deleted.
- Phrase-coverage round: mined RAID train for machine-typical phrases the
  matcher missed, added the validated templates to `source/phrases.txt`
  (chatbot openers, journey/navigate/review clichés), and ran a temp-0.7
  replacement round 2. Coverage now 7,701/8,700 phrases (88.5%). Editor
  matcher on the RAID holdout: machine texts with ≥1 cliché 31.3%→37.0%,
  human 9.4%→9.7%. Bare “delve into” and “must navigate the” templates were
  rejected by the font contract/eval sets and left out. Font rebuilt; all six
  eval sets identical to baseline (blind 59/60 FA 2, final 98/100, extra
  93/100 FA 2). Engine byte weight updated to 548,223 B.

### 2026-12-30 — Full-coverage round: replacements, patterns, all-models human test

- Replacement coverage completed: rounds 3–4 (multi-candidate Qwen3-4B
  generation, first-passing-candidate validation) took validated replacements
  from 7,701 to 8,572/8,700 phrases (98.5%). The last 128 are template
  families, now mostly covered by new `patternReplacement` transforms
  (announce/share, “worth noting” cuts, “in today's…”, “we'll delve into…”,
  greeting formulas). Engine byte weight updated to 601,179 B.
- All-models human-dataset test on the untouched RAID holdout (880 human /
  4,400 machine): ss01 AUC 0.9506 / recall@1% 0.5557 but flags 32.4% of human
  documents at its shipped threshold (abstracts 86%); ss02 AUC 0.8775 flags
  1.5%; ss03 rank AUC 0.8902 flags 2.2%; MiniLM AUC 0.9638 / 0.7120 but flags
  45.8% of human documents at 0.5 (abstracts 99%). Shipped thresholds are
  span-oriented, not document verdicts — see pitfalls in `knowledge.md`.
- Editor on human text: 10.8 issues/1000w, slop only 0.6/1000w vs machine
  3.2/1000w. Fixed two human-text false positives found by the test:
  Pronoun-I matching “i.e.”, and Disguised-characters matching wholly
  non-Latin words (Russian names). Regression tests added; suite 20/20.

### 2026-12-30 — Deterministic 8,700/8,700 replacement-coverage audit

- `.cache/audit_coverage.mjs` now audits every matcher phrase through the
  exact lookup chain (hand dict → generated map → `patternReplacement` →
  generic cut); `SLOP_REPLACEMENTS` and `patternReplacement` are exported
  from `writing-rules.mjs` for this audit (no behaviour change).
- Generation round 5 (+3) plus truncation-aware pattern branches for the
  remaining template fragments closed the last 33 generic-cut fallbacks:
  **8,700/8,700 covered (100.00%)** — hand 72+6 cut, generated 8,497,
  patterns 101+24 cut, none 0. Tests 20/20.

### 2026-12-30 — User-visible flag inspection + noise fixes

- Looked at the actual flags users see (not document scores): font span
  flags are identical across ss01/ss02/ss03 and sparse on human text
  (9.3% of human texts have ≥1 underline, 0.17% of characters; machine
  39.5% / 1.20%). Sampled human flags are mostly genuine stock phrases in
  academic boilerplate.
- Fixes: removed “very”/“really” filler-cut rules (anti-signal: fired more
  on human than machine text) and neutral “by combining”/“by understanding”
  phrases. Editor human noise 10.8→9.6 issues/1000w, slop unchanged at
  0.6/1000w. Font rebuilt, all eval sets identical to baseline, coverage
  audit still 100% (8,698/8,698).

### 2026-12-30 — Grammarly-style suggestion panel

- Suggestion cards now present like Grammarly: category title, a one-sentence
  explanation of the error, then the change as struck-through old text →
  replacement (edge spaces shown as ␣), with “Tab to apply” right under it.
  Verified in Chrome: panel renders for a spacing error and Tab applies the
  fix to the document text.

### 2026-12-30 — Hover change preview on underlined text

- Hovering any underlined span (grammar, style, or slop) now shows the
  struck-through change preview anchored at that spot in the text, with
  “Tab to apply”. The separate change row was removed from the suggestion
  card, which now keeps only the explanation, buttons, and Tab hint.
  Verified in Chrome (preview appears/clears correctly, Tab still applies).

### 2026-12-30 — Completion follows intent (“sink in”, not “sink into”)

- Ghost completion no longer skips cliché continuations: after
  “Let that sink ” it offers “in” (the idiom the user is writing) instead of
  steering to “into”. The checker flags the completed cliché afterwards and
  offers the plain replacement. Verified in Chrome end to end.

### 2026-12-30 — Rewriter actually rewrites (fallback gap + button contrast)

- “In today's fast-paced digital landscape, …” now rewrites to the plain
  main clause instead of echoing the input: the opener pattern covers
  adjective stacks, “fast-paced” alone is cut, fragment-only openers become
  “Today”, and when nothing changes the panel disables Replace (“Kept
  as-is”) rather than offering a no-op. Primary button labels (Replace /
  grammar-card fixes) are readable again in light themes.

### 2026-12-30 — Rewrite panel as inline redline; footer removed

- The rewrite result now reads as one redlined sentence (struck-through
  deletions in red, highlighted insertions in place) instead of separate
  Before/After blocks. The “Runs on this device…” footer note is removed
  from the panel (the download size is still stated while loading).

### 2026-12-30 — Rewrite fails honestly instead of echoing

- If neither the model nor the rules change the sentence, the rewrite panel
  now shows an error (“returned the sentence unchanged”) with resampling
  Try again — no unchanged copy is ever presented as a rewrite.

### 2026-12-30 — Autocomplete learns from preceding sentences only

- Ghost completion now builds its per-document model from text before the
  caret only (no after-caret leakage), and borrows the preceding sentences'
  tail as context when the current sentence is still short. Verified in
  Chrome: “…sit on the ” ghosts “diagonal” from the earlier sentence.

### 2026-12-30 — Background pre-generation for flagged sentences

- Once the rewrite model is loaded, flagged slop sentences pre-generate in
  the background (max 2 at a time, queued, never auto-downloading). The
  suggestion card then shows a “Rewrite ready: …” option that opens the
  panel instantly from cache.

### 2026-12-30 — Spelling: British forms accepted (amongst ≠ monist)

- The bundled dictionary is en-US only, so valid British words (amongst,
  colour, grey, organisation…) were flagged, with nonsense suggestions
  (“monist” for “amongst”). The spelling worker now accepts British→US
  variants and a small extra word list, and suggestion ranking includes
  trailing-stem candidates. Verified in Chrome on the reported sentence.

### 2026-12-30 — Background pre-generation for flagged sentences

- Once the rewrite model is loaded, flagged slop sentences pre-generate in
  the background (queued, max 2 in flight, never auto-downloading). The
  suggestion card then shows a “Rewrite ready: …” option that opens the
  panel instantly from cache. (Background jobs use a separate request-ID
  space so they can never invalidate a foreground request.)

### 2026-12-30 — Generated-replacement dictionary audit (no more “rushy”)

- Audited all generated replacements against the shipped dictionary: 225
  entries contained invented/abbreviated/dialect words (bizs, orgs,
  collab, msg, stealthing, reachin'…). Deleted and regenerated under a
  standard-words-only prompt with a dictionary gate in validation;
  “rushy”/“rush-paced” denylisted. Coverage audit back to 8,698/8,698.
  The landscape opener now suggests “Today, in the digital world”.

### 2026-12-30 — Full swarm pass: spelling, grammar, slop, UI paths, models

- Four parallel audits (spelling/grammar, slop/replacements, UI paths,
  model gates). Models: zero regressions — all font sets, fidelity and
  typography byte-identical to baselines.
- Spelling: British -ll- forms, defence/licence/sceptical class, double
  contractions accepted; British candidates in suggestions; Fix-all gated
  (no more nonsense insertions); known-typo map extended.
- Grammar: “your welcome/right” narrowed by context (welcome mat / right
  hand safe), reduplicated names protected, emotion exemption widened,
  a-historic, ellipsis capitalization, loose+possessive.
- Slop/replacements: 2 CJK values deleted (load-time non-Latin filter
  added), 322 invented/abbreviated/dialect entries deleted and regenerated
  under extended gates, 19 semantic inversions hand-written correctly,
  pattern outputs reworked (exact self-loops gone), moreover/furthermore/
  additionally editor-excluded. Coverage audit still 8,698/8,698.
- UI paths: Tab double-fire fixed (stopImmediatePropagation), rewrite
  worker crash unwedges queues, hover preview covers no-fix issues with
  height-aware flip, menu/preview overflow caps, ghost-at-edge no longer
  Tab-acceptable invisibly, engine footer no longer sticks when spelling
  is off, rewrite download progress aggregates across files.
- Verified: tests 21/21, coverage audit 100% + clean-v2 deletes 0, Chrome
  checks for previews/amongst/pre-generation, build passes.

### 2026-12-30 — Context-aware spelling: mid-sentence names skipped

- Capitalised words mid-sentence are treated as proper nouns and not
  flagged (Priya/Kwame no longer get “Oriya”/“Knave” suggestions);
  sentence-initial capitalised words are still checked (Teh→The verified
  in Chrome). Completion, autocorrect, and flags were audited for context
  blindness — may/march month rule already excluded, narrowings verified.

### 2026-12-31 — MiniLM-L12 shipped; all-modes background pre-generation pool

- MiniLM-L12 (teacher-distilled + RAID fine-tuned, exporter generalised to
  12 layers) replaces L6 in `dist/neural.js` (60.5 MB): RAID holdout AUC
  0.9638→0.9795, recall@1% 0.712→0.742, human flag@0.5 45.8%→40.5%; dev
  int8 agreement 0.8838 (merit 0.8509); browser gate 0.9965/MAE 0.0029;
  fidelity MiniLM AUC 0.9501. L6 backed up in `.cache/`.
- Flagged sentences now pre-generate in ALL modes (Rewrite/Shorter/Simpler)
  in the background from first flag (one-time model download, no panel
  opens unprompted) on a 2-worker least-busy pool with per-slot WASM
  threads; tabs and reopens are instant from cache, Try again resamples.

### 2026-12-31 — Arrows, chevrons, and X converted to stroke morphs

- X, all four arrows, and chevrons now render through the Morph rod system
  (1.75 stroke, spring between states) instead of hover-animated heroicons;
  dropdown toggles (Select, Sidebar) wire open state so chevrons spring
  chevDown↔chevUp on a single mounted instance. Verified in Chrome by
  reading rod endpoints across open/close.

### 2026-12-31 — While-typing autocorrect with grey marks and Tab undo

- Safe grammar fixes and gated spelling fixes now apply as you type (no
  going back to hunt them down), except sentence-phrasing suggestions
  which stay advisory. Auto-applied fixes carry a persistent grey wavy
  underline; Tab with the caret inside a grey span reverts just that fix.
  Mid-word application is explicitly gated out (it corrupted words in the
  first version). Verified in Chrome end to end.

### 2026-12-31 — Flags and autocorrect grey marks survive reload

- On page load both scans re-run over the restored draft, so slop/style/
  misspelling flags reappear without typing. Autocorrect history is now
  persisted per draft (validated against the restored text), so grey
  underlines and Tab-undo also survive a refresh. Verified in Chrome:
  highlight counts identical before/after reload.

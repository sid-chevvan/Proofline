# Changelog

## 0.1.1

### Writing
- The font now underlines many more clichés (dozens of new phrases, from “take things to the next level” to “the challenge lies in”), with no extra false alarms on the test sets.
- Cliché suggestions now come with a plain rewrite or a cut suggestion instead of just “try your own wording” — for example “a hidden gem” becomes “a lesser-known place”.
- More Grammarly-style help: your/you’re, their/there and its/it’s confusion fixes, everyone/somebody agreement, capitalization for days and months, about thirty plainer rewrites (“in light of the fact that” → “because”, “purchase” → “buy”), filler-word cuts that keep feeling (“really love” is left alone), and optional flags for passive voice and very long sentences.
- Tone is respected: contractions stay contractions (“wasn’t”, never “was not”), slang like “gonna” and “kinda” is never flagged, and formal writing keeps formal corrections.
- Words dressed up with look-alike or invisible characters are flagged with a one-click cleanup that restores the real letters.
- While the writing engines load, the footer shows “Engine downloading — NN%” with a progress bar, so a zero count is never mistaken for “no issues”.

### Detectors
- The passage scorers were retrained on a public benchmark with known-true labels (real human writing vs text from eleven AI programs). On a held-out slice they never trained on, the neural scorer's ranking rose from 0.928 to 0.964 AUC and the probability scorer's from 0.819 to 0.951, with far better recall at strict false-alarm limits. The font's main rank scorer was tested with several retrains and kept as-is because none beat it on the original tests.

### App feel
- Buttons and icons sit evenly inside their rounded containers on every window size; popups grow out of the button that opened them and can no longer run off-screen.
- Dialogs return keyboard focus to the button that opened them, a “Skip to content” link is first in the tab order, and tooltips wait politely then follow the keyboard.
- Quiet, soft interface sounds on clicks and saves (toggle in Appearance).

## 0.1.0

### Rebrand
- The app is now **Proofline**, by IEXDevs. New name, wordmark, app icon, installer and download names.
- The typeface is now **Proofline**, with the same cliché underlines and passage scoring.
- Context.dev branding is gone from the app and docs. A new **About** panel credits the original Slop Sans code and font by Context.dev, with thanks for the foundation.
- New home: [proofline.iexdevs.com](https://proofline.iexdevs.com).

### Writing
- Inline grammar: errors get a rounded, soft-coloured highlight as you type, and `Tab` applies the first suggestion without leaving the keyboard.
- Clear grammar mistakes fix themselves while you write, including `a` / `an`, contractions, repeated words, subject–verb agreement, “could of”, `then` / `than`, spacing and common phrases. Each correction glows sky blue for a moment, then fades. Turn it off in the command palette with **Turn off grammar autofix**.
- `Tab` on a misspelled word now accepts the top spelling suggestion, even before the suggestion card opens.
- The review card shows a `Tab` hint, and grammar, style and spelling corrections share the same rounded highlight.
- Whole-sentence rewrite: press `Ctrl+Shift+Enter`, or choose **Rewrite sentence** in the review card. Pick **Rewrite**, **Shorter** or **Simpler**. The optional on-device model downloads once and runs in the browser; your text is never sent to a server. Changes appear in a rounded sky-blue diff, and **Replace** glows the corrected sentence before it fades. The rewriter now uses SmolLM2-360M-Instruct, keeps more of your wording, rejects meaning changes and quietly falls back to the local phrase rules when the model output is weak.
- Short sentences no longer get flagged for ordinary phrases such as “in the midst of” or “without a doubt”. Strong clichés are still marked, and common ones now offer a plain replacement such as “a game-changer” → “a big change” instead of deleting words.
- More automatic grammar fixes: “irregardless”, “your welcome”, “there going”, “there’s many”, “less people”, “amount of people”, “these kind of”, “based off of”, “case and point”, “first come first serve”, “the reason is because” and similar high-confidence mistakes.
- Rewriter setup has a clearer progress card with a spinning sparkle, a shimmering progress bar and a percentage. While it writes, a small animated dots row and skeleton preview show that work is happening. Short notices now appear as toasts in the bottom-right corner.

## 0.0.4

### Writing
- Autofill: pause after a few words and a grey suggestion appears at the caret. Press Tab to accept, keep typing to ignore, or press Esc to dismiss. Suggestions learn from drafts already on your device and from the examples, and skip phrases on the Proofline cliché list.
- A human proofreader: the footer lightbulb shows a count, and F8 opens a plain-language card. Fix subject–verb agreement, a/an, then/than, contractions, repeated words, spacing, wordy phrases and AI clichés. Choose a replacement, Ignore, Next issue or Fix all grammar.
- New command-palette actions: Turn autofill on or off, Review plain language (F8), Fix all grammar and Plain-language check.
- The guide is in `docs/WRITING.md`, with the rule and model notes for contributors.

### LaTeX editor
- The equation editor has a one-tap symbol palette: fractions, roots, powers, products, integrals, Greek letters, relations, sets and more. Symbols insert at the caret and park the cursor inside the first pair of braces.
- Empty LaTeX drafts show starter cards for Article, Math homework, AMS paper, Thesis and Slides, plus a math scratchpad and Paste LaTeX.
- Imported text and the math examples turn `$…$`, `$$…$$`, `\(…\)` and `\[…\]` into real equations.
- New examples: Linear algebra notes and a complete amsart theorem paper with a proof.
- The source Templates menu and the empty-state starter cards share the same templates.
- The linter understands the optional shared-counter argument in `\newtheorem{env}[counter]{Title}`.

### App feel
- Fluid page and preview entrances, softer hover lifts, smoother preview zoom and equation-symbol animations.
- Starter cards animate in with a small stagger and respond on hover.
- The editor text area no longer draws a focus ring.
- Tooltips close when their control is removed or when the pointer moves between controls.

### Releases
- Downloads include the static web app (`Proofline-web-*.zip`), the Windows portable build (`Proofline-windows-*.zip`) and the installer (`Proofline-Setup-*.exe`).

## 0.0.3

### Writing
- Press Esc to select the current block, then use the arrow keys to move, Shift+arrows to extend, Enter to edit again and Delete to remove. Alt-click the + handle to insert a block above.
- Focus view (full screen), a word goal with a progress chip, and a writing timer that counts new words.
- Version history: automatic snapshots (up to 20 per draft) with restore.

### Organizing
- Pin drafts to the top from the right-click menu.
- The command palette can jump to any draft and run the new writing tools.
- Friendlier empty states in the sidebar.

### LaTeX
- A References panel lists and searches your citations, inserts `\cite{...}`, and saves new entries to `references.bib`.
- Double-click text in the page preview to jump to it in the source.

### Assistant
- New Assistant panel that talks to coding agents over the Agent Client Protocol (Claude Code, Gemini CLI, Codex). The agent asks before it changes your draft, and you can insert its reply. Experimental: needs the agent installed and signed in.

### Polish
- Shared popup animation, shadows and focus rings.

### Project
- Release notes on GitHub now come from this changelog.
## 0.0.2

### LaTeX editor
- New source editor: line numbers, folding, bracket matching, search, undo history, and snippets.
- Autocomplete for commands, environments, packages, document classes, labels, citations (from `.bib` files) and file names.
- Hover docs for commands, environments, packages and classes, with math previews.
- A Problems panel with a red triangle button. It checks the document structure, packages, environments, math mode, braces, references, citations, files, tables and more, and it can fix many problems for you, one at a time or all at once.
- Symbols, Insert, Outline, Templates and Wrap menus.
- Offline page preview that renders sections, lists, tables, figures, theorems, math, citations and the bibliography, with images from your project files. "PDF (page preview)" exports it.
- Project files live in a Files menu on the toolbar, and the toolbar shares one row with the editor to leave more room for your document.

### Writing
- Text effects: small caps, uppercase, spaced, shadow, glow, wavy, dotted, gradient, outline and blur. They stack.
- Focus mode, typewriter scrolling and line spacing options.
- Corrected words get a soft highlight that fades after 3 seconds.
- "N min read" in the footer.
- New draft is one button with a Text or LaTeX choice.

### App feel
- Our own right-click menu with spelling suggestions, Add to dictionary, cut/copy/paste. The browser menu, Inspect and password prompts are gone.
- Our own dialogs everywhere, so nothing says "localhost". Destructive actions use press-and-hold with a "Done!" animation.
- Every error appears as a clear, plain-language popup (wrong file type, storage, import, clipboard and more).
- Native spellcheck underlines are off in text fields.

### Fixes
- Hover and focus states in the new dialogs, and text centered on dialog buttons.

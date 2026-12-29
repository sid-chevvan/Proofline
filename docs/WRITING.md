# Autofill, grammar and plain-language review

Proofline includes a local writing assistant for text drafts. It runs in the browser and in the Windows app. These writing tools do not send your draft to a server.

## Autofill

Pause after a few words and a grey suggestion appears at the caret. The suggestion learns from the drafts already on your device and from the built-in examples.

| Action | What happens |
| --- | --- |
| `Tab` | Accept the suggestion. The next suggestion can appear immediately. |
| Keep typing | The suggestion disappears and your text is unchanged. |
| `Esc` | Reject the suggestion. |
| Click away, scroll, or leave the editor | The suggestion disappears. |

Suggestions are skipped when they appear on the Proofline cliché list. The model also refuses to finish a word with a known cliché. Turn autofill on or off with the command palette: open `/` at the start of a line, or press `Ctrl`/`Cmd` + `/`, then choose **Turn off autofill** or **Turn on autofill**.

Autofill is off on touch-first devices and is not shown in LaTeX source mode. It only suggests at the end of a text block, after at least two characters, and it stops at a completed sentence.

## Grammar and plain-language review

The lightbulb in the footer shows how many writing issues the open text draft contains. Press `F8` or click the lightbulb to open the review card.

Grammar and style issues are marked inline with a rounded, soft-coloured highlight, so you can fix them without leaving your sentence. Put the caret inside the marked text and press `Tab` to apply the first suggestion. On a misspelled word, `Tab` accepts the top spelling suggestion.

Clear grammar mistakes also fix themselves as you type: `a` / `an`, contractions, repeated words, subject–verb agreement, “could of”, `then` / `than`, spacing and common phrases. A correction glows sky blue for a moment, then fades. Turn this off in the command palette with **Turn off grammar autofix**.

The card explains the issue in plain language and offers:

- a replacement, such as **He doesn’t** for **He dont**;
- **Ignore**, which hides the issue until the draft is reloaded;
- **Next issue**, which jumps to the next underline;
- **Fix all grammar**, which applies every grammar correction in one undoable step.

The checker covers common student-writing problems:

- subject–verb agreement, including “he don’t”, “they was” and “I has”;
- `a` / `an`, including vowel sounds such as “an hour”, “a university” and “an honest answer”;
- `then` / `than` and common contractions;
- common word mix-ups such as “your welcome”, “there going”, “less people” and “amount of people”;
- repeated words, missing apostrophes and spacing around punctuation;
- wordy phrases and plain-language alternatives;
- AI clichés and stock phrases.

Grammar and style issues are underlined in the draft. Spelling is separate: press `F7` or use the spelling chip in the footer. To apply a suggestion by hand, put the caret on the marked word and press `Tab`.

To turn the proofreader off, open the command palette and choose **Plain-language check**.

## Rewrite a sentence

Press `Ctrl+Shift+Enter`, or choose **Rewrite sentence** in the review card. The card offers three styles: **Rewrite** for clear plain English, **Shorter** to cut the sentence down and **Simpler** for easier words.

The first use downloads an on-device model once. After that it runs from the browser cache. Your text is never sent to a server. The card shows the original and the rewrite side by side, with changed words marked in rounded sky blue. Choose **Replace** to accept, **Try again** to resample, or **Copy** to keep the text elsewhere. A replaced sentence glows sky blue for a moment, then fades.

The rewriter uses SmolLM2-360M-Instruct and runs a local phrase cleanup before and after it. It refuses output that drops numbers, names or too much of the original meaning, and falls back to the phrase rules when the model output is weak. Short sentences that already read clearly are left alone, so the tool does not rewrite every small sentence. If the result still sounds off, choose **Try again**.

## Privacy

Autofill and grammar review use files and drafts stored on your device. They do not call a remote model. The optional sentence rewriter downloads its model once from Hugging Face, then runs locally in the browser; your text is never sent. The desktop app can expose a local MCP server to AI agents, but that server is opt-in, listens on `127.0.0.1` only, and requires the private token shown in the app's **AI agents** dialog.

## For contributors

The rules live in `playground/app/writing-rules.mjs`. Each rule returns an issue with a source range, a category, a short explanation and one or more replacements. `findIssues` combines those rules with the cliché matcher from `playground/app/slop.mjs` and removes overlapping issues.

Autofill lives in `playground/app/autofill.mjs` and `playground/app/Autofill.js`. The model is a small, private n-gram completion model; `complete` ranks candidates and removes clichés before a suggestion is shown.

The rewriter lives in `playground/app/rewrite.mjs` (phrase rules, cleanup and meaning checks), `playground/app/rewrite-prompt.mjs` (model prompts) and `playground/app/Rewrite.js`. The worker in `playground/rewrite/worker.js` loads SmolLM2-360M-Instruct with Transformers.js; `playground/assets.mjs` copies the runtime and credits into `public/rewrite/`. The model downloads on first use and stays in the browser cache.

Run the writing tests from `playground/`:

```sh
npm test
```

The tests cover grammar precision, ghost-text dismissal, anti-slop ranking and paragraph extraction. Add a test for every new rule or ranking change.

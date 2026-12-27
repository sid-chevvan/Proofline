> Changes here are under the [MPL-2.0](LICENSE). Download `Proofline-Setup-*.exe` (installer) or the `Proofline-windows-*.zip` (portable) from the [Releases](../../releases) page. Windows may show an unknown-publisher warning because the app isn't code-signed yet. To cut a release, add a `## <version>` section to `CHANGELOG.md`, bump `version` in `playground/package.json`, and push to `main`. The release workflow builds the web zip, Windows portable zip and installer.

# [![Proofline — a red squiggle under the word line](docs/assets/proofline.png)](https://proofline.iexdevs.com/)

<p align="center">
  <strong>A local, AI-free writing app for people who care how their words sound.</strong><br>
  Autofill, grammar and plain-language review, LaTeX, and Proofline Sans, a font that underlines AI clichés.
</p>

<p align="center">
  <a href="https://proofline.iexdevs.com/"><strong>Open editor</strong></a> ·
  <a href="docs/WRITING.md">Writing guide</a> ·
  <a href="playground/TEX.md">LaTeX guide</a> ·
  <a href="https://proofline.iexdevs.com/film/">Watch Spare Key (1:14)</a> ·
  <a href="#install">Install</a> ·
  <a href="#benchmarks">Benchmarks</a> ·
  <a href="DESIGN.md">How it works</a>
</p>

<p align="center">
  <a href="https://iexdevs.com"><strong>Made by IEXDevs</strong></a>
</p>

[![A thank-you note with rounded grammar, cliché and plain-language marks.](docs/assets/editor.png)](https://proofline.iexdevs.com/)

Type **Let that sink in**. Now add **to the sand** directly after the last letter. The underline disappears as soon as “in” becomes “into.”

The font does this with OpenType contextual alternates. The editor saves drafts in this browser, counts words and checks the first 160 words of drafts of at least 45 words. Your text stays in the browser. Open **Examples** for seven editable drafts, including a theorem paper and math notes, or use **Drafts** to import Markdown, plain text or LaTeX. **Export** downloads a copy or opens the print dialog for PDF. The [offline editor](dist/index.html) also has optional passage scorers distilled from [DualDet-v3-9B](https://huggingface.co/ecogpt/dualdet-v3-9b) by [EcoGPT](https://ecogpt.com).

## What this fork adds

Proofline is a writing app for essays, papers and problem sets. It runs in the browser or as a Windows desktop app, and the editor stores drafts on your device.

### Autofill

Pause after a few words and grey ghost text appears at the caret. Press `Tab` to accept it, keep typing to ignore it, or press `Esc` to dismiss it. Suggestions learn from drafts already on your device and from the built-in examples, and candidates on the Proofline cliché list are skipped. Turn autofill off with **Turn off autofill** in the command palette.

### Grammar and plain language

The lightbulb in the footer shows how many writing issues the open draft contains. Press `F8` or click the lightbulb to open a plain-language review card. It explains the issue and offers a replacement, **Ignore**, **Next issue** and **Fix all grammar**. Errors are marked with a rounded highlight as you type, `Tab` applies the suggestion at the caret, and clear grammar mistakes fix themselves while you write. The checker covers subject–verb agreement, `a` / `an`, `then` / `than`, contractions, repeated words, spacing, wordy phrases and AI clichés. Spelling stays separate on `F7`.

The full guide is in [docs/WRITING.md](docs/WRITING.md).

### LaTeX

In a normal draft, write `$x^2$` inline or `$$…$$` for a display equation. Click an equation to edit it, or use the equation editor's one-tap palette for fractions, roots, powers, integrals, Greek letters, relations and sets. New LaTeX drafts start from Article, Math homework, AMS paper, Thesis or Slides templates, with a math scratchpad and **Paste LaTeX** close by. The LaTeX workspace has a draggable source/preview split, local PDF compilation, references, project files and TeX export. See [playground/TEX.md](playground/TEX.md).

### Long writing sessions

Focus view, typewriter scrolling, block selection, version history, a word goal and a writing timer. Import Markdown, text, `.tex` and `.bib` project files; export Markdown, Word, HTML, TeX source, a LaTeX project zip, plain text or a PDF through print. Drafts can be grouped and pinned, and the command palette reaches every action.

The Windows app adds a local MCP server so Claude Code, Codex, ChatGPT and other MCP clients can read and edit drafts. It is opt-in, listens only on `127.0.0.1`, and requires the private token shown in the **AI agents** dialog.

### Keyboard shortcuts

| Action | Shortcut |
| --- | --- |
| Accept autofill | `Tab` when the grey suggestion is visible |
| Apply a grammar, style or spelling suggestion | `Tab` with the caret on the marked text |
| Dismiss autofill or the review card | `Esc` |
| Review grammar and plain language | `F8` |
| Review spelling | `F7` |
| Command palette | `/` at the start of a line, or `Ctrl`/`Cmd` + `/` |
| Save | `Ctrl`/`Cmd` + `S` |
| Open a file (desktop app) | `Ctrl`/`Cmd` + `O` |
| Insert a link | `Ctrl`/`Cmd` + `K` |
| Undo / redo | `Ctrl`/`Cmd` + `Z` / `Shift` + `Ctrl`/`Cmd` + `Z` |


## Install

**Windows app**: download `Proofline-Setup-*.exe` for the installer or `Proofline-windows-*.zip` for the portable build from the [Releases](../../releases) page. The app keeps drafts on your computer and includes the local MCP server. Windows may show an unknown-publisher warning because the app is not code-signed yet.

**In the browser**: open the [editor](https://proofline.iexdevs.com/) or run it locally (below). Drafts are stored in this browser.

**The font by itself**: download [ProoflineSans.ttf](https://proofline.iexdevs.com/ProoflineSans.ttf), open it, and choose **Install**. Select a draft in an editor that supports contextual alternates and switch its font to Proofline. Switch back to your usual typeface when you're done.

**On the web**, put [ProoflineSans.woff2](dist/ProoflineSans.woff2) beside your stylesheet.

```css
@font-face {
  font-family: "Proofline";
  src: url("./ProoflineSans.woff2") format("woff2");
}

.draft {
  font-family: "Proofline", sans-serif;
  font-feature-settings: "calt" 1;
  letter-spacing: normal;
  line-height: 1.5;
}
```

Chrome on macOS is the tested reference. Some apps disable contextual alternates, split phrases at line breaks, or display the underline in monochrome.

## Run locally

For the Next.js editor, run these commands from the repository root with Node.js 24.

```sh
cd playground
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). The app copies the font, film, captions and benchmark report at startup. Run `npm run build` for a static site in `playground/out/`. Run `npm test` for the writing rules and autofill tests.

For the full offline editor, open `dist/index.html` in Chrome after cloning the repository. Choose **Tech** to try a longer sample. The optional MiniLM model loads only when selected.

The release workflow in `.github/workflows/release.yml` builds the static web app, the Windows portable zip and the installer. It runs when `playground/package.json` changes on `main`, and uses the matching `CHANGELOG.md` section for the release notes.

## Benchmarks

[![AI passages caught at a 1% human false alarm limit. Proofline and EcoGPT scored 62.8% and 61.0% across six development sources, and 91.3% and 33.8% on the filtered HAPE reserve.](docs/assets/benchmark.svg)](https://proofline.iexdevs.com/benchmarks/)

We tested 432 distinct synthetic English sentences. We used one of the two sets to develop the phrase rules, so these counts measure regression coverage.

| What the font did | Count |
| --- | ---: |
| Underlined the entire target phrase | 165 of 215 |
| Underlined only part of the target | 12 of 215 |
| Missed the target entirely | 38 of 215 |
| Flagged a control sentence | 2 of 217 |

A full match can include extra words. On the separate 100-target set, full matches stayed at 55 with two false alarms on 100 controls. The [evaluation report](https://proofline.iexdevs.com/benchmarks/) includes individual examples.

The **passage scorer** checks longer drafts. We measured the share of machine-written passages caught while allowing each model to flag at most 1% of human passages. We set thresholds separately for each row and model.

| Passages | Proofline | EcoGPT |
| --- | ---: | ---: |
| Six sources used for selection, 1,850 pairs | 62.8% | 61.0% |
| HAPE reserve after overlap filtering, 485 pairs | 91.3% | 33.8% |

With exactly 17 human flags each on the six sources, Proofline caught 1,127 passages and EcoGPT caught 1,129. With three each on the reserve, Proofline caught 426 and EcoGPT caught 164. The reserve tests new documents from a familiar corpus. The editor uses a fixed threshold that flagged 47 of 1,850 human passages across the six sources. Neither a score nor an underline establishes authorship.

[Training and evaluation methods](DESIGN.md) · [Benchmark results](eval/ranking.json) · [Film download](dist/Spare-Key.mp4) · [English captions](dist/Spare-Key.vtt)

## Credits

Proofline is made by [IEXDevs](https://iexdevs.com). It started from the original [Slop Sans](https://github.com/context-dot-dev/slopsans) code and font by Context.dev. Thank you to the original authors: we kept the cliché-underlining idea and rebuilt the editor, autofill, proofreader, LaTeX tooling and desktop app around it. See [NOTICE.md](NOTICE.md) for licensing.

Proofline Sans uses [Inter](https://github.com/rsms/inter) outlines under the [SIL Open Font License](dist/OFL.txt). Keep the [EcoGPT attribution license](dist/EcoGPT-LICENSE.txt) and [third-party notices](dist/ThirdPartyNotices.txt) with redistributed files. The film uses a fictional example and synthetic narration.

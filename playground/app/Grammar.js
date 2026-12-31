'use client';

import { useEffect, useRef, useState } from 'react';
import { findIssues } from './writing-rules.mjs';
import { sentenceRange } from './rewrite.mjs';
import { loadSlop } from './slop.mjs';
import { paintInk, rangeFor } from './ink';
import { Lightbulb, Sparkles, X } from './Icons';

const autoKey = 'slop.grammar.auto';
// Rules safe enough to apply while typing: one obvious wording, no judgement call.
const AUTO_TITLES = new Set([
  'A or an', 'Apostrophe', 'Spacing', 'Extra punctuation', 'Could of', 'Then or than',
  'A lot', 'Intensive purposes', 'Couldn’t care less', 'Between you and me',
  'Subject and verb', 'Past participle', 'There is / there are', 'Repeated word',
  'Capitalization', 'Pronoun I', 'Its or it’s', 'Their or there',
  'Common word', 'Your or you’re', 'There or they’re', 'These kind of',
  'Fewer / less', 'Amount or number', 'Loose or lose', 'Disguised characters',
]);
const layers = ['.commands', 'dialog[open]', '.formula', '.problem-pop', '.spelling-menu', '.selection-tools'];
const blocked = () => layers.some((selector) => {
  const el = document.querySelector(selector);
  return !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
});
const paperFor = (editor) => editor?.view?.dom?.closest('.paper');
// Edge spaces are invisible in the strikethrough change row (the whole point
// of a spacing fix), so show them as ␣.
const visibleSpace = (s) => s
  .replace(/^\s+/, (m) => '␣'.repeat(m.length))
  .replace(/\s+$/, (m) => '␣'.repeat(m.length));

function blocks(doc) {
  const found = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    if (node.type.spec.code) return false;
    let text = '';
    const map = [];
    node.forEach((child, offset) => {
      if (child.isText) {
        text += child.text;
        for (let i = 0; i < child.text.length; i++) map.push(pos + 1 + offset + i);
      } else {
        text += '\uFFFC';
        map.push(pos + 1 + offset);
      }
    });
    found.push({ text, map });
    return false;
  });
  return found;
}

export default function Grammar({ editor, enabled, edit, notice, docId }) {
  const [count, setCount] = useState(0);
  const [menu, setMenu] = useState(null);
  const [preview, setPreview] = useState(null);
  const [readyRewrites, setReadyRewrites] = useState(() => new Map());
  const flaggedSentences = useRef(new Set());
  const hoverKey = useRef(null);
  const issues = useRef([]);
  const ignored = useRef(new Set());
  const autoUndo = useRef([]); // auto-applied grammar fixes: {from,to,original,replacement} (grey underline, Tab reverts)
  const persistTimer = useRef(null);
  const persistAuto = () => {
    if (!docId) return;
    clearTimeout(persistTimer.current);
    persistTimer.current = setTimeout(() => {
      try { localStorage.setItem(`slop.autoundo.g.${docId}`, JSON.stringify(autoUndo.current)); } catch {}
    }, 300);
  };
  const slop = useRef(null);
  const panel = useRef(null);
  const openKey = useRef(null);
  const review = useRef(null);
  const fixAll = useRef(null);
  const replaceIssue = useRef(null);
  const removeIssue = useRef(null);
  const ignoreIssue = useRef(null);
  const ink = useRef(null);
  const flash = useRef(null);
  const flashTimer = useRef(null);
  const auto = useRef(true);
  const pendingAuto = useRef(false);

  useEffect(() => {
    if (!editor) return undefined;
    if (!enabled) {
      issues.current = [];
      setCount(0);
      setMenu(null);
      setPreview(null);
      CSS.highlights?.delete('grammar');
      CSS.highlights?.delete('plain-style');
      return undefined;
    }
    let alive = true;
    const layer = ink.current;
    try { auto.current = localStorage.getItem(autoKey) !== '0'; } catch {}

    loadSlop().then((model) => {
      if (!alive) return;
      slop.current = model;
      scan();
    });

    const view = editor.view;
    try {
      const saved = JSON.parse(localStorage.getItem(`slop.autoundo.g.${docId}`) || '[]');
      autoUndo.current = (Array.isArray(saved) ? saved : []).filter(
        (e) => e && e.to > e.from && editor.state.doc.textBetween(e.from, e.to) === e.replacement);
    } catch { autoUndo.current = []; }
    const paper = paperFor(editor);
    let timer;
    let frame;
    let scrollFrame;

    const hide = () => { openKey.current = null; setMenu(null); hoverKey.current = null; setPreview(null); };
    const clear = () => {
      CSS.highlights?.delete('grammar');
      CSS.highlights?.delete('plain-style');
      CSS.highlights?.delete('autocorrected-grammar');
    };
    const marksFor = (list) => list.map((issue) => ({
      from: issue.from, to: issue.to, className: 'ink-' + issue.kind,
    }));
    const repaint = () => paintInk(layer, view, [...marksFor(issues.current), ...(flash.current || [])]);
    const paint = (list) => {
      if (CSS.highlights && window.Highlight) {
        const grammar = new Highlight();
        const style = new Highlight();
        grammar.priority = 2;
        style.priority = 1;
        for (const issue of list) {
          try {
            const range = rangeFor(view, issue.from, issue.to);
            (issue.kind === 'grammar' ? grammar : style).add(range);
          } catch {}
        }
        CSS.highlights.set('grammar', grammar);
        CSS.highlights.set('plain-style', style);
        const autoHL = new Highlight();
        autoHL.priority = 3;
        for (const e of autoUndo.current) {
          try { autoHL.add(rangeFor(view, e.from, e.to)); } catch {}
        }
        if (autoHL.size) CSS.highlights.set('autocorrected-grammar', autoHL);
        else CSS.highlights.delete('autocorrected-grammar');
      }
      paintInk(layer, view, [...marksFor(list), ...(flash.current || [])]);
    };
    // Corrections get a rounded sky-blue glow for a moment, then it fades away.
    const glow = (spans) => {
      clearTimeout(flashTimer.current);
      flash.current = spans.filter((s) => s.to > s.from)
        .map((s) => ({ ...s, className: 'ink-correction' }));
      paintInk(layer, view, flash.current);
      flashTimer.current = setTimeout(() => {
        flash.current = null;
        if (alive) repaint();
      }, 2400);
    };
    const dropFlash = () => {
      clearTimeout(flashTimer.current);
      flash.current = null;
    };
    function autoFix() {
      if (!auto.current || view.composing) return false;
      const { from, empty } = editor.state.selection;
      if (!empty) return false;
      const before = editor.state.doc.textBetween(Math.max(0, from - 2), from);
      if (!/[\s.,;:!?)\]”’"']$/.test(before)) return false;
      // Near the caret: within 2 chars, or (Capitalization / Pronoun I) still
      // inside the word right after the fixed word, with no sentence boundary
      // crossed since — the moment a person types the following space.
      const near = (i) => {
        if (from - i.to > 2) {
          if (i.title !== 'Capitalization' && i.title !== 'Pronoun I') return false;
          const doc = editor.state.doc;
          const word = /^[A-Za-z']+/.exec(doc.textBetween(i.from, Math.min(doc.content.size, i.from + 32)))?.[0] || '';
          const between = doc.textBetween(i.from + word.length, from);
          if (!/^ ?[A-Za-z']* ?$/.test(between) || /[.!?]/.test(between)) return false;
        }
        return true;
      };
      const issue = issues.current
        .filter((i) => i.kind === 'grammar' && !i.remove && i.replacements.length === 1
          && i.replacements[0] && AUTO_TITLES.has(i.title) && i.to <= from && near(i)
          && editor.state.doc.textBetween(i.from, i.to) === i.text)
        .sort((a, b) => b.to - a.to)[0];
      if (!issue) return false;
      const value = issue.replacements[0];
      hide();
      dropFlash();
      view.dispatch(view.state.tr.insertText(value, issue.from, issue.to).setMeta('grammarAuto', true));
      autoUndo.current.push({ from: issue.from, to: issue.from + value.length, original: issue.text, replacement: value });
      persistAuto();
      glow([{ from: issue.from, to: issue.from + value.length }]);
      return true;
    }
    function scan() {
      if (!alive || editor.isDestroyed) return;
      const list = [];
      for (const block of blocks(editor.state.doc)) {
        const found = findIssues(block.text, slop.current);
        for (const issue of found) {
          if (issue.to <= issue.from) continue;
          const key = issue.kind + ':' + issue.title + ':' + block.text.slice(issue.from, issue.to).toLowerCase();
          if (ignored.current.has(key)) continue;
          const from = block.map[issue.from];
          const end = block.map[issue.to - 1];
          if (from == null || end == null) continue;
          list.push({ ...issue, from, to: end + 1, key });
        }
      }
      issues.current = list;
      // Flagged slop sentences pre-generate in the background once the
      // rewrite model is loaded (Rewrite queues silently until then and
      // never auto-downloads). Dispatched once per unique sentence.
      for (const issue of list) {
        if (issue.kind !== 'slop') continue;
        const range = sentenceRange(editor.state.doc, issue.from);
        if (!range) continue;
        const sentence = editor.state.doc.textBetween(range.from, range.to, ' ').trim();
        if (sentence.length < 3 || flaggedSentences.current.has(sentence)) continue;
        if (flaggedSentences.current.size > 100) flaggedSentences.current.clear();
        flaggedSentences.current.add(sentence);
        document.dispatchEvent(new CustomEvent('slop-pregenerate', { detail: { text: sentence } }));
      }
      paint(list);
      setCount(list.length);
      if (pendingAuto.current) {
        pendingAuto.current = false;
        if (autoFix()) return;
      }
    }
    function open(issue, focus) {
      try {
        const rect = rangeFor(view, issue.from, issue.to).getBoundingClientRect();
        const left = Math.max(8, Math.min(rect.left - 8, innerWidth - 336));
        const style = rect.bottom + 188 < innerHeight
          ? { left, top: rect.bottom + 8 }
          : { left, bottom: innerHeight - rect.top + 8 };
        openKey.current = issue.key;
        hoverKey.current = null;
        setPreview(null);
        setMenu({ issue, style, focus });
      } catch { hide(); }
    }
    function atCaret() {
      if (blocked()) return hide();
      const { from, empty } = editor.state.selection;
      if (!empty) return hide();
      const issue = issues.current.find((i) => i.from <= from && i.to >= from);
      if (!issue) return hide();
      if (openKey.current !== issue.key) open(issue, false);
    }
    function reviewNext() {
      const list = issues.current;
      if (!list.length) {
        notice('No plain-language issues');
        return;
      }
      const pos = editor.state.selection.from;
      const next = list.find((i) => i.to > pos) || list[0];
      editor.chain().focus().setTextSelection(next.to).scrollIntoView().run();
      open(next, true);
    }
    function replace(issue, value) {
      if (editor.state.doc.textBetween(issue.from, issue.to) !== issue.text) { scan(); return hide(); }
      hide();
      dropFlash();
      view.dispatch(editor.state.tr.insertText(value, issue.from, issue.to).scrollIntoView());
      glow([{ from: issue.from, to: issue.from + value.length }]);
      editor.commands.focus();
    }
    function remove(issue) {
      if (editor.state.doc.textBetween(issue.from, issue.to) !== issue.text) { scan(); return hide(); }
      let from = issue.from;
      let to = issue.to;
      const doc = editor.state.doc;
      if (from > 0 && doc.textBetween(from - 1, from) === ' ') from--;
      const next = to < doc.content.size ? doc.textBetween(to, to + 1) : '';
      if (next === ',' || next === '.') {
        to++;
        if (to < doc.content.size && doc.textBetween(to, to + 1) === ' ') to++;
      } else if (next === ' ') to++;
      hide();
      dropFlash();
      view.dispatch(editor.state.tr.insertText('', from, to).scrollIntoView());
      glow([{ from, to: Math.min(from + 1, editor.state.doc.content.size) }]);
      editor.commands.focus();
    }
    function ignore(issue) {
      ignored.current.add(issue.key);
      issues.current = issues.current.filter((i) => i.key !== issue.key);
      paint(issues.current);
      setCount(issues.current.length);
      hide();
      editor.commands.focus();
    }
    function applyAll() {
      const safe = issues.current.filter((i) => i.kind === 'grammar' && !i.remove
        && i.replacements.length === 1 && i.replacements[0]);
      if (!safe.length) { notice('No grammar fixes to apply'); return; }
      const tr = editor.state.tr;
      const done = [];
      let n = 0;
      for (const issue of [...safe].sort((a, b) => b.from - a.from)) {
        if (editor.state.doc.textBetween(issue.from, issue.to) !== issue.text) continue;
        tr.insertText(issue.replacements[0], issue.from, issue.to);
        done.push({ from: issue.from, to: issue.from + issue.replacements[0].length });
        n++;
      }
      hide();
      dropFlash();
      if (!n) { notice('No grammar fixes to apply'); return; }
      view.dispatch(tr);
      glow(done);
      editor.commands.focus();
      notice(`${n} grammar ${n === 1 ? 'issue' : 'issues'} fixed`);
    }
    review.current = reviewNext;
    fixAll.current = applyAll;
    replaceIssue.current = replace;
    removeIssue.current = remove;
    ignoreIssue.current = ignore;

    const schedule = (delay = 280) => {
      clearTimeout(timer);
      timer = setTimeout(scan, delay);
    };
    const typed = (transaction) => {
      const [step] = transaction.steps;
      if (transaction.steps.length !== 1 || !step?.slice) return false;
      const size = step.slice.content.size;
      return size > 0 && size <= 24;
    };
    // Immediate caret-local autocorrect on each typed transaction (the scan
    // backstop only runs after a pause, by which time the caret has moved).
    let autoTick = 0;
    function tryAutoFixNow() {
      if (!auto.current || view.composing || editor.isDestroyed) return;
      const { from, empty } = editor.state.selection;
      if (!empty) return;
      const doc = editor.state.doc;
      const $pos = doc.resolve(from);
      if (!$pos.parent.isTextblock || $pos.parent.type.spec.code) return;
      const blockStart = $pos.start();
      const text = $pos.parent.textContent;
      const caretInBlock = from - blockStart;
      const issue = findIssues(text, slop.current)
        .filter((i) => i.kind === 'grammar' && !i.remove && i.replacements.length === 1
          && i.replacements[0] && AUTO_TITLES.has(i.title))
        .filter((i) => {
          const to = blockStart + i.to;
          if (to > from) return false;
          if (from - to <= 2) return true;
          if (i.title !== 'Capitalization' && i.title !== 'Pronoun I') return false;
          const word = /^[A-Za-z']+/.exec(text.slice(i.from))?.[0] || '';
          const between = text.slice(i.from + word.length, caretInBlock);
          return /^ ?[A-Za-z']* ?$/.test(between) && !/[.!?]/.test(between);
        })
        .sort((a, b) => b.to - a.to)[0];
      if (!issue) return;
      const value = issue.replacements[0];
      const docFrom = blockStart + issue.from;
      const docTo = blockStart + issue.to;
      if (doc.textBetween(docFrom, docTo) !== issue.text) return;
      if (autoUndo.current.some((e) => e.from === docFrom && e.original === issue.text)) return;
      hide();
      dropFlash();
      view.dispatch(view.state.tr.insertText(value, docFrom, docTo).setMeta('grammarAuto', true));
      autoUndo.current.push({ from: docFrom, to: docFrom + value.length, original: issue.text, replacement: value });
      persistAuto();
      glow([{ from: docFrom, to: docFrom + value.length }]);
    }
    const transaction = ({ transaction }) => {
      if (transaction.docChanged) {
        if (autoUndo.current.length) {
          autoUndo.current = autoUndo.current
            .map((e) => ({ ...e, from: transaction.mapping.map(e.from, 1), to: transaction.mapping.map(e.to, -1) }))
            .filter((e) => e.to > e.from && editor.state.doc.textBetween(e.from, e.to) === e.replacement);
          persistAuto();
        }
        hide();
        clear();
        dropFlash();
        paintInk(layer, view, []);
        if (typed(transaction) && !transaction.getMeta('grammarAuto') && !transaction.getMeta('grammarAutoUndo')) {
          pendingAuto.current = true;
          const tick = ++autoTick;
          requestAnimationFrame(() => { if (tick === autoTick) tryAutoFixNow(); });
        }
        schedule(pendingAuto.current ? 150 : 280);
      } else if (transaction.selectionSet) {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => atCaret());
      }
    };
    const click = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => atCaret());
    };
    function applyAtCaret() {
      if (blocked() || panel.current?.contains(document.activeElement)) return false;
      const { from, empty } = editor.state.selection;
      if (!empty) return false;
      const issue = issues.current.find((i) => i.from <= from && i.to >= from);
      if (!issue) return false;
      if (issue.replacements[0]) replace(issue, issue.replacements[0]);
      else if (issue.remove) remove(issue);
      else return false;
      return true;
    }
    function keys(event) {
      if (event.key === 'F8') {
        event.preventDefault();
        event.stopPropagation();
        reviewNext();
        return;
      }
      if (event.key === 'Tab' && !event.shiftKey && !event.metaKey && !event.ctrlKey && !event.altKey) {
        const { from: caret, empty } = editor.state.selection;
        const hit = empty && autoUndo.current.find((e) => e.from <= caret && caret <= e.to);
        if (hit) {
          autoUndo.current = autoUndo.current.filter((e) => e !== hit);
          persistAuto();
          view.dispatch(view.state.tr.insertText(hit.original, hit.from, hit.to).setMeta('grammarAutoUndo', true));
          event.preventDefault();
          event.stopImmediatePropagation();
          return;
        }
        if (applyAtCaret()) {
          event.preventDefault();
          event.stopImmediatePropagation();
          return;
        }
      }
      if (event.key === 'Escape' && openKey.current) {
        event.preventDefault();
        hide();
        editor.commands.focus();
      }
    }
    const outside = (event) => {
      if (!panel.current?.contains(event.target)) hide();
    };
    const scroll = () => {
      hide();
      cancelAnimationFrame(scrollFrame);
      scrollFrame = requestAnimationFrame(repaint);
    };
    const resize = () => {
      hide();
      repaint();
    };
    const autoToggle = (event) => {
      const next = event.detail ?? (localStorage.getItem(autoKey) !== '0');
      auto.current = next;
      if (!next) pendingAuto.current = false;
    };

    // Hover preview: the change diff floats at the underlined span itself
    // (all kinds: grammar, style, slop), so the card only explains + acts.
    const clearHover = () => {
      if (hoverKey.current) { hoverKey.current = null; setPreview(null); }
    };
    const onHover = (event) => {
      if (blocked() || openKey.current) return clearHover();
      if (matchMedia('(pointer: coarse)').matches) return clearHover();
      const pos = view.posAtCoords({ left: event.clientX, top: event.clientY });
      const issue = pos && issues.current.find((i) => i.from <= pos.pos && i.to >= pos.pos);
      if (!issue) return clearHover();
      if (hoverKey.current === issue.key) return;
      try {
        const rect = rangeFor(view, issue.from, issue.to).getBoundingClientRect();
        const left = Math.max(8, Math.min(rect.left - 8, innerWidth - 300));
        const estLines = Math.max(1, Math.ceil(((issue.text?.length || 0)
          + (issue.replacements[0]?.length || issue.message?.length || 0) + 18) / 34));
        const estHeight = 36 + estLines * 19;
        const style = rect.bottom + estHeight + 8 < innerHeight
          ? { left, top: rect.bottom + 6 }
          : { left, bottom: innerHeight - rect.top + 6 };
        hoverKey.current = issue.key;
        setPreview({ issue, style });
      } catch { clearHover(); }
    };

    const rewriteReady = (event) => {
      const { text, rewrite, mode: readyMode } = event.detail || {};
      if (!text || !rewrite || (readyMode && readyMode !== 'rewrite')) return;
      setReadyRewrites((prev) => {
        if (prev.get(text) === rewrite) return prev;
        const next = new Map(prev);
        next.set(text, rewrite);
        return next;
      });
    };

    editor.on('transaction', transaction);
    document.addEventListener('keydown', keys, true);
    document.addEventListener('slop-rewrite-ready', rewriteReady);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('review-writing', reviewNext);
    document.addEventListener('fix-writing', applyAll);
    document.addEventListener('slop-grammar-auto', autoToggle);
    view.dom.addEventListener('click', click);
    view.dom.addEventListener('pointermove', onHover);
    view.dom.addEventListener('pointerleave', clearHover);
    paper?.addEventListener('scroll', scroll, true);
    window.addEventListener('resize', resize);
    if (slop.current) scan();

    return () => {
      alive = false;
      clearTimeout(timer);
      clearTimeout(persistTimer.current);
      clearTimeout(flashTimer.current);
      cancelAnimationFrame(frame);
      cancelAnimationFrame(scrollFrame);
      editor.off('transaction', transaction);
      document.removeEventListener('keydown', keys, true);
      document.removeEventListener('slop-rewrite-ready', rewriteReady);
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('review-writing', reviewNext);
      document.removeEventListener('fix-writing', applyAll);
      document.removeEventListener('slop-grammar-auto', autoToggle);
      view.dom.removeEventListener('click', click);
      view.dom.removeEventListener('pointermove', onHover);
      view.dom.removeEventListener('pointerleave', clearHover);
      paper?.removeEventListener('scroll', scroll, true);
      window.removeEventListener('resize', resize);
      clear();
      paintInk(layer, view, []);
      flash.current = null;
      pendingAuto.current = false;
      review.current = null;
      fixAll.current = null;
      replaceIssue.current = null;
      removeIssue.current = null;
      ignoreIssue.current = null;
      setMenu(null);
      setPreview(null);
    };
  }, [editor, enabled]);

  useEffect(() => {
    if (!menu?.focus || !panel.current) return;
    panel.current.querySelector('.writing-actions button')?.focus();
  }, [menu]);

  const grammar = issues.current.filter((i) => i.kind === 'grammar').length;
  const menuRewrite = (() => {
    if (!menu || menu.issue.kind !== 'slop' || !editor) return null;
    try {
      const range = sentenceRange(editor.state.doc, menu.issue.from);
      if (!range) return null;
      const sentence = editor.state.doc.textBetween(range.from, range.to, ' ').trim();
      return readyRewrites.get(sentence) || null;
    } catch { return null; }
  })();

  return (
    <>
      <button
        type="button"
        className="spell-status proof-status"
        aria-label={enabled ? 'Review plain language and grammar' : 'Enable plain-language checks'}
        data-tip={enabled ? 'Review plain language and grammar (F8) · turn off with Plain-language check' : 'Enable plain-language checks'}
        onClick={() => (enabled ? review.current?.() : edit({ proof: true }))}
      >
        <Lightbulb />
        {enabled ? count : 'Off'}
      </button>
      <div ref={ink} className="ink-layer" aria-hidden="true" />
      {menu && (
        <div
          ref={panel}
          role="group"
          aria-label="Writing suggestions"
          className="writing-menu"
          style={menu.style}
          onMouseDown={(e) => e.preventDefault()}
        >
          <div className="writing-head">
            <span className={`writing-kind ${menu.issue.kind}`}>{menu.issue.title}</span>
            <button type="button" aria-label="Close suggestions" onClick={() => { openKey.current = null; setMenu(null); }}>
              <X />
            </button>
          </div>
          <p>{menu.issue.message}</p>
          <div className="writing-actions">
            {menu.issue.replacements.map((value, index) => (
              <button type="button" key={index} className={index === 0 ? 'primary' : ''}
                onClick={() => replaceIssue.current?.(menu.issue, value)}>
                {value}
              </button>
            ))}
            {menu.issue.remove && (
              <button type="button" className={menu.issue.replacements.length ? '' : 'primary'}
                onClick={() => removeIssue.current?.(menu.issue)}>
                Remove
              </button>
            )}
            <button type="button" onClick={() => ignoreIssue.current?.(menu.issue)}>Ignore</button>
            {menuRewrite && (
              <button type="button" onClick={() => document.dispatchEvent(new CustomEvent('slop-rewrite', { detail: { sentence: true, from: menu.issue.from } }))}>
                Rewrite ready: “{menuRewrite.length > 42 ? `${menuRewrite.slice(0, 42)}…` : menuRewrite}”
              </button>
            )}
          </div>
          {(menu.issue.replacements[0] || menu.issue.remove) && (
            <p className="writing-tab"><kbd>Tab</kbd> {menu.issue.replacements[0] ? 'to apply' : 'to remove'}</p>
          )}
          <div className="writing-rewrite">
            <button type="button" onClick={() => {
              const issue = menu.issue;
              openKey.current = null;
              setMenu(null);
              document.dispatchEvent(new CustomEvent('slop-rewrite', { detail: { sentence: true, from: issue.from } }));
            }}>
              <Sparkles /> Rewrite sentence
            </button>
            <span>Whole sentence · local model</span>
          </div>
          {issues.current.length > 1 && (
            <div className="writing-foot">
              <button type="button" onClick={() => review.current?.()}>Next issue</button>
              {grammar > 1 && <button type="button" onClick={() => fixAll.current?.()} id="fix-writing">Fix all grammar</button>}
            </div>
          )}
        </div>
      )}
      {preview && !menu && (
        <div className="writing-preview" style={preview.style} aria-hidden="true">
          {(preview.issue.replacements[0] || preview.issue.remove) ? (
            <>
              <s>{visibleSpace(preview.issue.text)}</s>
              <span>→</span>
              {preview.issue.replacements[0]
                ? <strong>{visibleSpace(preview.issue.replacements[0])}</strong>
                : <span className="writing-cut">Remove this</span>}
              <span className="writing-preview-tab"><kbd>Tab</kbd> {preview.issue.replacements[0] ? 'to apply' : 'to remove'}</span>
            </>
          ) : (
            <span className="writing-preview-note"><strong>{preview.issue.title}</strong> {preview.issue.message}</span>
          )}
        </div>
      )}
    </>
  );
}

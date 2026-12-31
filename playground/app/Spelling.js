import { useEffect, useRef, useState } from 'react';
import { SpellCheck } from './Icons';
import { paintInk } from './ink';
import { setEnginePart, failEngine } from './engine.mjs';

const wordsKey = 'slop.dictionary';
const highlight = 'misspelling';
const excluded = new Set([
  'proofline','latex','tex','katex','markdown','chatgpt',
  // Slang and apostrophe-less contractions: intentional voice, not errors.
  // (The grammar checker adds the apostrophe where one is missing.)
  'gonna','wanna','kinda','sorta','dunno','gotcha','lemme','gimme','gotta',
  'yeah','yep','nope','nah',
  'im','cant','wont','dont','isnt','arent','wasnt','werent','hasnt','havent',
  'hadnt','doesnt','didnt','couldnt','shouldnt','wouldnt','mustnt','neednt','aint',
]);
const keyFor = (word) => word.toLowerCase().replaceAll('’',"'");

// All offsets are ProseMirror positions. Join adjacent marks within one paragraph.
function tokens(doc, known) {
  const found = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return;
    if (node.type.spec.code) return false;
    let text = '';
    node.forEach((part) => {
      text += part.isText && !part.marks.some(m => ['code','link'].includes(m.type.name))
        ? part.text : ' '.repeat(part.nodeSize);
    });
    const clean = text.replace(/(?:https?:\/\/|www\.|[\w.+-]+@|\\|(?:^|\s)\/)\S*/gi, s => ' '.repeat(s.length));
    for (const match of clean.matchAll(/\b[A-Za-z]+(?:['’][A-Za-z]+)*\b/g)) {
      const word = match[0];
      if (word.length < 2 || word.length > 32 || known.has(keyFor(word)) ||
          /^[A-Z]+$|[a-z][A-Z]/.test(word) ||
          /[\p{L}]/u.test((clean[match.index-1] || '') + (clean[match.index+word.length] || ''))) continue;
      // Mid-sentence capitalised words are proper nouns until proven otherwise
      // ("Priya", "Kwame") — the dictionary can't know every name, and
      // guessing ("Oriya", "Knave") is worse than silence. Sentence-initial
      // capitalised words are still checked.
      if (/^[A-Z][a-z]+$/.test(word)) {
        let at = match.index - 1;
        while (at >= 0 && clean[at] === ' ') at--;
        if (at >= 0 && '"’”\])'.includes(clean[at])) {
          at--;
          while (at >= 0 && clean[at] === ' ') at--;
        }
        const sentenceStart = at < 0 || /[.!?]/.test(clean[at]);
        if (!sentenceStart) continue;
      }
      const from = pos + 1 + match.index;
      found.push({word, from, to:from+word.length});
    }
    return false;
  });
  return found;
}

function rangeFor(view, {from,to}) {
  const a = view.domAtPos(from,1), b = view.domAtPos(to,-1);
  const range = document.createRange();
  range.setStart(a.node,a.offset);
  range.setEnd(b.node,b.offset);
  return range;
}

export default function Spelling({ editor, enabled, edit, notice, docId }) {
  const next = useRef(null);
  const [count, setCount] = useState(0);
  const [menu, setMenu] = useState(null);
  const panel = useRef(null);
  const api = useRef(null);
  const flashLayer = useRef(null);
  useEffect(() => {
    // Geist Auto shows corrected spellings on screen only; the saved text is unchanged.
    try { document.querySelector('.workspace')?.toggleAttribute('data-autofont', localStorage.getItem('slop.autofont') === '1'); } catch {}
  }, []);
  useEffect(() => {
    if (!enabled) { setEnginePart('spelling', 1); return; }
    if (!CSS.highlights || !window.Highlight) {
      setEnginePart('spelling', 1);
      editor.view.dom.spellcheck = true;
      return () => {editor.view.dom.spellcheck = false;};
    }
    let timer, frame, revision = 0, request = 0, matches = [], current, suggestion, all, pendingNext = false, tabAccept = false;
    let autoFixed = []; // auto-applied spelling fixes: {from,to,original,replacement} (grey, Tab reverts)
    let lastTyped = false;
    try {
      const saved = JSON.parse(localStorage.getItem(`slop.autoundo.s.${docId}`) || '[]');
      autoFixed = (Array.isArray(saved) ? saved : []).filter(
        (e) => e && e.to > e.from && editor.state.doc.textBetween(e.from, e.to) === e.replacement);
    } catch { autoFixed = []; }
    let persistTimerS;
    const persistAuto = () => {
      if (!docId) return;
      clearTimeout(persistTimerS);
      persistTimerS = setTimeout(() => {
        try { localStorage.setItem(`slop.autoundo.s.${docId}`, JSON.stringify(autoFixed)); } catch {}
      }, 300);
    };
    const worker = new Worker(new URL('./spelling.worker.js', import.meta.url));
    const { view } = editor;
    const dom = view.dom;
    const paper = dom.closest('.paper');
    const inkLayer = flashLayer.current;
    const known = new Set(excluded);
    const personal = new Set();
    try {
      for (const word of JSON.parse(localStorage.getItem(wordsKey) || '[]')) {
        known.add(word);
        personal.add(word);
      }
    } catch {}
    function hide() {
      request++;
      current = suggestion = null;
      tabAccept = false;
      setMenu(null);
    }
    function show(index, explicit) {
      if (!matches.length || document.querySelector('.commands,dialog[open],.formula')) return;
      current = matches[index];
      suggestion = null;
      setMenu(null);
      if (explicit) {
        editor.chain().focus().setTextSelection(current.to).scrollIntoView().run();
      }
      worker.postMessage({word:current.word,id:++request});
    }
    next.current = () => {
      if (!matches.length) {
        pendingNext = true;
        scan();
        return;
      }
      const pos = editor.state.selection.from;
      const i = matches.findIndex(m => m.to > pos);
      show(i < 0 ? 0 : i, true);
    };
    function atCaret(click=false) {
      const {from,empty} = editor.state.selection;
      if (!empty || !editor.isFocused) return hide();
      if (!click && (editor.isActive('table') || editor.isActive('listItem') ||
          editor.isActive('taskItem') || editor.isActive('columns'))) return hide();
      const i = matches.findIndex(m => (click ? m.from <= from : m.from < from) && (m.to >= from ||
        (!click && from === m.to+1 && editor.state.doc.textBetween(m.to,from) === ' ')));
      if (i < 0) hide();
      else if (matches[i] !== current) show(i,false);
    }
    function paint() {
      // CSS highlights leave text nodes, font ligatures and the saved document untouched.
      const ranges = new Highlight();
      for (const match of matches) ranges.add(rangeFor(view,match));
      CSS.highlights.set(highlight,ranges);
      const autoHL = new Highlight();
      for (const e of autoFixed) {
        try { autoHL.add(rangeFor(view,e)); } catch {}
      }
      if (autoHL.size) CSS.highlights.set('autocorrected-spelling', autoHL);
      else CSS.highlights.delete('autocorrected-spelling');
      setCount(matches.length);
    }
    // Just-completed word: apply the worker's gated fix automatically
    // (common typos / one-edit same-letter only), marked grey.
    function requestAutoFix(m) {
      if (autoFixed.some((e) => e.from === m.from && e.original === m.word)) return;
      const id = ++request;
      const once = ({data}) => {
        if (!data.fixes || data.id !== id) return;
        worker.removeEventListener('message', once);
        const fix = data.fixes[m.word];
        if (!fix) return;
        if (editor.state.doc.textBetween(m.from, m.to) !== m.word) return;
        view.dispatch(editor.state.tr.insertText(fix, m.from, m.to).setMeta('spellAutoUndo', true));
        autoFixed.push({ from: m.from, to: m.from + fix.length, original: m.word, replacement: fix });
        persistAuto();
        flash([{ from: m.from, to: m.from + fix.length }]);
        paint();
      };
      worker.addEventListener('message', once);
      worker.postMessage({fix: [m.word], id});
    }
    function maybeAutoFix() {
      if (!lastTyped || !editor.isFocused) return;
      const caret = editor.state.selection.from;
      const m = matches.find((x) => x.to <= caret && caret - x.to <= 12 &&
        !autoFixed.some((e) => e.from === x.from && e.original === x.word));
      if (m) requestAutoFix(m);
    }
    // Immediate path: a typed space/punctuation completing a word requests
    // its gated fix right away (scan backstop keeps caret-proximity rules).
    function typedWordFix() {
      if (!editor.isFocused) return;
      const doc = editor.state.doc;
      const caret = editor.state.selection.from;
      if (caret === 0) return;
      // Only when a word was just completed by space/punctuation — never
      // mid-word (fixing "airpor" while typing corrupts the word).
      if (/[A-Za-z'’]/.test(doc.textBetween(caret - 1, caret))) return;
      let end = caret;
      if (end > 0 && doc.textBetween(end - 1, end) === ' ') end--;
      let start = end;
      while (start > 0 && /[A-Za-z'’]/.test(doc.textBetween(start - 1, start))) start--;
      if (start >= end || end - start < 2) return;
      const word = doc.textBetween(start, end);
      const m = matches.find((x) => x.from === start && x.to === end && x.word === word)
        || { word, from: start, to: end };
      requestAutoFix(m);
    }
    function scan() {
      clearTimeout(timer);
      if (view.composing) { timer=setTimeout(scan,250); return; }
      all = tokens(editor.state.doc,known);
      worker.postMessage({words:[...new Set(all.map(t=>t.word))],id:++revision});
    }
    function changed({transaction}) {
      if (!transaction.docChanged) {
        if (transaction.selectionSet) {
          cancelAnimationFrame(frame);
          frame = requestAnimationFrame(() => atCaret());
        }
        return;
      }
      if (autoFixed.length) {
        autoFixed = autoFixed
          .map((e) => ({ ...e, from: transaction.mapping.map(e.from, 1), to: transaction.mapping.map(e.to, -1) }))
          .filter((e) => e.to > e.from && editor.state.doc.textBetween(e.from, e.to) === e.replacement);
        persistAuto();
      }
      lastTyped = !transaction.getMeta('spellAutoUndo') &&
        transaction.steps.some((s) => s.slice && s.slice.content.size > 0 && s.slice.content.size <= 24);
      hide();
      revision++;
      clearTimeout(fadeTimer);
      flashSpans = [];
      paintInk(inkLayer, view, []);
      // Keep unrelated underlines steady as text moves around them.
      if (matches.length) {
        matches = matches.map(m => ({word:m.word, from:transaction.mapping.map(m.from,1),
          to:transaction.mapping.map(m.to,-1)})).filter(m => m.to > m.from &&
            transaction.doc.textBetween(m.from,m.to) === m.word);
        requestAnimationFrame(() => { if (!editor.isDestroyed && api.current) paint(); });
      }
      if (lastTyped) requestAnimationFrame(() => { if (!editor.isDestroyed && api.current) typedWordFix(); });
      clearTimeout(timer);
      timer = setTimeout(scan,330);
    }
    function fail() {
      failEngine('spelling');
      hide();
      setCount(0);
      notice('Dictionary unavailable');
    }
    worker.onerror = fail;
    worker.onmessage = ({data}) => {
      if (data.engineProgress != null) { setEnginePart('spelling', data.engineProgress); return; }
      if (data.error) return fail();
      if (data.errors && data.id === revision) {
        const errors = new Set(data.errors);
        matches = all.filter(t => errors.has(t.word));
        paint();
        maybeAutoFix();
        if (pendingNext) {
          pendingNext = false;
          if (matches.length) next.current(); else notice('No spelling errors found');
        } else atCaret();
      } else if (data.suggestions && data.id === request && current && editor.isFocused &&
        !document.querySelector('.commands,dialog[open],.formula')) {
        const rect = rangeFor(view,current).getBoundingClientRect();
        const bounds = paper.getBoundingClientRect();
        if (rect.bottom < bounds.top || rect.top > bounds.bottom) return hide();
        const left = Math.max(8,Math.min(rect.left-8,innerWidth-304));
        const style = rect.bottom+142 < innerHeight ? {left,top:rect.bottom+7} : {left,bottom:innerHeight-rect.top+7};
        suggestion = {style,word:current.word,choices:data.suggestions,index:0};
        setMenu(suggestion);
        if (tabAccept) { tabAccept = false; accept(0); }
      }
    };
    // Corrected words get a rounded sky-blue glow for a moment, then it's gone.
    let fadeTimer;
    let flashSpans = [];
    const drawFlash = () => paintInk(inkLayer, view, flashSpans.map((s) => ({ ...s, className: 'ink-correction' })));
    function flash(spans) {
      clearTimeout(fadeTimer);
      flashSpans = spans.filter((s) => s.to > s.from);
      drawFlash();
      fadeTimer = setTimeout(() => {
        flashSpans = [];
        paintInk(inkLayer, view, []);
      }, 2400);
    }
    function accept(i) {
      if (!suggestion?.choices[i] || !current) return;
      const {word,from,to} = current;
      const {state} = editor;
      if (state.doc.textBetween(from,to) !== word) return hide();
      const choice = suggestion.choices[i];
      const transaction = state.tr.insertText(choice,from,to);
      hide();
      view.dispatch(transaction.scrollIntoView());
      view.focus();
      flash([{ from, to: from + choice.length }]);
    }
    function ignore(persist) {
      if (!current) return;
      const key = keyFor(current.word);
      known.add(key);
      if (persist) {
        personal.add(key);
        try { localStorage.setItem(wordsKey, JSON.stringify([...personal])); }
        catch { notice('Ignored for this session only'); }
      }
      hide();
      scan();
      view.focus();
    }
    // Replace every misspelling with its best suggestion in one undoable step.
    function fixAll() {
      if (!all?.length || !matches.length) return notice('No typos to fix');
      const words = [...new Set(matches.map(m => m.word))];
      const id = ++request;
      const once = ({data}) => {
        if (!data.fixes || data.id !== id) return;
        worker.removeEventListener('message',once);
        const tr = editor.state.tr;
        let n = 0;
        const done = [];
        for (const m of [...matches].sort((a,b) => b.from-a.from)) {
          const fix = data.fixes[m.word];
          if (fix && editor.state.doc.textBetween(m.from,m.to) === m.word) { tr.insertText(fix,m.from,m.to); n++; done.push({ from: m.from, to: m.from + fix.length, delta: fix.length - (m.to - m.from) }); }
        }
        if (n) {
          view.dispatch(tr);
          let shift = 0;
          flash(done.reverse().map((d) => { const s = { from: d.from + shift, to: d.to + shift }; shift += d.delta; return s; })); notice('Fixed '+n+(n===1?' typo':' typos')); } else notice('No safe fixes found');
      };
      worker.addEventListener('message',once);
      worker.postMessage({fix:words,id});
    }
    dom.addEventListener('fix-typos',fixAll);
    api.current = {accept,ignore};
    let contextId = 0;
    dom.slopSpell = {
      at(x,y) {
        const hit = view.posAtCoords({left:x,top:y});
        return hit ? matches.find(m => m.from <= hit.pos && m.to >= hit.pos) || null : null;
      },
      suggest(word) {
        return new Promise(resolve => {
          const id = --contextId;
          const done = (list) => { worker.removeEventListener('message',on); resolve(list); };
          const on = ({data}) => { if (data.suggestions && data.id === id) done(data.suggestions); };
          worker.addEventListener('message',on);
          worker.postMessage({word,id});
          setTimeout(() => done([]),1500);
        });
      },
      replace(m,word) {
        const {state} = editor;
        if (state.doc.textBetween(m.from,m.to) !== m.word) return;
        view.dispatch(state.tr.insertText(word,m.from,m.to));
        view.focus();
      },
      ignore(m,persist) { current = m; ignore(persist); },
    };
    function key(e) {
      if (e.isComposing || e.target !== dom || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey ||
        document.querySelector('.commands,dialog[open],.formula')) return;
      if (e.key === 'F7') {
        e.preventDefault(); e.stopPropagation(); next.current(); return;
      }
      if (e.key === 'Tab') {
        if (document.querySelector('.writing-menu')) return;
        const caretPos = editor.state.selection.from;
        const hit = editor.state.selection.empty && autoFixed.find((x) => x.from <= caretPos && caretPos <= x.to);
        if (hit) {
          autoFixed = autoFixed.filter((x) => x !== hit);
          persistAuto();
          view.dispatch(view.state.tr.insertText(hit.original, hit.from, hit.to).setMeta('spellAutoUndo', true));
          e.preventDefault();
          e.stopImmediatePropagation();
          return;
        }
        if (suggestion?.choices.length) { accept(suggestion.index); }
        else {
          const {from,empty} = editor.state.selection;
          const i = empty ? matches.findIndex(m => m.from <= from && m.to >= from) : -1;
          if (i < 0) return;
          tabAccept = true;
          show(i,false);
        }
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      if (!suggestion) return;
      if (e.key === 'Escape') hide();
      else if (['ArrowUp','ArrowDown'].includes(e.key) && suggestion.choices.length > 1) {
        const n = suggestion.choices.length;
        suggestion = {...suggestion,index:(suggestion.index+(e.key==='ArrowDown'?1:n-1))%n};
        setMenu(suggestion);
      } else return;
      e.preventDefault();
      e.stopPropagation();
    }
    function click() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => atCaret(true));
    }
    function outside(e) {
      if (!panel.current?.contains(e.target)) hide();
    }
    const scroll = () => { hide(); drawFlash(); };
    const resize = () => { hide(); drawFlash(); };
    document.addEventListener('keydown',key,true);
    document.addEventListener('pointerdown',outside);
    dom.addEventListener('click',click);
    paper.addEventListener('scroll',scroll);
    window.addEventListener('resize',resize);
    editor.on('transaction',changed);
    scan();
    return () => {
      clearTimeout(timer);
      clearTimeout(persistTimerS);
      cancelAnimationFrame(frame);
      clearTimeout(fadeTimer);
      worker.terminate();
      document.removeEventListener('keydown',key,true);
      document.removeEventListener('pointerdown',outside);
      dom.removeEventListener('click',click);
      dom.removeEventListener('fix-typos',fixAll);
      paper.removeEventListener('scroll',scroll);
      window.removeEventListener('resize',resize);
      editor.off('transaction',changed);
      CSS.highlights.delete(highlight);
      CSS.highlights.delete('autocorrected-spelling');
      paintInk(inkLayer, view, []);
      delete dom.slopSpell;
      api.current = null;
      next.current = null;
      setMenu(null);
      setCount(0);
    };
  }, [editor, enabled]);

  return <>
    <button type="button" className="spell-status" aria-label={enabled?'Review spelling':'Enable spelling'}
      data-tip={enabled ? 'Review spelling (F7) · /spell to turn off' : 'Enable English spelling'}
      onClick={() => enabled ? next.current?.() : edit({spell:true})}>
      <SpellCheck/>{enabled ? count : 'Off'}
    </button>
    <div ref={flashLayer} className="ink-layer" aria-hidden="true" />
    {menu && <div ref={panel} role="group" aria-label="Spelling suggestions" className="spelling-menu"
      style={menu.style} onMouseDown={e=>e.preventDefault()}>
      <div aria-live="polite">
        {menu.choices.map((word,i) => <button key={word} aria-pressed={menu.index===i}
          onClick={()=>api.current.accept(i)}>{word}{menu.index===i && <kbd>Tab</kbd>}</button>)}
        {!menu.choices.length && <span>No suggestions</span>}
      </div>
      <div>
        <button onClick={()=>api.current.ignore(false)}>Ignore</button>
        <button onClick={()=>api.current.ignore(true)}>Add to dictionary</button>
      </div>
    </div>}
  </>;
}

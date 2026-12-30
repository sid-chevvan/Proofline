'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Copy, RotateCcw, Sparkles, X } from './Icons';
import { paintInk } from './ink';
import { chooseRewrite, diffWords, sentenceRange } from './rewrite.mjs';
import { MODEL_SIZE, MODES } from './rewrite-prompt.mjs';
import { findIssues } from './writing-rules.mjs';
import { loadSlop } from './slop.mjs';

function Diff({ before, after }) {
  return (
    <p className="rewrite-diff">
      {diffWords(before, after).filter((part) => part.type !== 'del').map((part, index) => (
        part.type === 'add' ? <ins key={index}>{part.text}</ins> : <span key={index}>{part.text}</span>
      ))}
    </p>
  );
}

export default function Rewrite({ editor, notice }) {
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState('idle');
  const [progress, setProgress] = useState(0);
  const [original, setOriginal] = useState('');
  const [rewrite, setRewrite] = useState('');
  const [mode, setMode] = useState('rewrite');
  const [warnings, setWarnings] = useState([]);
  const [hits, setHits] = useState([]);
  const [unchanged, setUnchanged] = useState(false);
  const [error, setError] = useState('');
  const [pos, setPos] = useState({ left: 16, top: 80, width: 392 });

  const worker = useRef(null);
  const handler = useRef(null);
  const request = useRef(0);
  const range = useRef(null);
  const originalRef = useRef('');
  const modeRef = useRef('rewrite');
  const slop = useRef(null);
  const ready = useRef(false);
  const panel = useRef(null);
  const ink = useRef(null);
  const flashTimer = useRef(null);
  const startRef = useRef(null);
  const closeRef = useRef(null);
  const openRef = useRef(false);

  function place(from) {
    const view = editor?.view;
    if (!view) return;
    try {
      const coords = view.coordsAtPos(from);
      const width = Math.min(392, window.innerWidth - 24);
      const left = Math.max(12, Math.min(window.innerWidth - width - 12, coords.left - 18));
      let top = coords.bottom + 10;
      if (top + 430 > window.innerHeight) top = Math.max(12, coords.top - 440);
      setPos({ left, top, width });
    } catch {
      setPos({ left: 12, top: 72, width: Math.min(392, window.innerWidth - 24) });
    }
  }

  function handle(message) {
    if (message.type === 'progress') {
      setProgress(message.progress || 0);
      if (!ready.current) setPhase('loading');
      return;
    }
    if (message.type === 'ready') {
      ready.current = true;
      setPhase((current) => (current === 'loading' ? 'writing' : current));
      return;
    }
    if (message.id !== request.current) return;
    if (message.type === 'error') {
      setError('The local writing engine could not finish. Check your connection and try again.');
      setPhase('error');
      return;
    }
    if (message.type === 'result') {
      const choice = chooseRewrite(originalRef.current, message.text, modeRef.current);
      if (!choice) {
        setError('The writing engine could not produce a reliable rewrite. Try again.');
        setPhase('error');
        return;
      }
      setRewrite(choice.text);
      setWarnings(choice.warnings);
      setHits(choice.hits);
      setUnchanged(choice.unchanged);
      setError('');
      setPhase('ready');
    }
  }
  handler.current = handle;

  function ensureWorker() {
    if (!worker.current) {
      const next = new Worker('/rewrite/worker.js', { type: 'module' });
      next.onmessage = (event) => handler.current?.(event.data || {});
      next.onerror = () => {
        setError('The local writing engine could not start. Check your connection and try again.');
        setPhase('error');
      };
      worker.current = next;
    }
    return worker.current;
  }

  function requestRewrite(text, nextMode, sample) {
    modeRef.current = nextMode;
    setPhase(ready.current ? 'writing' : 'loading');
    setError('');
    setWarnings([]);
    setHits([]);
    setUnchanged(false);
    setProgress(0);
    ensureWorker().postMessage({
      type: 'rewrite',
      id: ++request.current,
      text,
      mode: nextMode,
      sample: Boolean(sample),
    });
  }

  async function start(detail = {}) {
    const view = editor?.view;
    if (!view) {
      notice?.('Open a draft first');
      return;
    }
    const selection = view.state.selection;
    let from = selection.from;
    let to = selection.to;
    if (detail.sentence || selection.empty) {
      const sentence = sentenceRange(view.state.doc, detail.from ?? selection.from);
      if (!sentence) {
        notice?.('Put the caret in a sentence first');
        return;
      }
      from = sentence.from;
      to = sentence.to;
    }
    if (from >= to || view.state.doc.resolve(from).parent !== view.state.doc.resolve(to).parent) {
      notice?.('Select text inside one paragraph.');
      return;
    }
    const text = view.state.doc.textBetween(from, to, ' ').trim();
    if (text.length < 3) {
      notice?.('Put the caret in a sentence first');
      return;
    }
    if (text.length > 900) {
      notice?.('Select a shorter sentence or passage.');
      return;
    }
    const words = (text.match(/[\p{L}\p{N}][\p{L}\p{N}'’\-]*/gu) || []).length;
    if (words <= 8) {
      const matcher = slop.current || await loadSlop();
      if (!findIssues(text, matcher).length) {
        notice?.('This sentence already reads clearly.');
        return;
      }
    }
    const nextMode = MODES.some((item) => item.id === detail.mode) ? detail.mode : 'rewrite';
    range.current = { from, to };
    originalRef.current = text;
    setOriginal(text);
    setRewrite('');
    setMode(nextMode);
    setOpen(true);
    openRef.current = true;
    place(from);
    requestRewrite(text, nextMode, false);
  }

  function close() {
    request.current++;
    openRef.current = false;
    setOpen(false);
    setPhase('idle');
    setError('');
  }

  function regenerate(nextMode = mode, sample = true) {
    if (!originalRef.current) return;
    setMode(nextMode);
    requestRewrite(originalRef.current, nextMode, sample);
  }

  function accept() {
    const view = editor?.view;
    const target = range.current;
    if (!view || !target || !rewrite) return;
    if (view.state.doc.textBetween(target.from, target.to, ' ').trim() !== originalRef.current) {
      close();
      notice?.('The sentence changed. Select it again.');
      return;
    }
    const text = rewrite;
    close();
    view.dispatch(view.state.tr.insertText(text, target.from, target.to).scrollIntoView());
    editor.commands.focus();
    if (ink.current) {
      paintInk(ink.current, view, [{ from: target.from, to: target.from + text.length, className: 'ink-correction' }]);
      clearTimeout(flashTimer.current);
      flashTimer.current = setTimeout(() => {
        if (ink.current && editor?.view) paintInk(ink.current, editor.view, []);
      }, 2400);
    }
    notice?.('Sentence rewritten');
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(rewrite);
      notice?.('Rewrite copied');
    } catch {
      notice?.('Could not copy the rewrite');
    }
  }

  startRef.current = start;
  closeRef.current = close;

  useEffect(() => {
    const key = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key === 'Enter') {
        event.preventDefault();
        startRef.current?.();
      } else if (event.key === 'Escape' && openRef.current) {
        event.preventDefault();
        closeRef.current?.();
      }
    };
    const openEvent = (event) => startRef.current?.(event.detail || {});
    document.addEventListener('keydown', key, true);
    document.addEventListener('slop-rewrite', openEvent);
    return () => {
      document.removeEventListener('keydown', key, true);
      document.removeEventListener('slop-rewrite', openEvent);
    };
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const outside = (event) => {
      if (panel.current?.contains(event.target) || event.target.closest?.('.writing-menu')) return;
      closeRef.current?.();
    };
    document.addEventListener('pointerdown', outside, true);
    return () => document.removeEventListener('pointerdown', outside, true);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const update = () => { if (range.current) place(range.current.from); };
    const paper = editor?.view?.dom.closest('.paper');
    window.addEventListener('resize', update);
    paper?.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      paper?.removeEventListener('scroll', update, true);
    };
  }, [open, editor]);

  useEffect(() => {
    let alive = true;
    loadSlop().then((model) => { if (alive) slop.current = model; });
    return () => { alive = false; };
  }, []);

  useEffect(() => () => {
    worker.current?.terminate();
    clearTimeout(flashTimer.current);
  }, []);

  const percent = Math.max(0, Math.min(100, progress));
  return (
    <>
      <div ref={ink} className="ink-layer" aria-hidden="true" />
      {open && (
        <div
          ref={panel}
          className="rewrite-card"
          style={{ left: pos.left, top: pos.top, width: pos.width }}
          role="dialog"
          aria-label="Rewrite sentence"
          aria-busy={phase === 'loading' || phase === 'writing'}
          onKeyDown={(event) => { if (event.key === 'Escape') close(); }}
        >
          <div className="rewrite-head">
            <span className="rewrite-name"><Sparkles /> Rewrite</span>
            <span className="rewrite-local">On device</span>
            <button type="button" aria-label="Close rewrite" onClick={close}><X /></button>
          </div>

          <div className="rewrite-modes" role="tablist" aria-label="Rewrite style">
            {MODES.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={mode === item.id}
                className={mode === item.id ? 'on' : ''}
                title={item.hint}
                onClick={() => regenerate(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          {phase === 'loading' && (
            <div className="rewrite-loading" aria-live="polite">
              <div className="rewrite-loading-head">
                <span className="rewrite-orbit" aria-hidden="true"><Sparkles /></span>
                <div className="rewrite-loading-copy">
                  <strong>{percent >= 100 ? 'Preparing the rewriter' : 'Setting up the rewriter'}</strong>
                  <p>{percent >= 100 ? 'Almost ready. This only happens once.' : `Downloading the on-device engine (about ${MODEL_SIZE}) once. It stays in this browser.`}</p>
                </div>
              </div>
              <div
                className="rewrite-progress"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
              >
                <i style={{ width: `${Math.max(3, percent)}%` }} />
              </div>
              <div className="rewrite-progress-meta">
                <span>{percent >= 100 ? 'Preparing engine' : percent > 0 ? 'Downloading engine' : 'Starting engine'}</span>
                <b>{percent}%</b>
              </div>
            </div>
          )}

          {phase === 'writing' && (
            <>
              <div className="rewrite-thinking" aria-live="polite">
                <span className="rewrite-dots" aria-hidden="true"><i /><i /><i /></span>
                <div className="rewrite-thinking-copy">
                  <strong>Rewriting your sentence</strong>
                  <span>Looking for clearer, plainer wording…</span>
                </div>
              </div>
              <div className="rewrite-skeleton" aria-hidden="true"><i /><i /><i /></div>
            </>
          )}

          {phase === 'error' && (
            <div className="rewrite-error" role="alert">
              <p>{error}</p>
              <div className="rewrite-actions">
                <button type="button" className="primary" onClick={() => regenerate(mode, false)}>Try again</button>
                <button type="button" onClick={close}>Cancel</button>
              </div>
            </div>
          )}

          {phase === 'ready' && (
            <>
              <span className="rewrite-label">Before</span>
              <p className="rewrite-original" title={original}>{original}</p>
              <span className="rewrite-label">After</span>
              <Diff before={original} after={rewrite} />
              {unchanged && <p className="rewrite-note">The engine kept this sentence. Try Shorter or Simpler.</p>}
              {warnings.map((warning) => <p className="rewrite-warn" key={warning}>{warning}</p>)}
              {hits.length > 0 && (
                <p className="rewrite-warn">Still sounds like slop: {hits.join(', ')}. Try again.</p>
              )}
              <div className="rewrite-actions">
                {unchanged
                  ? <button type="button" disabled><Check /> Kept as-is</button>
                  : <button type="button" className="primary" onClick={accept}><Check /> Replace</button>}
                <button type="button" onClick={() => regenerate(mode, true)}><RotateCcw /> Try again</button>
                <button type="button" className="quiet" onClick={copy}><Copy /> Copy</button>
              </div>
            </>
          )}

          {(phase === 'ready' || phase === 'error') && (
            <p className="rewrite-foot">Runs on this device. About {MODEL_SIZE} one-time setup. Check names, numbers and meaning.</p>
          )}
        </div>
      )}
    </>
  );
}

'use client';

import { useEffect, useRef, useState } from 'react';
import { playSound } from './Sound';

// One place for every error the user can hit: a clear popup in plain language.
export function reportProblem(problem) {
  if (typeof window === 'undefined') return;
  const p = typeof problem === 'string' ? { message: problem } : problem;
  window.dispatchEvent(new CustomEvent('slop-problem', { detail: p }));
}

// In-app replacements for the browser's confirm() and prompt(): they never say "localhost says".
export function askConfirm(opts) {
  if (typeof window === 'undefined') return Promise.resolve(false);
  const o = typeof opts === 'string' ? { message: opts } : opts;
  return new Promise((resolve) => window.dispatchEvent(new CustomEvent('slop-ask', { detail: { ...o, resolve } })));
}
export function askInput(opts) {
  return askConfirm({ ...opts, input: true });
}

const HOLD_MS = 1000;

// Focus return for dialogs whose trigger unmounted while open (menu items):
// trigger first, then the header control that owns the menu, never <body>.
function restoreAfterDialog(trigger) {
  if (trigger && trigger !== document.body && trigger.isConnected) { trigger.focus({ preventScroll: true }); return; }
  document.querySelector('.workspace .writer header .menu > button, .workspace .writer .save')?.focus({ preventScroll: true });
}
// Destructive actions need a deliberate press-and-hold, with a fill that shows the time left.
function HoldButton({ label, onDone, onFinish }) {
  const [holding, setHolding] = useState(false);
  const [finished, setFinished] = useState(false);
  const timer = useRef(null);
  const start = () => { if (timer.current) return; setHolding(true); timer.current = setTimeout(() => { timer.current = 'done'; setFinished(true); setTimeout(onFinish, 380); setTimeout(onDone, 640); }, HOLD_MS); };
  const stop = () => { if (timer.current === 'done') return; clearTimeout(timer.current); timer.current = null; setHolding(false); };
  
  return (
    <button type="button" className={'ask-danger' + (holding ? ' holding' : '') + (finished ? ' finished' : '')} style={{ '--hold': HOLD_MS + 'ms' }}
      onPointerDown={(e) => { e.preventDefault(); start(); }} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onBlur={stop}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) start(); } }}
      onKeyUp={(e) => { if (e.key === 'Enter' || e.key === ' ') stop(); }}
      onClick={(e) => e.preventDefault()}>
      <i className="ask-fill" aria-hidden="true" />
      {finished
        ? <span className="ask-done"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>Done!</span>
        : <span>{holding ? 'Keep holding…' : 'Hold to ' + label.toLowerCase()}</span>}
    </button>
  );
}

function AskDialog() {
  const [queue, setQueue] = useState([]);
  const [value, setValue] = useState('');
  const [closing, setClosing] = useState(false);
  const field = useRef(null);
  const ok = useRef(null);
  useEffect(() => {
    const on = (e) => setQueue((q) => [...q, e.detail]);
    window.addEventListener('slop-ask', on);
    return () => window.removeEventListener('slop-ask', on);
  }, []);
  const current = queue[0];
  const dialog = useRef(null);
  useEffect(() => { setClosing(false); if (current) setValue(current.value || ''); }, [current]);
  const trigger = useRef(null);
  useEffect(() => {
    if (!current) return undefined;
    trigger.current = document.activeElement;
    playSound('pop');
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
    (current.input ? field.current : current.danger ? dialog.current?.querySelector('.ask-cancel') : ok.current)?.focus();
    if (current.input) field.current?.select();
    return undefined;
  }, [current]);
  const done = (result) => {
    if (dialog.current?.open) dialog.current.close();
    restoreAfterDialog(trigger.current);
    current.resolve(result); setQueue((q) => q.slice(1));
  };
  useEffect(() => {
    if (!current) return undefined;
    const key = (e) => {
      if (e.key === 'Enter' && !current.danger && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault(); e.stopPropagation();
        done(current.input ? field.current?.value ?? '' : true);
      }
    };
    document.addEventListener('keydown', key, true);
    return () => document.removeEventListener('keydown', key, true);
  }, [current]);
  const cancel = () => { if (current) done(current.input ? null : false); };
  return (
    <dialog ref={dialog} className={'problem-pop' + (closing ? ' closing' : '')} aria-labelledby="ask-title"
      onCancel={(e) => { if (document.querySelector('.ask-danger.finished')) { e.preventDefault(); return; } cancel(); }}
      onClick={(e) => { if (e.target === dialog.current && !closing) cancel(); }}>
      {current && (
      <div className="problem-card ask-card">
        <h2 id="ask-title">{current.title || (current.input ? 'Enter a value' : 'Delete this draft?')}</h2>
        {current.message && <p>{current.message}</p>}
        {current.input && (
          <input ref={field} className="ask-input" value={value} placeholder={current.placeholder || ''} spellCheck={false}
            onChange={(e) => setValue(e.target.value)} />
        )}
        <div className="problem-actions">
          <button type="button" className="ask-cancel" onClick={cancel}>Cancel</button>
          {current.danger
            ? <HoldButton label={current.confirmLabel || 'Delete'} onFinish={() => setClosing(true)} onDone={() => done(true)} />
            : <button ref={ok} type="button" onClick={() => done(current.input ? value : true)}>{current.confirmLabel || 'Continue'}</button>}
        </div>
      </div>)}
    </dialog>
  );
}

// Turns raw error text into something a person can act on.
export function humanize(raw, fallbackTitle = 'Something went wrong') {
  const text = String(raw?.message || raw || '').trim();
  const rules = [
    [/quota|storage (?:is )?unavailable|storage failed|couldn.t store files|can.t load local drafts|app.s storage/i, 'Your browser storage is full or blocked', 'Proofline couldn’t save to its local storage. Export your work (Export ▸ Markdown or TeX source) so nothing is lost, then free up space or check that storage isn’t blocked.'],
    [/timed out/i, 'The TeX compile took too long', 'It ran for more than 90 seconds and was stopped. Try a smaller document, or remove large images or heavy TikZ pictures.'],
    [/couldn.t load the local tex compiler|busytex|compile\.js/i, 'No TeX compiler in this build', 'Real PDF compiling needs the offline TeX engine, which isn’t installed here. Use Export ▸ “PDF (page preview)” instead, or export the LaTeX project (.zip) and compile it elsewhere.'],
    [/compilation failed|latex error|undefined control/i, 'The document didn’t compile', text],
    [/clipboard/i, 'Clipboard not available', 'Proofline isn’t allowed to use the clipboard here. Use Ctrl+C and Ctrl+V on the keyboard instead.'],
    [/permission|denied|eacces|access is denied/i, 'No permission to do that', 'Windows blocked this action. Check that the file or folder isn’t read-only or open in another program, then try again.'],
    [/failed to fetch|networkerror|load failed|chunk/i, 'A part of the app couldn’t be loaded', 'Proofline works offline, so this usually means the app files changed. Close and reopen Proofline, and your drafts will still be there.'],
    [/invalid slop sans page|json|unexpected token/i, 'This file can’t be read', 'The file looks damaged or isn’t a text document Proofline understands. It opens .md, .txt and .tex files.'],
    [/changed in another tab/i, 'This draft changed elsewhere', 'It was edited in another window. Reload this one before deleting so you don’t lose those changes.'],
  ];
  for (const [re, title, message] of rules) if (re.test(text)) return { title, message };
  return { title: fallbackTitle, message: text || 'An unexpected problem occurred. Your drafts are saved on this computer.', detail: undefined };
}

export default function ProblemPopup() {
  return <><ProblemCard /><AskDialog /></>;
}

function ProblemCard() {
  const [queue, setQueue] = useState([]);
  const button = useRef(null);
  const recent = useRef(new Map());

  useEffect(() => {
    const push = (p) => {
      const key = (p.title || '') + p.message;
      const now = Date.now();
      if (now - (recent.current.get(key) || 0) < 4000) return;
      recent.current.set(key, now);
      setQueue((q) => [...q, p]);
    };
    const onProblem = (e) => push(e.detail);
    const onError = (e) => {
      const msg = String(e.message || '');
      if (!msg || /ResizeObserver|Script error|AbortError|The user aborted/i.test(msg)) return;
      push({ ...humanize(e.error || msg, 'Something unexpected happened'), detail: msg, unexpected: true });
    };
    const onRejection = (e) => {
      const r = e.reason;
      const msg = String(r?.message || r || '');
      if (!msg || /AbortError|The user aborted|cancelled|canceled/i.test(msg) || r?.cancelled) return;
      push({ ...humanize(r, 'Something unexpected happened'), detail: msg, unexpected: true });
    };
    window.addEventListener('slop-problem', onProblem);
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('slop-problem', onProblem);
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }, []);

  const current = queue[0];
  const dialog = useRef(null);
  const trigger = useRef(null);
  const dismiss = () => {
    if (dialog.current?.open) dialog.current.close();
    restoreAfterDialog(trigger.current);
    setQueue((q) => q.slice(1));
  };
  useEffect(() => {
    if (!current) return undefined;
    trigger.current = document.activeElement;
    playSound('err');
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
    button.current?.focus();
    return undefined;
  }, [current]);

  const lines = current ? String(current.message).split('\n').filter(Boolean) : [];
  return (
    <dialog ref={dialog} className="problem-pop" aria-labelledby="problem-title"
      onCancel={dismiss}
      onClick={(e) => { if (e.target === dialog.current) dismiss(); }}>
      {current && (
      <div className="problem-card">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5" /><path d="M12 7.5v5.5M12 16.5h.01" /></svg>
        <h2 id="problem-title">{current.title || 'Something went wrong'}</h2>
        {lines.map((line) => <p key={line}>{line}</p>)}
        {current.items?.length > 0 && <ul>{current.items.map((item) => <li key={item}>{item}</li>)}</ul>}
        {current.hint && <p className="problem-hint">{current.hint}</p>}
        {current.detail && current.detail !== current.message && (
          <details><summary>Technical details</summary><code>{current.detail}</code></details>
        )}
        <div className="problem-actions">
          {queue.length > 1 && <span>{queue.length - 1} more</span>}
          <button ref={button} type="button" onClick={dismiss}>Got it</button>
        </div>
      </div>)}
    </dialog>
  );
}

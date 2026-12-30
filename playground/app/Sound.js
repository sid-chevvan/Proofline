'use client';
import { useEffect } from 'react';

// Tonette sounds: tiny pitched blips (sine + soft harmonic), built with
// WebAudio so no assets download. Quiet by design; off with ?sound=off
// or the Appearance switch. Created lazily on the first user gesture.

let ctx = null, master = null;
export function soundEnabled() {
  try { return localStorage.getItem('slop.sound') !== 'off'; } catch { return true; }
}
export function setSoundEnabled(on) {
  try { localStorage.setItem('slop.sound', on ? 'on' : 'off'); } catch {}
  if (on) playSound('ok');
}

const NOTES = {
  press: [660],
  pop: [440, 587],
  ok: [523.25, 783.99],
  err: [196],
  undo: [783.99, 523.25],
};

export function playSound(kind = 'press') {
  if (typeof window === 'undefined' || !soundEnabled()) return;
  try {
    ctx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    master ??= ctx.createGain();
    if (!master.parentNode) { master.gain.value = 0.9; master.connect(ctx.destination); }
    const notes = NOTES[kind] || NOTES.press;
    const t0 = ctx.currentTime;
    notes.forEach((freq, i) => {
      const at = t0 + i * 0.055;
      const dur = kind === 'press' ? 0.07 : 0.13;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(kind === 'press' ? 0.018 : 0.032, at + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      gain.connect(master);
      const osc = ctx.createOscillator();
      osc.type = 'sine'; osc.frequency.value = freq;
      osc.connect(gain); osc.start(at); osc.stop(at + dur + 0.02);
      const harm = ctx.createOscillator();
      harm.type = 'triangle'; harm.frequency.value = freq * 2;
      const hg = ctx.createGain(); hg.gain.value = 0.22;
      harm.connect(hg); hg.connect(gain); harm.start(at); harm.stop(at + dur + 0.02);
    });
  } catch {}
}

export default function Sound() {
  useEffect(() => {
    const onClick = (e) => {
      const el = e.target.closest?.('button, a, [role=button]');
      if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return;
      playSound(el.dataset.sound || 'press');
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);
  return null;
}

// Loading state for the on-device engines (cliché matcher + spelling dictionary).
// The footer shows "Engine downloading — NN%" with a bar until both are ready.
const SIZES = { slop: 590106, spelling: 554848 };
const parts = { slop: 0, spelling: 0 };
const failed = { slop: false, spelling: false };

export function engineState() {
  const total = SIZES.slop + SIZES.spelling;
  const got = SIZES.slop * parts.slop + SIZES.spelling * parts.spelling;
  const pct = Math.min(100, Math.round((100 * got) / total));
  const phase = failed.slop || failed.spelling ? 'error'
    : parts.slop >= 1 && parts.spelling >= 1 ? 'ready' : 'loading';
  return { phase, pct };
}

function emit() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('engine-progress', { detail: engineState() }));
  }
}

export function setEnginePart(name, frac) {
  parts[name] = Math.max(0, Math.min(1, frac));
  emit();
}

export function failEngine(name) {
  failed[name] = true;
  emit();
}

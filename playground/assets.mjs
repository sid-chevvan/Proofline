import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';

await mkdir('public', { recursive: true });
const phrases = new Set();
for (const name of ['mined.txt', 'cues.txt', 'phrases.txt']) {
  for (const line of (await readFile('../source/' + name, 'utf8')).split('\n')) {
    const text = line.trim();
    if (text) phrases.add(text);
  }
}
await writeFile('public/slop-model.json', JSON.stringify({ phrases: [...phrases] }));
await copyFile('../source/replacements.json', 'public/replacements.json');
for (const file of [
  'Proofline.woff2',
  'Proofline.ttf',
  'OFL.txt',
  'EcoGPT-LICENSE.txt',
  'Spare-Key.mp4',
  'Spare-Key.vtt',
  'poster.jpg',
]) {
  await copyFile('../dist/' + file, 'public/' + file);
}

await mkdir('public/benchmarks', { recursive: true });
await copyFile('../eval/report.html', 'public/benchmarks/index.html');
await mkdir('public/docs/assets', { recursive: true });
await copyFile('../docs/assets/benchmark.svg', 'public/docs/assets/benchmark.svg');

if (process.env.NEXT_PUBLIC_BUSY_TEX === '1') {
  await mkdir('public/busytex', { recursive: true });
  await copyFile('compile.js', 'public/busytex/compile.js');
}
await copyFile('node_modules/katex/LICENSE', 'public/KaTeX-LICENSE.txt');

await copyFile('node_modules/@heroicons-animated/react/LICENSE', 'public/Animated-Heroicons-LICENSE.txt');
await copyFile('node_modules/nspell/license', 'public/nspell-LICENSE.txt');
await copyFile('node_modules/dictionary-en/license', 'public/dictionary-en-LICENSE.txt');
for (const ext of ['dic','aff']) {
  await copyFile('node_modules/dictionary-en/index.' + ext, 'public/english.' + ext);
}

// The rewrite worker loads on demand, so its model runtime stays out of the main bundle.
await rm('public/rewrite', { recursive: true, force: true });
await mkdir('public/rewrite', { recursive: true });
for (const [from, to] of [
  ['node_modules/@huggingface/transformers/dist/transformers.min.js', 'public/rewrite/transformers.min.js'],
  ['node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.mjs', 'public/rewrite/ort-wasm-simd-threaded.asyncify.mjs'],
  ['node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.wasm', 'public/rewrite/ort-wasm-simd-threaded.asyncify.wasm'],
  ['rewrite/worker.js', 'public/rewrite/worker.js'],
  ['app/rewrite-prompt.mjs', 'public/rewrite/prompt.js'],
  ['rewrite/ONNX-Runtime-LICENSE.txt', 'public/ONNX-Runtime-LICENSE.txt'],
  ['rewrite/MODEL-CREDITS.txt', 'public/MODEL-CREDITS.txt'],
  ['rewrite/SmolLM2-LICENSE.txt', 'public/SmolLM2-LICENSE.txt'],
]) {
  await copyFile(from, to);
}
await copyFile('node_modules/@huggingface/transformers/LICENSE', 'public/Transformers.js-LICENSE.txt');

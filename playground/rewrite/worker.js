import { env, pipeline } from './transformers.min.js';
import { MODEL_ID, messagesFor } from './prompt.js';

env.allowLocalModels = false;
env.useBrowserCache = true;
env.backends.onnx.wasm.wasmPaths = new URL('./', self.location.href).href;

let generator;
let loading;
let lastProgress = -1;

const post = (message) => self.postMessage(message);

async function load() {
  if (generator) return generator;
  if (!loading) {
    loading = (async () => {
      post({ type: 'loading', progress: 0 });
      const pipe = await pipeline('text-generation', MODEL_ID, {
        dtype: 'q8',
        device: 'wasm',
        progress_callback: (event) => {
          if (event.status === 'progress' && event.total) {
            const progress = Math.round((event.loaded / event.total) * 100);
            if (progress !== lastProgress) {
              lastProgress = progress;
              post({ type: 'progress', file: event.file, progress });
            }
          }
        },
      });
      generator = pipe;
      post({ type: 'ready' });
      return pipe;
    })().catch((error) => {
      loading = null;
      throw error;
    });
  }
  return loading;
}

self.onmessage = async (event) => {
  const { type, id, text, mode, sample } = event.data || {};
  if (type !== 'rewrite') return;
  try {
    const pipe = await load();
    const options = {
      max_new_tokens: 120,
      do_sample: Boolean(sample),
      repetition_penalty: 1.05,
      no_repeat_ngram_size: 3,
    };
    if (sample) {
      options.temperature = 0.7;
      options.top_p = 0.9;
    }
    const output = await pipe(messagesFor(text, mode), options);
    const generated = output?.[0]?.generated_text;
    const reply = Array.isArray(generated) ? generated.at(-1)?.content : generated;
    post({ type: 'result', id, text: reply || '' });
  } catch (error) {
    post({ type: 'error', id, message: error?.message || String(error) });
  }
};

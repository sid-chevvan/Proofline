export const MODEL_ID = 'HuggingFaceTB/SmolLM2-360M-Instruct';
export const MODEL_SIZE = '365 MB';

export const MODES = [
  { id: 'rewrite', label: 'Rewrite', hint: 'Clear, plain English' },
  { id: 'shorter', label: 'Shorter', hint: 'Cut the sentence down' },
  { id: 'simpler', label: 'Simpler', hint: 'Use easier words' },
];

const INSTRUCTIONS = {
  rewrite: 'You are a careful copy editor. Rewrite the user sentence in clear, plain English. Remove AI clichés, corporate jargon, filler and wordy phrases. Keep every name, number and fact. Do not add new ideas. If the sentence is already clear, return it unchanged. Reply with the sentence only, no quotes and no explanation.',
  shorter: 'You are a careful copy editor. Shorten the user sentence without losing meaning. Keep every name, number and fact. Remove filler and wordy phrases. Do not add new ideas. If it is already short, return it unchanged. Reply with the sentence only, no quotes and no explanation.',
  simpler: 'You are a careful copy editor. Rewrite the user sentence with easier, common words. Remove AI clichés, corporate jargon and wordy phrases. Keep every name, number and fact. Do not add new ideas. If it is already simple, return it unchanged. Reply with the sentence only, no quotes and no explanation.',
};

export function messagesFor(text, mode = 'rewrite') {
  const instruction = INSTRUCTIONS[mode] || INSTRUCTIONS.rewrite;
  return [
    { role: 'system', content: instruction },
    { role: 'user', content: String(text || '') },
  ];
}

export function promptFor(text, mode = 'rewrite') {
  return `${INSTRUCTIONS[mode] || INSTRUCTIONS.rewrite}\n\n${text}`;
}

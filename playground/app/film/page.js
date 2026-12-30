export const metadata = { title: 'Spare Key · Proofline' };

export default function Film() {
  return (
    <main className="film">
      <header>
        <h1>Spare Key</h1>
        <a href="/">Try Proofline →</a>
      </header>
      <video aria-label="Spare Key" controls playsInline width={1280} height={720} style={{ aspectRatio: '16 / 9', width: '100%', height: 'auto' }} poster="/poster.jpg" src="/Spare-Key.mp4">
        <track kind="captions" srcLang="en" label="English" src="/Spare-Key.vtt" />
      </video>
      <small>
        Spare Key was made for the original Slop Sans typeface, now Proofline, so the narration
        uses the old name. Fictional example with synthetic narration. Passage scores distilled from{' '}
        <a href="https://huggingface.co/ecogpt/dualdet-v3-9b">DualDet-v3-9B</a> by{' '}
        <a href="https://ecogpt.com">EcoGPT</a>.
      </small>
    </main>
  );
}

export function listen(onText: (t: string) => void, onEnd: () => void, onError: (m: string) => void) {
  const w = window as any, SR = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!SR) { onError('Speech recognition is not supported in this browser. Type instead.'); return null; }
  const r = new SR();
  r.lang = navigator.language;
  r.onresult = (e: any) => onText(e.results[0][0].transcript);
  r.onend = onEnd;
  r.onerror = (e: any) => e.error !== 'aborted' && onError(`Microphone error: ${e.error}`);
  r.start();
  return r;
}
export const hush = () => window.speechSynthesis?.cancel();
export function speak(text: string, rate: number, name: string, done: () => void) {
  if (!window.speechSynthesis || !text) return false;
  hush();
  const u = new SpeechSynthesisUtterance(text.replace(/```[\s\S]*?```/g, ' code block ').replace(/[*#`_>]/g, ''));
  u.rate = rate;
  u.voice = speechSynthesis.getVoices().find(v => v.name === name) ?? null;
  u.onend = u.onerror = done;
  speechSynthesis.speak(u);
  return true;
}

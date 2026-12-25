// Speech to text with the browser's own recognizer (Chrome, Edge and Safari have one). $TRAT never receives any sound:
// the browser turns it into words, and the words land in the message box for the person to check and send.
import { useCallback, useEffect, useRef, useState } from 'react';

interface Heard { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }
interface Recognizer { lang: string; continuous: boolean; interimResults: boolean; start(): void; stop(): void; abort(): void; onresult: ((e: Heard) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null }
type Maker = new () => Recognizer;
const maker = (): Maker | undefined => (typeof window === 'undefined' ? undefined : (window as unknown as Record<string, Maker>).SpeechRecognition ?? (window as unknown as Record<string, Maker>).webkitSpeechRecognition);

const WHY: Record<string, string> = {
  'not-allowed': 'The microphone is blocked for this site. Allow it in your browser, then try again.',
  'service-not-allowed': "This browser doesn't allow speech to text here. Type your message instead.",
  'audio-capture': 'No microphone was found.',
  'no-speech': "I didn't hear anything. Press the microphone and speak.",
  network: 'Speech to text needs a connection. Try again.',
};

/** start listens and hands every new version of the words to onText; say is what went wrong, in plain words. */
export function useVoice(onText: (t: string) => void) {
  const [on, setOn] = useState(false);
  const [say, setSay] = useState('');
  const rec = useRef<Recognizer | null>(null);
  const out = useRef(onText);
  out.current = onText;
  const stop = useCallback(() => rec.current?.stop(), []);
  useEffect(() => () => rec.current?.abort(), []);
  const start = useCallback((before: string) => {
    const Make = maker();
    setSay('');
    if (!Make) return setSay("This browser can't turn speech into text. Chrome, Edge and Safari can.");
    const r = new Make();
    r.lang = navigator.language || 'en-US';
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (e) => out.current([before.trim(), Array.from(e.results, (x) => x[0].transcript.trim()).join(' ')].filter(Boolean).join(' '));
    r.onerror = (e) => { if (e.error !== 'aborted') setSay(WHY[e.error] ?? "Speech to text didn't start. Type your message instead."); };
    r.onend = () => { setOn(false); rec.current = null; };
    rec.current = r;
    try {
      r.start();
      setOn(true);
    } catch {
      setSay("Speech to text didn't start. Type your message instead.");
    }
  }, []);
  return { on, say, start, stop, clear: () => setSay('') };
}

/** The part of the Web Speech API's SpeechRecognition we use (not in every TypeScript DOM lib). */
export interface RecognitionLike {
  lang: string
  interimResults: boolean
  maxAlternatives: number
  start(): void
  abort(): void
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
}

type RecognitionCtor = new () => RecognitionLike

/** The browser's speech recognition, or null where there is none (Firefox, most desktop Safari setups). */
export function speechRecognition(win: object = globalThis): RecognitionCtor | null {
  const w = win as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

/** What to tell the fan when recognition fails (event.error codes from the spec). */
export function speechErrorMessage(code: string): string {
  if (code === 'not-allowed' || code === 'service-not-allowed') return 'Microphone access was blocked. You can type instead.'
  if (code === 'no-speech') return 'Didn’t catch that. Try again, or type your question.'
  if (code === 'network') return 'Voice input needs a connection. You can type instead.'
  return 'Voice input stopped. You can type instead.'
}

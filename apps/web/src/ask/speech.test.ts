import { describe, expect, it } from 'vitest'
import { speechErrorMessage, speechRecognition } from './speech.ts'

describe('voice input', () => {
  it('uses the standard or the webkit-prefixed constructor, else none', () => {
    class Standard {}
    class Webkit {}
    expect(speechRecognition({ SpeechRecognition: Standard, webkitSpeechRecognition: Webkit })).toBe(Standard)
    expect(speechRecognition({ webkitSpeechRecognition: Webkit })).toBe(Webkit)
    expect(speechRecognition({})).toBeNull()
  })

  it('explains failures in plain words, always offering typing', () => {
    for (const code of ['not-allowed', 'no-speech', 'network', 'aborted']) {
      expect(speechErrorMessage(code)).toMatch(/type/)
    }
  })
})

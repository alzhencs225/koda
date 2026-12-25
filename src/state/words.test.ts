import { expect, it } from 'vitest'
import { checkUsername, newWords, readWords, WORD_COUNT, WORDS } from './words'

it('makes 12 words from a list of 256 different ones', () => {
  expect(new Set(WORDS).size).toBe(256)
  const words = newWords()
  expect(words).toHaveLength(WORD_COUNT)
  expect(words.every((word) => WORDS.includes(word))).toBe(true)
  expect(newWords()).not.toEqual(words)
})

it('reads words however they were written down', () => {
  const words = newWords()
  const list = words.map((word, i) => `${i + 1}. ${word.toUpperCase()}`)
  expect(readWords(list.join('\n'))).toEqual({ words })
  expect(readWords(words.slice(1).join(' '))).toHaveProperty('problem')
})

it('refuses the seed phrase of a wallet, and does not repeat it', () => {
  // The well-known example phrase that every wallet knows.
  const phrase = `${'abandon '.repeat(11)}about`
  const answer = readWords(phrase) as { problem: string }
  expect(answer.problem).toContain('never type the seed phrase')
  expect(answer.problem).not.toContain('abandon')
})

it('checks usernames', () => {
  expect(checkUsername(' Alex_01 ')).toBeNull()
  expect(checkUsername('al')).not.toBeNull()
  expect(checkUsername('alex@mail.com')).not.toBeNull()
})

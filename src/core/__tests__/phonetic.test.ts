import { describe, expect, it } from 'vitest'
import { convertPhonetic } from '../phonetic'

describe('convertPhonetic', () => {
  it('converts Chinese to Jyutping with punctuation and Latin text intact', () => {
    expect(
      convertPhonetic('你好，世界！Hello 123', { mode: 'jyutping' }),
    ).toBe('nei5 hou2， sai3 gaai3！Hello 123')
  })

  it('supports compact output without separators', () => {
    expect(
      convertPhonetic('你好', { mode: 'jyutping', separator: '' }),
    ).toBe('nei5hou2')
  })

  it('uses word-level context for polyphonic characters', () => {
    expect(
      convertPhonetic('上堂', { mode: 'jyutping' }),
    ).toBe('soeng5 tong4')
  })

  it('supports a custom Jyutping dictionary with higher priority', () => {
    expect(
      convertPhonetic('好', {
        mode: 'jyutping',
        customDictionary: { 好: 'hou3' },
      }),
    ).toBe('hou3')
  })

  it('supports pinyin tone marks and numeric tones', () => {
    expect(
      convertPhonetic('中文，拼音', { mode: 'pinyin', toneStyle: 'mark' }),
    ).toBe('zhōng wén， pīn yīn')
    expect(
      convertPhonetic('中文，拼音', { mode: 'pinyin', toneStyle: 'number' }),
    ).toBe('zhong1 wen2， pin1 yin1')
  })

  it('keeps newlines and non-Chinese content', () => {
    expect(
      convertPhonetic('香港\nLrcRuby 2026', { mode: 'jyutping' }),
    ).toBe('hoeng1 gong2\nLrcRuby 2026')
  })
})

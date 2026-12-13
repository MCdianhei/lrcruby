import ToJyutping from 'to-jyutping'
import { pinyin } from 'pinyin-pro'

export type PhoneticMode = 'jyutping' | 'pinyin'
export type PinyinToneStyle = 'mark' | 'number'

export interface PhoneticOptions {
  /** 注音方案：粤拼或普通话拼音 */
  mode: PhoneticMode
  /**
   * 音节之间的分隔符。默认空格；传空字符串可得到连写结果。
   */
  separator?: string
  /** 拼音声调样式，仅 pinyin 模式生效。 */
  toneStyle?: PinyinToneStyle
  /**
   * 自定义粤拼词典。键可以是单字，也可以是词组；值使用空格分隔的粤拼。
   * 自定义词的优先级高于内置词库。
   */
  customDictionary?: Record<string, string>
}

interface PhoneticToken {
  source: string
  phonetic: string | null
  converted: boolean
}

const HAN_RE = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]|[\u{20000}-\u{2fa1f}]/u
const PUNCTUATION_ONLY_RE = /^[\p{P}\p{S}\s]+$/u
const LEADING_PUNCTUATION_RE = /^[\p{P}\p{S}]/u
const WHITESPACE_ONLY_RE = /^\s+$/u

type JyutpingConverter =
  | typeof ToJyutping
  | ReturnType<typeof ToJyutping.customize>

const converterCache = new Map<string, JyutpingConverter>()
const MAX_CONVERTER_CACHE = 8

function sanitizeDictionary(
  dictionary?: Record<string, string>,
): Record<string, string> {
  if (!dictionary) return {}

  const result: Record<string, string> = {}
  for (const [rawKey, rawValue] of Object.entries(dictionary)) {
    const key = rawKey.trim()
    const value = typeof rawValue === 'string' ? rawValue.trim() : ''
    if (key && value) result[key] = value
  }
  return result
}

function getJyutpingConverter(
  dictionary: Record<string, string>,
): JyutpingConverter {
  const entries = Object.entries(dictionary).sort(([a], [b]) =>
    a.localeCompare(b),
  )

  if (entries.length === 0) return ToJyutping

  const cacheKey = JSON.stringify(entries)
  const cached = converterCache.get(cacheKey)
  if (cached) return cached

  const converter = ToJyutping.customize(Object.fromEntries(entries))
  if (converterCache.size >= MAX_CONVERTER_CACHE) {
    const oldestKey = converterCache.keys().next().value
    if (oldestKey !== undefined) converterCache.delete(oldestKey)
  }
  converterCache.set(cacheKey, converter)
  return converter
}

function isConvertedToken(token: PhoneticToken): boolean {
  return token.converted
}

/**
 * 把音节与原文片段拼接起来。标点、空格和拉丁字母保持原始形态，
 * 只有真正的音节之间才插入分隔符，避免出现「nǐ ， shì」这类生硬结果。
 */
function joinTokens(tokens: PhoneticToken[], separator: string): string {
  let output = ''
  let previous: PhoneticToken | null = null
  let previousDisplay = ''

  for (const token of tokens) {
    const display = token.phonetic ?? token.source
    if (display === '') continue

    if (previous === null) {
      output += display
    } else if (WHITESPACE_ONLY_RE.test(display)) {
      output += display
    } else if (PUNCTUATION_ONLY_RE.test(display)) {
      output += display
    } else if (WHITESPACE_ONLY_RE.test(previousDisplay)) {
      output += display
    } else if (PUNCTUATION_ONLY_RE.test(previousDisplay)) {
      // 标点后接新的音节时保留一个视觉停顿，但不再重复标点本身。
      if (isConvertedToken(token)) output += separator
      output += display
    } else if (isConvertedToken(token) && isConvertedToken(previous)) {
      output += separator + display
    } else if (isConvertedToken(previous) && !isConvertedToken(token)) {
      // 同一条非汉字片段可能以标点开头，例如 pinyin-pro 的「！Hello」。
      // 标点直接贴在前一个音节后，避免出现「jiè ！Hello」。
      output += LEADING_PUNCTUATION_RE.test(display)
        ? display
        : separator + display
    } else if (!isConvertedToken(previous) && isConvertedToken(token)) {
      output += separator + display
    } else {
      output += display
    }

    previous = token
    previousDisplay = display
  }

  return output
}

function convertToJyutping(
  text: string,
  options: PhoneticOptions,
): string {
  const converter = getJyutpingConverter(sanitizeDictionary(options.customDictionary))
  const list = converter.getJyutpingList(text) as Array<
    [string, string | null]
  >

  return joinTokens(
    list.map(([source, phonetic]) => ({
      source,
      phonetic,
      converted: phonetic !== null && HAN_RE.test(source),
    })),
    options.separator ?? ' ',
  )
}

function convertToPinyin(text: string, options: PhoneticOptions): string {
  const values = pinyin(text, {
    type: 'all',
    toneType: options.toneStyle === 'number' ? 'num' : 'symbol',
    nonZh: 'consecutive',
  })

  return joinTokens(
    values.map((value) => ({
      source: value.origin,
      phonetic: value.isZh ? value.result : null,
      converted: value.isZh,
    })),
    options.separator ?? ' ',
  )
}

/**
 * 将一段文本转换为粤拼或普通话拼音。
 *
 * - 完全离线运行，不发起网络请求。
 * - 粤拼使用 to-jyutping 的词组级分词，能较好地处理多音字。
 * - 标点、英文、数字、换行等非汉字内容保持原样。
 */
export function convertPhonetic(
  text: string,
  options: PhoneticOptions,
): string {
  if (!text) return ''

  if (options.mode === 'jyutping') {
    return convertToJyutping(text, options)
  }

  return convertToPinyin(text, options)
}

/**
 * 多语言歌词翻译核心。
 *
 * 使用标准 OpenAI Chat Completions 兼容协议，不依赖 Tauri、DOM 或 Vue。
 * 在微信小程序中可以注入基于 wx.request 的 Fetcher。
 */

export interface FetchResponseLike {
  ok: boolean
  status: number
  statusText?: string
  text(): Promise<string>
}

export interface FetchInitLike {
  method: string
  headers: Record<string, string>
  body?: string
  signal?: AbortSignal
}

export type Fetcher = (
  url: string,
  init: FetchInitLike,
) => Promise<FetchResponseLike>

export type TranslationProvider = 'google' | 'microsoft' | 'ai'

export interface TranslateConfig {
  /** 翻译引擎：Google 公共免费接口、微软 Azure Translator，或 OpenAI 兼容 AI 服务。 */
  provider?: TranslationProvider
  /** API 根地址，例如 https://api.openai.com/v1。Google / 微软模式不需要。 */
  baseUrl: string
  /** API Key。本地 Ollama 等无需鉴权的服务可以留空。Google 模式不需要。 */
  apiKey: string
  /** 模型名，例如 deepseek-chat、gpt-4o-mini、qwen2.5:7b。Google / 微软模式不需要。 */
  model: string
  /** 微软 Azure Translator 的订阅 Key。 */
  microsoftApiKey?: string
  /** 微软 Azure 资源区域，例如 eastasia；全球资源可留空。 */
  microsoftRegion?: string
  /** 微软 Translator 端点，默认使用全球端点。 */
  microsoftEndpoint?: string
  /** 源语言代码、英文名或任意可读描述，例如 zh、auto、Japanese。 */
  sourceLang: string
  /** 目标语言代码、英文名或任意可读描述。 */
  targetLang: string
  temperature?: number
  /** 单次请求的最大行数，默认 24。 */
  maxLinesPerBatch?: number
  /** 单次请求的最大字符数，默认 2400。 */
  maxCharsPerBatch?: number
  /** 用于取消请求。 */
  signal?: AbortSignal
  /** 可选进度回调。 */
  onProgress?: (completed: number, total: number) => void
  /** 可选网络实现；在非浏览器环境（如微信小程序）注入。 */
  fetcher?: Fetcher
}

export interface TranslationPreset {
  id: string
  label: string
  sourceLang: string
  targetLang: string
}

export const TRANSLATION_PRESETS: TranslationPreset[] = [
  { id: 'zh-en', label: '中文 → 英文', sourceLang: 'zh', targetLang: 'en' },
  { id: 'en-zh', label: '英文 → 中文', sourceLang: 'en', targetLang: 'zh' },
  { id: 'zh-ja', label: '中文 → 日文', sourceLang: 'zh', targetLang: 'ja' },
  { id: 'ja-zh', label: '日文 → 中文', sourceLang: 'ja', targetLang: 'zh' },
  { id: 'zh-ko', label: '中文 → 韩文', sourceLang: 'zh', targetLang: 'ko' },
  { id: 'auto-en', label: '自动检测 → 英文', sourceLang: 'auto', targetLang: 'en' },
  { id: 'auto-zh', label: '自动检测 → 中文', sourceLang: 'auto', targetLang: 'zh' },
]

const LANGUAGE_NAMES: Record<string, string> = {
  auto: 'the automatically detected source language',
  zh: 'Simplified Chinese',
  'zh-cn': 'Simplified Chinese',
  'zh-tw': 'Traditional Chinese',
  yue: 'Cantonese',
  en: 'English',
  ja: 'Japanese',
  ko: 'Korean',
  fr: 'French',
  de: 'German',
  es: 'Spanish',
  pt: 'Portuguese',
  it: 'Italian',
  ru: 'Russian',
  ar: 'Arabic',
  th: 'Thai',
  vi: 'Vietnamese',
  id: 'Indonesian',
  tr: 'Turkish',
  nl: 'Dutch',
  pl: 'Polish',
  sv: 'Swedish',
}

const GOOGLE_TRANSLATE_ENDPOINT =
  'https://translate.googleapis.com/translate_a/single'

const GOOGLE_LANGUAGE_CODES: Record<string, string> = {
  auto: 'auto',
  zh: 'zh-CN',
  'zh-cn': 'zh-CN',
  'zh-hans': 'zh-CN',
  'zh-tw': 'zh-TW',
  'zh-hant': 'zh-TW',
  yue: 'yue',
  en: 'en',
  'en-us': 'en',
  'en-gb': 'en',
  ja: 'ja',
  'ja-jp': 'ja',
  ko: 'ko',
  'ko-kr': 'ko',
  fr: 'fr',
  de: 'de',
  es: 'es',
  pt: 'pt',
  it: 'it',
  ru: 'ru',
  ar: 'ar',
  th: 'th',
  vi: 'vi',
  id: 'id',
  tr: 'tr',
  nl: 'nl',
  pl: 'pl',
  sv: 'sv',
  chinese: 'zh-CN',
  'simplified chinese': 'zh-CN',
  'traditional chinese': 'zh-TW',
  cantonese: 'yue',
  english: 'en',
  japanese: 'ja',
  korean: 'ko',
  french: 'fr',
  german: 'de',
  spanish: 'es',
  portuguese: 'pt',
  italian: 'it',
  russian: 'ru',
  arabic: 'ar',
  thai: 'th',
  vietnamese: 'vi',
  indonesian: 'id',
  turkish: 'tr',
  dutch: 'nl',
  polish: 'pl',
  swedish: 'sv',
}

export class TranslationCancelledError extends Error {
  constructor(message = '翻译已取消') {
    super(message)
    this.name = 'TranslationCancelledError'
  }
}

export class TranslationConfigError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'TranslationConfigError'
  }
}

function languageLabel(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return 'the automatically detected source language'
  return LANGUAGE_NAMES[trimmed.toLowerCase()] ?? trimmed
}

function isLocalBaseUrl(baseUrl: string): boolean {
  return /^https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+)(?::\d+)?(?:\/|$)/i.test(
    baseUrl.trim(),
  )
}

export function isTranslationReady(config: {
  baseUrl: string
  apiKey: string
  model: string
}): boolean {
  return Boolean(
    config.baseUrl.trim() &&
      config.model.trim() &&
      (config.apiKey.trim() || isLocalBaseUrl(config.baseUrl)),
  )
}

export function isMicrosoftTranslationReady(config: {
  microsoftApiKey?: string
}): boolean {
  return Boolean(config.microsoftApiKey?.trim())
}

const MICROSOFT_LANGUAGE_CODES: Record<string, string> = {
  zh: 'zh-Hans',
  'zh-cn': 'zh-Hans',
  'zh-hans': 'zh-Hans',
  'zh-tw': 'zh-Hant',
  'zh-hant': 'zh-Hant',
  yue: 'yue',
  en: 'en',
  'en-us': 'en',
  'en-gb': 'en',
  ja: 'ja',
  'ja-jp': 'ja',
  ko: 'ko',
  'ko-kr': 'ko',
  fr: 'fr',
  de: 'de',
  es: 'es',
  pt: 'pt',
  it: 'it',
  ru: 'ru',
  ar: 'ar',
  th: 'th',
  vi: 'vi',
  id: 'id',
  tr: 'tr',
  nl: 'nl',
  pl: 'pl',
  sv: 'sv',
  chinese: 'zh-Hans',
  'simplified chinese': 'zh-Hans',
  'traditional chinese': 'zh-Hant',
  cantonese: 'yue',
  english: 'en',
  japanese: 'ja',
  korean: 'ko',
  french: 'fr',
  german: 'de',
  spanish: 'es',
  portuguese: 'pt',
  italian: 'it',
  russian: 'ru',
  arabic: 'ar',
  thai: 'th',
  vietnamese: 'vi',
  indonesian: 'id',
  turkish: 'tr',
  dutch: 'nl',
  polish: 'pl',
  swedish: 'sv',
}

function microsoftLanguage(value: string, fallback: string): string {
  const trimmed = value.trim()
  if (!trimmed) return fallback
  return MICROSOFT_LANGUAGE_CODES[trimmed.toLowerCase()] ?? trimmed
}

function microsoftTranslateUrl(config: TranslateConfig): string {
  const endpoint = (
    config.microsoftEndpoint?.trim() ||
    'https://api.cognitive.microsofttranslator.com'
  ).replace(/\/+$/, '')
  const base = /\/translate$/i.test(endpoint)
    ? endpoint
    : `${endpoint}/translate`

  const params = ['api-version=3.0']
  const source = microsoftLanguage(config.sourceLang, 'auto')
  const target = microsoftLanguage(config.targetLang, 'en')
  if (source && source !== 'auto') {
    params.push(`from=${encodeURIComponent(source)}`)
  }
  params.push(`to=${encodeURIComponent(target)}`)
  return `${base}?${params.join('&')}`
}

function chatCompletionsUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '')
  if (/\/chat\/completions$/i.test(trimmed)) return trimmed
  return `${trimmed}/chat/completions`
}

function stripCodeFence(value: string): string {
  const trimmed = value.trim()
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)
  return fenced ? fenced[1].trim() : trimmed
}

function parseJsonArray(value: string): string[] {
  const cleaned = stripCodeFence(value)
  const candidates: string[] = [cleaned]

  const arrayStart = cleaned.indexOf('[')
  const arrayEnd = cleaned.lastIndexOf(']')
  if (arrayStart >= 0 && arrayEnd > arrayStart) {
    candidates.push(cleaned.slice(arrayStart, arrayEnd + 1))
  }

  const objectStart = cleaned.indexOf('{')
  const objectEnd = cleaned.lastIndexOf('}')
  if (objectStart >= 0 && objectEnd > objectStart) {
    candidates.push(cleaned.slice(objectStart, objectEnd + 1))
  }

  for (const candidate of candidates) {
    try {
      const parsed: unknown = JSON.parse(candidate)
      if (Array.isArray(parsed)) {
        return parsed.map((item) => normalizeTranslatedLine(item))
      }

      if (
        parsed &&
        typeof parsed === 'object' &&
        'translations' in parsed &&
        Array.isArray((parsed as { translations: unknown }).translations)
      ) {
        return (parsed as { translations: unknown[] }).translations.map(
          (item) => normalizeTranslatedLine(item),
        )
      }
    } catch {
      // 尝试下一种候选格式。
    }
  }

  // 部分轻量模型会忽略 JSON 要求，退回按行解析；只有行数完全一致才接受。
  return cleaned
    .split(/\r?\n/)
    .map((line) =>
      line
        .replace(/^\s*(?:\d+[.)、:]\s*|[-*]\s*)/, '')
        .replace(/^["'“”]|["'“”]$/g, '')
        .trim(),
    )
    .filter((line) => line.length > 0)
}

function normalizeTranslatedLine(value: unknown): string {
  return String(value ?? '')
    .replace(/\r?\n+/g, ' ')
    .trim()
}

function extractMessageContent(payload: unknown): string {
  if (!payload || typeof payload !== 'object') {
    throw new Error('API 返回了无法识别的响应。')
  }

  const choices = (payload as { choices?: unknown }).choices
  if (!Array.isArray(choices) || choices.length === 0) {
    throw new Error('API 响应中没有 choices。')
  }

  const message = (choices[0] as { message?: unknown }).message
  if (!message || typeof message !== 'object') {
    throw new Error('API 响应中没有 message。')
  }

  const content = (message as { content?: unknown }).content
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    const text = content
      .map((part) => {
        if (typeof part === 'string') return part
        if (part && typeof part === 'object' && 'text' in part) {
          return String((part as { text: unknown }).text ?? '')
        }
        return ''
      })
      .join('')
    return text
  }

  throw new Error('API 返回的 message.content 为空。')
}

function abortIfNeeded(signal?: AbortSignal): void {
  if (signal?.aborted) throw new TranslationCancelledError()
}

function isAbortError(error: unknown): boolean {
  return (
    error instanceof TranslationCancelledError ||
    (error instanceof Error && error.name === 'AbortError')
  )
}

function googleLanguage(value: string, fallback: string): string {
  const trimmed = value.trim()
  if (!trimmed) return fallback
  return GOOGLE_LANGUAGE_CODES[trimmed.toLowerCase()] ?? trimmed
}

function resolveFetcher(config: TranslateConfig): Fetcher {
  const fetcher =
    config.fetcher ??
    (globalThis.fetch as unknown as Fetcher | undefined)
  if (!fetcher) {
    throw new TranslationConfigError(
      '当前环境没有 fetch；请为翻译模块注入自定义 Fetcher。',
    )
  }
  return fetcher
}

function splitGoogleQuery(text: string, maxLength = 1600): string[] {
  if (text.length <= maxLength) return [text]

  const chunks: string[] = []
  let rest = text

  while (rest.length > maxLength) {
    const window = rest.slice(0, maxLength)
    const punctuationBreak = Math.max(
      window.lastIndexOf('。'),
      window.lastIndexOf('！'),
      window.lastIndexOf('？'),
      window.lastIndexOf('.'),
      window.lastIndexOf('!'),
      window.lastIndexOf('?'),
      window.lastIndexOf('\n'),
      window.lastIndexOf(' '),
    )
    const cut = punctuationBreak >= maxLength * 0.55 ? punctuationBreak + 1 : maxLength
    chunks.push(rest.slice(0, cut))
    rest = rest.slice(cut)
  }

  if (rest) chunks.push(rest)
  return chunks
}

async function requestGoogleText(
  text: string,
  config: TranslateConfig,
  fetcher: Fetcher,
): Promise<string> {
  const chunks = splitGoogleQuery(text)
  const translated: string[] = []

  for (const chunk of chunks) {
    abortIfNeeded(config.signal)

    const source = googleLanguage(config.sourceLang, 'auto')
    const target = googleLanguage(config.targetLang, 'en')
    const url =
      `${GOOGLE_TRANSLATE_ENDPOINT}?client=gtx&sl=${encodeURIComponent(source)}` +
      `&tl=${encodeURIComponent(target)}&dt=t&q=${encodeURIComponent(chunk)}`

    let response: FetchResponseLike
    try {
      response = await fetcher(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: config.signal,
      })
    } catch (error) {
      if (config.signal?.aborted || isAbortError(error)) {
        throw new TranslationCancelledError()
      }
      throw new Error(
        `无法连接 Google 免费翻译：${error instanceof Error ? error.message : String(error)}。可切换到 AI 模型后重试。`,
      )
    }

    const rawBody = await response.text()
    if (!response.ok) {
      throw new Error(
        `Google 免费翻译返回 ${response.status}${response.statusText ? ` ${response.statusText}` : ''}。公共接口可能已限流，请稍后重试或切换到 AI 模型。`,
      )
    }

    let payload: unknown
    try {
      payload = JSON.parse(rawBody)
    } catch {
      throw new Error('Google 免费翻译返回了无法解析的响应。')
    }

    if (!Array.isArray(payload) || !Array.isArray(payload[0])) {
      throw new Error('Google 免费翻译返回的数据格式不符合预期。')
    }

    const value = (payload[0] as unknown[])
      .map((segment) => {
        if (Array.isArray(segment) && typeof segment[0] === 'string') {
          return segment[0]
        }
        return ''
      })
      .join('')

    if (!value.trim() && chunk.trim()) {
      throw new Error('Google 免费翻译返回了空结果，请稍后重试。')
    }

    translated.push(value)
  }

  return translated.join(' ')
}

function splitGoogleLineResults(value: string, count: number): string[] | null {
  if (count === 1) return [normalizeTranslatedLine(value)]

  const normalized = value.replace(/\r\n?/g, '\n').trimEnd()
  const parts = normalized.split('\n').map((line) => normalizeTranslatedLine(line))
  if (parts.length !== count || parts.some((line) => !line)) return null
  return parts
}

async function requestGoogleIndividually(
  texts: string[],
  config: TranslateConfig,
  fetcher: Fetcher,
  cache: Map<string, string>,
): Promise<string[]> {
  const results = new Array<string>(texts.length)
  let cursor = 0

  const worker = async (): Promise<void> => {
    while (cursor < texts.length) {
      abortIfNeeded(config.signal)
      const index = cursor
      cursor += 1
      const source = texts[index]
      const cached = cache.get(source)
      if (cached !== undefined) {
        results[index] = cached
        continue
      }
      const translated = normalizeTranslatedLine(
        await requestGoogleText(source, config, fetcher),
      )
      cache.set(source, translated)
      results[index] = translated
    }
  }

  const workers = Math.min(3, texts.length)
  await Promise.all(Array.from({ length: workers }, () => worker()))
  return results
}

async function translateLinesWithGoogle(
  lines: string[],
  config: TranslateConfig,
  indexes: number[],
  result: string[],
): Promise<string[]> {
  const fetcher = resolveFetcher(config)
  const cache = new Map<string, string>()
  const batches = createBatches(
    indexes,
    lines,
    Math.min(12, Math.max(1, config.maxLinesPerBatch ?? 12)),
    Math.min(1600, Math.max(200, config.maxCharsPerBatch ?? 1600)),
  )
  let completed = 0

  for (const batch of batches) {
    abortIfNeeded(config.signal)

    let translated: string[]
    if (batch.texts.length === 1) {
      const source = batch.texts[0]
      const cached = cache.get(source)
      translated = [
        cached ??
          normalizeTranslatedLine(await requestGoogleText(source, config, fetcher)),
      ]
      cache.set(source, translated[0])
    } else {
      const joined = batch.texts.join('\n')
      const raw = await requestGoogleText(joined, config, fetcher)
      const split = splitGoogleLineResults(raw, batch.texts.length)
      translated = split ?? (await requestGoogleIndividually(batch.texts, config, fetcher, cache))
    }

    batch.indexes.forEach((index, position) => {
      result[index] = translated[position] ?? lines[index]
    })

    completed += batch.indexes.length
    config.onProgress?.(completed, indexes.length)
  }

  return result
}

async function requestBatch(
  texts: string[],
  config: TranslateConfig,
): Promise<string[]> {
  abortIfNeeded(config.signal)

  if (!config.baseUrl.trim()) {
    throw new TranslationConfigError('请先填写翻译 API Base URL。')
  }
  if (!config.model.trim()) {
    throw new TranslationConfigError('请先填写翻译模型名称。')
  }
  if (!config.apiKey.trim() && !isLocalBaseUrl(config.baseUrl)) {
    throw new TranslationConfigError('请先填写翻译 API Key。')
  }

  const source = languageLabel(config.sourceLang || 'auto')
  const target = languageLabel(config.targetLang)
  const endpoint = chatCompletionsUrl(config.baseUrl)
  const fetcher = resolveFetcher(config)

  const body = {
    model: config.model.trim(),
    temperature: config.temperature ?? 0.2,
    messages: [
      {
        role: 'system',
        content: [
          'You are a meticulous professional lyric translator.',
          `Translate from ${source} to ${target}.`,
          'Return ONLY a valid JSON array of strings.',
          'The array MUST contain exactly one translated string per input line, in the same order.',
          'Never merge, split, skip, add, or reorder lines.',
          'Do not add numbering, explanations, Markdown fences, notes, or extra keys.',
          'Keep the original tone, imagery, punctuation, and any names intact.',
          'Do not translate the source text; output the translation only.',
        ].join(' '),
      },
      {
        role: 'user',
        content: JSON.stringify({
          task: 'translate_lyrics',
          source_language: source,
          target_language: target,
          line_count: texts.length,
          lines: texts,
        }),
      },
    ],
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  }
  if (config.apiKey.trim()) {
    headers.Authorization = `Bearer ${config.apiKey.trim()}`
  }

  let response: FetchResponseLike
  try {
    response = await fetcher(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: config.signal,
    })
  } catch (error) {
    if (config.signal?.aborted || isAbortError(error)) {
      throw new TranslationCancelledError()
    }
    throw new Error(
      `无法连接翻译服务：${error instanceof Error ? error.message : String(error)}`,
    )
  }

  const rawBody = await response.text()
  if (!response.ok) {
    let detail = rawBody.trim()
    try {
      const parsed = JSON.parse(rawBody) as {
        error?: { message?: string } | string
        message?: string
      }
      detail =
        (typeof parsed.error === 'string'
          ? parsed.error
          : parsed.error?.message) ??
        parsed.message ??
        detail
    } catch {
      // 保留原始响应文本。
    }
    throw new Error(
      `翻译服务返回 ${response.status}${response.statusText ? ` ${response.statusText}` : ''}：${detail.slice(0, 400) || '未知错误'}`,
    )
  }

  let payload: unknown
  try {
    payload = JSON.parse(rawBody)
  } catch {
    throw new Error('翻译服务返回的不是合法 JSON。')
  }

  const content = extractMessageContent(payload)
  const translations = parseJsonArray(content)

  if (translations.length !== texts.length) {
    throw new Error(
      `翻译结果行数不一致（期望 ${texts.length} 行，收到 ${translations.length} 行）。请重试，或换用更稳定的模型。`,
    )
  }

  return translations
}

interface Batch {
  indexes: number[]
  texts: string[]
}

function createBatches(
  indexes: number[],
  lines: string[],
  maxLines: number,
  maxChars: number,
): Batch[] {
  const batches: Batch[] = []
  let current: Batch = { indexes: [], texts: [] }
  let currentChars = 0

  const flush = () => {
    if (current.indexes.length > 0) batches.push(current)
    current = { indexes: [], texts: [] }
    currentChars = 0
  }

  for (const index of indexes) {
    const text = lines[index]
    const projectedLines = current.texts.length + 1
    const projectedChars = currentChars + text.length

    if (
      current.texts.length > 0 &&
      (projectedLines > maxLines || projectedChars > maxChars)
    ) {
      flush()
    }

    current.indexes.push(index)
    current.texts.push(text)
    currentChars += text.length
  }

  flush()
  return batches
}

async function translateLinesWithMicrosoft(
  lines: string[],
  config: TranslateConfig,
  indexes: number[],
  result: string[],
): Promise<string[]> {
  const apiKey = config.microsoftApiKey?.trim()
  if (!apiKey) {
    throw new TranslationConfigError('请先填写微软 Azure Translator 订阅 Key。')
  }

  const fetcher = resolveFetcher(config)
  const endpoint = microsoftTranslateUrl(config)
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'Ocp-Apim-Subscription-Key': apiKey,
  }
  const region = config.microsoftRegion?.trim()
  if (region) headers['Ocp-Apim-Subscription-Region'] = region

  const batches = createBatches(
    indexes,
    lines,
    Math.min(40, Math.max(1, config.maxLinesPerBatch ?? 40)),
    Math.min(8000, Math.max(500, config.maxCharsPerBatch ?? 8000)),
  )
  let completed = 0

  for (const batch of batches) {
    abortIfNeeded(config.signal)

    let response: FetchResponseLike
    try {
      response = await fetcher(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(batch.texts.map((text) => ({ Text: text }))),
        signal: config.signal,
      })
    } catch (error) {
      if (config.signal?.aborted || isAbortError(error)) {
        throw new TranslationCancelledError()
      }
      throw new Error(
        `无法连接微软翻译：${error instanceof Error ? error.message : String(error)}`,
      )
    }

    const rawBody = await response.text()
    if (!response.ok) {
      let detail = rawBody.trim()
      try {
        const parsed = JSON.parse(rawBody) as {
          error?: { message?: string; code?: number | string }
        }
        detail =
          parsed.error?.message ??
          (parsed.error?.code !== undefined ? `错误码 ${parsed.error.code}` : detail)
      } catch {
        // 保留原始响应文本。
      }
      const hint =
        response.status === 401 || response.status === 403
          ? ' 请检查 Azure Translator Key 与区域（Region）是否正确。'
          : ''
      throw new Error(
        `微软翻译返回 ${response.status}${response.statusText ? ` ${response.statusText}` : ''}：${detail.slice(0, 400) || '未知错误'}${hint}`,
      )
    }

    let payload: unknown
    try {
      payload = JSON.parse(rawBody)
    } catch {
      throw new Error('微软翻译返回了无法解析的响应。')
    }

    if (!Array.isArray(payload) || payload.length !== batch.texts.length) {
      throw new Error(
        `微软翻译结果行数不一致（期望 ${batch.texts.length} 行，收到 ${Array.isArray(payload) ? payload.length : 0} 行）。`,
      )
    }

    const translated = payload.map((item, index) => {
      if (!item || typeof item !== 'object') return batch.texts[index]
      const translations = (item as { translations?: unknown }).translations
      if (!Array.isArray(translations) || translations.length === 0) {
        return batch.texts[index]
      }
      const text = (translations[0] as { text?: unknown }).text
      return typeof text === 'string' ? normalizeTranslatedLine(text) : batch.texts[index]
    })

    batch.indexes.forEach((index, position) => {
      result[index] = translated[position] ?? lines[index]
    })

    completed += batch.indexes.length
    config.onProgress?.(completed, indexes.length)
  }

  return result
}

/**
 * 批量翻译歌词，严格保持输入输出行数一一对应。
 *
 * - provider = 'google'：使用 Google 公共免费翻译接口，无需 API Key。
 * - provider = 'microsoft'：使用 Microsoft Azure Translator，需要免费 F0 Key。
 * - provider = 'ai'（默认）：使用 OpenAI Chat Completions 兼容协议。
 *
 * 空行不发送给模型或公共服务，但会原样保留在返回数组中。
 */
export async function translateLines(
  lines: string[],
  config: TranslateConfig,
): Promise<string[]> {
  if (!config.targetLang.trim()) {
    throw new TranslationConfigError('请选择目标语言。')
  }

  const result = [...lines]
  const indexes = lines
    .map((line, index) => ({ line, index }))
    .filter(({ line }) => line.trim().length > 0)
    .map(({ index }) => index)

  if (indexes.length === 0) return result

  if (config.provider === 'google') {
    return translateLinesWithGoogle(lines, config, indexes, result)
  }

  if (config.provider === 'microsoft') {
    return translateLinesWithMicrosoft(lines, config, indexes, result)
  }

  const maxLines = Math.max(1, config.maxLinesPerBatch ?? 24)
  const maxChars = Math.max(200, config.maxCharsPerBatch ?? 2400)
  const batches = createBatches(indexes, lines, maxLines, maxChars)
  let completed = 0

  for (const batch of batches) {
    abortIfNeeded(config.signal)
    const translated = await requestBatch(batch.texts, config)

    batch.indexes.forEach((index, position) => {
      result[index] = translated[position] ?? lines[index]
    })

    completed += batch.indexes.length
    config.onProgress?.(completed, indexes.length)
  }

  return result
}

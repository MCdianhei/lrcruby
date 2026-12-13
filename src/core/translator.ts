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
  body: string
  signal?: AbortSignal
}

export type Fetcher = (
  url: string,
  init: FetchInitLike,
) => Promise<FetchResponseLike>

export interface TranslateConfig {
  /** API 根地址，例如 https://api.openai.com/v1 */
  baseUrl: string
  /** API Key。本地 Ollama 等无需鉴权的服务可以留空。 */
  apiKey: string
  /** 模型名，例如 deepseek-chat、gpt-4o-mini、qwen2.5:7b */
  model: string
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
  const fetcher =
    config.fetcher ??
    (globalThis.fetch as unknown as Fetcher | undefined)

  if (!fetcher) {
    throw new TranslationConfigError(
      '当前环境没有 fetch；请为翻译模块注入自定义 Fetcher。',
    )
  }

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

/**
 * 批量翻译歌词，严格保持输入输出行数一一对应。
 *
 * 空行不发送给模型，但会原样保留在返回数组中。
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

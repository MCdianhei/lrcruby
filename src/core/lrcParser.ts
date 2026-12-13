/**
 * 注律的跨平台核心解析器。
 *
 * 这里只使用标准 TypeScript / ECMAScript API，不引用 Tauri、Vue、
 * 浏览器 DOM 或任何平台专属能力，因此可以直接迁移到微信小程序。
 */

export type LrcTransform = (
  lines: string[],
) => Promise<string[]> | string[]

export type LrcRowKind =
  | 'metadata'
  | 'lyric'
  | 'credit'
  | 'generated'
  | 'plain'
  | 'blank'

export interface LrcRow {
  index: number
  kind: LrcRowKind
  raw: string
  timeTags: string[]
  content: string
  /** 对于 generated 行，记录它跟随的原歌词行序号。 */
  sourceIndex?: number
}

export interface LrcAnalysis {
  rows: LrcRow[]
  /** 需要送去注音 / 翻译的有效歌词文本，按出现顺序排列。 */
  lyricLines: string[]
  newline: '\n' | '\r\n'
  hasFinalNewline: boolean
}

const TIME_TAG_PATTERN =
  /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g

const LEADING_TIME_TAGS_PATTERN =
  /^\s*((?:\[\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?\])+)\s*(.*)$/

export const LRC_CREDIT_KEYWORDS = [
  '作词',
  '作詞',
  '作曲',
  '编曲',
  '編曲',
  '演唱',
  '歌手',
  '专辑',
  '專輯',
  '制作',
  '製作',
  '混音',
  '出品',
  '监制',
  '監製',
  '填词',
  '填詞',
  '制作人',
  '製作人',
  '母带',
  '母帶',
  '和声',
  '和聲',
  '录音',
  '錄音',
  '伴奏',
  '发行',
  '發行',
] as const

const CREDIT_RE = new RegExp(LRC_CREDIT_KEYWORDS.join('|'))

export function isCreditText(text: string): boolean {
  return CREDIT_RE.test(text)
}

/** 提取一行中所有标准 LRC 时间标签，例如 [02:53.038]。 */
export function extractTimeTags(line: string): string[] {
  return Array.from(line.matchAll(TIME_TAG_PATTERN), (match) => match[0])
}

/**
 * 检查时间标签是否合法。分、秒和毫秒都允许标准 LRC 的常见写法，
 * 秒数上限放宽到 99，以兼容部分制作工具生成的非常规文本。
 */
export function isValidTimeTag(tag: string): boolean {
  const match = tag.match(/^\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]$/)
  if (!match) return false
  return Number(match[2]) <= 99
}

function detectNewline(content: string): '\n' | '\r\n' {
  return content.includes('\r\n') ? '\r\n' : '\n'
}

function splitContent(content: string): { lines: string[]; hasFinalNewline: boolean } {
  const hasFinalNewline = /\r?\n$/.test(content)
  const lines = content.split(/\r?\n/)
  if (hasFinalNewline) lines.pop()
  return { lines, hasFinalNewline }
}

function parseLeadingTags(line: string): {
  tags: string[]
  content: string
} | null {
  const match = line.match(LEADING_TIME_TAGS_PATTERN)
  if (!match) return null

  const tags = extractTimeTags(match[1]).filter(isValidTimeTag)
  if (tags.length === 0) return null

  return {
    tags,
    content: match[2],
  }
}

/**
 * 分析 LRC 文本的结构。分析过程不调用转换函数，便于 UI 预览和测试。
 */
export function analyzeLrc(content: string): LrcAnalysis {
  const newline = detectNewline(content)
  const { lines, hasFinalNewline } = splitContent(content)
  const rows: LrcRow[] = []
  const lyricLines: string[] = []

  for (const [index, raw] of lines.entries()) {
    if (!raw.trim()) {
      rows.push({
        index,
        kind: 'blank',
        raw,
        timeTags: [],
        content: '',
      })
      continue
    }

    const parsed = parseLeadingTags(raw)
    if (!parsed) {
      // 元信息与普通文本均原样保留，不参与转换。
      const isMetadata = /^\s*\[[^\]]+:[^\]]*\]\s*$/.test(raw)
      rows.push({
        index,
        kind: isMetadata ? 'metadata' : 'plain',
        raw,
        timeTags: [],
        content: raw,
      })
      continue
    }

    const hasText = parsed.content.trim().length > 0
    const isCredit = hasText && isCreditText(parsed.content)

    rows.push({
      index,
      kind: isCredit ? 'credit' : 'lyric',
      raw,
      timeTags: parsed.tags,
      content: parsed.content,
    })

    if (hasText && !isCredit) {
      lyricLines.push(parsed.content)
    }
  }

  return { rows, lyricLines, newline, hasFinalNewline }
}

/**
 * 解析 LRC，并为每一条有效歌词生成紧随其后的注音 / 译文行。
 *
 * - 保留原始行与 [ti:]、[ar:]、[al:]、[by:]、[offset:] 等元信息。
 * - 支持一行多个时间标签，生成行会携带与原文完全相同的时间标签。
 * - 制作人员信息行只保留原行，不生成附加行。
 * - transformFn 返回的行数必须与输入歌词行数严格一致。
 */
export async function processLrc(
  lrcContent: string,
  transformFn: LrcTransform,
): Promise<string> {
  const { rows, lyricLines, newline, hasFinalNewline } = analyzeLrc(lrcContent)
  const transformed = lyricLines.length > 0 ? await transformFn([...lyricLines]) : []

  if (!Array.isArray(transformed)) {
    throw new Error('LRC 转换函数必须返回字符串数组。')
  }

  if (transformed.length !== lyricLines.length) {
    throw new Error(
      `LRC 转换结果行数不匹配：原文 ${lyricLines.length} 行，结果 ${transformed.length} 行。`,
    )
  }

  let cursor = 0
  const output: string[] = []

  for (const row of rows) {
    output.push(row.raw)

    if (row.kind !== 'lyric' || !row.content.trim()) continue

    const converted = transformed[cursor]
    cursor += 1

    if (typeof converted !== 'string' || !converted.trim()) continue

    output.push(`${row.timeTags.join('')}${converted}`)
  }

  return output.join(newline) + (hasFinalNewline ? newline : '')
}

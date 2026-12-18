import type { LrcRowKind } from './core'

export type AppTab = 'text' | 'lrc'

export type WorkMode = 'jyutping' | 'pinyin' | 'zh-en' | 'en-zh' | 'custom'

export type SeparatorMode = 'space' | 'none'

export type ToneStyle = 'mark' | 'number'

export interface TranslationSettings {
  baseUrl: string
  apiKey: string
  model: string
  microsoftApiKey: string
  microsoftRegion: string
  microsoftEndpoint: string
}

export type SettingsSection = 'ai' | 'microsoft'

export interface BatchFileItem {
  id: string
  name: string
  path?: string
  content?: string
  status: 'ready' | 'processing' | 'done' | 'error'
  output?: string
  outputPath?: string
  error?: string
}

export interface LrcPreviewRow {
  index: number
  raw: string
  kind: LrcRowKind
  timeTags: string
  content: string
}

export interface LanguageOption {
  value: string
  label: string
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  { value: 'auto', label: '自动检测' },
  { value: 'zh', label: '中文' },
  { value: 'en', label: '英文' },
  { value: 'ja', label: '日文' },
  { value: 'ko', label: '韩文' },
  { value: 'yue', label: '粤语' },
  { value: 'fr', label: '法文' },
  { value: 'de', label: '德文' },
  { value: 'es', label: '西班牙文' },
  { value: 'pt', label: '葡萄牙文' },
  { value: 'it', label: '意大利文' },
  { value: 'ru', label: '俄文' },
  { value: 'ar', label: '阿拉伯文' },
  { value: 'th', label: '泰文' },
  { value: 'vi', label: '越南文' },
]

export const WORK_MODE_OPTIONS: Array<{
  value: WorkMode
  label: string
  shortLabel: string
  kind: 'phonetic' | 'translation'
}> = [
  {
    value: 'jyutping',
    label: '中文 → 粤拼 (Jyutping)',
    shortLabel: '粤拼',
    kind: 'phonetic',
  },
  {
    value: 'pinyin',
    label: '中文 → 普通话拼音 (Pinyin)',
    shortLabel: '拼音',
    kind: 'phonetic',
  },
  {
    value: 'zh-en',
    label: '中文 → 英文',
    shortLabel: '中 → 英',
    kind: 'translation',
  },
  {
    value: 'en-zh',
    label: '英文 → 中文',
    shortLabel: '英 → 中',
    kind: 'translation',
  },
  {
    value: 'custom',
    label: '多语言互译 (自定义源 / 目标)',
    shortLabel: '多语言互译',
    kind: 'translation',
  },
]

export const LRC_EXPORT_SUFFIX: Record<WorkMode, string> = {
  jyutping: 'jyutping',
  pinyin: 'pinyin',
  'zh-en': 'bilingual',
  'en-zh': 'bilingual',
  custom: 'bilingual',
}

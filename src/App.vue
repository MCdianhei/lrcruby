<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  AlertCircle,
  ArrowRightLeft,
  BookMarked,
  Check,
  Coffee,
  Copy,
  Download,
  FileUp,
  Info,
  KeyRound,
  Languages,
  ListMusic,
  Loader2,
  Moon,
  PenLine,
  RefreshCw,
  Settings2,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  WandSparkles,
  WifiOff,
  X,
} from '@lucide/vue'
import AppLogo from '@/components/AppLogo.vue'
import DictionaryModal from '@/components/DictionaryModal.vue'
import IconButton from '@/components/IconButton.vue'
import LrcBatchQueue from '@/components/LrcBatchQueue.vue'
import LrcPreview from '@/components/LrcPreview.vue'
import SettingsModal from '@/components/SettingsModal.vue'
import SponsorModal from '@/components/SponsorModal.vue'
import ToastStack from '@/components/ToastStack.vue'
import { useJyutpingDictionary } from '@/composables/useJyutpingDictionary'
import { useStoredRef } from '@/composables/useStoredRef'
import { useTheme } from '@/composables/useTheme'
import { useToast } from '@/composables/useToast'
import { useTranslationSettings } from '@/composables/useTranslationSettings'
import {
  convertPhonetic,
  isMicrosoftTranslationReady,
  processLrc,
  translateLines,
  TranslationCancelledError,
  type LrcTransform,
  type PhoneticOptions,
  type TranslationProvider,
} from '@/core'
import { copyText } from '@/services/clipboard'
import {
  downloadZip,
  listenNativeFileDrop,
  pickExportDirectory,
  pickLrcFiles,
  readDroppedBrowserFiles,
  readDroppedLrcPaths,
  saveLrcFile,
  writeLrcToDirectory,
  type SourceFile,
} from '@/services/files'
import { isTauri, stripLrcExtension } from '@/services/platform'
import {
  LANGUAGE_OPTIONS,
  LRC_EXPORT_SUFFIX,
  WORK_MODE_OPTIONS,
  type AppTab,
  type BatchFileItem,
  type SeparatorMode,
  type SettingsSection,
  type ToneStyle,
  type TranslationSettings,
  type WorkMode,
} from '@/types'

const appTab = ref<AppTab>('text')
const workMode = ref<WorkMode>('jyutping')
const separatorMode = ref<SeparatorMode>('space')
const toneStyle = ref<ToneStyle>('mark')
const autoTranslate = ref(true)
const sourceLang = ref('auto')
const targetLang = ref('en')
const defaultTranslationProvider: TranslationProvider =
  typeof navigator !== 'undefined' && /^zh/i.test(navigator.language)
    ? 'microsoft'
    : 'google'
const translationProvider = useStoredRef<TranslationProvider>(
  'lrcruby:translation-provider',
  defaultTranslationProvider,
)

const textInput = ref('')
const translatedText = ref('')
const textError = ref('')
const textTranslating = ref(false)
const textCopied = ref(false)

const lrcInput = ref('')
const lrcOutput = ref('')
const currentLrcName = ref('歌词.lrc')
const lrcBusy = ref(false)
const lrcError = ref('')
const lrcProgress = ref('')
const lrcCopied = ref(false)

const batchItems = ref<BatchFileItem[]>([])
const batchBusy = ref(false)

const dictionaryModalOpen = ref(false)
const settingsModalOpen = ref(false)
const settingsSection = ref<SettingsSection>('ai')
const sponsorModalOpen = ref(false)
const dragActive = ref(false)

const { isDark, toggleTheme } = useTheme()
const { settings, isReady, saveSettings } = useTranslationSettings()
const { dictionary, saveDictionary } = useJyutpingDictionary()
const toast = useToast()

const isFreeTranslation = computed(
  () => translationProvider.value === 'google',
)
const isMicrosoftTranslation = computed(
  () => translationProvider.value === 'microsoft',
)
const microsoftReady = computed(() =>
  isMicrosoftTranslationReady(settings.value),
)
const translationReady = computed(() => {
  if (isFreeTranslation.value) return true
  if (isMicrosoftTranslation.value) return microsoftReady.value
  return isReady.value
})

let textDebounce: number | undefined
let textController: AbortController | null = null
let textRequestId = 0
let textCopyTimer: number | undefined

let lrcDebounce: number | undefined
let lrcController: AbortController | null = null
let lrcSequence = 0
let lrcCopyTimer: number | undefined
let preserveLrcOutputOnce = false

let batchController: AbortController | null = null
let unlistenDrop: (() => void) | null = null

const SAMPLE_LRC = `[ti:维港晚风]
[ar:注律示例]
[al:LrcRuby Demo]
[by:LrcRuby]
[offset:0]
[00:00.00]作词：林间
[00:01.00]作曲：海边
[00:04.80]晚风轻轻吹过海港
[00:09.60][00:21.60]灯火在远处摇晃
[00:14.40]我把心事写进月光
[00:19.20]潮汐替我说完晚安`

const selectedWorkMode = computed(
  () =>
    WORK_MODE_OPTIONS.find((item) => item.value === workMode.value) ??
    WORK_MODE_OPTIONS[0],
)
const isPhoneticMode = computed(() => selectedWorkMode.value.kind === 'phonetic')
const isTranslateMode = computed(() => selectedWorkMode.value.kind === 'translation')

const phoneticOptions = computed<PhoneticOptions>(() => ({
  mode: workMode.value === 'pinyin' ? 'pinyin' : 'jyutping',
  separator: separatorMode.value === 'space' ? ' ' : '',
  toneStyle: toneStyle.value,
  customDictionary: dictionary.value,
}))

const translationSource = computed(() => {
  if (workMode.value === 'zh-en') return 'zh'
  if (workMode.value === 'en-zh') return 'en'
  return sourceLang.value.trim() || 'auto'
})

const translationTarget = computed(() => {
  if (workMode.value === 'zh-en') return 'en'
  if (workMode.value === 'en-zh') return 'zh'
  return targetLang.value.trim() || 'en'
})

function languageDisplay(value: string): string {
  if (!value.trim()) return '未填写'
  return LANGUAGE_OPTIONS.find((item) => item.value === value)?.label ?? value
}

const translationRoute = computed(
  () => `${languageDisplay(translationSource.value)} → ${languageDisplay(translationTarget.value)}`,
)

const dictionaryCount = computed(() => Object.keys(dictionary.value).length)

const plainOutput = computed(() =>
  isPhoneticMode.value
    ? convertPhonetic(textInput.value, phoneticOptions.value)
    : translatedText.value,
)

const textCharCount = computed(() => textInput.value.length)
const textLineCount = computed(() =>
  textInput.value ? textInput.value.split(/\r?\n/).length : 0,
)
const lrcLineCount = computed(() =>
  lrcInput.value ? lrcInput.value.split(/\r?\n/).length : 0,
)
const lrcOutputLineCount = computed(() =>
  lrcOutput.value ? lrcOutput.value.split(/\r?\n/).length : 0,
)

const textPlaceholder = computed(() =>
  isPhoneticMode.value
    ? '在这里输入或粘贴中文、英文或任意文本…\n注音会在输入时实时出现。'
    : '输入或粘贴歌词、对白、文案…\n支持多行输入，开启自动翻译后会防抖生成译文。',
)

const outputPlaceholder = computed(() => {
  if (isPhoneticMode.value) {
    return workMode.value === 'jyutping'
      ? '输入中文后，词组级粤拼结果会实时出现在这里。'
      : '输入中文后，普通话拼音结果会实时出现在这里。'
  }
  if (!translationReady.value) return '配置翻译 API 后，即可生成译文。'
  return '点击「立即翻译」，或开启自动翻译后稍候片刻。'
})

const lrcPlaceholderText = computed(() =>
  isTranslateMode.value && !translationReady.value
    ? '先在右上角配置翻译 API，或切换到粤拼 / 拼音模式。'
    : '生成后的双行 LRC 会在这里实时显示。',
)

const lrcActionLabel = computed(() => {
  if (workMode.value === 'jyutping') return '重新生成粤拼'
  if (workMode.value === 'pinyin') return '重新生成拼音'
  return '生成双语预览'
})

const lrcPreviewLabel = computed(() => {
  if (isPhoneticMode.value) return '本地实时注音'
  if (!translationReady.value) return '等待配置 API'
  if (isFreeTranslation.value) return 'Google 免费翻译'
  if (isMicrosoftTranslation.value) return '微软翻译'
  return autoTranslate.value ? 'AI 自动翻译' : '手动翻译'
})

const selectedTranslationLabel = computed(() => {
  if (workMode.value === 'zh-en') return '中文 → 英文'
  if (workMode.value === 'en-zh') return '英文 → 中文'
  return translationRoute.value
})

function makeId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function formatError(error: unknown): string {
  if (error instanceof TranslationCancelledError) return '翻译已取消。'
  if (error instanceof Error) return error.message
  return String(error)
}

function openSettings(section?: SettingsSection): void {
  settingsSection.value =
    section ?? (isMicrosoftTranslation.value ? 'microsoft' : 'ai')
  settingsModalOpen.value = true
}

function createLineTransformer(
  mode: WorkMode,
  signal?: AbortSignal,
  onProgress?: (done: number, total: number) => void,
): LrcTransform {
  const kind = WORK_MODE_OPTIONS.find((item) => item.value === mode)?.kind
  const options = { ...phoneticOptions.value }
  const snapshot = { ...settings.value }
  const source = translationSource.value
  const target = translationTarget.value
  const provider = translationProvider.value

  return async (lines: string[]) => {
    if (kind === 'phonetic') {
      return lines.map((line) => convertPhonetic(line, options))
    }

    const result = await translateLines(lines, {
      provider,
      baseUrl: snapshot.baseUrl,
      apiKey: snapshot.apiKey,
      model: snapshot.model,
      microsoftApiKey: snapshot.microsoftApiKey,
      microsoftRegion: snapshot.microsoftRegion,
      microsoftEndpoint: snapshot.microsoftEndpoint,
      sourceLang: source,
      targetLang: target,
      signal,
      onProgress,
    })

    return result.map((line) => line.replace(/\r?\n+/g, ' ').trim())
  }
}

/* ---------------- 普通文本 ---------------- */

function clearTextDebounce(): void {
  if (textDebounce !== undefined) {
    window.clearTimeout(textDebounce)
    textDebounce = undefined
  }
}

function cancelTextTranslation(notify = false): void {
  const wasRunning = Boolean(textController)
  textRequestId += 1
  clearTextDebounce()
  textController?.abort()
  textController = null
  textTranslating.value = false
  if (notify && wasRunning) toast.push('已取消本次翻译。', 'info')
}

async function runTextTranslation(fromAuto = false): Promise<void> {
  if (!isTranslateMode.value) return

  if (!translationReady.value) {
    if (!fromAuto) {
      openSettings()
      toast.push(
        isMicrosoftTranslation.value
          ? '请先填写微软 Azure Translator Key。'
          : '请先填写翻译 API 配置。',
        'info',
      )
    }
    return
  }

  const source = textInput.value
  if (!source.trim()) {
    translatedText.value = ''
    return
  }

  clearTextDebounce()
  textController?.abort()
  textRequestId += 1
  const requestId = textRequestId
  const controller = new AbortController()
  textController = controller
  textTranslating.value = true
  textError.value = ''

  try {
    const result = await translateLines(source.split(/\r?\n/), {
      provider: translationProvider.value,
      baseUrl: settings.value.baseUrl,
      apiKey: settings.value.apiKey,
      model: settings.value.model,
      microsoftApiKey: settings.value.microsoftApiKey,
      microsoftRegion: settings.value.microsoftRegion,
      microsoftEndpoint: settings.value.microsoftEndpoint,
      sourceLang: translationSource.value,
      targetLang: translationTarget.value,
      signal: controller.signal,
    })

    if (requestId !== textRequestId || controller.signal.aborted) return
    translatedText.value = result.join('\n')
  } catch (error) {
    if (controller.signal.aborted || error instanceof TranslationCancelledError) return
    if (requestId === textRequestId) textError.value = formatError(error)
  } finally {
    if (requestId === textRequestId) {
      textTranslating.value = false
      textController = null
    }
  }
}

function scheduleTextTranslation(): void {
  clearTextDebounce()
  if (
    !isTranslateMode.value ||
    !autoTranslate.value ||
    !translationReady.value ||
    !textInput.value.trim()
  ) {
    return
  }
  textDebounce = window.setTimeout(() => {
    void runTextTranslation(true)
  }, 900)
}

watch(
  [
    textInput,
    workMode,
    sourceLang,
    targetLang,
    autoTranslate,
    translationProvider,
    translationReady,
  ],
  () => {
    cancelTextTranslation()
    textError.value = ''
    translatedText.value = ''
    textCopied.value = false
    scheduleTextTranslation()
  },
)

function clearTextWorkspace(): void {
  cancelTextTranslation()
  textInput.value = ''
  translatedText.value = ''
  textError.value = ''
  textCopied.value = false
}

async function copyPlainResult(): Promise<void> {
  if (!plainOutput.value) return
  try {
    await copyText(plainOutput.value)
    textCopied.value = true
    if (textCopyTimer !== undefined) window.clearTimeout(textCopyTimer)
    textCopyTimer = window.setTimeout(() => {
      textCopied.value = false
    }, 1800)
    toast.push('结果已复制到剪贴板。', 'success')
  } catch (error) {
    toast.push(formatError(error), 'error')
  }
}

/* ---------------- LRC 歌词 ---------------- */

function abortLrc(notify = false): void {
  const wasRunning = Boolean(lrcController) || lrcBusy.value
  lrcSequence += 1
  if (lrcDebounce !== undefined) {
    window.clearTimeout(lrcDebounce)
    lrcDebounce = undefined
  }
  lrcController?.abort()
  lrcController = null
  lrcBusy.value = false
  lrcProgress.value = ''
  if (notify && wasRunning) toast.push('已取消 LRC 生成。', 'info')
}

async function generateLrc(manual = false): Promise<void> {
  if (!lrcInput.value.trim()) {
    abortLrc()
    lrcOutput.value = ''
    lrcError.value = ''
    return
  }

  if (isTranslateMode.value && !translationReady.value) {
    lrcOutput.value = ''
    lrcError.value = ''
    if (manual) {
      openSettings()
      toast.push(
        isMicrosoftTranslation.value
          ? '微软翻译需要先配置 Azure Translator Key。'
          : '翻译模式需要先配置 API。',
        'info',
      )
    }
    return
  }

  abortLrc()
  const sequence = ++lrcSequence
  const controller = new AbortController()
  lrcController = controller
  lrcBusy.value = true
  lrcError.value = ''
  lrcProgress.value = isTranslateMode.value ? '准备翻译…' : '正在生成注音…'

  const mode = workMode.value
  const transform = createLineTransformer(mode, controller.signal, (done, total) => {
    if (sequence === lrcSequence) lrcProgress.value = `正在翻译 ${done} / ${total} 行`
  })

  try {
    const result = await processLrc(lrcInput.value, transform)
    if (sequence !== lrcSequence || controller.signal.aborted) return
    lrcOutput.value = result
  } catch (error) {
    if (controller.signal.aborted || error instanceof TranslationCancelledError) return
    if (sequence === lrcSequence) lrcError.value = formatError(error)
  } finally {
    if (sequence === lrcSequence) {
      lrcBusy.value = false
      lrcController = null
      lrcProgress.value = ''
    }
  }
}

function scheduleLrcGeneration(): void {
  if (lrcDebounce !== undefined) {
    window.clearTimeout(lrcDebounce)
    lrcDebounce = undefined
  }

  if (!lrcInput.value.trim()) {
    abortLrc()
    lrcOutput.value = ''
    lrcError.value = ''
    return
  }

  if (isTranslateMode.value && (!autoTranslate.value || !translationReady.value)) {
    if (!autoTranslate.value) lrcOutput.value = ''
    return
  }

  abortLrc()
  const delay = isPhoneticMode.value ? 160 : 1100
  lrcDebounce = window.setTimeout(() => {
    void generateLrc(false)
  }, delay)
}

watch(lrcInput, () => {
  if (preserveLrcOutputOnce) {
    preserveLrcOutputOnce = false
    lrcError.value = ''
    return
  }
  lrcError.value = ''
  scheduleLrcGeneration()
})

watch(
  [
    workMode,
    separatorMode,
    toneStyle,
    sourceLang,
    targetLang,
    dictionary,
    autoTranslate,
    translationProvider,
    translationReady,
  ],
  () => {
    abortLrc()
    lrcOutput.value = ''
    lrcError.value = ''
    scheduleLrcGeneration()
  },
)

function setLrcSource(name: string, content: string, keepOutput = false): void {
  currentLrcName.value = name || '歌词.lrc'
  const changed = lrcInput.value !== content
  preserveLrcOutputOnce = keepOutput && changed
  lrcInput.value = content
  if (!keepOutput) lrcOutput.value = ''
  lrcError.value = ''
}

function clearLrcWorkspace(): void {
  abortLrc()
  lrcCopied.value = false
  setLrcSource('歌词.lrc', '')
  lrcOutput.value = ''
  lrcError.value = ''
}

async function copyLrcResult(): Promise<void> {
  if (!lrcOutput.value) return
  try {
    await copyText(lrcOutput.value)
    lrcCopied.value = true
    if (lrcCopyTimer !== undefined) window.clearTimeout(lrcCopyTimer)
    lrcCopyTimer = window.setTimeout(() => {
      lrcCopied.value = false
    }, 1800)
    toast.push('LRC 已复制到剪贴板。', 'success')
  } catch (error) {
    toast.push(formatError(error), 'error')
  }
}

function defaultLrcFileName(): string {
  const base = stripLrcExtension(currentLrcName.value).trim() || '歌词'
  const suffix = LRC_EXPORT_SUFFIX[workMode.value]
  return `${base}_${suffix}.lrc`
}

async function exportCurrentLrc(): Promise<void> {
  if (!lrcOutput.value) return
  try {
    const path = await saveLrcFile(lrcOutput.value, defaultLrcFileName())
    if (path) toast.push(`已导出 LRC：${path}`, 'success')
  } catch (error) {
    toast.push(formatError(error), 'error')
  }
}

function loadSample(): void {
  setLrcSource('示例歌词.lrc', SAMPLE_LRC)
  toast.push('已载入示例歌词。', 'info')
}

async function acceptSourceFiles(files: SourceFile[]): Promise<void> {
  if (files.length === 0) return
  if (batchBusy.value) {
    toast.push('批量导出进行中，请稍候再导入文件。', 'info')
    return
  }

  if (files.length > 1) {
    batchItems.value = files.map((file) => ({
      id: makeId(),
      name: file.name,
      path: file.path,
      content: file.content,
      status: 'ready',
    }))
    setLrcSource(files[0].name, files[0].content)
    appTab.value = 'lrc'
    toast.push(`已加入 ${files.length} 个 LRC 文件，可批量转换并导出。`, 'success')
    return
  }

  const file = files[0]
  batchItems.value = []
  setLrcSource(file.name, file.content)
  appTab.value = 'lrc'
  toast.push(`已导入 ${file.name}。`, 'success')
}

async function importLrcFiles(): Promise<void> {
  if (batchBusy.value) return
  try {
    const files = await pickLrcFiles()
    await acceptSourceFiles(files)
  } catch (error) {
    toast.push(`导入 LRC 失败：${formatError(error)}`, 'error')
  }
}

async function handleNativeDrop(paths: string[]): Promise<void> {
  const lrcPaths = paths.filter((path) => /\.lrc$/i.test(path))
  if (lrcPaths.length === 0) {
    toast.push('没有找到 .lrc 文件。', 'error')
    return
  }
  try {
    const files = await readDroppedLrcPaths(lrcPaths)
    await acceptSourceFiles(files)
  } catch (error) {
    toast.push(`读取拖入文件失败：${formatError(error)}`, 'error')
  }
}

function onBrowserDragEnter(event: DragEvent): void {
  if (isTauri()) return
  event.preventDefault()
  dragActive.value = true
}

function onBrowserDragOver(event: DragEvent): void {
  if (isTauri()) return
  event.preventDefault()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
  dragActive.value = true
}

function onBrowserDragLeave(event: DragEvent): void {
  if (isTauri()) return
  if (event.currentTarget === event.target) dragActive.value = false
}

async function onBrowserDrop(event: DragEvent): Promise<void> {
  if (isTauri()) return
  event.preventDefault()
  dragActive.value = false
  const files = Array.from(event.dataTransfer?.files ?? [])
  if (files.length === 0) return
  try {
    const lrcFiles = await readDroppedBrowserFiles(files)
    if (lrcFiles.length === 0) {
      toast.push('没有找到 .lrc 文件。', 'error')
      return
    }
    await acceptSourceFiles(lrcFiles)
  } catch (error) {
    toast.push(`读取拖入文件失败：${formatError(error)}`, 'error')
  }
}

function previewBatchItem(id: string): void {
  const item = batchItems.value.find((entry) => entry.id === id)
  if (!item?.content) return
  setLrcSource(item.name, item.content, Boolean(item.output))
  if (item.output) lrcOutput.value = item.output
  appTab.value = 'lrc'
}

function removeBatchItem(id: string): void {
  batchItems.value = batchItems.value.filter((item) => item.id !== id)
}

function clearBatchQueue(): void {
  if (batchBusy.value) return
  batchItems.value = []
}

function cancelBatchExport(): void {
  if (!batchController) return
  batchController.abort()
  toast.push('正在取消批量导出…', 'info')
}

async function exportBatch(): Promise<void> {
  if (batchBusy.value || batchItems.value.length === 0) return

  if (isTranslateMode.value && !translationReady.value) {
    openSettings()
    toast.push(
      isMicrosoftTranslation.value
        ? '批量翻译需要先配置微软翻译 Key。'
        : '批量翻译需要先配置 API。',
      'info',
    )
    return
  }

  let directory: string | null = null
  const nativeExport = isTauri()
  if (nativeExport) {
    try {
      directory = await pickExportDirectory()
    } catch (error) {
      toast.push(formatError(error), 'error')
      return
    }
    if (!directory) return
  }

  abortLrc()
  batchBusy.value = true
  const controller = new AbortController()
  batchController = controller

  const mode = workMode.value
  const suffix = LRC_EXPORT_SUFFIX[mode]
  const transform = createLineTransformer(mode, controller.signal)
  const browserFiles: Array<{ name: string; content: string }> = []
  let success = 0
  let failed = 0
  let cancelled = false

  for (const item of batchItems.value) {
    if (controller.signal.aborted) {
      cancelled = true
      break
    }

    item.status = 'processing'
    item.error = undefined
    item.outputPath = undefined

    try {
      if (!item.content) throw new Error('文件内容为空。')
      const output = await processLrc(item.content, transform)
      const fileName = `${stripLrcExtension(item.name) || '歌词'}_${suffix}.lrc`
      if (nativeExport && directory) {
        item.outputPath = await writeLrcToDirectory(directory, fileName, output)
      } else {
        browserFiles.push({ name: fileName, content: output })
        item.outputPath = `浏览器打包：${fileName}`
      }
      item.output = output
      item.status = 'done'
      success += 1
    } catch (error) {
      if (controller.signal.aborted) {
        item.status = 'ready'
        cancelled = true
        break
      }
      item.status = 'error'
      item.error = formatError(error)
      failed += 1
    }
  }

  if (!nativeExport && browserFiles.length > 0) {
    try {
      await downloadZip(browserFiles, `lrcruby_${suffix}.zip`)
    } catch (error) {
      toast.push(`打包下载失败：${formatError(error)}`, 'error')
    }
  }

  batchBusy.value = false
  batchController = null

  if (cancelled) {
    toast.push(`批量导出已取消，已完成 ${success} 个文件。`, 'info')
  } else if (failed > 0) {
    toast.push(`批量导出完成：${success} 成功，${failed} 失败。`, 'error')
  } else {
    toast.push(
      nativeExport
        ? `批量导出完成，共 ${success} 个文件。`
        : `已打包下载 ${success} 个 LRC 文件。`,
      'success',
    )
  }
}

/* ---------------- 设置与交互 ---------------- */

function handleSaveTranslationSettings(next: TranslationSettings): void {
  saveSettings(next)
  toast.push('翻译 API 设置已保存。', 'success')
}

function handleSaveDictionary(next: Record<string, string>): void {
  saveDictionary(next)
  toast.push(`粤拼词典已保存，共 ${Object.keys(next).length} 条词条。`, 'success')
}

function swapLanguages(): void {
  if (translationSource.value === 'auto') {
    toast.push('自动检测模式无法交换源语言。', 'info')
    return
  }
  const source = sourceLang.value
  sourceLang.value = targetLang.value
  targetLang.value = source
}

function onGlobalKeydown(event: KeyboardEvent): void {
  if (!(event.ctrlKey || event.metaKey) || event.key !== 'Enter') return
  if (settingsModalOpen.value || dictionaryModalOpen.value || sponsorModalOpen.value) return

  event.preventDefault()
  if (appTab.value === 'text') {
    if (isTranslateMode.value) void runTextTranslation()
  } else {
    void generateLrc(true)
  }
}

onMounted(async () => {
  window.addEventListener('keydown', onGlobalKeydown)

  if (isTauri()) {
    try {
      unlistenDrop = await listenNativeFileDrop((info) => {
        if (info.phase === 'enter' || info.phase === 'over') {
          dragActive.value = true
          return
        }
        if (info.phase === 'leave') {
          dragActive.value = false
          return
        }
        dragActive.value = false
        void handleNativeDrop(info.paths)
      })
    } catch (error) {
      console.warn('拖拽监听初始化失败', error)
    }
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onGlobalKeydown)
  unlistenDrop?.()
  unlistenDrop = null

  clearTextDebounce()
  textController?.abort()
  if (textCopyTimer !== undefined) window.clearTimeout(textCopyTimer)

  abortLrc()
  if (lrcCopyTimer !== undefined) window.clearTimeout(lrcCopyTimer)
  batchController?.abort()
})
</script>

<template>
  <div
    class="app-shell flex min-h-screen flex-col"
    @dragenter="onBrowserDragEnter"
    @dragover="onBrowserDragOver"
    @dragleave="onBrowserDragLeave"
    @drop="onBrowserDrop"
  >
    <header
      class="sticky top-0 z-40 border-b backdrop-blur-xl"
      style="
        border-color: var(--border);
        background: color-mix(in srgb, var(--bg) 84%, transparent);
      "
    >
      <div class="mx-auto w-full max-w-[1480px] px-3 sm:px-5">
        <div class="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
          <AppLogo />

          <div class="order-3 w-full sm:order-none sm:ml-3 sm:w-auto">
            <div class="segmented w-full justify-center sm:w-auto">
              <button
                type="button"
                class="tab-button flex-1 sm:flex-none"
                :class="{ 'is-active': appTab === 'text' }"
                @click="appTab = 'text'"
              >
                <PenLine :size="13" />
                普通文本模式
              </button>
              <button
                type="button"
                class="tab-button flex-1 sm:flex-none"
                :class="{ 'is-active': appTab === 'lrc' }"
                @click="appTab = 'lrc'"
              >
                <ListMusic :size="13" />
                LRC 歌词模式
              </button>
            </div>
          </div>

          <div class="ml-auto flex items-center gap-0.5 sm:gap-1">
            <IconButton
              :label="isDark ? '切换到亮色模式' : '切换到暗色模式'"
              @click="toggleTheme"
            >
              <Sun v-if="isDark" :size="17" />
              <Moon v-else :size="17" />
            </IconButton>

            <span
              class="mx-1 hidden h-5 w-px sm:block"
              style="background: var(--border)"
              aria-hidden="true"
            />

            <div class="relative">
              <IconButton
                label="自定义粤拼词典"
                :active="dictionaryCount > 0"
                @click="dictionaryModalOpen = true"
              >
                <BookMarked :size="17" />
              </IconButton>
              <span
                v-if="dictionaryCount > 0"
                class="pointer-events-none absolute -right-0.5 -top-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full px-1 text-[8px] font-semibold"
                style="background: var(--accent); color: var(--accent-ink)"
                aria-hidden="true"
              >
                {{ dictionaryCount > 99 ? '99+' : dictionaryCount }}
              </span>
            </div>

            <IconButton
              label="翻译引擎设置"
              :active="isReady || microsoftReady"
              @click="openSettings()"
            >
              <Settings2 :size="17" />
            </IconButton>

            <IconButton
              label="请开发者喝杯咖啡"
              quiet
              @click="sponsorModalOpen = true"
            >
              <Coffee :size="17" />
            </IconButton>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-x-2 gap-y-2 pb-2.5">
          <div class="flex min-w-0 items-center gap-2">
            <span
              class="hidden whitespace-nowrap text-[9px] font-semibold uppercase tracking-[0.18em] sm:inline"
              style="color: var(--text-muted)"
            >
              转换
            </span>
            <select
              v-model="workMode"
              class="field !h-9 !min-h-9 w-[238px] max-w-[calc(100vw-6.5rem)] !py-1.5 !pl-3 !pr-8 text-xs"
              aria-label="选择转换模式"
            >
              <option
                v-for="option in WORK_MODE_OPTIONS"
                :key="option.value"
                :value="option.value"
              >
                {{ option.label }}
              </option>
            </select>
          </div>

          <span
            class="hidden h-5 w-px sm:block"
            style="background: var(--border)"
            aria-hidden="true"
          />

          <template v-if="isPhoneticMode">
            <div class="flex items-center gap-1.5">
              <span class="whitespace-nowrap text-[10px]" style="color: var(--text-muted)">分隔</span>
              <div class="segmented">
                <button
                  type="button"
                  :class="{ 'is-active': separatorMode === 'space' }"
                  @click="separatorMode = 'space'"
                >
                  空格分隔
                </button>
                <button
                  type="button"
                  :class="{ 'is-active': separatorMode === 'none' }"
                  @click="separatorMode = 'none'"
                >
                  无空格连写
                </button>
              </div>
            </div>

            <div v-if="workMode === 'pinyin'" class="flex items-center gap-1.5">
              <span class="whitespace-nowrap text-[10px]" style="color: var(--text-muted)">声调</span>
              <div class="segmented">
                <button
                  type="button"
                  :class="{ 'is-active': toneStyle === 'mark' }"
                  @click="toneStyle = 'mark'"
                >
                  符号 ā
                </button>
                <button
                  type="button"
                  :class="{ 'is-active': toneStyle === 'number' }"
                  @click="toneStyle = 'number'"
                >
                  数字 a1
                </button>
              </div>
            </div>

            <span
              class="inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[10px]"
              style="border-color: var(--border); color: var(--accent); background: var(--accent-faint)"
            >
              <WifiOff :size="11" />
              本地离线
            </span>
          </template>

          <template v-else>
            <div v-if="workMode === 'custom'" class="flex items-center gap-1.5">
              <input
                v-model="sourceLang"
                class="field !h-8 !min-h-8 w-[92px] !py-1 !text-[11px]"
                list="source-language-options"
                aria-label="源语言"
                placeholder="auto"
              />
              <button
                type="button"
                class="icon-button !h-8 !w-8"
                title="交换源语言与目标语言"
                aria-label="交换源语言与目标语言"
                @click="swapLanguages"
              >
                <ArrowRightLeft :size="13" />
              </button>
              <input
                v-model="targetLang"
                class="field !h-8 !min-h-8 w-[92px] !py-1 !text-[11px]"
                list="target-language-options"
                aria-label="目标语言"
                placeholder="en"
              />
            </div>
            <span
              v-else
              class="inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[10px]"
              style="border-color: var(--border); color: var(--text-secondary); background: var(--surface-muted)"
            >
              <Languages :size="11" />
              {{ selectedTranslationLabel }}
            </span>

            <div class="flex items-center gap-1.5">
              <span class="whitespace-nowrap text-[10px]" style="color: var(--text-muted)">
                引擎
              </span>
              <div class="segmented" title="Google / 微软适合快速翻译；AI 模型质量更高但需要自行配置">
                <button
                  type="button"
                  :class="{ 'is-active': isFreeTranslation }"
                  @click="translationProvider = 'google'"
                >
                  Google 免费
                </button>
                <button
                  type="button"
                  :class="{ 'is-active': isMicrosoftTranslation }"
                  @click="translationProvider = 'microsoft'"
                >
                  微软翻译
                </button>
                <button
                  type="button"
                  :class="{ 'is-active': !isFreeTranslation && !isMicrosoftTranslation }"
                  @click="translationProvider = 'ai'"
                >
                  AI 模型
                </button>
              </div>
            </div>

            <span
              v-if="isFreeTranslation"
              class="inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[10px]"
              style="color: var(--accent); background: var(--accent-soft)"
              title="使用 Google 公开免费接口，无需 API Key；公共接口可能限流"
            >
              <Sparkles :size="11" />
              Google · 无需配置
            </span>
            <span
              v-else-if="isMicrosoftTranslation && microsoftReady"
              class="inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[10px]"
              style="color: var(--accent); background: var(--accent-soft)"
              title="使用 Microsoft Azure Translator，已配置订阅 Key"
            >
              <span class="status-dot" />
              微软已就绪
            </span>
            <button
              v-else-if="isMicrosoftTranslation"
              type="button"
              class="btn btn-soft !min-h-8 !py-1 text-[11px]"
              @click="openSettings('microsoft')"
            >
              <KeyRound :size="13" />
              配置微软 Key
            </button>
            <button
              v-else-if="!isReady"
              type="button"
              class="btn btn-soft !min-h-8 !py-1 text-[11px]"
              @click="openSettings('ai')"
            >
              <KeyRound :size="13" />
              配置 AI API
            </button>
            <span
              v-else
              class="inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[10px]"
              style="color: var(--accent); background: var(--accent-soft)"
            >
              <span class="status-dot" />
              AI 已就绪
            </span>

            <button
              type="button"
              class="inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[10px] transition-colors"
              :style="{
                color: autoTranslate ? 'var(--accent)' : 'var(--text-muted)',
                background: autoTranslate ? 'var(--accent-faint)' : 'var(--surface-muted)',
              }"
              role="switch"
              :aria-checked="autoTranslate"
              @click="autoTranslate = !autoTranslate"
            >
              <span
                class="relative inline-flex h-3.5 w-6 items-center rounded-full transition-colors"
                :style="{
                  background: autoTranslate ? 'var(--accent)' : 'var(--border-strong)',
                }"
              >
                <span
                  class="absolute h-2.5 w-2.5 rounded-full bg-white transition-transform"
                  :style="{
                    transform: autoTranslate ? 'translateX(12px)' : 'translateX(2px)',
                  }"
                />
              </span>
              自动翻译
            </button>
          </template>

          <span
            class="ml-auto hidden items-center gap-1.5 text-[10px] lg:inline-flex"
            style="color: var(--text-muted)"
          >
            <span class="status-dot" :style="{ color: 'var(--accent)' }" />
            {{ isPhoneticMode ? '所有注音均在本机完成' : isFreeTranslation ? '文本会发送至 Google 免费翻译接口' : isMicrosoftTranslation ? '文本会发送至 Microsoft 翻译接口' : '译文只发送到你配置的 API' }}
          </span>
        </div>
      </div>
    </header>

    <main class="mx-auto w-full max-w-[1480px] flex-1 px-3 pb-5 pt-4 sm:px-5 sm:pt-5">
      <div class="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <div class="mb-1 flex flex-wrap items-center gap-2">
            <span
              class="text-[9px] font-semibold uppercase tracking-[0.2em]"
              style="color: var(--text-muted)"
            >
              {{ appTab === 'text' ? 'TEXT WORKBENCH' : 'LRC WORKBENCH' }}
            </span>
            <span
              class="rounded-full px-2 py-0.5 text-[9px] font-medium"
              :style="{
                color: isPhoneticMode ? 'var(--accent)' : 'var(--warning)',
                background: isPhoneticMode ? 'var(--accent-soft)' : 'var(--warning-soft)',
              }"
            >
              {{ isPhoneticMode ? '离线注音' : '翻译模式' }}
            </span>
          </div>
          <h1 class="text-[21px] font-semibold tracking-tight sm:text-[24px]">
            {{
              appTab === 'text'
                ? isPhoneticMode
                  ? '让每个汉字都有准确的读音'
                  : '把歌词带到另一种语言'
                : '双行歌词，一次生成'
            }}
          </h1>
          <p class="mt-1 max-w-2xl text-xs leading-relaxed" style="color: var(--text-muted)">
            {{
              appTab === 'text'
                ? isPhoneticMode
                  ? '粤拼使用词组级上下文消歧；标点、英文和数字保持原样。'
                  : isFreeTranslation
                    ? '默认使用 Google 免费公共接口，无需 API Key；也可切换到微软翻译或自定义 AI 模型。'
                    : isMicrosoftTranslation
                      ? '使用 Microsoft Azure Translator 免费 F0 Key，大陆网络通常可直接访问。'
                      : '基于 OpenAI Chat Completions 兼容协议，直连你自己的模型服务。'
                : '支持时间标签、多时间标签、元信息与制作人员行识别，原文与注音 / 译文严格成对。'
            }}
          </p>
        </div>

        <div
          class="hidden items-center gap-2 text-[10px] sm:flex"
          style="color: var(--text-muted)"
        >
          <span class="kbd">Ctrl</span>
          <span>+</span>
          <span class="kbd">Enter</span>
          <span>{{ appTab === 'text' && isTranslateMode ? '立即翻译' : appTab === 'lrc' ? '生成预览' : '快捷操作' }}</span>
        </div>
      </div>

      <Transition name="fade">
        <div
          v-if="isTranslateMode && !translationReady"
          class="mb-4 flex flex-wrap items-center gap-3 rounded-xl border px-3.5 py-2.5"
          style="border-color: var(--border); background: var(--warning-soft)"
        >
          <Info :size="16" class="shrink-0" style="color: var(--warning)" />
          <div class="min-w-0 flex-1 text-xs leading-relaxed" style="color: var(--text-secondary)">
            {{ isMicrosoftTranslation
              ? '微软翻译需要 Azure Translator 的免费 F0 订阅 Key。填写 Key 与区域后即可使用，大陆网络通常可直接访问。'
              : '已选择 AI 模型模式。填写 Base URL、API Key 与模型后即可使用；本地 Ollama 可以留空 Key。' }}
          </div>
          <button
            v-if="isMicrosoftTranslation"
            type="button"
            class="btn btn-ghost !min-h-8 !py-1 text-xs"
            @click="translationProvider = 'google'"
          >
            先用 Google 免费
          </button>
          <button
            type="button"
            class="btn btn-secondary !min-h-8 !py-1 text-xs"
            @click="openSettings()"
          >
            <KeyRound :size="13" />
            打开设置
          </button>
        </div>
      </Transition>

      <template v-if="appTab === 'text'">
        <div class="grid gap-4 lg:grid-cols-2">
          <section
            class="surface-card flex min-h-[430px] flex-col overflow-hidden lg:h-[calc(100vh-258px)] lg:min-h-[470px]"
          >
            <header
              class="flex flex-wrap items-center gap-2 border-b px-4 py-3"
              style="border-color: var(--border); background: var(--bg-elevated)"
            >
              <div
                class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                style="background: var(--surface-muted); color: var(--text-secondary)"
              >
                <PenLine :size="15" />
              </div>
              <div class="min-w-0">
                <h2 class="text-xs font-semibold">原文</h2>
                <p class="text-[10px]" style="color: var(--text-muted)">
                  输入、粘贴任意文本
                </p>
              </div>
              <span
                class="ml-auto rounded-full px-2 py-0.5 text-[9px]"
                style="background: var(--surface-muted); color: var(--text-muted)"
              >
                {{ isPhoneticMode ? '实时 · 本地' : isFreeTranslation ? '免费 · 防抖' : isMicrosoftTranslation ? '微软 · 防抖' : 'AI · 防抖' }}
              </span>
            </header>

            <textarea
              v-model="textInput"
              class="editor-area scrollbar-slim min-h-[300px] flex-1 px-4 py-3.5 text-[14px] sm:px-5"
              :placeholder="textPlaceholder"
              spellcheck="false"
              aria-label="原文输入"
            />

            <footer
              class="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2.5"
              style="border-color: var(--border); background: var(--bg-elevated)"
            >
              <div class="flex items-center gap-2 text-[10px]" style="color: var(--text-muted)">
                <span>{{ textCharCount }} 字符</span>
                <span>·</span>
                <span>{{ textLineCount }} 行</span>
              </div>
              <div class="flex items-center gap-1.5">
                <button
                  v-if="textInput"
                  type="button"
                  class="btn btn-ghost !min-h-8 !py-1 text-[11px]"
                  @click="clearTextWorkspace"
                >
                  <Trash2 :size="12" />
                  清空
                </button>
                <template v-if="isTranslateMode">
                  <button
                    v-if="textTranslating"
                    type="button"
                    class="btn btn-secondary !min-h-8 !py-1 text-xs"
                    @click="cancelTextTranslation(true)"
                  >
                    <X :size="13" />
                    取消
                  </button>
                  <button
                    v-else
                    type="button"
                    class="btn btn-primary !min-h-8 !py-1 text-xs"
                    :disabled="!textInput.trim()"
                    @click="runTextTranslation()"
                  >
                    <Sparkles :size="13" />
                    立即翻译
                  </button>
                </template>
              </div>
            </footer>
          </section>

          <section
            class="surface-card flex min-h-[430px] flex-col overflow-hidden lg:h-[calc(100vh-258px)] lg:min-h-[470px]"
          >
            <header
              class="flex flex-wrap items-center gap-2 border-b px-4 py-3"
              style="border-color: var(--border); background: var(--bg-elevated)"
            >
              <div
                class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                style="background: var(--accent-soft); color: var(--accent)"
              >
                <Languages :size="15" />
              </div>
              <div class="min-w-0">
                <h2 class="text-xs font-semibold">结果</h2>
                <p class="text-[10px]" style="color: var(--text-muted)">
                  {{ isPhoneticMode ? '注音结果' : '译文结果' }}
                </p>
              </div>

              <div class="ml-auto flex items-center gap-1.5">
                <button
                  type="button"
                  class="btn btn-secondary !min-h-8 !py-1 text-[11px]"
                  :disabled="!plainOutput"
                  @click="copyPlainResult"
                >
                  <Check v-if="textCopied" :size="13" style="color: var(--accent)" />
                  <Copy v-else :size="13" />
                  {{ textCopied ? '已复制' : '一键复制结果' }}
                </button>
                <button
                  type="button"
                  class="icon-button !h-8 !w-8"
                  title="清空输入与结果"
                  aria-label="清空输入与结果"
                  :disabled="!textInput"
                  @click="clearTextWorkspace"
                >
                  <Trash2 :size="14" />
                </button>
              </div>
            </header>

            <div class="scrollbar-slim min-h-0 flex-1 overflow-auto">
              <div
                v-if="textTranslating"
                class="flex h-full min-h-[260px] flex-col items-center justify-center gap-3 px-5 text-center"
                style="color: var(--text-muted)"
              >
                <div
                  class="flex h-10 w-10 items-center justify-center rounded-full"
                  style="background: var(--accent-soft); color: var(--accent)"
                >
                  <Loader2 :size="20" class="animate-spin" />
                </div>
                <div>
                  <p class="text-xs font-medium" style="color: var(--text-secondary)">
                    正在翻译…
                  </p>
                  <p class="mt-1 text-[10px]">
                    {{ isFreeTranslation ? '文本会发送到 Google 免费翻译接口' : '译文只发送给你配置的 API 服务' }}
                  </p>
                </div>
                <button
                  type="button"
                  class="btn btn-ghost !min-h-8 !py-1 text-[11px]"
                  @click="cancelTextTranslation(true)"
                >
                  取消本次请求
                </button>
              </div>

              <div
                v-else-if="textError"
                class="m-4 rounded-xl border px-4 py-4 sm:m-5"
                style="border-color: var(--danger); background: var(--danger-soft)"
              >
                <div class="flex items-start gap-2.5">
                  <AlertCircle :size="17" class="mt-0.5 shrink-0" style="color: var(--danger)" />
                  <div class="min-w-0 flex-1">
                    <p class="text-xs font-medium" style="color: var(--danger)">翻译失败</p>
                    <p class="mt-1 break-words text-[11px] leading-relaxed" style="color: var(--text-secondary)">
                      {{ textError }}
                    </p>
                    <button
                      type="button"
                      class="btn btn-secondary mt-3 !min-h-8 !py-1 text-[11px]"
                      @click="runTextTranslation()"
                    >
                      <RefreshCw :size="12" />
                      重试
                    </button>
                  </div>
                </div>
              </div>

              <div
                v-else-if="!plainOutput"
                class="flex h-full min-h-[260px] flex-col items-center justify-center gap-3 px-6 text-center"
                style="color: var(--text-muted)"
              >
                <div
                  class="flex h-11 w-11 items-center justify-center rounded-2xl"
                  :style="{
                    background: isPhoneticMode ? 'var(--surface-muted)' : 'var(--accent-soft)',
                    color: isPhoneticMode ? 'var(--text-muted)' : 'var(--accent)',
                  }"
                >
                  <WandSparkles v-if="!isPhoneticMode" :size="21" />
                  <Languages v-else :size="21" />
                </div>
                <p class="max-w-xs text-xs leading-relaxed">{{ outputPlaceholder }}</p>
                <button
                  v-if="isTranslateMode && !translationReady"
                  type="button"
                  class="btn btn-soft !min-h-8 !py-1 text-[11px]"
                  @click="openSettings()"
                >
                  <KeyRound :size="13" />
                  {{ isMicrosoftTranslation ? '配置微软 Key' : '配置 AI API' }}
                </button>
              </div>

              <pre
                v-else
                class="whitespace-pre-wrap break-words px-4 py-3.5 sm:px-5"
                :class="
                  isPhoneticMode
                    ? 'mono-area text-[13px]'
                    : 'text-[14px] leading-7'
                "
              >{{ plainOutput }}</pre>
            </div>

            <footer
              class="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2.5 text-[10px]"
              style="border-color: var(--border); background: var(--bg-elevated); color: var(--text-muted)"
            >
              <span>
                {{ isPhoneticMode ? 'to-jyutping · pinyin-pro' : `${isFreeTranslation ? 'Google 免费翻译' : isMicrosoftTranslation ? '微软翻译' : settings.model || 'AI 模型'} · ${translationRoute}` }}
              </span>
              <span>{{ isPhoneticMode ? '零网络请求' : isFreeTranslation ? 'Google 公共接口 · 可能限流' : isMicrosoftTranslation ? 'Azure F0 · Key 仅在本机' : '密钥仅存储在本机' }}</span>
            </footer>
          </section>
        </div>
      </template>

      <template v-else>
        <div class="grid gap-4 lg:grid-cols-2">
          <section
            class="surface-card flex min-h-[430px] flex-col overflow-hidden transition-[outline,background-color] lg:h-[calc(100vh-258px)] lg:min-h-[470px]"
            :class="{ 'drop-active': dragActive }"
          >
            <header
              class="flex flex-wrap items-center gap-2 border-b px-4 py-3"
              style="border-color: var(--border); background: var(--bg-elevated)"
            >
              <div
                class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                style="background: var(--surface-muted); color: var(--text-secondary)"
              >
                <ListMusic :size="15" />
              </div>
              <div class="min-w-0 flex-1">
                <h2 class="text-xs font-semibold">LRC 原文</h2>
                <p class="max-w-[210px] truncate text-[10px]" style="color: var(--text-muted)">
                  {{ currentLrcName }} · 可拖入单个或多个文件
                </p>
              </div>

              <div class="ml-auto flex items-center gap-1.5">
                <button
                  type="button"
                  class="btn btn-ghost !min-h-8 !py-1 text-[11px]"
                  @click="loadSample"
                >
                  示例
                </button>
                <button
                  type="button"
                  class="btn btn-secondary !min-h-8 !py-1 text-[11px]"
                  :disabled="batchBusy"
                  @click="importLrcFiles"
                >
                  <Upload :size="13" />
                  导入 .lrc
                </button>
              </div>
            </header>

            <textarea
              v-model="lrcInput"
              class="editor-area mono-area scrollbar-slim min-h-[300px] flex-1 px-4 py-3.5 text-[12px] sm:px-5"
              :placeholder="lrcPlaceholderText"
              spellcheck="false"
              aria-label="LRC 原文输入"
            />

            <footer
              class="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2.5"
              style="border-color: var(--border); background: var(--bg-elevated)"
            >
              <div class="flex items-center gap-2 text-[10px]" style="color: var(--text-muted)">
                <span>{{ lrcLineCount }} 行</span>
                <span>·</span>
                <span>{{ isPhoneticMode ? '注音模式' : selectedTranslationLabel }}</span>
              </div>
              <div class="flex items-center gap-1.5">
                <button
                  v-if="lrcInput || lrcOutput"
                  type="button"
                  class="btn btn-ghost !min-h-8 !py-1 text-[11px]"
                  @click="clearLrcWorkspace"
                >
                  <Trash2 :size="12" />
                  清空
                </button>
                <button
                  v-if="lrcBusy"
                  type="button"
                  class="btn btn-secondary !min-h-8 !py-1 text-[11px]"
                  @click="abortLrc(true)"
                >
                  <X :size="12" />
                  取消
                </button>
                <button
                  type="button"
                  class="btn btn-primary !min-h-8 !py-1 text-[11px]"
                  :disabled="!lrcInput.trim() || lrcBusy"
                  @click="generateLrc(true)"
                >
                  <Loader2 v-if="lrcBusy" :size="13" class="animate-spin" />
                  <RefreshCw v-else :size="13" />
                  {{ lrcBusy ? '生成中…' : lrcActionLabel }}
                </button>
              </div>
            </footer>
          </section>

          <section
            class="surface-card flex min-h-[430px] flex-col overflow-hidden lg:h-[calc(100vh-258px)] lg:min-h-[470px]"
          >
            <header
              class="flex flex-wrap items-center gap-2 border-b px-4 py-3"
              style="border-color: var(--border); background: var(--bg-elevated)"
            >
              <div
                class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                style="background: var(--accent-soft); color: var(--accent)"
              >
                <ListMusic :size="15" />
              </div>
              <div class="min-w-0">
                <h2 class="text-xs font-semibold">双行预览</h2>
                <p class="flex items-center gap-1 text-[10px]" style="color: var(--text-muted)">
                  <span
                    class="status-dot"
                    :style="{
                      color: lrcBusy
                        ? 'var(--warning)'
                        : lrcOutput
                          ? 'var(--accent)'
                          : 'var(--text-muted)',
                    }"
                  />
                  {{ lrcBusy ? lrcProgress || '生成中…' : lrcPreviewLabel }}
                </p>
              </div>

              <div class="ml-auto flex items-center gap-1.5">
                <button
                  type="button"
                  class="btn btn-secondary !min-h-8 !py-1 text-[11px]"
                  :disabled="!lrcOutput"
                  @click="copyLrcResult"
                >
                  <Check v-if="lrcCopied" :size="13" style="color: var(--accent)" />
                  <Copy v-else :size="13" />
                  {{ lrcCopied ? '已复制' : '一键复制 LRC' }}
                </button>
                <button
                  type="button"
                  class="btn btn-primary !min-h-8 !py-1 text-[11px]"
                  :disabled="!lrcOutput"
                  @click="exportCurrentLrc"
                >
                  <Download :size="13" />
                  导出 .lrc
                </button>
              </div>
            </header>

            <div
              v-if="lrcError"
              class="m-3 flex items-start gap-2 rounded-xl px-3 py-2.5 text-[11px] leading-relaxed"
              style="background: var(--danger-soft); color: var(--danger)"
            >
              <AlertCircle :size="15" class="mt-0.5 shrink-0" />
              <div class="min-w-0 flex-1 break-words">{{ lrcError }}</div>
              <button
                type="button"
                class="text-[10px] underline underline-offset-2"
                @click="generateLrc(true)"
              >
                重试
              </button>
            </div>

            <div class="min-h-0 flex-1">
              <LrcPreview
                :content="lrcOutput"
                :placeholder="lrcPlaceholderText"
              />
            </div>

            <footer
              class="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2.5 text-[10px]"
              style="border-color: var(--border); background: var(--bg-elevated); color: var(--text-muted)"
            >
              <span>{{ lrcOutputLineCount }} 行输出 · 时间戳与注音 / 译文分色显示</span>
              <span>{{ LRC_EXPORT_SUFFIX[workMode] }}.lrc</span>
            </footer>
          </section>
        </div>

        <div v-if="batchItems.length > 0" class="mt-4">
          <LrcBatchQueue
            :items="batchItems"
            :busy="batchBusy"
            :mode-label="selectedWorkMode.shortLabel"
            @preview="previewBatchItem"
            @remove="removeBatchItem"
            @clear="clearBatchQueue"
            @export="exportBatch"
            @cancel="cancelBatchExport"
          />
        </div>
      </template>

      <footer
        class="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-t pt-3 text-[10px]"
        style="border-color: var(--border); color: var(--text-muted)"
      >
        <span>注律 LrcRuby · 离线注音，双语歌词</span>
        <span>核心引擎不依赖 Tauri / DOM，可直接复用于微信小程序</span>
      </footer>
    </main>

    <Transition name="fade">
      <div
        v-if="dragActive"
        class="pointer-events-none fixed inset-0 z-[60] flex items-center justify-center p-6"
        style="background: color-mix(in srgb, var(--bg) 62%, transparent); backdrop-filter: blur(5px)"
      >
        <div
          class="flex max-w-sm flex-col items-center rounded-3xl border-2 border-dashed px-10 py-9 text-center shadow-2xl"
          style="border-color: var(--accent); background: var(--surface); box-shadow: var(--shadow-float)"
        >
          <div
            class="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl"
            style="background: var(--accent-soft); color: var(--accent)"
          >
            <FileUp :size="26" />
          </div>
          <h3 class="text-sm font-semibold">释放以导入 LRC</h3>
          <p class="mt-1.5 text-xs leading-relaxed" style="color: var(--text-muted)">
            支持单个或多个 .lrc 文件。
            <br />
            多个文件会自动加入批量队列。
          </p>
        </div>
      </div>
    </Transition>

    <DictionaryModal
      :open="dictionaryModalOpen"
      :dictionary="dictionary"
      @close="dictionaryModalOpen = false"
      @save="handleSaveDictionary"
    />
    <SettingsModal
      :open="settingsModalOpen"
      :settings="settings"
      :section="settingsSection"
      @close="settingsModalOpen = false"
      @save="handleSaveTranslationSettings"
    />
    <SponsorModal
      :open="sponsorModalOpen"
      @close="sponsorModalOpen = false"
    />

    <ToastStack />

    <datalist id="source-language-options">
      <option
        v-for="language in LANGUAGE_OPTIONS"
        :key="language.value"
        :value="language.value"
      >
        {{ language.label }}
      </option>
    </datalist>
    <datalist id="target-language-options">
      <option
        v-for="language in LANGUAGE_OPTIONS.filter((item) => item.value !== 'auto')"
        :key="language.value"
        :value="language.value"
      >
        {{ language.label }}
      </option>
    </datalist>

    <div class="sr-only" aria-live="polite">
      {{ lrcBusy ? lrcProgress : textTranslating ? '正在翻译' : '' }}
    </div>
  </div>
</template>

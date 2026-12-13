<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  AlertCircle,
  Braces,
  CheckCircle2,
  FileJson2,
  Save,
  Trash2,
  Upload,
} from 'lucide-vue-next'
import ModalShell from './ModalShell.vue'
import { pickJsonFile } from '@/services/files'

const props = defineProps<{
  open: boolean
  dictionary: Record<string, string>
}>()

const emit = defineEmits<{
  close: []
  save: [dictionary: Record<string, string>]
}>()

const jsonText = ref('{}')
const error = ref('')
const notice = ref('')
const importing = ref(false)

watch(
  () => props.open,
  (open) => {
    if (!open) return
    jsonText.value = JSON.stringify(props.dictionary, null, 2)
    error.value = ''
    notice.value = ''
  },
)

const entryCount = computed(() => {
  try {
    const parsed: unknown = JSON.parse(jsonText.value)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? Object.keys(parsed).length
      : 0
  } catch {
    return 0
  }
})

function parseDictionary(): Record<string, string> | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(jsonText.value)
  } catch (parseError) {
    error.value = `JSON 解析失败：${parseError instanceof Error ? parseError.message : String(parseError)}`
    return null
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    error.value = '词典必须是一个 JSON 对象，例如 { "香江": "hoeng1 gong1" }。'
    return null
  }

  const result: Record<string, string> = {}
  for (const [rawKey, rawValue] of Object.entries(parsed)) {
    const key = rawKey.trim()
    if (!key) {
      error.value = '词典的键不能为空。'
      return null
    }
    if (typeof rawValue !== 'string' || !rawValue.trim()) {
      error.value = `词条「${key}」的值必须是非空字符串。`
      return null
    }
    result[key] = rawValue.trim()
  }

  error.value = ''
  return result
}

function formatJson(): void {
  const parsed = parseDictionary()
  if (!parsed) return
  jsonText.value = JSON.stringify(parsed, null, 2)
  notice.value = `已整理 ${Object.keys(parsed).length} 条词条。`
}

function clearDictionary(): void {
  jsonText.value = '{}'
  error.value = ''
  notice.value = '已清空，点击保存后生效。'
}

async function importJson(): Promise<void> {
  importing.value = true
  error.value = ''
  notice.value = ''
  try {
    const file = await pickJsonFile()
    if (!file) return
    const parsed = JSON.parse(file.content) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('文件内容不是 JSON 对象。')
    }
    jsonText.value = JSON.stringify(parsed, null, 2)
    const checked = parseDictionary()
    if (checked) notice.value = `已导入 ${file.name}，共 ${Object.keys(checked).length} 条词条。`
  } catch (importError) {
    error.value = importError instanceof Error ? importError.message : String(importError)
  } finally {
    importing.value = false
  }
}

function save(): void {
  const parsed = parseDictionary()
  if (!parsed) return
  emit('save', parsed)
  emit('close')
}
</script>

<template>
  <ModalShell
    :open="open"
    title="自定义粤拼词典"
    subtitle="优先级高于内置词库。键可以是单字或词组，值使用空格分隔的粤拼音节。"
    size="lg"
    @close="emit('close')"
  >
    <div class="space-y-3">
      <div
        class="flex items-start gap-2 rounded-xl border px-3 py-2.5 text-[11px] leading-relaxed"
        style="border-color: var(--border); background: var(--bg-elevated); color: var(--text-muted)"
      >
        <Braces :size="15" class="mt-0.5 shrink-0" style="color: var(--accent)" />
        <div>
          示例：<code class="font-mono">{ "香江": "hoeng1 gong1", "的士": "dik1 si2" }</code>。
          词典只作用于粤拼模式，并保存在本机；自定义词条会优先于内置词库匹配。
        </div>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-1.5 text-xs" style="color: var(--text-muted)">
          <FileJson2 :size="14" />
          <span>{{ entryCount }} 条词条</span>
        </div>
        <div class="flex flex-wrap gap-1.5">
          <button
            type="button"
            class="btn btn-secondary !min-h-8 !py-1 text-xs"
            :disabled="importing"
            @click="importJson"
          >
            <Upload :size="13" />
            {{ importing ? '导入中…' : '导入 JSON' }}
          </button>
          <button
            type="button"
            class="btn btn-secondary !min-h-8 !py-1 text-xs"
            @click="formatJson"
          >
            <Braces :size="13" />
            格式化
          </button>
          <button
            type="button"
            class="btn btn-ghost !min-h-8 !py-1 text-xs"
            @click="clearDictionary"
          >
            <Trash2 :size="13" />
            清空
          </button>
        </div>
      </div>

      <textarea
        v-model="jsonText"
        class="field mono-area scrollbar-slim min-h-[280px] resize-y !p-3 !text-[12px]"
        spellcheck="false"
        aria-label="粤拼词典 JSON"
        placeholder='{
  "香江": "hoeng1 gong1"
}'
        @input="error = ''; notice = ''"
      />

      <div
        v-if="error"
        class="flex items-start gap-2 rounded-xl px-3 py-2.5 text-xs leading-relaxed"
        style="background: var(--danger-soft); color: var(--danger)"
      >
        <AlertCircle :size="15" class="mt-0.5 shrink-0" />
        <span class="break-words">{{ error }}</span>
      </div>
      <div
        v-else-if="notice"
        class="flex items-start gap-2 rounded-xl px-3 py-2.5 text-xs leading-relaxed"
        style="background: var(--accent-soft); color: var(--accent)"
      >
        <CheckCircle2 :size="15" class="mt-0.5 shrink-0" />
        <span>{{ notice }}</span>
      </div>
    </div>

    <template #footer>
      <button type="button" class="btn btn-ghost" @click="emit('close')">取消</button>
      <button type="button" class="btn btn-primary" @click="save">
        <Save :size="15" />
        保存词典
      </button>
    </template>
  </ModalShell>
</template>

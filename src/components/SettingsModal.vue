<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  Loader2,
  PlugZap,
  ShieldCheck,
} from 'lucide-vue-next'
import ModalShell from './ModalShell.vue'
import { translateLines } from '@/core'
import type { TranslationSettings } from '@/types'

const props = defineProps<{
  open: boolean
  settings: TranslationSettings
}>()

const emit = defineEmits<{
  close: []
  save: [settings: TranslationSettings]
}>()

const form = reactive<TranslationSettings>({ ...props.settings })
const showKey = ref(false)
const testing = ref(false)
const testResult = ref<{ tone: 'success' | 'error'; message: string } | null>(null)
let testController: AbortController | null = null

watch(
  () => props.open,
  (open) => {
    if (open) {
      Object.assign(form, props.settings)
      testResult.value = null
      showKey.value = false
    } else {
      testController?.abort()
      testing.value = false
    }
  },
)

const presets = [
  {
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com',
    model: 'deepseek-chat',
  },
  {
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
  },
  {
    label: 'Ollama',
    baseUrl: 'http://localhost:11434/v1',
    model: 'qwen2.5:7b',
  },
]

const canTest = computed(
  () => Boolean(form.baseUrl.trim() && form.model.trim()) && !testing.value,
)

function usePreset(preset: (typeof presets)[number]): void {
  form.baseUrl = preset.baseUrl
  form.model = preset.model
  testResult.value = null
}

function validate(): string | null {
  if (!/^https?:\/\//i.test(form.baseUrl.trim())) {
    return 'Base URL 需要以 http:// 或 https:// 开头。'
  }
  if (!form.model.trim()) return '请填写模型名称。'
  return null
}

function save(): void {
  const error = validate()
  if (error) {
    testResult.value = { tone: 'error', message: error }
    return
  }
  emit('save', {
    baseUrl: form.baseUrl.trim().replace(/\/+$/, ''),
    apiKey: form.apiKey.trim(),
    model: form.model.trim(),
  })
  emit('close')
}

async function testConnection(): Promise<void> {
  const error = validate()
  if (error) {
    testResult.value = { tone: 'error', message: error }
    return
  }

  testController?.abort()
  testController = new AbortController()
  testing.value = true
  testResult.value = null

  const timeout = window.setTimeout(() => testController?.abort(), 25_000)
  try {
    const result = await translateLines(['你好，世界'], {
      baseUrl: form.baseUrl.trim(),
      apiKey: form.apiKey.trim(),
      model: form.model.trim(),
      sourceLang: 'zh',
      targetLang: 'en',
      temperature: 0,
      maxLinesPerBatch: 1,
      signal: testController.signal,
    })
    testResult.value = {
      tone: 'success',
      message: `连接成功，测试译文：${result[0] || '（空）'}`,
    }
  } catch (error) {
    if (testController.signal.aborted) {
      testResult.value = { tone: 'error', message: '测试超时或已取消。' }
    } else {
      testResult.value = {
        tone: 'error',
        message: error instanceof Error ? error.message : String(error),
      }
    }
  } finally {
    window.clearTimeout(timeout)
    testing.value = false
  }
}

onBeforeUnmount(() => testController?.abort())
</script>

<template>
  <ModalShell
    :open="open"
    title="翻译 API 设置"
    subtitle="仅 AI 模型模式需要填写。兼容 OpenAI Chat Completions 协议，可连接 DeepSeek、OpenAI、Ollama 或自建服务；Google 免费模式无需配置。"
    @close="emit('close')"
  >
    <div class="space-y-4">
      <div>
        <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
          <label class="text-xs font-medium" style="color: var(--text-secondary)">
            快速预设
          </label>
          <span class="text-[11px]" style="color: var(--text-muted)">
            API Key 仅保存在本机 localStorage
          </span>
        </div>
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="preset in presets"
            :key="preset.label"
            type="button"
            class="btn btn-secondary !min-h-8 !py-1 text-xs"
            @click="usePreset(preset)"
          >
            {{ preset.label }}
          </button>
        </div>
      </div>

      <div>
        <label for="api-base-url" class="mb-1.5 flex items-center gap-1.5 text-xs font-medium">
          <Link2 :size="13" style="color: var(--text-muted)" />
          API Base URL
        </label>
        <input
          id="api-base-url"
          v-model="form.baseUrl"
          class="field mono-area !text-[12px]"
          type="url"
          spellcheck="false"
          placeholder="https://api.deepseek.com"
          @input="testResult = null"
        />
        <p class="mt-1.5 text-[11px] leading-relaxed" style="color: var(--text-muted)">
          可直接粘贴到 <code class="font-mono">/v1</code> 层级；若已包含
          <code class="font-mono">/chat/completions</code> 也会自动识别。
        </p>
      </div>

      <div>
        <label for="api-key" class="mb-1.5 flex items-center gap-1.5 text-xs font-medium">
          <KeyRound :size="13" style="color: var(--text-muted)" />
          API Key
        </label>
        <div class="relative">
          <input
            id="api-key"
            v-model="form.apiKey"
            class="field mono-area !pr-11 !text-[12px]"
            :type="showKey ? 'text' : 'password'"
            autocomplete="off"
            spellcheck="false"
            placeholder="sk-...（本地 Ollama 可留空）"
            @input="testResult = null"
          />
          <button
            type="button"
            class="absolute right-1 top-1/2 -translate-y-1/2 rounded-md p-2 text-[color:var(--text-muted)] hover:bg-[color:var(--surface-muted)] hover:text-[color:var(--text)]"
            :aria-label="showKey ? '隐藏 API Key' : '显示 API Key'"
            @click="showKey = !showKey"
          >
            <EyeOff v-if="showKey" :size="15" />
            <Eye v-else :size="15" />
          </button>
        </div>
      </div>

      <div>
        <label for="api-model" class="mb-1.5 flex items-center gap-1.5 text-xs font-medium">
          <Cpu :size="13" style="color: var(--text-muted)" />
          模型名称
        </label>
        <input
          id="api-model"
          v-model="form.model"
          class="field mono-area !text-[12px]"
          type="text"
          spellcheck="false"
          placeholder="deepseek-chat"
          @input="testResult = null"
        />
      </div>

      <div
        class="flex items-start gap-2 rounded-xl border px-3 py-2.5 text-[11px] leading-relaxed"
        style="border-color: var(--border); background: var(--bg-elevated); color: var(--text-muted)"
      >
        <ShieldCheck :size="15" class="mt-0.5 shrink-0" style="color: var(--accent)" />
        <span>
          注律不会上传你的设置，也没有任何中转服务器。翻译请求会从本机直接发送到你填写的
          API 地址；请仅使用你信任的服务。
        </span>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          class="btn btn-secondary"
          :disabled="!canTest"
          @click="testConnection"
        >
          <Loader2 v-if="testing" :size="15" class="animate-spin" />
          <PlugZap v-else :size="15" />
          {{ testing ? '正在测试…' : '测试连通性' }}
        </button>
        <span v-if="!form.apiKey.trim()" class="text-[11px]" style="color: var(--text-muted)">
          本地服务可留空 Key
        </span>
      </div>

      <div
        v-if="testResult"
        class="flex items-start gap-2 rounded-xl px-3 py-2.5 text-xs leading-relaxed"
        :style="{
          background: testResult.tone === 'success' ? 'var(--accent-soft)' : 'var(--danger-soft)',
          color: testResult.tone === 'success' ? 'var(--accent)' : 'var(--danger)',
        }"
      >
        <CheckCircle2 v-if="testResult.tone === 'success'" :size="15" class="mt-0.5 shrink-0" />
        <AlertCircle v-else :size="15" class="mt-0.5 shrink-0" />
        <span class="break-words">{{ testResult.message }}</span>
      </div>
    </div>

    <template #footer>
      <button type="button" class="btn btn-ghost" @click="emit('close')">取消</button>
      <button type="button" class="btn btn-primary" @click="save">保存设置</button>
    </template>
  </ModalShell>
</template>

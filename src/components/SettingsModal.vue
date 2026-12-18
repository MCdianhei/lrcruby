<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  Cpu,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  Loader2,
  PlugZap,
  ShieldCheck,
} from '@lucide/vue'
import ModalShell from './ModalShell.vue'
import { translateLines } from '@/core'
import type { SettingsSection, TranslationSettings } from '@/types'

const props = defineProps<{
  open: boolean
  settings: TranslationSettings
  section?: SettingsSection
}>()

const emit = defineEmits<{
  close: []
  save: [settings: TranslationSettings]
}>()

const form = reactive<TranslationSettings>({ ...props.settings })
const showKey = ref(false)
const showMicrosoftKey = ref(false)
const testing = ref(false)
const testingMicrosoft = ref(false)
const testResult = ref<{ tone: 'success' | 'error'; message: string } | null>(null)
const microsoftTestResult = ref<{
  tone: 'success' | 'error'
  message: string
} | null>(null)
let testController: AbortController | null = null
let microsoftTestController: AbortController | null = null
let focusTimer: number | undefined

watch(
  () => props.open,
  async (open) => {
    if (open) {
      Object.assign(form, props.settings)
      testResult.value = null
      microsoftTestResult.value = null
      showKey.value = false
      showMicrosoftKey.value = false
      await nextTick()
      if (focusTimer !== undefined) window.clearTimeout(focusTimer)
      focusTimer = window.setTimeout(() => {
        const targetId =
          props.section === 'microsoft' ? 'ms-api-key' : 'api-base-url'
        const target = document.getElementById(targetId)
        target?.scrollIntoView({ block: 'center' })
        ;(target as HTMLInputElement | null)?.focus({ preventScroll: true })
      }, 80)
    } else {
      if (focusTimer !== undefined) window.clearTimeout(focusTimer)
      testController?.abort()
      microsoftTestController?.abort()
      testing.value = false
      testingMicrosoft.value = false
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

const canTestMicrosoft = computed(
  () => Boolean(form.microsoftApiKey.trim()) && !testingMicrosoft.value,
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
  if (
    form.microsoftEndpoint.trim() &&
    !/^https?:\/\//i.test(form.microsoftEndpoint.trim())
  ) {
    microsoftTestResult.value = {
      tone: 'error',
      message: '微软 Endpoint 需要以 http:// 或 https:// 开头。',
    }
    return
  }

  emit('save', {
    baseUrl: form.baseUrl.trim().replace(/\/+$/, ''),
    apiKey: form.apiKey.trim(),
    model: form.model.trim(),
    microsoftApiKey: form.microsoftApiKey.trim(),
    microsoftRegion: form.microsoftRegion.trim(),
    microsoftEndpoint: form.microsoftEndpoint.trim(),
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

async function testMicrosoftConnection(): Promise<void> {
  if (!form.microsoftApiKey.trim()) {
    microsoftTestResult.value = {
      tone: 'error',
      message: '请先填写 Azure Translator 订阅 Key。',
    }
    return
  }

  microsoftTestController?.abort()
  microsoftTestController = new AbortController()
  testingMicrosoft.value = true
  microsoftTestResult.value = null

  const timeout = window.setTimeout(
    () => microsoftTestController?.abort(),
    25_000,
  )
  try {
    const result = await translateLines(['你好，世界'], {
      provider: 'microsoft',
      baseUrl: '',
      apiKey: '',
      model: '',
      microsoftApiKey: form.microsoftApiKey.trim(),
      microsoftRegion: form.microsoftRegion.trim(),
      microsoftEndpoint: form.microsoftEndpoint.trim(),
      sourceLang: 'zh',
      targetLang: 'en',
      maxLinesPerBatch: 1,
      signal: microsoftTestController.signal,
    })
    microsoftTestResult.value = {
      tone: 'success',
      message: `连接成功，测试译文：${result[0] || '（空）'}`,
    }
  } catch (error) {
    if (microsoftTestController.signal.aborted) {
      microsoftTestResult.value = { tone: 'error', message: '测试超时或已取消。' }
    } else {
      microsoftTestResult.value = {
        tone: 'error',
        message: error instanceof Error ? error.message : String(error),
      }
    }
  } finally {
    window.clearTimeout(timeout)
    testingMicrosoft.value = false
  }
}

onBeforeUnmount(() => {
  if (focusTimer !== undefined) window.clearTimeout(focusTimer)
  testController?.abort()
  microsoftTestController?.abort()
})
</script>

<template>
  <ModalShell
    :open="open"
    title="翻译引擎设置"
    subtitle="Google 免费无需配置；微软 Azure Translator 提供大陆可访问的免费 F0 额度；AI 模式兼容 OpenAI Chat Completions。"
    @close="emit('close')"
  >
    <div class="space-y-4">
      <div class="flex items-center gap-2 border-b pb-2" style="border-color: var(--border)">
        <Cpu :size="15" style="color: var(--accent)" />
        <div>
          <div class="text-xs font-semibold">AI 模型（OpenAI 兼容）</div>
          <div class="text-[10px]" style="color: var(--text-muted)">
            DeepSeek / OpenAI / Ollama / 自建服务
          </div>
        </div>
      </div>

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

      <div
        class="mt-2 flex items-start gap-2.5 border-t pt-4"
        style="border-color: var(--border)"
      >
        <Cloud :size="15" class="mt-0.5 shrink-0" style="color: var(--accent)" />
        <div class="min-w-0 flex-1">
          <div class="text-xs font-semibold">微软翻译（Azure Translator F0）</div>
          <p class="mt-0.5 text-[10px] leading-relaxed" style="color: var(--text-muted)">
            大陆网络通常可直接访问。Azure 免费 F0 档每月约 200 万字符，需要微软账户与 Translator 资源。
          </p>
        </div>
      </div>

      <div>
        <label for="ms-api-key" class="mb-1.5 flex items-center gap-1.5 text-xs font-medium">
          <KeyRound :size="13" style="color: var(--text-muted)" />
          Azure Translator Key
        </label>
        <div class="relative">
          <input
            id="ms-api-key"
            v-model="form.microsoftApiKey"
            class="field mono-area !pr-11 !text-[12px]"
            :type="showMicrosoftKey ? 'text' : 'password'"
            autocomplete="off"
            spellcheck="false"
            placeholder="Azure Translator 订阅 Key"
            @input="microsoftTestResult = null"
          />
          <button
            type="button"
            class="absolute right-1 top-1/2 -translate-y-1/2 rounded-md p-2 text-[color:var(--text-muted)] hover:bg-[color:var(--surface-muted)] hover:text-[color:var(--text)]"
            :aria-label="showMicrosoftKey ? '隐藏微软 Key' : '显示微软 Key'"
            @click="showMicrosoftKey = !showMicrosoftKey"
          >
            <EyeOff v-if="showMicrosoftKey" :size="15" />
            <Eye v-else :size="15" />
          </button>
        </div>
      </div>

      <div class="grid gap-3 sm:grid-cols-[1fr_1.5fr]">
        <div>
          <label for="ms-region" class="mb-1.5 flex items-center gap-1.5 text-xs font-medium">
            <Cloud :size="13" style="color: var(--text-muted)" />
            区域 Region
          </label>
          <input
            id="ms-region"
            v-model="form.microsoftRegion"
            class="field mono-area !text-[12px]"
            type="text"
            spellcheck="false"
            placeholder="eastasia"
            @input="microsoftTestResult = null"
          />
        </div>
        <div>
          <label for="ms-endpoint" class="mb-1.5 flex items-center gap-1.5 text-xs font-medium">
            <Link2 :size="13" style="color: var(--text-muted)" />
            Endpoint
          </label>
          <input
            id="ms-endpoint"
            v-model="form.microsoftEndpoint"
            class="field mono-area !text-[12px]"
            type="url"
            spellcheck="false"
            placeholder="https://api.cognitive.microsofttranslator.com"
            @input="microsoftTestResult = null"
          />
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          class="btn btn-secondary"
          :disabled="!canTestMicrosoft"
          @click="testMicrosoftConnection"
        >
          <Loader2 v-if="testingMicrosoft" :size="15" class="animate-spin" />
          <PlugZap v-else :size="15" />
          {{ testingMicrosoft ? '正在测试…' : '测试微软翻译' }}
        </button>
        <span class="text-[11px]" style="color: var(--text-muted)">
          Key 与区域仅保存在本机
        </span>
      </div>

      <div
        v-if="microsoftTestResult"
        class="flex items-start gap-2 rounded-xl px-3 py-2.5 text-xs leading-relaxed"
        :style="{
          background:
            microsoftTestResult.tone === 'success'
              ? 'var(--accent-soft)'
              : 'var(--danger-soft)',
          color:
            microsoftTestResult.tone === 'success'
              ? 'var(--accent)'
              : 'var(--danger)',
        }"
      >
        <CheckCircle2
          v-if="microsoftTestResult.tone === 'success'"
          :size="15"
          class="mt-0.5 shrink-0"
        />
        <AlertCircle v-else :size="15" class="mt-0.5 shrink-0" />
        <span class="break-words">{{ microsoftTestResult.message }}</span>
      </div>
    </div>

    <template #footer>
      <button type="button" class="btn btn-ghost" @click="emit('close')">取消</button>
      <button type="button" class="btn btn-primary" @click="save">保存设置</button>
    </template>
  </ModalShell>
</template>

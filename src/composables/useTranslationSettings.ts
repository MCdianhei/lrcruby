import { computed } from 'vue'
import { isTranslationReady } from '@/core'
import type { TranslationSettings } from '@/types'
import { useStoredRef } from './useStoredRef'

const SETTINGS_KEY = 'lrcruby:translation-settings'

const DEFAULT_SETTINGS: TranslationSettings = {
  baseUrl: 'https://api.deepseek.com',
  apiKey: '',
  model: 'deepseek-chat',
  microsoftApiKey: '',
  microsoftRegion: 'eastasia',
  microsoftEndpoint: 'https://api.cognitive.microsofttranslator.com',
}

export function useTranslationSettings() {
  const stored = useStoredRef<Partial<TranslationSettings>>(SETTINGS_KEY, {
    ...DEFAULT_SETTINGS,
  })

  // 兼容旧版本 localStorage：缺失的新字段自动回退到默认值。
  const settings = computed<TranslationSettings>(() => ({
    ...DEFAULT_SETTINGS,
    ...stored.value,
  }))

  const isReady = computed(() => isTranslationReady(settings.value))

  function saveSettings(next: TranslationSettings): void {
    stored.value = {
      baseUrl: next.baseUrl.trim(),
      apiKey: next.apiKey.trim(),
      model: next.model.trim(),
      microsoftApiKey: next.microsoftApiKey.trim(),
      microsoftRegion: next.microsoftRegion.trim(),
      microsoftEndpoint:
        next.microsoftEndpoint.trim() ||
        'https://api.cognitive.microsofttranslator.com',
    }
  }

  function resetSettings(): void {
    stored.value = { ...DEFAULT_SETTINGS }
  }

  return {
    settings,
    isReady,
    saveSettings,
    resetSettings,
  }
}

import { computed } from 'vue'
import { isTranslationReady } from '@/core'
import type { TranslationSettings } from '@/types'
import { useStoredRef } from './useStoredRef'

const SETTINGS_KEY = 'lrcruby:translation-settings'

const DEFAULT_SETTINGS: TranslationSettings = {
  baseUrl: 'https://api.deepseek.com',
  apiKey: '',
  model: 'deepseek-chat',
}

export function useTranslationSettings() {
  const settings = useStoredRef<TranslationSettings>(SETTINGS_KEY, {
    ...DEFAULT_SETTINGS,
  })

  const isReady = computed(() => isTranslationReady(settings.value))

  function saveSettings(next: TranslationSettings): void {
    settings.value = {
      baseUrl: next.baseUrl.trim(),
      apiKey: next.apiKey.trim(),
      model: next.model.trim(),
    }
  }

  function resetSettings(): void {
    settings.value = { ...DEFAULT_SETTINGS }
  }

  return {
    settings,
    isReady,
    saveSettings,
    resetSettings,
  }
}

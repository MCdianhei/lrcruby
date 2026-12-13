import { useStoredRef } from './useStoredRef'

const DICTIONARY_KEY = 'lrcruby:jyutping-dictionary'

export function useJyutpingDictionary() {
  const dictionary = useStoredRef<Record<string, string>>(DICTIONARY_KEY, {})

  function saveDictionary(next: Record<string, string>): void {
    const cleaned: Record<string, string> = {}
    for (const [rawKey, rawValue] of Object.entries(next)) {
      const key = rawKey.trim()
      const value = rawValue.trim()
      if (key && value) cleaned[key] = value
    }
    dictionary.value = cleaned
  }

  function clearDictionary(): void {
    dictionary.value = {}
  }

  return { dictionary, saveDictionary, clearDictionary }
}

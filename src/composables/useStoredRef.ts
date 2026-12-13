import { ref, watch, type Ref } from 'vue'

/**
 * 将 ref 同步到 localStorage。读取失败或数据损坏时自动使用默认值。
 */
export function useStoredRef<T>(key: string, initialValue: T): Ref<T> {
  let initial = initialValue

  try {
    const raw = localStorage.getItem(key)
    if (raw !== null) initial = JSON.parse(raw) as T
  } catch {
    // 忽略损坏的本地数据，使用默认值。
  }

  const state = ref(initial) as Ref<T>

  watch(
    state,
    (value) => {
      try {
        localStorage.setItem(key, JSON.stringify(value))
      } catch {
        // localStorage 不可用或空间不足时静默失败。
      }
    },
    { deep: true },
  )

  return state
}

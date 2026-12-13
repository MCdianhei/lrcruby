import { ref } from 'vue'

const THEME_KEY = 'lrcruby:theme'
const isDark = ref(false)
let initialized = false

function applyTheme(dark: boolean): void {
  isDark.value = dark
  if (typeof document === 'undefined') return
  document.documentElement.classList.toggle('dark', dark)
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light'
}

export function useTheme() {
  if (!initialized && typeof window !== 'undefined') {
    initialized = true
    const saved = localStorage.getItem(THEME_KEY)
    const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches
    applyTheme(saved === 'dark' || (saved !== 'light' && Boolean(prefersDark)))
  }

  function toggleTheme(): void {
    const next = !isDark.value
    applyTheme(next)
    try {
      localStorage.setItem(THEME_KEY, next ? 'dark' : 'light')
    } catch {
      // 忽略存储失败。
    }
  }

  return { isDark, toggleTheme }
}

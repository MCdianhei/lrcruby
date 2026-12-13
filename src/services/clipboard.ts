import { writeText } from '@tauri-apps/plugin-clipboard-manager'
import { isTauri } from './platform'

async function fallbackCopy(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // 继续尝试 textarea 兜底。
    }
  }

  if (typeof document === 'undefined') return false

  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.left = '-9999px'
  textarea.style.top = '0'
  document.body.appendChild(textarea)
  textarea.select()
  const copied = document.execCommand('copy')
  textarea.remove()
  return copied
}

/** Tauri 剪贴板插件优先，浏览器环境使用 navigator.clipboard，最后 textarea 兜底。 */
export async function copyText(text: string): Promise<void> {
  if (isTauri()) {
    try {
      await writeText(text)
      return
    } catch {
      // 插件调用失败时退回 Web API。
    }
  }

  const copied = await fallbackCopy(text)
  if (!copied) throw new Error('复制失败，请手动选择文本复制。')
}

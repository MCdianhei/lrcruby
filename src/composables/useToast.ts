import { readonly, ref } from 'vue'

export type ToastTone = 'info' | 'success' | 'error'

export interface ToastMessage {
  id: number
  message: string
  title?: string
  tone: ToastTone
}

const messages = ref<ToastMessage[]>([])
let sequence = 0

function dismiss(id: number): void {
  messages.value = messages.value.filter((item) => item.id !== id)
}

function push(
  message: string,
  tone: ToastTone = 'info',
  title?: string,
): number {
  const id = ++sequence
  messages.value.push({ id, message, tone, title })
  window.setTimeout(() => dismiss(id), tone === 'error' ? 5200 : 3200)
  return id
}

export function useToast() {
  return {
    messages: readonly(messages),
    push,
    dismiss,
  }
}

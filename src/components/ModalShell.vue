<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import { X } from 'lucide-vue-next'

const props = withDefaults(
  defineProps<{
    open: boolean
    title: string
    subtitle?: string
    size?: 'md' | 'lg'
  }>(),
  {
    subtitle: '',
    size: 'md',
  },
)

const emit = defineEmits<{
  close: []
}>()

const titleId = useId()
const panel = ref<HTMLElement | null>(null)

let previousOverflow = ''

function close(): void {
  emit('close')
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape' && props.open) close()
}

function lockScroll(lock: boolean): void {
  if (typeof document === 'undefined') return
  if (lock) {
    previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
  } else {
    document.body.style.overflow = previousOverflow
  }
}

watch(
  () => props.open,
  async (open) => {
    lockScroll(open)
    if (open) {
      window.addEventListener('keydown', onKeydown)
      await nextTick()
      panel.value?.focus()
    } else {
      window.removeEventListener('keydown', onKeydown)
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  lockScroll(false)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div
        v-if="open"
        class="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-6"
        style="background: rgba(5, 12, 9, 0.48); backdrop-filter: blur(7px)"
        @mousedown.self="close"
      >
        <div
          ref="panel"
          class="modal-enter-active max-h-[92vh] w-full overflow-hidden rounded-2xl border outline-none"
          :class="size === 'lg' ? 'max-w-3xl' : 'max-w-xl'"
          style="
            background: var(--surface);
            border-color: var(--border);
            box-shadow: var(--shadow-float);
          "
          role="dialog"
          aria-modal="true"
          :aria-labelledby="titleId"
          tabindex="-1"
        >
          <header
            class="flex items-start justify-between gap-4 border-b px-5 py-4 sm:px-6"
            style="border-color: var(--border)"
          >
            <div class="min-w-0">
              <h2 :id="titleId" class="text-[16px] font-semibold tracking-wide">
                {{ title }}
              </h2>
              <p
                v-if="subtitle"
                class="mt-1 text-xs leading-relaxed"
                style="color: var(--text-muted)"
              >
                {{ subtitle }}
              </p>
            </div>
            <button
              type="button"
              class="icon-button -mr-1 -mt-1 shrink-0"
              aria-label="关闭"
              @click="close"
            >
              <X :size="17" />
            </button>
          </header>

          <div class="scrollbar-slim max-h-[calc(92vh-145px)] overflow-y-auto px-5 py-5 sm:px-6">
            <slot />
          </div>

          <footer
            v-if="$slots.footer"
            class="flex flex-wrap items-center justify-end gap-2 border-t px-5 py-3.5 sm:px-6"
            style="border-color: var(--border); background: var(--bg-elevated)"
          >
            <slot name="footer" />
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

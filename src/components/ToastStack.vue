<script setup lang="ts">
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-vue-next'
import type { Component } from 'vue'
import { useToast, type ToastTone } from '@/composables/useToast'

const { messages, dismiss } = useToast()

const toneIcons: Record<ToastTone, Component> = {
  info: Info,
  success: CheckCircle2,
  error: AlertCircle,
}
</script>

<template>
  <Teleport to="body">
    <div
      class="pointer-events-none fixed inset-x-0 bottom-3 z-[90] flex flex-col items-center gap-2 px-3 sm:left-auto sm:right-4 sm:bottom-4 sm:items-end sm:px-0"
      aria-live="polite"
    >
      <TransitionGroup name="toast">
        <div
          v-for="item in messages"
          :key="item.id"
          class="pointer-events-auto flex w-full max-w-sm items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm shadow-lg"
          style="background: var(--surface-raised); border-color: var(--border); box-shadow: var(--shadow-float)"
        >
          <component
            :is="toneIcons[item.tone]"
            :size="17"
            class="mt-0.5 shrink-0"
            :style="{
              color:
                item.tone === 'error'
                  ? 'var(--danger)'
                  : item.tone === 'success'
                    ? 'var(--accent)'
                    : 'var(--text-muted)',
            }"
          />
          <div class="min-w-0 flex-1">
            <div v-if="item.title" class="font-medium">{{ item.title }}</div>
            <div
              class="break-words leading-relaxed"
              :style="{ color: item.title ? 'var(--text-secondary)' : 'var(--text)' }"
            >
              {{ item.message }}
            </div>
          </div>
          <button
            type="button"
            class="mt-0.5 rounded-md p-0.5 text-[color:var(--text-muted)] hover:bg-[color:var(--surface-muted)] hover:text-[color:var(--text)]"
            aria-label="关闭提示"
            @click="dismiss(item.id)"
          >
            <X :size="14" />
          </button>
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

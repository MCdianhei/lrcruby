<script setup lang="ts">
import { AudioLines } from 'lucide-vue-next'

defineProps<{
  compact?: boolean
}>()
</script>

<template>
  <div class="flex min-w-0 items-center gap-2.5">
    <div
      class="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] text-white shadow-sm"
      style="
        background:
          radial-gradient(120% 120% at 20% 10%, #1a9a7d 0%, #0d7c66 52%, #075344 100%);
      "
      aria-hidden="true"
    >
      <AudioLines :size="19" :stroke-width="2.1" />
      <span
        class="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full"
        style="background: #e0b66d"
      />
    </div>
    <div v-if="!compact" class="min-w-0 leading-none">
      <div class="flex items-baseline gap-1.5">
        <span class="truncate text-[17px] font-semibold tracking-[0.08em]">注律</span>
        <span
          class="truncate font-mono text-[10px] font-medium tracking-[0.14em]"
          style="color: var(--text-muted)"
        >
          LrcRuby
        </span>
      </div>
      <div
        class="mt-1 hidden text-[10px] tracking-[0.18em] sm:block"
        style="color: var(--text-muted)"
      >
        让每一行歌词，都有回响
      </div>
    </div>
  </div>
</template>

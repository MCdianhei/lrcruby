<script setup lang="ts">
import { computed } from 'vue'
import { FileText } from 'lucide-vue-next'
import { isCreditText, type LrcRowKind } from '@/core'

const props = defineProps<{
  content: string
  placeholder?: string
}>()

interface Row {
  index: number
  line: string
  kind: LrcRowKind
  tags: string
  text: string
}

const TIME_PREFIX = /^\s*((?:\[\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?\])+)\s*(.*)$/
const METADATA = /^\s*\[[^\]]+:[^\]]*\]\s*$/

const rows = computed<Row[]>(() => {
  if (!props.content) return []

  const lines = props.content.split(/\r?\n/)
  let lastTimedTags = ''
  let lastTimedWasTranslatable = false

  return lines.map((line, index) => {
    if (!line.trim()) {
      return { index, line, kind: 'blank', tags: '', text: line }
    }

    const match = line.match(TIME_PREFIX)
    if (match) {
      const tags = match[1]
      const text = match[2]
      const credit = Boolean(text.trim()) && isCreditText(text)

      if (credit) {
        lastTimedTags = tags
        lastTimedWasTranslatable = false
        return { index, line, kind: 'credit', tags, text }
      }

      if (text.trim() && lastTimedWasTranslatable && lastTimedTags === tags) {
        // 与上一行时间标签完全一致，说明这是紧随其后的注音 / 译文行。
        return { index, line, kind: 'generated', tags, text }
      }

      lastTimedTags = tags
      lastTimedWasTranslatable = Boolean(text.trim())
      return { index, line, kind: 'lyric', tags, text }
    }

    if (METADATA.test(line)) {
      return { index, line, kind: 'metadata', tags: '', text: line }
    }

    return { index, line, kind: 'plain', tags: '', text: line }
  })
})

const kindClass: Record<LrcRowKind, string> = {
  metadata: 'opacity-55',
  lyric: '',
  credit: 'opacity-55',
  generated: '',
  plain: 'opacity-70',
  blank: '',
}
</script>

<template>
  <div class="scrollbar-slim h-full overflow-auto px-4 py-3.5 sm:px-5">
    <div
      v-if="rows.length === 0"
      class="flex h-full min-h-[220px] flex-col items-center justify-center gap-3 px-4 text-center"
      style="color: var(--text-muted)"
    >
      <FileText :size="28" :stroke-width="1.3" />
      <p class="max-w-xs text-xs leading-relaxed">
        {{ placeholder || '生成后的双行 LRC 会在这里实时显示。' }}
      </p>
    </div>

    <div v-else class="mono-area whitespace-pre-wrap break-words">
      <div
        v-for="row in rows"
        :key="row.index"
        class="flex items-start gap-2 py-[1px]"
        :class="kindClass[row.kind]"
        :style="{
          color:
            row.kind === 'generated'
              ? 'var(--accent)'
              : row.kind === 'credit'
                ? 'var(--warning)'
                : row.kind === 'metadata' || row.kind === 'plain'
                  ? 'var(--text-muted)'
                  : 'var(--text)',
        }"
      >
        <span
          class="w-7 shrink-0 select-none pt-[1px] text-right text-[9px] leading-[1.9] tabular-nums opacity-35"
          aria-hidden="true"
        >
          {{ row.index + 1 }}
        </span>
        <div class="min-w-0 flex-1">
          <template v-if="row.tags">
            <span class="opacity-60" style="color: var(--accent)">{{ row.tags }}</span>
            <span>{{ row.text }}</span>
          </template>
          <span v-else-if="row.line">{{ row.line }}</span>
          <span v-else class="select-none opacity-0">·</span>
        </div>
      </div>
    </div>
  </div>
</template>

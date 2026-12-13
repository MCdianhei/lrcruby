<script setup lang="ts">
import { computed } from 'vue'
import {
  AlertCircle,
  CheckCircle2,
  FileMusic,
  FolderDown,
  ListMusic,
  Loader2,
  Trash2,
  X,
} from 'lucide-vue-next'
import type { BatchFileItem } from '@/types'

const props = defineProps<{
  items: BatchFileItem[]
  busy: boolean
  modeLabel: string
}>()

const emit = defineEmits<{
  preview: [id: string]
  remove: [id: string]
  clear: []
  export: []
  cancel: []
}>()

const doneCount = computed(() => props.items.filter((item) => item.status === 'done').length)
const errorCount = computed(() => props.items.filter((item) => item.status === 'error').length)

function statusLabel(status: BatchFileItem['status']): string {
  if (status === 'processing') return '转换中'
  if (status === 'done') return '已完成'
  if (status === 'error') return '失败'
  return '待处理'
}
</script>

<template>
  <section class="surface-card overflow-hidden" aria-label="批量文件队列">
    <header
      class="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3"
      style="border-color: var(--border); background: var(--bg-elevated)"
    >
      <div class="flex min-w-0 items-center gap-2">
        <div
          class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
          style="background: var(--accent-soft); color: var(--accent)"
        >
          <ListMusic :size="15" />
        </div>
        <div class="min-w-0">
          <div class="flex items-baseline gap-2">
            <h3 class="truncate text-xs font-semibold">批量文件队列</h3>
            <span class="text-[10px]" style="color: var(--text-muted)">
              {{ items.length }} 个文件 · {{ modeLabel }}
            </span>
          </div>
          <p class="truncate text-[10px]" style="color: var(--text-muted)">
            后缀自动命名为 _jyutping / _pinyin / _bilingual.lrc
          </p>
        </div>
      </div>
      <div class="flex items-center gap-1.5">
        <button
          type="button"
          class="btn btn-ghost !min-h-7 !px-2 !py-0.5 text-[11px]"
          :disabled="busy"
          @click="emit('clear')"
        >
          <Trash2 :size="12" />
          清空
        </button>
        <button
          type="button"
          class="btn btn-primary !min-h-8 !px-3 !py-1 text-xs"
          :disabled="busy || items.length === 0"
          @click="emit('export')"
        >
          <Loader2 v-if="busy" :size="14" class="animate-spin" />
          <FolderDown v-else :size="14" />
          {{ busy ? '正在处理…' : '转换并导出全部' }}
        </button>
        <button
          v-if="busy"
          type="button"
          class="btn btn-secondary !min-h-8 !px-2.5 !py-1 text-xs"
          @click="emit('cancel')"
        >
          <X :size="13" />
          取消
        </button>
      </div>
    </header>

    <div
      v-if="busy"
      class="h-0.5 w-full overflow-hidden"
      style="background: var(--surface-muted)"
      role="progressbar"
      :aria-valuenow="doneCount"
      :aria-valuemax="items.length"
    >
      <div
        class="h-full transition-[width] duration-500"
        :style="{
          width: `${items.length ? Math.max(4, (doneCount / items.length) * 100) : 0}%`,
          background: 'var(--accent)',
        }"
      />
    </div>

    <div class="scrollbar-slim max-h-60 overflow-y-auto">
      <div
        v-for="item in items"
        :key="item.id"
        class="group flex items-center gap-2 border-b px-3 py-2 last:border-b-0"
        style="border-color: var(--border)"
      >
        <button
          type="button"
          class="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-1 py-0.5 text-left"
          :title="`预览 ${item.name}`"
          @click="emit('preview', item.id)"
        >
          <span
            class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
            style="background: var(--surface-muted); color: var(--text-muted)"
          >
            <Loader2 v-if="item.status === 'processing'" :size="14" class="animate-spin" />
            <CheckCircle2
              v-else-if="item.status === 'done'"
              :size="14"
              style="color: var(--accent)"
            />
            <AlertCircle
              v-else-if="item.status === 'error'"
              :size="14"
              style="color: var(--danger)"
            />
            <FileMusic v-else :size="14" />
          </span>
          <span class="min-w-0 flex-1">
            <span class="block truncate text-xs">{{ item.name }}</span>
            <span
              class="block truncate text-[10px]"
              :style="{
                color:
                  item.status === 'error'
                    ? 'var(--danger)'
                    : item.status === 'done'
                      ? 'var(--accent)'
                      : 'var(--text-muted)',
              }"
            >
              {{ item.error || item.outputPath || statusLabel(item.status) }}
            </span>
          </span>
        </button>
        <span
          class="hidden shrink-0 rounded-full px-2 py-0.5 text-[9px] sm:inline"
          :style="{
            color:
              item.status === 'error'
                ? 'var(--danger)'
                : item.status === 'done'
                  ? 'var(--accent)'
                  : 'var(--text-muted)',
            background:
              item.status === 'error'
                ? 'var(--danger-soft)'
                : item.status === 'done'
                  ? 'var(--accent-soft)'
                  : 'var(--surface-muted)',
          }"
        >
          {{ statusLabel(item.status) }}
        </span>
        <button
          type="button"
          class="icon-button !h-7 !w-7 shrink-0 opacity-0 group-hover:opacity-100"
          :disabled="busy"
          :aria-label="`从队列移除 ${item.name}`"
          @click="emit('remove', item.id)"
        >
          <X :size="13" />
        </button>
      </div>
    </div>

    <footer
      v-if="items.length > 0"
      class="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2 text-[10px]"
      style="border-color: var(--border); color: var(--text-muted)"
    >
      <span>已完成 {{ doneCount }} / {{ items.length }}<template v-if="errorCount"> · {{ errorCount }} 个失败</template></span>
      <span>点击文件名可载入主编辑区预览</span>
    </footer>
  </section>
</template>

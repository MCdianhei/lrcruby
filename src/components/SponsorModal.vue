<script setup lang="ts">
import { ref } from 'vue'
import {
  ExternalLink,
  Github,
  Heart,
  ImageOff,
  QrCode,
  Twitter,
} from 'lucide-vue-next'
import ModalShell from './ModalShell.vue'
import { openExternal } from '@/services/files'

defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  close: []
}>()

const assetBase = import.meta.env.BASE_URL
const wechatQr = {
  label: '微信赞赏',
  hint: '请我喝一杯，继续打磨注律',
  src: `${assetBase}sponsor-wechat.jpg`,
  file: 'public/sponsor-wechat.jpg',
}
const wechatImageError = ref(false)

const links = [
  {
    label: 'GitHub 仓库',
    description: 'MCdianhei/lrcruby',
    icon: Github,
    url: 'https://github.com/MCdianhei/lrcruby',
  },
  {
    label: 'X 主页',
    description: '@MCdianhei',
    icon: Twitter,
    url: 'https://x.com/MCdianhei',
  },
]
</script>

<template>
  <ModalShell
    :open="open"
    title="请注律喝杯咖啡"
    subtitle="注律会一直免费、离线优先。如果它帮到了你，可以通过微信赞赏，或到 GitHub / X 留下支持。"
    @close="emit('close')"
  >
    <div class="space-y-5">
      <div
        class="mx-auto flex w-full max-w-[340px] flex-col items-center rounded-2xl border p-5 text-center"
        style="border-color: var(--border); background: var(--bg-elevated)"
      >
        <div
          class="relative flex aspect-square w-full max-w-[220px] items-center justify-center overflow-hidden rounded-xl border"
          style="border-color: var(--border); background: var(--surface-raised)"
        >
          <img
            v-if="!wechatImageError"
            :src="wechatQr.src"
            alt="微信赞赏二维码"
            class="h-full w-full object-contain p-2"
            @error="wechatImageError = true"
          />
          <div
            v-else
            class="flex h-full w-full flex-col items-center justify-center gap-2 p-4"
            style="color: var(--text-muted)"
          >
            <div class="relative">
              <QrCode :size="38" :stroke-width="1.3" />
              <ImageOff
                :size="14"
                class="absolute -bottom-1 -right-1 rounded-full p-0.5"
                style="background: var(--surface-raised); color: var(--warning)"
              />
            </div>
            <div class="text-[11px] leading-relaxed">
              微信赞赏码占位
              <br />
              <code class="font-mono text-[10px]">{{ wechatQr.file }}</code>
            </div>
          </div>
        </div>
        <div class="mt-3 text-sm font-medium">{{ wechatQr.label }}</div>
        <div class="mt-0.5 text-[11px]" style="color: var(--text-muted)">
          {{ wechatQr.hint }}
        </div>
      </div>

      <div
        class="flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-[11px] leading-relaxed"
        style="border-color: var(--border); background: var(--surface-muted); color: var(--text-muted)"
      >
        <Heart :size="15" class="mt-0.5 shrink-0" style="color: var(--accent)" />
        <span>
          微信赞赏码位于
          <code class="font-mono">public/sponsor-wechat.jpg</code>，替换该图片后重新构建即可更新。
        </span>
      </div>

      <div class="grid gap-2 sm:grid-cols-2">
        <button
          v-for="link in links"
          :key="link.label"
          type="button"
          class="group flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors hover:border-[color:var(--border-strong)]"
          style="border-color: var(--border); background: var(--surface-raised)"
          @click="openExternal(link.url)"
        >
          <component :is="link.icon" :size="17" style="color: var(--text-muted)" />
          <span class="min-w-0 flex-1">
            <span class="flex items-center gap-1 text-xs font-medium">
              {{ link.label }}
              <ExternalLink
                :size="10"
                class="opacity-0 transition-opacity group-hover:opacity-60"
              />
            </span>
            <span class="block truncate text-[10px]" style="color: var(--text-muted)">
              {{ link.description }}
            </span>
          </span>
        </button>
      </div>
    </div>

    <template #footer>
      <button type="button" class="btn btn-secondary" @click="emit('close')">
        以后再说，先写歌
      </button>
    </template>
  </ModalShell>
</template>

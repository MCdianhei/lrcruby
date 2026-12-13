<script setup lang="ts">
import { computed, reactive } from 'vue'
import {
  Coffee,
  ExternalLink,
  Github,
  Heart,
  ImageOff,
  QrCode,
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
const qrCodes = [
  {
    key: 'wechat',
    label: '微信赞赏',
    hint: '请我喝一杯，继续打磨注律',
    src: `${assetBase}sponsor-wechat.png`,
    file: 'public/sponsor-wechat.png',
  },
  {
    key: 'alipay',
    label: '支付宝赞赏',
    hint: '一点点支持，都会变成新功能',
    src: `${assetBase}sponsor-alipay.png`,
    file: 'public/sponsor-alipay.png',
  },
] as const

const imageErrors = reactive<Record<string, boolean>>({
  wechat: false,
  alipay: false,
})

const links = computed(() => [
  {
    label: 'GitHub 仓库',
    description: '欢迎 Issue、Star 与 PR',
    icon: Github,
    url: 'https://github.com/your-name/lrcruby',
  },
  {
    label: 'Ko-fi',
    description: '支持持续更新',
    icon: Heart,
    url: 'https://ko-fi.com/your-name',
  },
  {
    label: 'Buy Me a Coffee',
    description: 'Buy me a coffee',
    icon: Coffee,
    url: 'https://www.buymeacoffee.com/your-name',
  },
])
</script>

<template>
  <ModalShell
    :open="open"
    title="给注律添一点咖啡因"
    subtitle="注律会一直免费、离线优先。如果它帮到了你，可以请开发者喝杯咖啡。"
    size="lg"
    @close="emit('close')"
  >
    <div class="space-y-5">
      <div class="grid gap-3 sm:grid-cols-2">
        <div
          v-for="qr in qrCodes"
          :key="qr.key"
          class="flex flex-col items-center rounded-2xl border p-4 text-center"
          style="border-color: var(--border); background: var(--bg-elevated)"
        >
          <div
            class="relative flex aspect-square w-full max-w-[188px] items-center justify-center overflow-hidden rounded-xl border"
            style="border-color: var(--border); background: var(--surface-raised)"
          >
            <img
              v-if="!imageErrors[qr.key]"
              :src="qr.src"
              :alt="`${qr.label}二维码`"
              class="h-full w-full object-contain p-2"
              @error="imageErrors[qr.key] = true"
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
                收款码占位
                <br />
                <code class="font-mono text-[10px]">{{ qr.file }}</code>
              </div>
            </div>
          </div>
          <div class="mt-3 text-sm font-medium">{{ qr.label }}</div>
          <div class="mt-0.5 text-[11px]" style="color: var(--text-muted)">{{ qr.hint }}</div>
        </div>
      </div>

      <div
        class="flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-[11px] leading-relaxed"
        style="border-color: var(--border); background: var(--surface-muted); color: var(--text-muted)"
      >
        <Heart :size="15" class="mt-0.5 shrink-0" style="color: var(--accent)" />
        <span>
          将微信 / 支付宝收款码图片分别命名为
          <code class="font-mono">sponsor-wechat.png</code> 与
          <code class="font-mono">sponsor-alipay.png</code>，放入
          <code class="font-mono">public/</code> 目录即可替换上面的占位卡片。
        </span>
      </div>

      <div class="grid gap-2 sm:grid-cols-3">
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

      <p class="text-center text-[10px]" style="color: var(--text-muted)">
        链接为占位地址，发布前可在
        <code class="font-mono">src/components/SponsorModal.vue</code> 中替换。
      </p>
    </div>

    <template #footer>
      <button type="button" class="btn btn-secondary" @click="emit('close')">
        以后再说，先写歌
      </button>
    </template>
  </ModalShell>
</template>

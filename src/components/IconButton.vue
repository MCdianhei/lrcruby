<script setup lang="ts">
withDefaults(
  defineProps<{
    label: string
    active?: boolean
    quiet?: boolean
    disabled?: boolean
  }>(),
  {
    active: false,
    quiet: false,
    disabled: false,
  },
)

defineEmits<{
  click: [event: MouseEvent]
}>()
</script>

<template>
  <button
    type="button"
    class="icon-button"
    :class="{ 'is-active': active, 'icon-button--quiet': quiet }"
    :title="label"
    :aria-label="label"
    :aria-pressed="active || undefined"
    :disabled="disabled"
    @click="$emit('click', $event)"
  >
    <slot />
  </button>
</template>

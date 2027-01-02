<script setup lang="ts">
import { ref, watch } from 'vue'
import { loadPortraitImage } from './portraitImage'
const props = defineProps<{ url?: string, identity: string }>()
const emit = defineEmits<{ unavailable: [] }>()
const picture = ref<string>()
watch([() => props.identity, () => props.url], async ([, url], _, cleanup) => {
  picture.value = undefined
  if (!url) return
  const controller = new AbortController()
  let objectURL: string | undefined
  cleanup(() => { controller.abort(); if (objectURL) URL.revokeObjectURL(objectURL) })
  try {
    const blob = await loadPortraitImage(url, controller.signal)
    if (controller.signal.aborted) return
    objectURL = URL.createObjectURL(blob)
    picture.value = objectURL
  } catch { if (!controller.signal.aborted) emit('unavailable') }
}, { immediate: true, flush: 'sync' })
</script>
<template>
  <img v-if="picture" class="profile-thumbnail" :src="picture" alt="" aria-hidden="true" draggable="false" @error="emit('unavailable'); picture=undefined">
  <slot v-else />
</template>
<style scoped>
.profile-thumbnail { display:block;width:100%;height:100%;object-fit:cover;border-radius:inherit;pointer-events:none; }
</style>

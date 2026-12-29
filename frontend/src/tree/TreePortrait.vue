<script setup lang="ts">
import type { Point } from './portraitDrag'

defineProps<{ point: Point, top: number }>()
</script>

<template>
  <article :style="{ left: 'calc(50% + ' + point.x + 'px)', top: point.y - top + 'px' }">
    <slot />
  </article>
</template>

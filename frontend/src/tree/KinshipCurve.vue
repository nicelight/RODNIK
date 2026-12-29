<script setup lang="ts">
import { line } from '../../../docs/design/rodnik-preferences.json'

defineProps<{ path: { d: string } }>()
</script>

<template>
  <path :d="path.d" :stroke-width="line / 10" vector-effect="non-scaling-stroke" />
</template>

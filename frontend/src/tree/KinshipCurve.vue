<script setup lang="ts">
import { line } from '../../../docs/design/rodnik-preferences.json'

import type { components } from '../record-api'
defineProps<{ path: components['schemas']['ParentLink'] & { d: string }, highlighted?: boolean }>()
</script>

<template>
  <path :d="path.d" :stroke-width="line / 10" vector-effect="non-scaling-stroke"
        :data-parent="path.parentId" :data-child="path.childId" :data-certainty="path.certainty" :data-role="path.role"
        :data-kinship-path="highlighted ? 'true' : undefined"
        :stroke="highlighted ? 'var(--accent)' : path.role === 'additionalBiological' ? '#9ec9e4' : undefined"
        :stroke-dasharray="path.certainty === 'unconfirmed' ? '5 4' : undefined" />
</template>

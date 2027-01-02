<script setup lang="ts">
import { t } from 'i18next'
import { usePrivatePhotos, type PrivatePhotoContext } from './usePrivatePhotos'
const props = defineProps<PrivatePhotoContext>()
const emit = defineEmits<{ expired: [], denied: [] }>()
const { allowed, photos, state, refresh, original, originalState, openOriginal, closeOriginal, uploadState, busy, submit, retryUpload } =
  usePrivatePhotos(() => props, () => emit('expired'), () => emit('denied'))
function choose(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (file) void submit(file)
}
</script>

<template>
  <section v-if="allowed" class="private-photos" :aria-label="t('privatePhotos')">
    <h3>{{ t('privatePhotos') }}</h3>
    <p>{{ t('privatePhotosHint') }}</p>
    <p v-if="state === 'waiting'" role="status">{{ t('privatePhotosLoading') }}</p>
    <p v-else-if="state === 'error'" role="status">
      {{ t('privatePhotosUnavailable') }}
      <button type="button" @click="refresh">{{ t('retry') }}</button>
    </p>
    <template v-else>
      <ul class="private-photos-grid">
        <li v-for="(photo,index) in photos" :key="photo.id">
          <button type="button" class="private-photo-thumbnail" :aria-label="t('privatePhotoOpen') + ' ' + (index+1)" @click="openOriginal(photo.id)">
            <img v-if="photo.preview" :src="photo.preview" alt="">
          </button>
        </li>
      </ul>
      <button v-if="photos.some(photo => !photo.preview)" type="button" @click="refresh">{{ t('privatePhotoRefresh') }}</button>
      <label>{{ t('privatePhotoAdd') }}
        <input type="file" accept="image/jpeg,image/png,image/gif" :disabled="busy || uploadState === 'unknown'" @change="choose">
      </label>
    </template>
    <p v-if="busy" role="status">{{ t('privatePhotoUploading') }}</p>
    <p v-else-if="uploadState === 'unknown'" role="status">
      {{ t('privatePhotoUnknown') }}
      <button type="button" @click="retryUpload">{{ t('privatePhotoRetry') }}</button>
    </p>
    <p v-else-if="uploadState === 'invalid'" role="status">{{ t('privatePhotoInvalid') }}</p>
    <p v-else-if="uploadState === 'cancelled'" role="status">{{ t('privatePhotoCancelled') }}</p>
    <p v-else-if="uploadState === 'saved'" role="status">{{ t('privatePhotoSaved') }}</p>
    <div v-if="originalState !== 'idle'" class="private-photo-original">
      <button type="button" @click="closeOriginal">{{ t('privatePhotoClose') }}</button>
      <p v-if="originalState === 'waiting'" role="status">{{ t('privatePhotoOriginalLoading') }}</p>
      <p v-else-if="originalState === 'error'" role="status">{{ t('privatePhotoOriginalUnavailable') }}</p>
      <img v-else-if="original" :src="original" :alt="t('privatePhotoOriginal')">
    </div>
  </section>
</template>

<style scoped>
.private-photos { margin-block: 1rem; }
.private-photos h3 { margin-bottom: .38rem }
.private-photos-grid { list-style: none; padding: 0; display: grid; grid-template-columns: repeat(auto-fit,minmax(72px,1fr)); gap: .62rem }
.private-photo-thumbnail { display:block; padding:0; width:100%; aspect-ratio:1; overflow:hidden; background:#173b49 }
.private-photo-thumbnail img { display:block; width:100%; height:100%; object-fit:cover }
.private-photos input { max-width:100%; display:block; margin-block:.62rem; }
.private-photo-original img { display:block; max-width:100%; max-height:60vh; object-fit:contain; margin:auto }
</style>

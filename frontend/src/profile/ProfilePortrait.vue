<script setup lang="ts">
import { computed } from 'vue'
import { t } from 'i18next'
import PortraitThumbnail from './PortraitThumbnail.vue'
import { useProfilePortrait, type PortraitContext } from './useProfilePortrait'
const props=defineProps<PortraitContext>()
type Card=NonNullable<PortraitContext['card']>
const emit=defineEmits<{confirmed:[card:Card,treeId:string,viewerPersonId:string],expired:[],denied:[],refresh:[]}>()
const {allowed,state,busy,hasPending,thumbnail,identity,original,originalState,openOriginal,closeOriginal,refreshThumbnail,submit,clear,retry,cancel}=
  useProfilePortrait(()=>props,(card,treeId,viewerId)=>emit('confirmed',card,treeId,viewerId),()=>emit('expired'),()=>emit('denied'),()=>emit('refresh'))
const manual=computed(()=>props.card?.portrait?.state==='manual')
let lastRefresh={identity:'',at:0}
function refreshFailedThumbnail(){
  if(!allowed.value||!identity.value||!manual.value)return
  if(lastRefresh.identity===identity.value&&Date.now()-lastRefresh.at<30000)return
  lastRefresh={identity:identity.value,at:Date.now()}
  void refreshThumbnail()
}
function choose(event:Event){const input=event.target as HTMLInputElement;const file=input.files?.[0];input.value='';if(file)void submit(file)}
</script>
<template>
  <section v-if="allowed" class="profile-portrait" :aria-label="t('profilePortrait')">
    <h3>{{ t('profilePortrait') }}</h3>
    <div class="portrait-frame" :aria-label="t('profilePortraitCurrent')">
      <PortraitThumbnail :url="manual ? thumbnail : undefined" :identity="identity" @unavailable="refreshFailedThumbnail">
        <span aria-hidden="true">{{ Array.from(card?.name || '?')[0] }}</span>
      </PortraitThumbnail>
    </div>
    <button v-if="manual && card?.portrait?.materialId" type="button" @click="openOriginal">{{ t('profilePortraitOriginal') }}</button>
    <button v-if="manual" type="button" @click="refreshThumbnail">{{ t('profilePortraitRefresh') }}</button>
    <label>{{ manual ? t('profilePortraitReplace') : t('profilePortraitAdd') }}
      <input type="file" accept="image/jpeg,image/png,image/gif" :disabled="hasPending||busy" @change="choose">
    </label>
    <button v-if="manual" type="button" :disabled="hasPending||busy" @click="clear">{{ t('profilePortraitClear') }}</button>
    <p v-if="busy" role="status">{{ t('profilePortraitSaving') }}</p>
    <p v-else-if="state==='unknown'" role="status">{{ t('profilePortraitUnknown') }}
      <button type="button" @click="retry">{{ t('profilePortraitRetry') }}</button>
    </p>
    <p v-else-if="state==='unapplied'" role="status">{{ t('profilePortraitUnapplied') }}</p>
    <p v-else-if="state==='conflict'" role="alert">{{ t('profilePortraitConflict') }}</p>
    <p v-else-if="state==='approval'" role="alert">{{ t('profilePortraitApproval') }}
      <button type="button" @click="cancel">{{ t('cancel') }}</button>
    </p>
    <p v-else-if="state==='denied'" role="alert">{{ t('profilePortraitDenied') }}</p>
    <p v-else-if="state==='invalid'" role="status">{{ t('profilePortraitInvalid') }}</p>
    <p v-else-if="state==='saved'" role="status">{{ t('profilePortraitSaved') }}</p>
    <div v-if="originalState!=='idle'" class="portrait-original">
      <button type="button" @click="closeOriginal">{{ t('profilePortraitClose') }}</button>
      <p v-if="originalState==='waiting'" role="status">{{ t('profilePortraitOpening') }}</p>
      <p v-else-if="originalState==='error'" role="status">{{ t('profilePortraitUnavailable') }}</p>
      <img v-else-if="original" :src="original" :alt="t('profilePortraitFull')">
    </div>
  </section>
</template>
<style scoped>
.profile-portrait {margin-block:1rem}
.profile-portrait h3 {margin-bottom:.38rem}
.portrait-frame {width:min(100%, 18rem);aspect-ratio:1.618;overflow:hidden;background:#173b49;border-radius:.62rem;display:grid;place-items:center;font-size:2rem}
.profile-portrait input {max-width:100%;display:block;margin-block:.62rem}
.portrait-original img {display:block;max-width:100%;max-height:60vh;object-fit:contain;margin:auto}
</style>

<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { t } from 'i18next'
import type { operations } from '../record-api'

const props = defineProps<{ feedbackKey: string }>()
type Submission=operations['submitInvitationFeedback']['requestBody']['content']['application/json']
const expanded=ref(false), busy=ref(false), sent=ref(false), finished=ref(false)
const phone=ref(''), message=ref(''), error=ref('')
const saved=ref<Submission>()
let active=true
onBeforeUnmount(()=>{active=false;saved.value=undefined;phone.value='';message.value=''})
async function submit(){
  if(busy.value||sent.value||finished.value)return
  if(!saved.value){
    if(!phone.value.trim()||!message.value.trim())return
    saved.value={feedbackKey:props.feedbackKey,phone:phone.value,message:message.value}
  }
  busy.value=true
  error.value=''
  try{
    const response=await fetch('/api/access/invitation-feedback',{
      method:'POST',cache:'no-store',
      headers:{'X-Rodnik':'1','Content-Type':'application/json'},
      body:JSON.stringify(saved.value),
    })
    if(!active)return
    if(response.status===204){
      sent.value=true;saved.value=undefined;phone.value='';message.value=''
    }else if(response.status===400){
      saved.value=undefined;error.value=t('feedbackInvalid')
    }else if(response.status===403||response.status===409){
      finished.value=true;error.value=t(response.status===409?'feedbackConflict':'feedbackUnavailable')
      saved.value=undefined;phone.value='';message.value=''
    }else error.value=t('feedbackRetry')
  }catch{
    if(active)error.value=t('feedbackRetry')
  }finally{busy.value=false}
}
function close(){
  if(busy.value)return
  expanded.value=false
  phone.value='';message.value='';error.value=''
  // Preserve an uncertain submitted pair in page memory for exact retry.
  if(saved.value){phone.value=saved.value.phone;message.value=saved.value.message}
}
</script>
<template>
  <section class="invitation-feedback" :aria-label="t('feedbackHeading')">
    <p v-if="sent" role="status">{{ t('feedbackSent') }}</p>
    <p v-else-if="finished" role="alert">{{ error }}</p>
    <button v-else-if="!expanded" type="button" @click="expanded=true">{{ t('feedbackHeading') }}</button>
    <form v-else @submit.prevent="submit">
      <p>{{ t('feedbackExplanation') }}</p>
      <label>{{ t('feedbackPhone') }}<input v-model="phone" type="tel" autocomplete="tel" maxlength="64" required :disabled="busy || !!saved"></label>
      <label>{{ t('feedbackMessage') }}<textarea v-model="message" maxlength="4000" required :disabled="busy || !!saved" /></label>
      <p v-if="error" role="alert">{{ error }}</p>
      <button type="submit" :disabled="busy || !phone.trim() || !message.trim()">{{ error && saved ? t('retry') : t('feedbackSend') }}</button>
      <button type="button" :disabled="busy" @click="close">{{ t('cancel') }}</button>
    </form>
  </section>
</template>
<style scoped>
.invitation-feedback, form, label { display:grid; gap:.62em; min-width:0; }
.invitation-feedback { width:min(100%, 30rem); text-align:left; }
input,textarea { width:100%; box-sizing:border-box; padding:.55em; font:inherit; }
textarea { min-height:6em; }
button { font:inherit; padding:.55em; border:0; border-radius:.5em; background:var(--accent); color:#071925; }
button:disabled { opacity:.6; cursor:default; }
p { margin:0; overflow-wrap:anywhere; }
</style>

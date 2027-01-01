<script setup lang="ts">
import { reactive, toRefs } from 'vue'
import { feedbackDraft } from './invitationIssues'
import { t } from 'i18next'
import type { operations } from '../record-api'

const props = defineProps<{ feedbackKey: string, draft?: ReturnType<typeof feedbackDraft> }>()
type Submission=operations['submitInvitationFeedback']['requestBody']['content']['application/json']
const { expanded, busy, sent, finished, phone, message, error, retry } =
  toRefs(props.draft ?? reactive(feedbackDraft()))

async function submit(){
  if(busy.value||sent.value||finished.value||!phone.value.trim()||!message.value.trim())return
  // После обрыва оба поля заблокированы до идентичного повтора.
  const submission: Submission = { feedbackKey: props.feedbackKey, phone: phone.value, message: message.value }
  busy.value=true
  error.value=''
  try{
    const response=await fetch('/api/access/invitation-feedback',{
      method:'POST',cache:'no-store',
      headers:{'X-Rodnik':'1','Content-Type':'application/json'},
      body:JSON.stringify(submission),
    })
    retry.value=false
    if(response.status===204){
      sent.value=true;phone.value='';message.value=''
    }else if(response.status===400){
      error.value=t('feedbackInvalid')
    }else if(response.status===403||response.status===409){
      finished.value=true;error.value=t(response.status===409?'feedbackConflict':'feedbackUnavailable')
      phone.value='';message.value=''
    }else throw new Error()
  }catch{
    retry.value=true
    error.value=t('feedbackRetry')
  }finally{busy.value=false}
}
function close(){
  if(busy.value)return
  expanded.value=false
  if(!retry.value){phone.value='';message.value='';error.value=''}
}
</script>
<template>
  <section class="invitation-feedback" :aria-label="t('feedbackHeading')">
    <p v-if="sent" role="status">{{ t('feedbackSent') }}</p>
    <p v-else-if="finished" role="alert">{{ error }}</p>
    <button v-else-if="!expanded" type="button" @click="expanded=true">{{ t('feedbackHeading') }}</button>
    <form v-else @submit.prevent="submit">
      <p>{{ t('feedbackExplanation') }}</p>
      <label>{{ t('feedbackPhone') }}<input v-model="phone" type="tel" autocomplete="tel" maxlength="64" required :disabled="busy || retry"></label>
      <label>{{ t('feedbackMessage') }}<textarea v-model="message" maxlength="4000" required :disabled="busy || retry" /></label>
      <p v-if="error" role="alert">{{ error }}</p>
      <button type="submit" :disabled="busy || !phone.trim() || !message.trim()">{{ error && retry ? t('retry') : t('feedbackSend') }}</button>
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

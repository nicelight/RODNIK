<script setup lang="ts">
import { t } from 'i18next'
import { textFields, dateFields, fieldLabels, type ProfileFields, type ProfileDate } from './profileFields'
const props = defineProps<{ fields: ProfileFields, disabled:boolean }>()
const precisions = [
  ['day','profilePrecisionDay'],['month','profilePrecisionMonth'],['year','profilePrecisionYear'],['approximateYear','profilePrecisionApproximate'],['range','profilePrecisionRange'],['','profilePrecisionUnknown']
] as const
function precision(key:typeof dateFields[number], value:string) {
  props.fields[key] = value ? {precision:value as ProfileDate['precision'],value:'',...(value==='range'?{end:''}:{})} : null
}
</script>
<template>
  <fieldset :disabled="disabled" class="profile-fields">
    <legend>{{t('profileMainFields')}}</legend>
    <label v-for="key in textFields" :key="key">
      {{ t(fieldLabels[key]) }}
      <textarea v-if="key === 'biography'" :value="fields[key] ?? ''" @input="fields[key] = ($event.target as HTMLTextAreaElement).value || null" />
      <input v-else :value="fields[key] ?? ''" @input="fields[key] = ($event.target as HTMLInputElement).value || null" />
    </label>
    <label>{{t('personGender')}}
      <select :value="fields.gender ?? ''" @change="fields.gender = (($event.target as HTMLSelectElement).value || null) as ProfileFields['gender']">
        <option value="">{{t('profilePrecisionUnknown')}}</option><option value="female">{{t('female')}}</option><option value="male">{{t('male')}}</option>
      </select>
    </label>
    <div v-for="key in dateFields" :key="key">
      <label>{{ t(fieldLabels[key]) }}
        <select :value="fields[key]?.precision ?? ''" @change="precision(key,($event.target as HTMLSelectElement).value)">
          <option v-for="[value,label] in precisions" :key="value" :value="value">{{ t(label) }}</option>
        </select>
      </label>
      <template v-if="fields[key]">
        <label>{{ t('profileDateValue',{field:t(fieldLabels[key])}) }}
          <input v-model="fields[key]!.value" :placeholder="t(fields[key]!.precision === 'day' ? 'profileDateDayPlaceholder' : fields[key]!.precision === 'month' ? 'profileDateMonthPlaceholder' : 'profileDateYearPlaceholder')" />
        </label>
        <label v-if="fields[key]!.precision === 'range'">{{ t('profileDateEnd',{field:t(fieldLabels[key])}) }}
          <input v-model="fields[key]!.end" :placeholder="t('profileDateRangePlaceholder')" />
        </label>
      </template>
    </div>
  </fieldset>
</template>
<style scoped>
.profile-fields { display:grid; gap:.62em; border:1px solid var(--accent-border); padding:.8em; min-width:0; }
label { display:grid; gap:.24em; }
</style>

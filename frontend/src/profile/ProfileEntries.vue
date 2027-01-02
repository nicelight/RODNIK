<script setup lang="ts">
import { t } from 'i18next'
import { sections,sectionKeys,sectionLabels,entryLabels,entryTextKeys,entryDateKeys,type Section,type Entry,type Entries } from './profileEntries'
import type { ProfileDate } from './profileFields'
const props=defineProps<{entries:Entries,disabled:boolean}>()
const precisions=[['','profilePrecisionUnknown'],['day','profilePrecisionDay'],['month','profilePrecisionMonth'],['year','profilePrecisionYear'],['approximateYear','profilePrecisionApproximate'],['range','profilePrecisionRange']]
function append(section:Section){(props.entries[section]??=[]).push({})}
function move(section:Section,from:number,to:number){
 const list=props.entries[section]!
 if(to<0||to>=list.length)return
 list.splice(to,0,list.splice(from,1)[0])
}
function date(row:Entry,key:typeof entryDateKeys[number],precision:string){
 row[key]=precision?{precision:precision as ProfileDate['precision'],value:'',...(precision==='range'?{end:''}:{})}:null
}
</script>
<template>
 <fieldset v-for="section in sections" :key="section" :disabled="disabled" class="profile-entries">
   <legend>{{t(sectionLabels[section])}}</legend>
   <article v-for="(row,index) in entries[section]" :key="row.id??'new-'+index">
     <div class="entry-buttons">
       <button type="button" :disabled="index===0" @click="move(section,index,index-1)" :aria-label="t('profileEntryUp',{section:t(sectionLabels[section]),index:index+1})">↑</button>
       <button type="button" :disabled="index===(entries[section]?.length??0)-1" @click="move(section,index,index+1)" :aria-label="t('profileEntryDown',{section:t(sectionLabels[section]),index:index+1})">↓</button>
       <button type="button" @click="entries[section]!.splice(index,1)">{{t('profileEntryRemove')}}</button>
     </div>
     <template v-for="key in sectionKeys[section]" :key="key">
       <label v-if="entryTextKeys.includes(key as typeof entryTextKeys[number])">
         {{t(entryLabels[key])}}
         <input :value="row[key as typeof entryTextKeys[number]]??''" @input="row[key as typeof entryTextKeys[number]]=($event.target as HTMLInputElement).value||null" />
       </label>
       <template v-else>
         <label>{{t(entryLabels[key])}}
           <select :value="row[key as typeof entryDateKeys[number]]?.precision??''" @change="date(row,key as typeof entryDateKeys[number],($event.target as HTMLSelectElement).value)">
             <option v-for="[value,label] in precisions" :key="value" :value="value">{{t(label)}}</option>
           </select>
         </label>
         <template v-if="row[key as typeof entryDateKeys[number]]">
           <label>{{t('profileDateValue',{field:t(entryLabels[key])})}}<input v-model="row[key as typeof entryDateKeys[number]]!.value" :placeholder="t('profileDateRangePlaceholder')"/></label>
           <label v-if="row[key as typeof entryDateKeys[number]]!.precision==='range'">{{t('profileDateEnd',{field:t(entryLabels[key])})}}<input v-model="row[key as typeof entryDateKeys[number]]!.end" :placeholder="t('profileDateRangePlaceholder')"/></label>
         </template>
       </template>
     </template>
   </article>
   <button type="button" @click="append(section)">{{t('profileEntryAdd',{section:t(sectionLabels[section])})}}</button>
 </fieldset>
</template>
<style scoped>
.profile-entries { display:grid; gap:.62em; border:1px solid var(--accent-border); padding:.8em; min-width:0; }
article { display:grid; gap:.38em; border-bottom:1px solid var(--accent-border); padding-bottom:.62em; }
label {display:grid;gap:.24em}
.entry-buttons {display:flex;gap:.38em;flex-wrap:wrap}
</style>

<template>
  <section class="design-picker" aria-label="界面布局">
    <div class="design-line">
      <h3>界面布局</h3>
      <button class="follow" type="button" :aria-pressed="automatic" @click="set('workspaceLayout', 'auto')">
        <Check v-if="automatic" :size="13" />跟随主题
      </button>
    </div>
    <div class="design-choices">
      <button v-for="option in options" :key="option.id" type="button"
        :data-layout-option="option.id" :aria-pressed="current.layout===option.id" @click="set('workspaceLayout',option.id)">
        <span class="sample"><WorkspaceMiniature :design="preview(option.id)" /></span>
        <span class="caption">{{ layoutNames[option.id] }}<Check v-if="current.layout===option.id" :size="15" /></span>
        <small>{{option.subtitle}}</small>
      </button>
    </div>
    <div class="customize">
      <div v-for="field in fields" :key="field.key" class="design-line">
        <strong>{{field.title}}</strong>
        <div class="segments" role="group" :aria-label="field.title" data-motion-group v-selection-motion="selected(field.key)">
          <button v-for="[id,label] in field.choices" :key="id" type="button"
            :aria-pressed="selected(field.key)===id" @click="set(field.key,id)">{{label}}</button>
        </div>
      </div>
    </div>
  </section>
</template>
<script setup lang="ts">
import { vSelectionMotion } from '../services/selectionMotion'
import { computed } from 'vue'
import { Check } from 'lucide-vue-next'
import WorkspaceMiniature from './WorkspaceMiniature.vue'
import { layoutNames, normalizeDisplayPreferences, resolveWorkspaceDesign, type DisplayPreferences, type WorkspaceLayout } from '../config/displayPreferences'
import type { VisualStyle } from '../config/themePresets'
const props=defineProps<{modelValue:DisplayPreferences; styleId:VisualStyle}>()
const emit=defineEmits<{ 'update:modelValue':[value:DisplayPreferences]; preview:[value:DisplayPreferences] }>()
const options=[
  {id:'island',subtitle:'浮动面板 · 轻盈'},
  {id:'folio',subtitle:'居中书页 · 写作'},
  {id:'studio',subtitle:'紧凑分区 · 多文件'},
  {id:'classic',subtitle:'保留原版布局'},
] as const
const fields=[
  {key:'navigationPosition',title:'主导航',choices:[['top','顶部'],['side','左侧']]},
  {key:'tabPosition',title:'资料库标签',choices:[['top','顶部'],['bottom','底部'],['side','左栏']]},
  {key:'actionLabels',title:'文档操作',choices:[['auto','随布局'],['text','图文'],['icons','图标']]},
] as const
const automatic=computed(()=>props.modelValue.workspaceLayout==='auto')
const current=computed(()=>resolveWorkspaceDesign(props.styleId,props.modelValue))
const selected=(key:typeof fields[number]['key'])=>key==='navigationPosition' ? current.value.position
  : key==='tabPosition' ? current.value.tabs : props.modelValue.actionLabels
const preview=(layout:WorkspaceLayout)=>resolveWorkspaceDesign(props.styleId,{...props.modelValue,workspaceLayout:layout})
function set(key:'workspaceLayout'|'navigationPosition'|'actionLabels'|'tabPosition', value:string){
  const next=normalizeDisplayPreferences({...props.modelValue,[key]:value})
  emit('update:modelValue',next)
  emit('preview',next)
}
</script>
<style scoped>
.design-picker{container-type:inline-size;margin-bottom:24px}
.design-line,.caption,.follow,.segments{display:flex;align-items:center;gap:6px}
.design-line,.caption{justify-content:space-between}
.design-line h3{font-size:15px;margin:0;font-weight:650}
button{font:inherit;font-size:12px;color:var(--theme-text-secondary);border:0;background:none;cursor:pointer}
button:focus-visible{outline:2px solid var(--theme-primary);outline-offset:2px}
.follow{color:var(--theme-primary);padding:5px 9px;border-radius:var(--theme-radius-sm)}
.follow[aria-pressed=true],.follow:hover{background:rgba(var(--theme-primary-rgb),.1)}
.design-choices{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:10px 0 14px}
.design-choices button{display:grid;gap:4px;padding:5px 5px 10px;border:1px solid var(--workspace-border-color);border-radius:var(--theme-radius);text-align:left;background:var(--theme-surface);min-width:0}
.design-choices button:hover{border-color:var(--theme-primary)}
.design-choices button[aria-pressed=true]{border-color:var(--theme-primary);box-shadow:0 0 0 1px var(--theme-primary);background:color-mix(in srgb,var(--theme-primary) 4%,var(--theme-surface))}
.sample{height:clamp(80px,11cqi,116px);border-radius:var(--theme-radius-sm);overflow:hidden}
.caption,small{padding-inline:6px}
.caption{font-size:14px;font-weight:650;color:var(--theme-text);margin-top:3px}
[aria-pressed=true] .caption{color:var(--theme-primary)}
small{font-size:11px}
.customize{display:grid;grid-template-columns:1fr 1.27fr 1fr;gap:8px 20px}
.customize strong{font-size:13px;font-weight:500;white-space:nowrap}
.segments{background:var(--theme-surface-2);border:var(--theme-border);border-radius:var(--theme-radius-sm);padding:2px;gap:2px}
.segments button{min-height:26px;padding-inline:9px;border-radius:max(2px,calc(var(--theme-radius-sm) - 2px))}
.segments button[aria-pressed=true]{background:var(--theme-surface);color:var(--theme-primary);font-weight:600;box-shadow:0 1px 4px #1523431a}
.segments button:hover{color:var(--theme-primary)}
@container(max-width:840px){
  .customize{gap:12px}
  .customize .design-line{flex-direction:column;align-items:stretch}
  .segments button{flex:1 0 auto;padding-inline:5px}
}
@container(max-width:625px){
  .customize{grid-template-columns:1fr;gap:6px}
  .customize .design-line{flex-direction:row;align-items:center}
  .segments button{min-width:54px}
}
@container(max-width:580px){
  .design-choices{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
  .customize{grid-template-columns:minmax(0,1fr)}
  .sample{height:76px}
}
@container(max-width:360px){.segments button{padding-inline:5px;min-width:0}.customize .design-line{flex-wrap:wrap}.design-choices small{display:none}}
</style>

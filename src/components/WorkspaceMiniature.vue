<template>
  <span class="model" :data-model="design.layout" :data-dock="design.position" :data-tabs="design.tabs" aria-hidden="true">
    <span class="window">
      <span class="top"><i/><i/><i/></span>
      <span class="dock"><i/><i/><i/><i/></span>
      <span class="tabs"><i/><i/><i/></span>
      <span class="files"><i/><i/><i/><i/></span>
      <span class="body">
        <span class="tools"><i/><i/><i/><i/><i/></span>
        <span class="page"><b>Aa</b><i/><i/><i/><i/></span>
      </span>
    </span>
  </span>
</template>

<script setup lang="ts">
import type { resolveWorkspaceDesign } from '../config/displayPreferences'
defineProps<{design: ReturnType<typeof resolveWorkspaceDesign>}>()
</script>

<style scoped>
.model {
  --paper:var(--preset-surface,var(--theme-surface));
  --ink:var(--preset-accent,var(--theme-primary));
  --wash:color-mix(in srgb,var(--ink) 12%,var(--paper));
  --line:color-mix(in srgb,var(--ink) 27%,var(--paper));
  --edge:color-mix(in srgb,var(--ink) 50%,var(--paper));
  --dark:color-mix(in srgb,var(--ink) 26%,#161c2b);
  display:grid; place-items:center; width:100%; height:100%; box-sizing:border-box;
  background:linear-gradient(125deg,var(--wash),var(--preset-bg,var(--theme-bg)));
  border-radius:inherit; overflow:hidden;
}
.window {
  width:84%;height:78%;display:grid;grid-template-columns:10% 28% 1fr;
  grid-template-rows:13% 15% 1fr; background:var(--wash);border-radius:5px;
  box-shadow:0 3px 10px #1428481c,0 0 0 1px #17274112;overflow:hidden;
}
i{display:block;background:var(--line);border-radius:2px;flex:none}
.top,.tools,.tabs{display:flex;align-items:center;gap:3px;padding:0 5%;background:var(--paper)}
.top{grid-area:1/1/2/-1;justify-content:flex-end}
.top i,.tools i{width:3px;height:3px;background:var(--edge)}
.tabs{grid-area:2/2/3/4;background:transparent;padding:0 4%}
.tabs i{width:22%;height:43%}
.tabs i:first-child,.dock i:first-child{background:var(--ink)}
.dock{grid-area:2/1/-1/2;display:flex;flex-direction:column;align-items:center;gap:8%;padding:3px 0;background:var(--line)}
.dock i{width:37%;max-width:6px;aspect-ratio:1;background:var(--paper)}
.dock i:last-child{margin-top:auto}
.files{grid-area:3/2/-1/3;display:flex;flex-direction:column;gap:10%;padding:13% 10%}
.files i{width:80%;height:7%;background:var(--edge)}
.files i:nth-child(2){width:100%;height:17%;background:var(--ink)}
.files i:nth-child(3){width:65%;margin-left:14%}
.body{grid-area:3/3/-1/4;background:var(--paper);display:grid;grid-template-rows:19% 1fr}
.tools{border-bottom:1px solid var(--wash)}
.tools i:last-child{margin-left:auto;background:var(--ink);width:12%}
.page{display:flex;flex-direction:column;justify-content:center;gap:8%;padding:2% 14%;min-height:0}
.page b{color:var(--ink);font:700 11px/1 var(--font-sans,sans-serif);text-align:left}
.page i{width:90%;height:6%}
.page i:nth-child(3){width:100%}
.page i:last-child{width:60%}
[data-model=island]{background:radial-gradient(ellipse at 80% 15%,var(--line),transparent 76%),var(--wash)}
[data-model=island] .window{border-radius:8px;background:var(--wash);grid-template-columns:13% 29% 1fr}
[data-model=island] .top{background:transparent}
[data-model=island] .dock{margin:3px;align-self:center;background:var(--paper);border-radius:10px;gap:4px}
[data-model=island] .dock i{width:4px;background:var(--edge)}
[data-model=island] .dock i:first-child{background:var(--ink)}
[data-model=island] .body,[data-model=island] .files{border-radius:5px;background:var(--paper);margin:0 3px 3px 0;overflow:hidden}
[data-model=island] .tabs i{border-radius:10px;height:60%}
[data-model=studio] .window{border-radius:2px}
[data-model=studio] .dock,[data-model=studio] .top{background:var(--dark)}
[data-model=studio] .tabs{gap:1px;padding:0}
[data-model=studio] .tabs i{height:100%;width:27%;border-radius:0}
[data-model=studio] .tabs i:first-child{background:var(--paper);box-shadow:inset 0 2px var(--ink)}
[data-model=studio] .page{padding:0 7%;background:repeating-linear-gradient(to right,transparent 0 20%,var(--wash) 20% 21%),repeating-linear-gradient(transparent 0 24%,var(--wash) 24% 26%)}
[data-model=studio] .page b{display:none}
[data-model=studio] .page i{width:25%;background:var(--edge)}
[data-model=studio] .page i:nth-child(3){width:60%;background:var(--ink)}
[data-model=studio] .page i:last-child{width:42%}
[data-model=folio] .page{width:65%;margin:2px auto 0;box-sizing:border-box;padding:0 7%;background:var(--paper);box-shadow:0 2px 5px #0002}
[data-model=folio] .page b{font-family:Georgia,serif}
[data-model=folio] .body{background:var(--wash)}
[data-model=folio] .files{background:var(--paper)}
[data-model=folio] .files i{height:5%}
[data-model=folio] .tools{margin:0 auto;border-radius:4px}
[data-model=folio] .tabs{background:var(--paper)}
[data-dock=top] .window{grid-template-columns:0 30% 1fr}
[data-dock=top] .top{background:var(--wash)}
[data-dock=top] .dock{grid-area:1/1/2/-1;flex-direction:row;justify-content:space-between;gap:0;width:40%;box-sizing:border-box;padding:0 3%;margin:0;align-self:stretch;border-radius:0;background:var(--line);border-right:1px solid var(--edge)}
[data-dock=top] .dock i{height:3px;width:16%;margin:0;background:var(--edge)}
[data-dock=top] .dock i:first-child{width:25%;height:60%;background:var(--ink)}
[data-dock=top][data-model=studio] .dock{background:var(--dark)}
[data-dock=top][data-model=studio] .dock i:not(:first-child){background:#d8e1ef}
[data-dock=top][data-model=island] .files{margin-left:3px}
[data-tabs=top] .window{grid-template-rows:16% 0 1fr}
[data-tabs=top] .tabs{grid-area:1/1/2/-1;gap:3%;padding:0 22% 0 12%;background:none}
[data-tabs=top][data-dock=top] .tabs{padding-left:43%}
[data-tabs=top] .tabs i{width:29%;height:56%}
[data-tabs=top] .tabs i:first-child{height:82%;align-self:flex-end;background:var(--paper);box-shadow:inset 0 1px var(--ink);border-radius:2px 2px 0 0}
[data-tabs=bottom] .window{grid-template-rows:13% 1fr 15%}
[data-tabs=bottom] .tabs{grid-row:3/4}
[data-tabs=bottom] .files,[data-tabs=bottom] .body{grid-row:2/3}
[data-tabs=side] .window{grid-template-rows:13% 33% 1fr}
[data-tabs=side] .tabs{grid-area:2/2/3/3;flex-direction:column;gap:12%;justify-content:center}
[data-tabs=side] .tabs i{width:75%;height:12%;background:var(--edge);box-shadow:none}
[data-tabs=side] .tabs i:first-child{height:22%;background:var(--ink)}
[data-tabs=side] .body{grid-row:2/4}
[data-tabs=side] .files{border-top:1px solid var(--line)}
@media (prefers-reduced-motion:no-preference){
  body:not([data-motion=reduced]) .page{transition:translate var(--motion-base) var(--ease-emphasized)}
  button:is(:hover,:focus-visible) .model .page{translate:0 -2px}
  button:is(:hover,:focus-visible) [data-model=studio] .page{translate:3px 0}
}
</style>

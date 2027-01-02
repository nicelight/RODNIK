<script setup lang="ts">
import { light, text, leading } from '../../docs/design/rodnik-preferences.json'
import mark from '../../docs/design/rodnik-mark.svg'

const version = import.meta.env.VITE_STAGE_VERSION || 'dev'
</script>

<template>
  <main :style="{ '--light': light / 100, '--text': text + 'px', '--leading': leading / 100 }">
    <h1><img :src="mark" alt="">RODNIK</h1>
    <RouterView />
    <footer><span>Stage</span> {{ version }}</footer>
  </main>
</template>

<style>
@font-face {
  font-family: 'IBM Plex Sans';
  src: url('../../docs/design/IBMPlexSans-Regular.woff2');
  font-display: swap;
}
@font-face {
  font-family: 'IBM Plex Serif';
  src: url('../../docs/design/IBMPlexSerif-Medium.woff2');
  font-weight: 500;
  font-display: swap;
}
:root {
  --honey: #f5d49c;
  --spring: #8ce8db;
  --leaf: #c1e6aa;
  --accent: var(--honey);
}
:root[data-palette=spring] { --accent: var(--spring) }
:root[data-palette=leaf] { --accent: var(--leaf) }
main { --accent-border: color-mix(in srgb, var(--accent) 60%, transparent) }
body {
  margin: 0;
  background: #071925;
  color: #fff7e8;
}
main {
  position: relative;
  isolation: isolate;
  display: grid;
  justify-items: center;
  grid-template-rows: 1fr 3fr auto;
  gap: 1.3rem;
  padding-top: 2rem;
  box-sizing: border-box;
  min-height: 100vh;
  min-height: 100dvh;
}
main::before, main::after {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -1;
}
main::before {
  background: center 38% / cover no-repeat url('../../docs/design/river-tree.webp');
  opacity: var(--light);
}
main::after {
  background: linear-gradient(#02132199, transparent 38%, #02111cd9 86%, #02111cf2);
}
h1 {
  align-self: end;
  display: grid;
  justify-items: center;
  gap: .38em;
  margin: 0;
  font: 500 clamp(24px, 6vmin, 64px)/1 'IBM Plex Serif', serif;
  letter-spacing: .19em;
  text-indent: .19em;
  text-shadow: 0 2px 16px #021321;
}
h1 img { width: 1.235em }
footer {
  align-self: end;
  margin: 0 16px max(4vh, env(safe-area-inset-bottom));
  text-align: center;
  overflow-wrap: anywhere;
  font: 400 14px/1.5 'IBM Plex Sans', sans-serif;
  color: #bdcdd4;
  letter-spacing: .04em;
}
footer span {
  color: var(--accent);
  letter-spacing: .19em;
  text-transform: uppercase;
}
footer span::after {
  content: "";
  display: inline-block;
  width: 4px;
  height: 4px;
  background: currentColor;
  transform: rotate(45deg);
  margin: 0 10px 3px 8px;
}
@media (orientation: portrait) {
  main { grid-template-rows: 38fr 62fr auto }
  main::before { background-image: url('../../docs/design/river-tree-mobile.webp') }
  h1 { font-size: min(8.5vw, 4.5vh) }
}
@media (max-height: 740px) and (orientation: portrait) {
  main { grid-template-rows: auto 1fr auto; gap: .8rem; padding-top: 4vh }
}
main:has(.family-tree) { grid-template-rows: auto 1fr auto; padding-top: 13px; gap: 13px }
main:has(.family-tree) h1 { display: flex; align-items: center; font-size: 24px }
main:has(.family-tree)::after { background: linear-gradient(#021321d9, transparent 20%, transparent 76%, #02111cb8) }
main:has(.family-tree) > section { align-self: center; margin-bottom: 0 }
main:has(.family-tree) footer { margin-bottom: max(8px, env(safe-area-inset-bottom)) }
@media (min-width:900px) { main:has(.person-profile.is-open) { padding-right:38vw; } }
</style>

<template>
  <div class="toolbar-view">
    <div class="toolbar-view-top">
      <slot name="top" />
    </div>
    <div class="toolbar-view-content">
      <slot />
    </div>
    <div v-if="$slots.bottom" class="toolbar-view-bottom">
      <slot name="bottom" />
    </div>
  </div>
</template>

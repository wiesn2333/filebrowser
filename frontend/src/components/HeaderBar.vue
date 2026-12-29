<template>
  <header class="headerbar">
    <div class="headerbar-start">
      <slot name="start" />
    </div>
    <div class="headerbar-title">
      <slot name="title" />
    </div>
    <div class="headerbar-end">
      <slot name="end" />
    </div>
  </header>
</template>

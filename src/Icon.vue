<script setup>
defineProps({ name: String })
</script>
<template>
  <svg
    viewBox="0 0 20 20"
    shape-rendering="crispEdges"
    class="icon"
    stroke="#141414"
    stroke-width="1"
    aria-hidden="true"
  >
    <g
      v-if="name === 'back' || name === 'next'"
      :transform="name === 'next' ? 'translate(20 0) scale(-1 1)' : ''"
    >
      <path d="M1 10L10 2V7H18V13H10V18Z" :fill="name === 'next' ? '#a4ab9f' : '#16b52d'" />
      <path d="M3 10L9 5M10 8H17" stroke="white" />
    </g>
    <g v-else-if="name === 'folder'">
      <path d="M1 17V4H8L10 6H19V17Z" fill="#ffcb34" />
      <path d="M1 7H19V17H1Z" fill="#ffed96" />
      <path stroke="white" d="M2 16V8H18" />
      <path stroke="#947100" d="M2 16H18V8" />
    </g>
    <g v-else-if="name === 'refresh'">
      <path d="M3 1H14L17 4V19H3Z" fill="white" />
      <path stroke="#087f00" fill="#14a209" d="M5 11C4 5 10 2 14 6V3L16 9H10L13 7C9 4 6 7 5 11Z" />
      <path
        fill="#0461c2"
        stroke="#0461c2"
        d="M15 10C16 16 10 19 6 15V18L4 12H10L7 14C11 17 14 14 15 10Z"
      />
    </g>
    <g v-else-if="name === 'people'">
      <g v-for="i of [0, 1]" :key="i" :transform="'translate(' + 8 * i + ' ' + i + ')'">
        <path d="M1 17V12L6 9L11 12V17Z" :fill="i ? '#078973' : '#5151ff'" />
        <path d="M3 8V3H9V8L6 11Z" fill="#fac572" />
        <path d="M2 6V3L4 2H9L10 6L7 4Z" fill="#4b2900" />
      </g>
    </g>
    <g v-else-if="name === 'layout'">
      <path d="M1 2H19V18H1Z" fill="white" />
      <path fill="#000080" d="M2 3H18V6H2Z" stroke="none" />
      <path d="M6 6V17M11 6V17" fill="none" stroke="#777" />
      <path d="M2 7H5V17H2Z" fill="#c0c0c0" stroke="none" />
      <path d="M7 8H10M7 11H10M7 14H10" stroke="#2352a1" />
    </g>
    <g v-else-if="name === 'disk'">
      <path d="M1 12L4 4H16L19 12V17H1Z" fill="#aaa" />
      <path d="M2 12H18L15 5H5Z" stroke="#fff" fill="silver" />
      <path d="M1 12H19V17H1Z" fill="#ddd" />
      <path d="M3 14H10" stroke="black" />
      <path d="M14 14H17V15H14Z" fill="lime" stroke="green" />
    </g>
    <g v-else-if="name === 'tools'">
      <path fill="#999" d="M2 1V6L6 8L15 18L19 15L8 5L7 1H5L6 5H4Z" />
      <path d="M6 13L17 2L18 3L7 14Z" fill="white" />
      <path fill="#cd2222" d="M1 16L7 10L10 13L4 19H2Z" />
    </g>
    <g v-else-if="name === 'app'">
      <path d="M1 12L6 4L11 3L10 7Q21 5 18 13Q16 19 6 18Q0 17 1 12" fill="#e52218" />
      <ellipse cx="9" cy="13" rx="6" ry="4" fill="white" />
      <circle cx="9" cy="13" r="2" fill="black" />
      <path d="M13 2Q18 1 19 6" fill="none" stroke="#fc0" stroke-width="2" />
    </g>
    <g v-else-if="name === 'doc' || name === 'copy'">
      <path v-if="name === 'copy'" d="M1 3H12V16H1Z" fill="#fff" />
      <path fill="white" d="M5 1H14L18 5V19H5Z" />
      <path stroke="#000080" d="M7 7H16M7 10H16M7 13H16M7 16H13" />
    </g>
    <g v-else>
      <path
        d="M10 1L13 7L19 8L14 12L16 19L10 15L4 19L6 12L1 8L8 7Z"
        :fill="name === 'empty' ? 'white' : '#ffd300'"
      />
      <path stroke="white" d="M4 9L9 8L10 4" />
      <path stroke="#aa6700" d="M10 14L14 16L13 12L16 9" />
    </g>
  </svg>
</template>

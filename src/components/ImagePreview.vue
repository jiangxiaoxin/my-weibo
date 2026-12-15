<script setup>
import { onMounted, onUnmounted, reactive, ref } from 'vue'

defineProps({ src: { type: String, required: true } })
const emit = defineEmits(['close'])
const dialog = ref(null)
const viewport = ref(null)
const photo = ref(null)
const scale = ref(1)
const offset = reactive({ x: 0, y: 0 })
const dragging = ref(false)
const minScale = 0.1
const maxScale = 10
let pointer = null
let moved = false

function clampOffset(value, frameSize, imageSize) {
  // Keep a strip of the image visible even after a long drag or a window resize.
  const size = imageSize * scale.value
  const limit = (frameSize + size) / 2 - Math.min(64, frameSize, size)
  return Math.max(-limit, Math.min(limit, value))
}

function panTo(x, y) {
  offset.x = clampOffset(x, viewport.value.clientWidth, photo.value.offsetWidth)
  offset.y = clampOffset(y, viewport.value.clientHeight, photo.value.offsetHeight)
}

function zoom(factor, x = 0, y = 0) {
  const next = Math.max(minScale, Math.min(maxScale, scale.value * factor))
  const ratio = next / scale.value
  scale.value = next
  // The image point under the cursor stays fixed as the scale changes.
  panTo(x + (offset.x - x) * ratio, y + (offset.y - y) * ratio)
  if (pointer) moved = true
}

function wheel(event) {
  const rect = viewport.value.getBoundingClientRect()
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1
  const delta = Math.max(-240, Math.min(240, event.deltaY * unit))
  zoom(
    1.2 ** (-delta / 100),
    event.clientX - rect.left - rect.width / 2,
    event.clientY - rect.top - rect.height / 2,
  )
}

function startDrag(event) {
  if (!event.isPrimary || event.button !== 0) return
  viewport.value.setPointerCapture(event.pointerId)
  pointer = { id: event.pointerId, x: event.clientX, y: event.clientY }
  dragging.value = true
  moved = false
}

function drag(event) {
  if (pointer?.id !== event.pointerId) return
  const dx = event.clientX - pointer.x
  const dy = event.clientY - pointer.y
  if (!moved && Math.hypot(dx, dy) < 3) return
  moved = true
  panTo(offset.x + dx, offset.y + dy)
  pointer.x = event.clientX
  pointer.y = event.clientY
}

function stopDrag(event) {
  if (pointer?.id !== event.pointerId) return
  pointer = null
  dragging.value = false
}

function reset() {
  scale.value = 1
  panTo(0, 0)
}

const observer = new ResizeObserver(() => panTo(offset.x, offset.y))
onMounted(() => {
  dialog.value.showModal()
  observer.observe(viewport.value)
  observer.observe(photo.value)
})
onUnmounted(() => observer.disconnect())
</script>

<template>
  <dialog
    ref="dialog"
    class="raised viewer"
    aria-label="图片预览"
    @close="emit('close')"
    @click.self="dialog.close()"
  >
    <header class="title">
      图片预览
      <button
        type="button"
        class="close"
        aria-label="关闭图片"
        title="关闭"
        @click="dialog.close()"
      ></button>
    </header>
    <div class="inset">
      <div
        ref="viewport"
        class="viewport"
        :class="{ dragging }"
        @wheel.prevent.stop="wheel"
        @pointerdown="startDrag"
        @pointermove="drag"
        @pointerup="stopDrag"
        @pointercancel="stopDrag"
        @lostpointercapture="stopDrag"
        @click="!moved && dialog.close()"
      >
        <img
          ref="photo"
          :src="src"
          alt="微博配图"
          draggable="false"
          :style="{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})` }"
        />
      </div>
    </div>
    <div class="tools">
      <span>拖动平移　滚轮缩放</span>
      <button
        type="button"
        aria-label="缩小"
        title="缩小"
        :disabled="scale <= minScale"
        @click="zoom(1 / 1.2)"
      >
        −
      </button>
      <output aria-label="缩放比例">{{ Math.round(scale * 100) }}%</output>
      <button
        type="button"
        aria-label="放大"
        title="放大"
        :disabled="scale >= maxScale"
        @click="zoom(1.2)"
      >
        +
      </button>
      <button type="button" @click="reset">复位</button>
    </div>
  </dialog>
</template>

<style scoped>
.viewer {
  overflow: hidden;
  overscroll-behavior: contain;
}
.viewport {
  display: grid;
  place-items: center;
  min-width: min(max(380px, 24rem), 90vw);
  min-height: 160px;
  overflow: clip;
  touch-action: none;
  cursor: grab;
}
.dragging {
  cursor: grabbing;
}
img {
  display: block;
  max-width: 90vw;
  max-height: min(82vh, 100vh - 80px - 2.5rem);
}
.tools {
  display: flex;
  align-items: center;
  gap: 4px;
}
.inset {
  margin: 4px 0;
}
.tools span {
  flex: 1;
  padding: 4px 8px;
  box-shadow: var(--down);
}
output {
  width: max(54px, 3.5rem);
  text-align: center;
  font-variant-numeric: tabular-nums;
}
</style>

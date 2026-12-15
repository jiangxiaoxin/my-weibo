<script setup>
import { ref } from 'vue'
import { checkImageSize, imageType, maxImages } from '../../electron/image-format.mjs'
import { reader } from '../reader.js'
import Icon from '../Icon.vue'
import ImagePreview from './ImagePreview.vue'

defineProps({ editing: Boolean })
defineEmits(['remove'])
const images = defineModel({ type: Array, required: true })
const { busy, run, demo } = reader()
const picker = ref(null)
const preview = ref('')

async function readPicture(file) {
  checkImageSize(file.size)
  const bytes = new Uint8Array(await file.arrayBuffer())
  const type = imageType(bytes)
  // Keep the exact bytes reviewed by the user even if the original file later changes.
  const src = `data:${type};base64,${bytes.toBase64()}`
  const photo = new Image()
  photo.src = src
  await photo.decode()
  return { name: file.name, src }
}

function choose(event) {
  const files = Array.from(event.target.files)
  event.target.value = ''
  if (!files.length) return
  run(async () => {
    if (files.length + images.value.length > maxImages)
      throw Error(
        `每条微博最多添加 ${maxImages} 张图片，还能添加 ${maxImages - images.value.length} 张。`,
      )
    const added = []
    for (const file of files) {
      try {
        added.push(await readPicture(file))
      } catch (e) {
        const reason = e instanceof DOMException ? '读取失败，请检查文件是否完整' : e.message
        throw Error(`「${file.name}」${reason}。本次选择的图片未添加。`)
      }
    }
    images.value = [...images.value, ...added]
  })
}
</script>

<template>
  <div v-if="editing || images.length" class="attachments">
    <div v-if="editing" class="picker">
      <input
        ref="picker"
        type="file"
        hidden
        multiple
        accept=".jpg,.jpeg,.png,.gif"
        @change="choose"
      />
      <button
        type="button"
        :disabled="busy || images.length >= maxImages"
        title="从电脑选择 .jpg、.jpeg、.png 或 .gif 图片"
        @click="picker.click()"
      >
        <Icon name="folder" />添加图片
      </button>
      <span role="status">{{
        busy ? '正在读取图片…' : `已选 ${images.length} / ${maxImages} 张　每张最多 10 兆字节`
      }}</span>
    </div>
    <div v-else role="status">
      {{
        busy && !demo ? '正在上传图片并发布，请稍候…' : `共 ${images.length} 张配图，点击可查看大图`
      }}
    </div>
    <div v-if="images.length" class="thumbnails">
      <div v-for="(photo, i) in images" :key="i" class="tile">
        <button
          type="button"
          class="thumb inset"
          :title="photo.name"
          :disabled="busy"
          @click="preview = photo.src"
        >
          <img :src="photo.src" :alt="`查看第 ${i + 1} 张图片`" />
        </button>
        <button
          v-if="editing"
          type="button"
          class="remove"
          :disabled="busy"
          :aria-label="`移除第 ${i + 1} 张图片`"
          title="移除图片"
          @click="$emit('remove', i)"
        >
          ×
        </button>
      </div>
    </div>
    <ImagePreview v-if="preview" :src="preview" @close="preview = ''" />
  </div>
</template>

<style scoped>
.attachments {
  margin: 6px 0 12px;
}
.picker,
.picker button {
  display: flex;
  align-items: center;
  gap: 8px;
}
.picker button {
  gap: 5px;
  padding: 4px 9px;
}
.picker span {
  color: var(--muted);
}
.thumbnails {
  margin-top: 8px;
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 6px;
}
.tile {
  position: relative;
}
.thumb,
.thumb img {
  width: 100%;
  display: block;
  aspect-ratio: 1;
  object-fit: contain;
  cursor: zoom-in;
}
.remove {
  position: absolute;
  right: 0;
  top: 0;
  width: 20px;
  height: 20px;
  padding: 0;
  font:
    bold 16px/20px Tahoma,
    sans-serif;
}
</style>

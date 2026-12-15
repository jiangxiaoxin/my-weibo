<script setup>
import { ref, watch } from 'vue'
import { reader } from '../reader.js'
import Icon from '../Icon.vue'
const { dlg, me, demo, signText, resetWidths, hasCustomWidths, prefs, ring } = reader()
const emit = defineEmits(['account'])
const cacheLabel = ref('')
const clearing = defineModel('clearing')
const settingsNote = ref('')

watch(
  () => dlg.value?.type,
  async (type) => {
    if (type !== 'settings') return
    settingsNote.value = ''
    cacheLabel.value = '正在计算…'
    const current = dlg.value
    try {
      const result = await window.desktop.request('cacheSize')
      if (dlg.value === current && !clearing.value)
        cacheLabel.value = result.error ? '暂时无法读取' : sizeLabel(result.value)
    } catch {
      cacheLabel.value = '暂时无法读取'
    }
  },
  { immediate: true },
)
function sizeLabel(bytes) {
  if (!bytes) return '0 字节'
  return bytes < 1024 * 1024
    ? Math.ceil(bytes / 1024) + ' 千字节'
    : (bytes / 1024 / 1024).toFixed(1) + ' 兆字节'
}
async function clearCache() {
  clearing.value = true
  try {
    const result = await window.desktop.request('clearCache')
    if (result.error) throw Error(result.error)
    cacheLabel.value = sizeLabel(result.value)
    settingsNote.value = '缓存已清理，登录状态和本地分组已保留。'
  } catch {
    settingsNote.value = '缓存清理失败，请稍后重试。'
  } finally {
    clearing.value = false
  }
}

defineExpose({ clearCache })
</script>
<template>
  <div v-show="dlg.stage === 'edit'" class="settings">
    <fieldset>
      <legend>微博账号</legend>
      <div class="setting-row">
        <img class="avatar" alt="" :src="me.avatar || './cat.svg'" />
        <div>
          <strong :title="me.name">{{ me.name }}</strong>
          <span>{{ demo ? '演示模式，操作不会同步' : '已登录，收藏与微博同步' }}</span>
        </div>
        <button type="button" :disabled="clearing" @click="emit('account')">
          {{ signText }}
        </button>
      </div>
    </fieldset>
    <fieldset>
      <legend>阅读窗口</legend>
      <div class="reading-options">
        <label
          >主题
          <select v-model="prefs.theme">
            <option value="system">跟随系统</option>
            <option value="light">浅色</option>
            <option value="dark">深色</option>
          </select>
        </label>
        <label
          >字号
          <select v-model="prefs.fontSize">
            <option value="default">默认</option>
            <option value="large">大</option>
            <option value="extra-large">超大</option>
          </select>
        </label>
        <label
          >关闭窗口
          <select v-model="prefs.tray">
            <option :value="true">最小化到托盘</option>
            <option :value="false">退出应用</option>
          </select>
        </label>
      </div>
      <div class="setting-row">
        <Icon name="layout" />
        <div>
          <strong>三栏布局</strong>
          <span>拖动分隔线可调整各栏宽度。</span>
        </div>
        <button type="button" :disabled="!hasCustomWidths" @click="resetWidths">重置栏宽</button>
      </div>
    </fieldset>
    <fieldset>
      <legend>动态与消息</legend>
      <label
        >自动刷新
        <select v-model="prefs.interval">
          <option :value="0">关闭</option>
          <option v-for="n in [1, 3, 5, 10, 15, 30]" :key="n" :value="n">每 {{ n }} 分钟</option>
        </select></label
      >
      <label><input type="checkbox" v-model="prefs.sound" />消息提示音</label>
      <div class="volume">
        <label
          >音量 <input type="range" min="0" max="100" v-model.number="prefs.volume" />
          {{ prefs.volume }}%</label
        >
        <button type="button" @click="ring">试听</button>
      </div>
    </fieldset>
    <fieldset>
      <legend>本机存储</legend>
      <div class="setting-row">
        <Icon name="disk" />
        <div>
          <strong>网页缓存　{{ cacheLabel }}</strong
          ><span>清理不会退出账号或删除分组。</span>
        </div>
        <button type="button" @click="dlg.stage = 'cache'" :disabled="clearing">
          {{ clearing ? '清理中…' : '清理缓存' }}
        </button>
      </div>
    </fieldset>
    <div class="settings-note" role="status">
      {{ settingsNote || '收藏分组仅保存在这台电脑上。' }}
    </div>
  </div>
</template>
<style scoped>
.settings {
  display: grid;
  gap: 12px;
  grid-template-columns: minmax(0, 1fr);
}
.settings fieldset {
  border: 2px groove #eee;
  margin: 0;
  min-width: 0;
  padding: 10px 12px 13px;
}
.settings legend {
  padding: 0 6px;
}
.reading-options {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 12px;
  margin-bottom: 12px;
}
.reading-options label {
  display: flex;
  align-items: center;
  gap: 4px;
}
.reading-options select {
  margin-right: 0;
}
.setting-row {
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr) max(92px, 4rem + 26px);
  align-items: center;
  gap: 12px;
}
.setting-row .avatar {
  width: 44px;
  height: 44px;
}
.setting-row .icon {
  width: 32px;
  height: 32px;
  justify-self: center;
}
.setting-row strong {
  display: block;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin-bottom: 2px;
}
.setting-row span,
.settings-note {
  color: var(--ink);
}
.settings-note {
  padding: 0 3px;
}
.setting-row button,
.buttons button {
  min-height: 29px;
  padding: 4px 12px;
}
@media (max-height: 720px) {
  .settings {
    gap: 4px;
    line-height: 1.35;
  }
  .settings fieldset {
    padding-block: 4px 6px;
  }
  .reading-options {
    margin-bottom: 6px;
  }
}

select {
  margin-right: 12px;
  padding: 2px;
}
.volume {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 8px;
}
.volume input {
  vertical-align: middle;
  box-shadow: none;
  background: none;
}

select {
  color: inherit;
  font: inherit;
  background: var(--paper);
}
</style>

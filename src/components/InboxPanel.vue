<script setup>
import { reader } from '../reader.js'
import { categories } from '../features/updates.js'
import { time } from '../data.js'
import { ref, computed } from 'vue'
const { inbox, inboxNote, dlg, seen, readMessage, counts, syncing, sync, total } = reader()
const tab = ref(dlg.value.tab || 0)
function askMarkAll() {
  dlg.value.ids = inbox.value.filter((m) => !seen.value.has(m.id)).map((m) => m.id)
  dlg.value.stage = 'readAll'
}
let restored = false
function setScroll(el) {
  if (!el || restored) return
  el.scrollTop = dlg.value.top || 0
  restored = true
}
const items = computed(() => inbox.value.filter((m) => m.category === tab.value))
</script>
<template>
  <div class="inbox">
    <div class="filters">
      <button
        v-for="(name, i) in categories"
        :key="i"
        type="button"
        :class="{ active: i === tab }"
        @click="tab = i"
      >
        {{ name }} ({{ counts[i] }})
      </button>
    </div>
    <div class="inset messages" :ref="setScroll">
      <p v-if="inboxNote" role="alert">{{ inboxNote }}</p>
      <p v-if="!items.length" class="empty">{{ syncing ? '读取消息中…' : '暂无消息' }}</p>
      <button
        type="button"
        class="bare message"
        v-for="m in items"
        :key="m.id"
        @click="readMessage(m, tab, $event.currentTarget.parentElement.scrollTop)"
      >
        <b class="read-label" :class="{ unread: !seen.has(m.id) }">{{ m.user.name }}</b>　{{
          time(m.date)
        }}<br />{{ m.text }}
        <span>{{
          m.post ? '@' + m.post.user.name + '　' + m.post.text.slice(0, 70) : '相关微博不可见'
        }}</span>
      </button>
    </div>
    <div class="filters">
      <button type="button" :disabled="syncing" @click="sync">刷新消息</button>
      <button type="button" :disabled="!total" @click="askMarkAll">全部标为已读</button>
    </div>
  </div>
</template>
<style scoped>
.messages {
  height: min(45vh, 420px);
  overflow: auto;
}
.message {
  display: block;
  white-space: normal;
  text-align: left;
  padding: 10px;
  width: 100%;
  border-bottom: 1px dotted #999;
  line-height: 1.75;
}
.message:hover {
  color: white;
  background: var(--blue);
}
.message span {
  display: block;
  opacity: 0.85;
}
.filters {
  display: flex;
  gap: 4px;
  margin: 5px 0;
}
</style>

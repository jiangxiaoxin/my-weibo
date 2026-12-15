<script setup>
import { ref, computed, watch, provide, nextTick } from 'vue'
import { readerKey, useReader } from './reader'
import WindowTools from './components/WindowTools.vue'
import SideTree from './components/SideTree.vue'
import PostList from './components/PostList.vue'
import PostDetail from './components/PostDetail.vue'
import ReaderDialog from './components/ReaderDialog.vue'
import ImagePreview from './components/ImagePreview.vue'
import { hasDraft } from './features/compose.js'
const ctx = useReader()
const {
  demo,
  me,
  v,
  error,
  dlg,
  run,
  account,
  ask,
  load,
  profile,
  favorite,
  link,
  status,
  label,
  rows,
  updated,
} = ctx
const defaultWidths = [18, 32]
const menu = ref(null),
  image = ref(''),
  left = ref(defaultWidths[0]),
  middle = ref(defaultWidths[1])
const win = (action) => window.desktop?.window(action)
const popupMenu = ref(null)

const hasCustomWidths = computed(
  () => left.value !== defaultWidths[0] || middle.value !== defaultWidths[1],
)

const sign = () => (demo.value ? run(() => account('login')) : ask('logout'))
const signText = computed(() => (demo.value ? '扫码登录' : '退出登录'))
const refresh = () => run(() => load())

const folderActions = (g) => [
  ['新建分组', () => ask('new')],
  ['重命名分组', () => ask('rename', null, g), !g],
  ['删除分组', () => ask('delete', null, g), !g],
]

async function popup(e, items, anchor = false) {
  const b = e.currentTarget.getBoundingClientRect()
  menu.value = { items, x: anchor ? b.left : e.clientX, y: anchor ? b.bottom : e.clientY }
  await nextTick()
  if (!popupMenu.value) return
  menu.value.x = Math.min(menu.value.x, innerWidth - popupMenu.value.offsetWidth - 4)
  menu.value.y = Math.min(menu.value.y, innerHeight - popupMenu.value.offsetHeight - 4)
}
function more(e, item) {
  popup(e, [
    [item.fav ? '取消收藏' : '收藏', () => favorite(item)],
    ['整理收藏', () => ask('assign', item), !item.fav],
    ['查看用户微博', () => profile(item.user)],
    ['复制链接', () => link('copy', item), demo.value],
    ['拉黑该用户', () => ask('block', item), item.user.id === me.value.id],
  ])
}
function drag(e, side) {
  const el = e.currentTarget
  el.setPointerCapture(e.pointerId)
  el.onpointermove = (evt) => {
    const x = (evt.clientX / innerWidth) * 100
    if (side === 1) left.value = Math.max(16, Math.min(25, 62 - middle.value, x))
    else middle.value = Math.max(29, Math.min(62 - left.value, x - left.value))
  }
  el.onlostpointercapture = () => (el.onpointermove = null)
}
function resetWidths() {
  ;[left.value, middle.value] = defaultWidths
}

function broken(e) {
  if (e.target.classList.contains('avatar')) e.target.src = './cat.svg'
  else e.target.alt = '图片暂不可用，请查看原文'
}

watch(
  () => hasDraft(dlg.value),
  (dirty) => win(dirty ? 'dirty' : 'clean'),
)
provide(readerKey, {
  ...ctx,
  win,
  resetWidths,
  hasCustomWidths,
  sign,
  signText,
  refresh,
  folderActions,
  popup,
  more,
})
</script>
<template>
  <div class="window raised" @click="menu = null" @contextmenu.prevent @error.capture="broken">
    <WindowTools />
    <div class="notice" v-if="error && !dlg" role="alert">
      {{ error }}
      <button v-if="demo" @click="run(() => account('retry'))">重试识别</button>
      <button v-else @click="refresh">重新加载</button>
      <button @click="run(() => account('login'))">重新扫码</button
      ><button @click="error = ''">关闭</button>
    </div>
    <main :style="{ gridTemplateColumns: left + '% 5px ' + middle + '% 5px minmax(0,1fr)' }">
      <SideTree />
      <div class="split" @pointerdown="drag($event, 1)" />
      <PostList />
      <div class="split" @pointerdown="drag($event, 2)" />
      <PostDetail @preview="image = $event" />
    </main>
    <footer>
      <span>{{ demo ? '演示模式 · ' : '' }}{{ status }}</span
      ><span>{{ label }}</span
      ><span>{{
        v.kind === 'friends' ? v.friends.length + ' 个账号' : '已加载 ' + rows.length + ' 条微博'
      }}</span
      ><span>最后刷新 {{ updated }}</span>
    </footer>
    <div
      v-if="menu"
      ref="popupMenu"
      class="menu raised"
      :style="{ left: menu.x + 'px', top: menu.y + 'px' }"
    >
      <button
        v-for="[name, fn, disabled] in menu.items"
        :key="name"
        :disabled="disabled"
        @click="fn()"
      >
        {{ name }}
      </button>
    </div>

    <ReaderDialog v-if="dlg" :key="dlg.type" />
    <ImagePreview v-if="image" :src="image" @close="image = ''" />
  </div>
</template>

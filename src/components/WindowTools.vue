<script setup>
import { reader } from '../reader.js'
import Icon from '../Icon.vue'
import { ref, computed } from 'vue'
const {
  favorite,
  demo,
  query,
  busy,
  past,
  future,
  group,
  selected: p,
  ask,
  history,
  find,
  go,
  run,
  account,
  refresh,
  sign,
  signText,
  popup,
  folderActions,
  win,
} = reader()
const appIcon = ref('')
window.desktop?.request('appIcon').then((result) => {
  appIcon.value = result.value
})
const maximized = ref(false)
window.desktop?.onMaximized?.((value) => {
  maximized.value = value
})
const menus = computed(() => ({
  文件: [
    [signText.value, sign],
    ['关闭窗口', () => win('close')],
    ['退出应用', () => win('quit')],
  ],
  查看: [
    ['我的关注', () => go('home')],
    ['我的收藏', () => go('favorites')],
    ['刷新', refresh],
  ],
  收藏: [
    ['整理当前收藏', () => ask('assign', p.value), !p.value?.fav],
    ...folderActions(group.value),
  ],
  工具: [
    ['设置', () => ask('settings')],
    ['重新扫码', () => run(() => account('login'))],
  ],
  帮助: [
    ['升级与卸载', () => ask('maintenance')],
    ['关于微博 98', () => ask('about')],
  ],
}))
</script>
<template>
  <header class="title" @dblclick="win('maximize')">
    <img v-if="appIcon" alt="" class="icon" :src="appIcon" /><Icon v-else name="app" /> 微博 98
    {{ demo ? '— 演示模式' : '' }}
    <div class="controls" @dblclick.stop>
      <button class="minimize" title="最小化" aria-label="最小化" @click="win('minimize')"></button>
      <button
        :class="maximized ? 'restore' : 'maximize'"
        :title="maximized ? '还原' : '最大化'"
        aria-label="最大化或还原"
        @click="win('maximize')"
      ></button>
      <button class="close" title="关闭" aria-label="关闭" @click="win('close')"></button>
    </div>
  </header>
  <nav>
    <button v-for="(items, name) in menus" :key="name" @click.stop="popup($event, items, true)">
      {{ name }}
    </button>
  </nav>
  <div class="toolbar">
    <button :disabled="!past.length" @click="history()"><Icon name="back" />后退</button>
    <button :disabled="!future.length" @click="history(true)"><Icon name="next" />前进</button><i />
    <button @click="ask('publish')"><Icon name="doc" />发微博</button
    ><button @click="refresh"><Icon name="refresh" />刷新</button>
    <button :disabled="!p" @click="favorite(p)">
      <Icon name="star" />{{ p?.fav ? '取消收藏' : '收藏' }}
    </button>
    <button :disabled="!p?.fav" @click="ask('assign', p)"><Icon name="folder" />整理收藏</button
    ><i />
    <button @click="ask('settings')"><Icon name="tools" />设置</button>
    <form @submit.prevent="find">
      <label for="search">搜索</label
      ><input
        type="search"
        id="search"
        v-model="query"
        title="搜索已加载的作者和正文"
        @input="!query && find()"
      /><button>查找</button>
    </form>
    <button v-if="demo" class="login" :disabled="busy" @click="sign">扫码登录</button>
  </div>
</template>
<style scoped>
.toolbar {
  border-top: 1px solid #888;
  box-shadow: inset 0 1px white;
  padding: 4px 6px;
  gap: 2px;
}
.toolbar > button:not(.login) {
  display: grid;
  justify-items: center;
  gap: 1px;
  min-width: 53px;
  padding: 3px 7px;
}
.toolbar > button:not(.login):enabled:hover:not(:active) {
  box-shadow: var(--up);
}
.toolbar .icon {
  width: 24px;
  height: 24px;
}
.toolbar i {
  height: 42px;
  border-left: 1px solid gray;
  border-right: 1px solid white;
  margin: 0 6px;
}
.toolbar form {
  margin-left: auto;
  gap: 8px;
}
.toolbar input {
  width: clamp(130px, 18vw, 330px);
  padding: 4px 6px;
}
.login {
  margin-left: 10px;
  font-weight: bold;
}
</style>

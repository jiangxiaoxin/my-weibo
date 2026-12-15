<script setup>
import { reader } from '../reader.js'
import Icon from '../Icon.vue'
import { computed } from 'vue'
const {
  me,
  demo,
  groups,
  v,
  expanded,
  ask,
  go,
  sign,
  profile,
  popup,
  folderActions,
  total,
  sync,
  pendingHome,
} = reader()
function showInbox(){ask('inbox');sync()}
const folders = computed(() => [
  { id: '', name: '全部收藏' },
  { id: 'none', name: '未分组' },
  ...groups.value,
])
</script>
<template>
  <section>
    <h2>导航</h2>
    <div class="inset tree">
      <button class="me" @click="demo ? sign() : profile(me)">
        <img class="avatar" :src="me.avatar || './cat.svg'" alt="" /><span :title="me.name">{{
          me.name
        }}</span>
      </button>
      <hr />
      <button class="node" @click="go('home')">
        <Icon name="people" /><span :class="{ active: v.kind === 'home' }"
          >我的关注{{ pendingHome || v.pending.length ? ' ●' : '' }}</span
        >
      </button>
      <button
        class="node"
        @click="showInbox"
      >
        <Icon name="doc" /><span>消息中心{{ total ? ' (' + total + ')' : '' }}</span>
      </button>
      <button class="node" @click="go('friends', '', me)">
        <Icon name="people" /><span>关注列表</span>
      </button>
      <div class="root">
        <button
          class="toggle"
          :aria-label="expanded ? '收起收藏' : '展开收藏'"
          @click="expanded = !expanded"
        >
          {{ expanded ? '−' : '+' }}
        </button>
        <button
          class="node"
          @click="go('favorites')"
          @contextmenu.stop.prevent="popup($event, folderActions())"
        >
          <Icon name="star" />我的收藏
        </button>
        <button class="plus" title="新建分组" @click="ask('new')">+</button>
      </div>
      <div v-if="expanded" class="branches">
        <button
          v-for="(g, i) in folders"
          :key="g.id"
          class="node folder"
          @click="go('favorites', g.id)"
          @contextmenu.stop.prevent="popup($event, folderActions(i > 1 ? g : null))"
        >
          <Icon name="folder" /><span
            :title="g.name"
            :class="{ active: v.kind === 'favorites' && v.group === g.id }"
            >{{ g.name }}</span
          >
        </button>
      </div>
    </div>
  </section>
</template>
<style scoped>
.tree {
  padding: 6px;
  font-size: calc(1rem + 1px);
}
.me {
  display: block;
  max-width: 100%;
  margin: 8px auto;
  background: none;
  box-shadow: none;
  font-weight: bold;
}
.me span {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
}
.me .avatar {
  display: block;
  width: 80px;
  height: 80px;
  margin: 0 auto 6px;
  image-rendering: pixelated;
}
hr {
  border: 0;
  border-top: 1px solid gray;
  border-bottom: 1px solid white;
  margin: 10px 5px;
}
.node {
  padding: 3px 0;
  gap: 4px;
  min-width: 0;
}
.node span {
  padding: 1px 3px;
  text-overflow: ellipsis;
  overflow: hidden;
}
.tree > .node {
  --indent: clamp(0px, 100% - 6em - 30px, 23px);
  margin-left: var(--indent);
  max-width: calc(100% - var(--indent));
}
.node:hover span:not(.active) {
  text-decoration: underline;
}
.node .icon {
  height: 20px;
  width: 20px;
}
.root {
  margin-top: 4px;
}
.toggle {
  margin: 0 6px 0 4px;
  background: var(--paper);
  border: 1px solid gray;
  padding: 0;
  box-shadow: none;
  line-height: 11px;
  font-size: 13px;
  width: 13px;
}
.plus {
  margin-left: auto;
  width: 24px;
  height: max(24px, 1.5rem);
  padding: 1px;
}
.branches {
  margin-left: clamp(0px, 100% - 4em - 50px, 32px);
}
.folder {
  width: 100%;
  height: calc(2rem + 2px);
  position: relative;
  padding-left: 17px;
}
.folder:before,
.folder:after {
  content: '';
  position: absolute;
  left: 0;
  top: 0;
  border-left: 1px dotted #555;
  height: 100%;
}
.folder:last-child:before {
  height: 50%;
}
.folder:after {
  width: 16px;
  height: 0;
  border-top: 1px dotted #555;
  top: 50%;
}
</style>

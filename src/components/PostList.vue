<script setup>
import { reader } from '../reader.js'
import Icon from '../Icon.vue'
import { time } from '../data.js'

const {
  me,
  v,
  list,
  rows,
  selected: p,
  profile,
  history,
  follow,
  go,
  more,
  run,
  load,
  busy,
  favorite,
  reveal,
  seen,
  error,
} = reader()
</script>
<template>
  <section>
    <h2>{{ v.kind === 'friends' ? '关注列表' : '微博列表' }}</h2>
    <button v-if="v.pending.length" @click="reveal">
      有 {{ v.pending.length }} 条新微博，点击查看
    </button>
    <div v-if="v.author" class="person profile">
      <button @click="history()">后退</button><strong>{{ v.author.name }}</strong>
      <button v-if="v.kind === 'profile'" @click="go('friends', '', v.author)">关注列表</button>
      <button v-if="v.author.id !== me.id" @click="follow(v.author)">
        {{ v.author.following ? '取消关注' : '关注' }}
      </button>
      <small v-if="v.author.intro">{{ v.author.intro }}</small>
    </div>
    <div class="inset scroll" ref="list">
      <template v-if="v.kind === 'friends'">
        <button
          class="friend bare"
          v-for="u in v.friends.filter((u) => u.name.includes(v.query))"
          :key="u.id"
          @click="profile(u)"
        >
          <img class="avatar" :src="u.avatar || './cat.svg'" /><span>{{ u.name }}</span>
        </button>
        <p v-if="!v.friends.length && !error" class="empty">
          {{ busy ? '正在加载…' : '暂无可见的关注账号' }}
        </p>
        <button class="load" v-if="v.cursor" @click="run(() => load(true))" :disabled="busy">
          加载更多账号
        </button> </template
      ><template v-else>
        <article
          v-for="item in rows"
          :key="item.id"
          :class="{ active: p === item }"
          @click="v.mid = item.id"
          @contextmenu.stop.prevent="more($event, item)"
        >
          <button
            class="bare"
            :title="'查看 ' + item.user.name + ' 的微博'"
            @click.stop="profile(item.user)"
          >
            <img class="avatar" :src="item.user.avatar || './cat.svg'" />
          </button>
          <div class="preview">
            <div>
              <b class="read-label" :class="{ unread: !seen.has(item.id) }">{{
                item.user.name
              }}</b><time>{{ time(item.date) }}</time>
            </div>
            <span>{{ item.text || item.quote?.text }}</span>
          </div>
          <button
            class="bare star"
            :title="item.fav ? '取消收藏' : '收藏'"
            @click.stop="favorite(item)"
          >
            <Icon :name="item.fav ? 'star' : 'empty'" />
          </button>
          <button class="more" title="更多操作" @click.stop="more($event, item)">···</button>
        </article>
        <p v-if="!rows.length" class="empty">
          {{ busy ? '正在读取…' : v.query || v.cursor ? '已加载的内容中没有匹配结果' : '暂无微博' }}
        </p>
        <button class="load" v-if="v.cursor" @click="run(() => load(true))" :disabled="busy">
          加载更多微博
        </button></template
      >
    </div>
  </section>
</template>
<style scoped>
.preview {
  flex: 1;
  min-width: 0;
}
.star,
.more {
  min-width: 24px;
  min-height: 24px;
  display: grid;
  place-items: center;
}
.preview div {
  display: flex;
  justify-content: space-between;
  gap: 3px;
  line-height: calc(1rem + 10px);
}
.preview b {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
time {
  font-size: 1rem;
  white-space: nowrap;
}
.preview span {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  overflow-wrap: anywhere;
}
.more {
  padding: 0 4px;
  color: var(--ink);
  font-weight: bold;
  height: max(20px, 1.5rem);
  letter-spacing: 1px;
}
.friend {
  display: flex;
  align-items: center;
  width: 100%;
  padding: 8px;
  gap: 10px;
  border-bottom: 1px dotted #999;
}
.friend:hover {
  background: var(--blue);
  color: white;
}
</style>

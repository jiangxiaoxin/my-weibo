<script setup>
import { reader } from '../reader.js'
import Icon from '../Icon.vue'
import { time } from '../data.js'

import Replies from './Replies.vue'
import { share } from '../features/share.js'
const {
  me,
  demo,
  v,
  detail,
  selected: p,
  profile,
  follow,
  link,
  favorite,
  warning,
  ask,
  run,
  call,
  status,
} = reader()
const emit = defineEmits(['preview'])
function copyImage(item) {
  run(async () => {
    await share(item, call)
    status.value = '分享图片已复制'
  })
}
</script>
<template>
  <section>
    <h2>微博详情</h2>
    <div class="inset scroll detail" ref="detail">
      <template v-if="p">
        <div class="person">
          <button class="bare" @click="profile(p.user)">
            <img class="avatar" :src="p.user.avatar || './cat.svg'" />
          </button>
          <div>
            <button class="name bare" @click="profile(p.user)">{{ p.user.name }}</button>
            <div>{{ time(p.date, true) }} {{ p.source }}</div>
          </div>
          <button v-if="p.user.id !== me.id" @click="follow(p.user)">
            {{ p.user.following ? '取消关注' : '关注' }}
          </button>
        </div>
        <div
          v-for="item in [p, p.quote].filter(Boolean)"
          :key="item.id"
          :class="{ quote: item !== p }"
        >
          <button class="name bare" v-if="item !== p && item.user" @click="profile(item.user)">
            @{{ item.user.name }}
          </button>
          <div class="body">
            <span
              v-for="(part, i) in item.text.split(/(#[^#\n]+#)/)"
              :key="i"
              :class="{ tag: i % 2 }"
              >{{ part }}</span
            >
          </div>
          <div v-if="item.pics?.length" class="photos" :class="{ single: item.pics.length === 1 }">
            <button
              class="bare inset"
              v-for="(url, index) in item.pics"
              :key="index"
              @click="emit('preview', url)"
            >
              <img :src="url" alt="微博配图" />
            </button>
          </div>
          <button v-if="item.video || item.stream" @click="ask('video', item)">▶ 播放视频</button>
        </div>
        <p v-if="warning">{{ warning }}</p>
        <small v-if="p.replies != null"
          >转发 {{ p.shares ?? 0 }}　 评论 {{ p.replies }}　 赞 {{ p.likes ?? 0 }}</small
        >
        <div class="actions">
          <button @click="favorite(p)">
            <Icon name="star" />{{ p.fav ? '取消收藏' : '收藏' }}
          </button>
          <button :disabled="demo" @click="link('copy', p)"><Icon name="copy" />复制链接</button>
          <button :disabled="demo" @click="link('open', p)"><Icon name="doc" />查看原文</button>
        </div>
        <div class="actions">
          <button @click="ask('repost', p)">转发</button
          ><button @click="ask('comment', p)">评论</button
          ><button @click="copyImage(p)">分享</button>
        </div>
        <Replies />
      </template>
      <p v-else class="empty">
        {{ v.kind === 'friends' ? '点击头像或昵称查看个人主页' : '请从列表选择微博' }}
      </p>
    </div>
  </section>
</template>
<style scoped>
.name {
  color: var(--link);
  font-size: calc(1rem + 2px);
  font-weight: bold;
  margin-bottom: 4px;
}
.name:hover,
.tag {
  text-decoration: underline;
}
.body,
.reply,
.person div {
  user-select: text;
}
.body {
  white-space: pre-wrap;
  line-height: 1.85;
  margin: 8px 0;
}
.tag {
  color: var(--link);
}
.quote {
  padding: 6px;
  background: var(--quote);
  border: 1px solid #999;
  margin-top: 8px;
}
.photos {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 4px;
}
.photos.single {
  grid-template-columns: 100%;
}
.photos button {
  cursor: zoom-in;
  padding: 3px;
  box-shadow: var(--down);
}
.photos img {
  width: 100%;
  display: block;
  object-fit: cover;
  aspect-ratio: 1;
}
.single img {
  aspect-ratio: auto;
  max-height: 38vh;
}
.actions {
  justify-content: space-around;
  gap: 6px;
  margin: 10px 0 14px;
}
.actions button {
  flex: 1;
  max-width: 30%;
  padding: 5px;
}
.actions svg {
  margin-right: 5px;
}
</style>

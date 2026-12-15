<script setup>
import { reader } from '../reader.js'
import { time } from '../data.js'

const { latest, readComments, comments, commentMsg, profile } = reader()
</script>
<template>
  <div class="tabs">
    <button
      v-for="(t, i) in ['热门评论', '最新评论']"
      :key="t"
      :class="{ current: latest === !!i }"
      @click="readComments(!!i)"
    >
      {{ t }}
    </button>
  </div>
  <div class="inset replies">
    <div v-if="commentMsg">{{ commentMsg }}</div>
    <div class="reply" v-for="(c, i) in comments" :key="i">
      <button class="bare" @click="profile(c.user)">
        <img class="avatar" :src="c.user.avatar || './cat.svg'" />
      </button>
      <div>
        <b>{{ c.user.name }}</b><time>{{ time(c.date) }}</time
        ><br />{{ c.text }}
      </div>
    </div>
  </div>
</template>
<style scoped>
.tabs button {
  margin-right: 1px;
  box-shadow:
    inset 1px 1px white,
    inset -1px 0 #444;
}
.tabs .current {
  font-weight: bold;
  padding-top: 6px;
}
.replies {
  min-height: 85px;
  padding: 4px 8px;
  line-height: 1.6;
}
.reply {
  padding: 6px 0;
  gap: 10px;
}
.reply + .reply {
  border-top: 1px solid #999;
}
.reply .avatar {
  width: 38px;
  height: 38px;
}
.reply time {
  margin-left: 15px;
}
</style>

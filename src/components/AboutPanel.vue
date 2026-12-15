<script setup>
import { author, homepage } from '../../package.json'
import { reader } from '../reader.js'
import Icon from '../Icon.vue'

const version = __APP_VERSION__
const { run, call } = reader()
</script>

<template>
  <div class="about">
    <Icon name="app" />
    <div>
      <strong>微博 98</strong>　版本 {{ version }}
      <div>个人阅读器 · 非微博官方产品</div>
      <div>使用微博官方页面扫码登录。</div>
    </div>
    <div class="project">
      <div>作者　{{ author }}</div>
      <div>
        GitHub　<a
          :href="homepage"
          title="在默认浏览器中打开项目主页"
          @click.prevent="run(() => call('openProject'))"
          >{{ homepage }}</a
        >
      </div>
    </div>
  </div>
</template>

<style scoped>
.about {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 12px;
  align-items: center;
}
.icon {
  width: 44px;
  height: 44px;
}
strong {
  font-size: calc(1rem + 4px);
}
.project {
  grid-column: 1 / -1;
  border-top: 2px groove var(--gray);
  padding-top: 10px;
  user-select: text;
}
a {
  color: var(--link);
  user-select: text;
}
</style>

<script setup>
import { reader } from '../reader.js'
import Icon from '../Icon.vue'
import { ref, computed, watch, nextTick } from 'vue'
import { composeLabels, composeText, hasDraft } from '../features/compose.js'
import AboutPanel from './AboutPanel.vue'
import ComposeImages from './ComposeImages.vue'
import InboxPanel from './InboxPanel.vue'
import SettingsPanel from './SettingsPanel.vue'
const { dlg, groups, me, demo, error, busy, run, confirm, call, sign, mark } = reader()
const failed = ref(false)
const clearing = ref(false)
const settings = ref()
const vModal = { mounted: (el) => el.showModal() }
const titles = {
  ...composeLabels,
  inbox: '消息中心',
  video: '视频播放',
  new: '新建分组',
  rename: '重命名分组',
  delete: '删除分组',
  assign: '整理收藏',
  unfavorite: '取消收藏',
  unfollow: '取消关注',
  block: '拉黑用户',
  logout: '退出登录',
  about: '关于微博 98',
  maintenance: '升级与卸载',
  settings: '设置',
}

function signFromSettings() {
  closeDialog()
  sign()
}

const cancelBtn = ref()
const composing = computed(() => Object.hasOwn(composeLabels, dlg.value.type))
const promptTitle = computed(
  () =>
    ({
      review: '核对发送内容',
      discard: '丢弃草稿',
      removeImage: '移除图片',
      cache: '清理缓存',
      readAll: '全部标为已读',
    })[dlg.value.stage],
)
const sensitive = computed(
  () =>
    !!promptTitle.value ||
    ['logout', 'delete', 'unfollow', 'block', 'unfavorite'].includes(dlg.value.type),
)
const primary = computed(() => {
  const d = dlg.value
  if (d.stage === 'removeImage') return '移除图片'
  if (composing.value)
    return d.stage === 'edit' ? '下一步' : d.stage === 'review' ? '确认发送' : '丢弃草稿'
  return sensitive.value ? promptTitle.value || titles[d.type] : '确定'
})
watch(
  () => dlg.value?.stage,
  async () => {
    await nextTick()
    if (dlg.value && sensitive.value) cancelBtn.value?.focus()
  },
  { immediate: true },
)
async function openVideo() {
  await run(() => call('video', { url: dlg.value.p.url }))
  if (!error.value) closeDialog()
}
function submit() {
  if (busy.value || clearing.value || sensitive.value) return
  if (composing.value) {
    if (!composeText(dlg.value)) {
      error.value = '请填写内容'
      return
    }
    error.value = ''
    dlg.value.stage = 'review'
  } else if (['settings', 'about', 'maintenance', 'video', 'inbox'].includes(dlg.value.type))
    closeDialog()
  else run(confirm)
}
function askRemoveImage(index) {
  if (busy.value) return
  error.value = ''
  dlg.value.imageIndex = index
  dlg.value.stage = 'removeImage'
}
async function execute() {
  if (busy.value || clearing.value) return
  const d = dlg.value
  if (d.stage === 'removeImage') {
    d.images.splice(d.imageIndex, 1)
    d.stage = 'edit'
    return
  }
  if (d.stage === 'readAll') {
    mark(...d.ids)
    d.stage = 'edit'
    return
  }
  if (d.stage === 'discard') {
    dlg.value = null
    error.value = ''
    return
  }
  if (d.stage === 'cache') {
    await settings.value.clearCache()
    d.stage = 'edit'
    return
  }
  await run(confirm)
  if (error.value && dlg.value && composing.value) d.stage = 'edit'
}
function closeDialog() {
  if (busy.value || clearing.value) return
  error.value = ''
  const d = dlg.value
  if (d.stage !== 'edit') {
    d.stage = 'edit'
    return
  }
  if (composing.value && hasDraft(d)) {
    d.stage = 'discard'
    return
  }
  dlg.value = null
}
</script>
<template>
  <dialog
    v-if="dlg"
    :key="dlg.type"
    class="dialog raised"
    v-modal
    aria-labelledby="dialog-title"
    @cancel.prevent="closeDialog"
  >
    <form @submit.prevent="submit">
      <header class="title">
        <Icon
          :name="
            dlg.type === 'settings'
              ? 'tools'
              : ['new', 'rename', 'assign', 'delete'].includes(dlg.type)
                ? 'folder'
                : 'app'
          "
        />
        <span id="dialog-title">{{ promptTitle || titles[dlg.type] }}</span>
        <button
          class="close"
          title="关闭"
          aria-label="关闭"
          type="button"
          :disabled="busy || clearing"
          @click="closeDialog"
        ></button>
      </header>
      <div class="content">
        <template v-if="['new', 'rename', 'assign'].includes(dlg.type)">
          <div v-if="dlg.type === 'assign'">
            <p>选择本地分组，可多选。全部取消即为未分组。</p>
            <div class="choices inset" v-if="groups.length">
              <label v-for="g in groups" :key="g.id"
                ><input type="checkbox" v-model="dlg.ids" :value="g.id" />{{ g.name }}</label
              >
            </div>
          </div>
          <label
            >{{ dlg.type === 'assign' ? '同时新建分组（可选）' : '分组名称'
            }}<input type="text" maxlength="24" v-model="dlg.name" autofocus
          /></label>
        </template>
        <p v-if="dlg.type === 'delete'">删除分组“{{ dlg.name }}”？微博仍会保留在全部收藏中。</p>
        <p v-if="dlg.type === 'block'">
          将“{{ dlg.p.user.name }}”加入黑名单？你将不再看到对方的微博，并禁止对方与你互动或关注你。
        </p>
        <p v-if="dlg.type === 'unfollow'">确定取消关注“{{ dlg.p.user.name }}”？</p>
        <p v-if="dlg.type === 'unfavorite'">
          取消收藏“{{ dlg.p.user.name }}”的微博并从本地分组中移除？<br />{{
            dlg.p.text.slice(0, 100)
          }}
        </p>
        <p v-if="dlg.type === 'logout'">清除此设备上的微博登录会话？本地收藏分组将保留。</p>
        <template v-if="dlg.stage === 'cache'"
          ><p>确认清理本机网页缓存？不会删除登录状态和收藏分组。</p></template
        >
        <template v-else-if="dlg.stage === 'discard'"
          ><p>确定丢弃尚未发送的内容？关闭后无法恢复。</p></template
        >
        <template v-else-if="dlg.stage === 'removeImage'">
          <p>
            从这条微博移除第 {{ dlg.imageIndex + 1 }} 张图片「{{
              dlg.images[dlg.imageIndex].name
            }}」？电脑上的原文件会保留。
          </p>
          <img class="remove-preview" :src="dlg.images[dlg.imageIndex].src" alt="待移除的图片" />
        </template>
        <template v-else-if="composing">
          <p>当前账号　{{ me.name }}{{ demo ? '（演示）' : '　·　公开提交至微博' }}</p>
          <p v-if="dlg.p" class="context">
            回应 @{{ dlg.p.user.name }}　{{ dlg.p.text.slice(0, 120) }}
          </p>
          <textarea
            v-if="dlg.stage === 'edit'"
            v-model="dlg.text"
            class="inset"
            :placeholder="
              dlg.type === 'repost'
                ? '转发语（可选）'
                : dlg.images.length
                  ? '留空将使用「分享图片」'
                  : '输入内容…'
            "
            maxlength="2000"
            autofocus
          ></textarea>
          <div v-else class="inset review">{{ composeText(dlg) }}</div>
          <ComposeImages
            v-if="dlg.type === 'publish'"
            v-model="dlg.images"
            :editing="dlg.stage === 'edit'"
            @remove="askRemoveImage"
          />
        </template>
        <InboxPanel v-else-if="dlg.type === 'inbox'" v-show="dlg.stage !== 'readAll'" />
        <p v-if="dlg.stage === 'readAll'">
          确定将当前 {{ dlg.ids.length }} 条未读消息全部标为已读？仅影响本机。
        </p>
        <template v-else-if="dlg.type === 'video'">
          <video
            v-if="dlg.p.stream && !failed"
            controls
            autoplay
            :src="dlg.p.stream"
            @error="failed = true"
          ></video>
          <p v-else>
            当前视频需要在应用内打开微博播放页。<button type="button" @click="openVideo">
              打开播放页
            </button>
          </p>
        </template>
        <SettingsPanel
          v-if="dlg.type === 'settings'"
          ref="settings"
          v-model:clearing="clearing"
          @account="signFromSettings"
        />
        <AboutPanel v-if="dlg.type === 'about'" />
        <template v-if="dlg.type === 'maintenance'">
          <p>
            <strong>升级</strong><br />通过「文件 → 退出应用」彻底退出微博
            98，直接运行新版安装包。旧版程序文件会被清理，登录状态和本地收藏分组会保留。
          </p>
          <p>
            <strong>卸载</strong><br />打开 Windows 设置，在「应用」中找到「微博
            98」，选择「卸载」。程序、快捷方式、登录状态和缓存会一起移除。
          </p>
          <p>
            默认保留本地分组。若要彻底清除，请在卸载时勾选删除分组。微博上的关注和收藏不受影响。
          </p>
        </template>
        <p
          v-if="demo && !['about', 'settings', 'maintenance', 'inbox', 'video'].includes(dlg.type)"
        >
          演示操作仅在本次预览中生效。
        </p>
        <p v-if="error" role="alert">{{ error }}</p>
        <div class="buttons" :key="dlg.stage">
          <button
            :type="sensitive ? 'button' : 'submit'"
            :disabled="busy || clearing"
            :autofocus="!sensitive && !composing && !['new', 'rename', 'assign'].includes(dlg.type)"
            @click="sensitive && $event.detail <= 1 && execute()"
          >
            {{ primary }}
          </button>
          <button
            ref="cancelBtn"
            v-if="sensitive || composing || ['new', 'assign', 'rename'].includes(dlg.type)"
            :autofocus="sensitive"
            type="button"
            :disabled="busy || clearing"
            @click="closeDialog"
          >
            {{
              dlg.stage === 'review' ? '返回编辑' : dlg.stage === 'discard' ? '继续编辑' : '取消'
            }}
          </button>
        </div>
      </div>
    </form>
  </dialog>
</template>
<style scoped>
.remove-preview {
  display: block;
  max-height: 32vh;
  max-width: 100%;
  margin: 10px auto;
}
textarea {
  resize: vertical;
  color: inherit;
  font: inherit;
  background: var(--paper);
}
textarea,
.review {
  width: 100%;
  height: 160px;
  white-space: pre-wrap;
  overflow: auto;
  user-select: text;
}
video {
  width: 100%;
  max-height: 68vh;
  background: black;
}
.buttons button:first-child:not(:focus) {
  outline: none;
}
.buttons button:focus {
  outline: 1px solid currentColor;
}
</style>

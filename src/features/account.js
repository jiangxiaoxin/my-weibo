import { onMounted } from 'vue'
import { guest, sample } from '../data.js'
import { page } from './navigation.js'
export function useAccount({
  me,
  db,
  groups,
  past,
  future,
  query,
  expanded,
  v,
  load,
  status,
  run,
  ipc,
}) {
  async function account(mode) {
    if (mode === 'logout') await ipc('logout')
    if (mode === 'restore' || mode === 'retry') status.value = '正在识别微博账号…'
    const user = mode === 'logout' ? null : await ipc(mode === 'retry' ? 'restore' : mode)
    if (!user && mode === 'retry')
      throw Error('未检测到有效的微博登录，请在手机上确认登录或重新扫码')
    if (!user && mode === 'login') {
      status.value = '已取消登录'
      return
    }
    const folders = user ? await ipc('folders', { account: user.id }) : null
    me.value = user || guest
    db.value = sample()
    groups.value = folders || db.value.groups
    past.value = []
    future.value = []
    query.value = ''
    expanded.value = true
    v.value = user ? page('home') : page('favorites', 'd0')
    status.value = user ? '已登录，正在读取关注微博…' : '就绪'
    await load()
    status.value = '就绪'
  }
  onMounted(() =>
    run(async () => {
      await load()
      if (window.desktop) await account('restore')
    }),
  )

  return { account }
}

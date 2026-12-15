import { edit, assign } from '../data.js'
import { page } from './navigation.js'
import { publish } from './compose.js'
export function useActions(ctx) {
  const {
    busy,
    dlg,
    groups,
    demo,
    me,
    call,
    v,
    past,
    future,
    db,
    comments,
    load,
    status,
    expanded,
    account,
    run,
  } = ctx
  function ask(type, p = null, g = null) {
    if (!busy.value)
      dlg.value = {
        type,
        text: '',
        images: [],
        stage: 'edit',
        owner: me.value.id,
        p,
        g,
        name: g?.name || '',
        ids: groups.value.filter((i) => i.ids.includes(p?.id)).map((i) => i.id),
      }
  }
  async function save(next) {
    if (!demo.value) await call('save', { groups: JSON.parse(JSON.stringify(next)) })
    groups.value = next
  }
  const pages = () => [v.value, ...past.value, ...future.value]
  async function change(action, p) {
    const fav = ['favorite', 'unfavorite'].includes(action)
    const key = fav ? p.id : p.user.id
    if (!demo.value) await call('change', { action, key })
    for (const t of pages()) {
      if (fav) {
        t.posts.forEach((i) => {
          if (i.id === key) i.fav = action === 'favorite'
        })
        if (action === 'favorite' && t.kind === 'favorites' && !t.posts.some((i) => i.id === key))
          t.posts.unshift(p)
      } else {
        for (const u of [
          t.author,
          ...t.friends,
          ...t.posts.flatMap((i) => [i.user, i.quote?.user]),
        ]) {
          if (u?.id === key) u.following = action === 'follow'
        }
        if (action === 'block' || (action === 'unfollow' && t.kind === 'home')) {
          t.posts = t.posts.filter((i) => i.user.id !== key)
          t.pending = t.pending.filter((i) => i.user.id !== key)
        }
        if (action === 'block' || (action === 'unfollow' && t.author?.id === me.value.id))
          t.friends = t.friends.filter((u) => u.id !== key)
      }
    }
    if (action === 'block') {
      if (demo.value) db.value.posts = db.value.posts.filter((i) => i.user.id !== key)
      comments.value = comments.value.filter((c) => c.user.id !== key)
    }
    if (action === 'unfavorite') await save(assign(groups.value, key, []))
    if (action === 'block' && v.value.author?.id === key) {
      v.value = page('home')
      await load()
    }
    status.value = {
      favorite: '已收藏，可通过“整理收藏”分组',
      unfavorite: '已取消收藏',
      follow: '已关注',
      unfollow: '已取消关注',
      block: '已拉黑',
    }[action]
  }
  const follow = (u) =>
    u.following ? ask('unfollow', { user: u }) : run(() => change('follow', { user: u }))
  const favorite = (p) => (p.fav ? ask('unfavorite', p) : run(() => change('favorite', p)))
  async function confirm() {
    const d = dlg.value
    if (!d || d.owner !== me.value.id) throw Error('账号已变更，请重新操作')
    if (['publish', 'repost', 'comment'].includes(d.type)) {
      if (d.stage !== 'review') throw Error('请先核对发布内容')
      await publish(ctx, d)
    } else if (['new', 'rename', 'delete'].includes(d.type)) {
      const gid = d.g?.id || crypto.randomUUID()
      await save(edit(groups.value, d.type, gid, d.name))
      if (d.type === 'delete') for (const t of pages()) if (t.group === gid) t.group = ''
      expanded.value = true
    } else if (d.type === 'assign') {
      let next = groups.value
      const ids = d.ids.slice()
      if (d.name.trim()) {
        const gid = crypto.randomUUID()
        next = edit(next, 'new', gid, d.name)
        ids.push(gid)
      }
      await save(assign(next, d.p.id, ids))
      status.value = '已整理收藏'
    } else if (d.type === 'logout') await account('logout')
    else if (['block', 'unfavorite', 'unfollow'].includes(d.type)) await change(d.type, d.p)
    dlg.value = null
  }
  function link(method, p) {
    run(async () => {
      await call(method, { url: p.url })
      status.value = method === 'copy' ? '链接已复制' : '已打开浏览器'
    })
  }

  return { ask, follow, favorite, confirm, link }
}

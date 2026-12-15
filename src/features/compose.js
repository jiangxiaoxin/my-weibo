export const composeLabels = { publish: '发微博', repost: '转发微博', comment: '发表评论' }
export function hasDraft(d) {
  return !!(d?.text?.trim() || d?.images?.length)
}
export function composeText(d) {
  if (d.text.trim()) return d.text.trim()
  if (d.type === 'repost') return '转发微博'
  return d.type === 'publish' && d.images?.length ? '分享图片' : ''
}
export async function publish(
  { call, demo, me, db, v, past, future, comments, status, commentMsg, readComments },
  d,
) {
  const text = composeText(d)
  if (!text) throw Error('请填写内容')
  const pics = d.type === 'publish' ? d.images.map((image) => image.src) : []
  const now = new Date().toISOString()
  const item = demo.value
    ? {
        id: crypto.randomUUID(),
        text,
        user: me.value,
        date: now,
        pics,
        quote: d.type === 'repost' ? d.p : null,
      }
    : await call('publish', {
        kind: d.type,
        mid: d.p?.id,
        text,
        images: pics.map((src) => Uint8Array.fromBase64(src.slice(src.indexOf(',') + 1))),
      })
  if (d.type === 'comment') {
    if (demo.value) {
      d.p.localComments = [item, ...(d.p.localComments || [])]
      await readComments(true)
    } else {
      await readComments(true)
      if (!comments.value.some((c) => c.user.id === me.value.id && c.text === text))
        comments.value.unshift({ user: me.value, text, date: now })
      commentMsg.value = ''
    }
    d.p.replies = Number(d.p.replies || 0) + 1
  } else {
    if (demo.value) db.value.posts.unshift(item)
    for (const page of [v.value, ...past.value, ...future.value]) {
      if (
        item &&
        (page.kind === 'home' || (page.author?.id === me.value.id && page.kind === 'profile')) &&
        !page.posts.some((p) => p.id === item.id)
      )
        page.posts.unshift(item)
    }
    if (d.type === 'repost') d.p.shares = Number(d.p.shares || 0) + 1
  }
  status.value = composeLabels[d.type] + '成功'
}

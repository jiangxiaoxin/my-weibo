import { watch } from 'vue'
export function useComments({
  latest,
  comments,
  commentMsg,
  selected,
  db,
  demo,
  call,
  detail,
  warning,
}) {
  let commentSeq = 0
  async function readComments(newest) {
    latest.value = newest
    const seq = ++commentSeq,
      p = selected.value
    comments.value = []
    commentMsg.value = ''
    if (!p) return
    commentMsg.value = '读取评论中…'
    try {
      const example = [
        {
          user: db.value.posts[1]?.user,
          text: p.id === '100' ? '太美了，值得等待！' : '感谢分享！',
        },
        {
          user: db.value.posts[2]?.user,
          text: p.id === '100' ? '这张照片可以做桌面了。' : '下次一起去。',
        },
      ].filter((c) => c.user)
      const items = demo.value
        ? newest
          ? example.reverse()
          : example
        : await call('comments', { mid: p.id, uid: p.user.id, latest: newest })
      if (seq === commentSeq) {
        comments.value = [...(p.localComments || []), ...items]
        commentMsg.value = comments.value.length ? '' : '暂无评论'
      }
    } catch (e) {
      if (seq === commentSeq) commentMsg.value = e.message
    }
  }
  watch(selected, async (p) => {
    readComments(false)
    if (detail.value) detail.value.scrollTop = 0
    warning.value = ''
    if (!p || demo.value) return
    for (const q of [p, p.quote]) {
      if (!q?.long) continue
      try {
        q.text = await call('longText', { mid: q.id })
        q.long = false
      } catch (e) {
        if (p === selected.value) warning.value = e.message
      }
    }
  })

  return { readComments }
}

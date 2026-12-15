import { createHash } from 'node:crypto'
import { crc32 } from 'node:zlib'
import { imageType, maxImages } from './image-format.mjs'

export const uploadEndpoint = 'https://picupload.weibo.com/interface/upload.php'

async function upload(session, me, bytes) {
  const url = new URL(uploadEndpoint)
  url.search = new URLSearchParams({
    file_source: '1',
    ent: 'miniblog',
    appid: '339644097',
    uid: me.id,
    nick: me.name,
    ori: '1',
    mpos: '1',
    pri: '0',
    request_id: Date.now(),
    file_size: bytes.byteLength,
    cs: crc32(bytes),
    raw_md5: createHash('md5').update(bytes).digest('hex'),
  })
  const response = await session.fetch(url.href, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream', Accept: 'application/json' },
    credentials: 'include',
    cache: 'no-store',
    redirect: 'error',
    body: bytes,
    signal: AbortSignal.timeout(45000),
  })
  if (!response.ok) throw Error('上传请求失败')
  const result = await response.json()
  const pid = result?.pic?.pid
  if (
    result?.error ||
    (result?.ok != null && Number(result.ok) !== 1) ||
    typeof pid !== 'string' ||
    !/^[a-zA-Z0-9_-]{1,128}$/.test(pid)
  )
    throw Error('未取得图片编号')
  return pid
}

export async function uploadImages(session, me, images) {
  if (!me?.id || !me.name) throw Error('请先登录微博')
  if (!Array.isArray(images) || images.length > maxImages) throw Error('请检查图片数量')
  // Validate the entire batch before uploading any bytes.
  const types = Array.from(images, imageType)
  const pictures = []
  for (const [index, bytes] of images.entries()) {
    try {
      const pid = await upload(session, me, bytes)
      pictures.push({ type: types[index], pid })
    } catch {
      throw Error(`第 ${index + 1} 张图片上传失败，微博尚未发布。请检查图片、网络和登录状态。`)
    }
  }
  return JSON.stringify(pictures)
}

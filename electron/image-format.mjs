// Shared by the local file picker and the main process. Never trust the file name or extension.
export const maxImages = 9
export const maxImageBytes = 10 * 1024 * 1024

export function checkImageSize(size) {
  if (!size || size > maxImageBytes) throw Error('图片不能为空，每张最多 10 兆字节')
}

export function imageType(bytes) {
  if (!(bytes instanceof Uint8Array)) throw Error('无效的图片数据')
  checkImageSize(bytes.byteLength)
  const startsWith = (...signature) => signature.every((byte, i) => byte === bytes[i])
  if (startsWith(0xff, 0xd8, 0xff)) return 'image/jpeg'
  if (startsWith(0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10)) return 'image/png'
  if (startsWith(71, 73, 70, 56, 55, 97) || startsWith(71, 73, 70, 56, 57, 97)) return 'image/gif'
  throw Error('请选择 .jpg、.jpeg、.png 或 .gif 图片')
}

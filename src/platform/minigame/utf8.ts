// FGUI 逐条读取包内字符串。小游戏无需提供浏览器的 TextDecoder。
export function decodeUTF8(bytes: Uint8Array) {
  let encoded = ''
  for (const byte of bytes) encoded += '%' + byte.toString(16).padStart(2, '0')
  return decodeURIComponent(encoded)
}

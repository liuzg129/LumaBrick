import type { MiniGameApi } from './api'
import type { InputOptions, TextEditor } from '../../../libs/fairygui/src/core/UIHost'

export function openTextInput(api: MiniGameApi, options: InputOptions, keyboardType?: 'text'): TextEditor {
  let value = options.value
  let closed = false
  function input(event: { value: string }) {
    if (closed || event.value === value) return
    value = event.value
    options.onInput(value, false)
  }
  function confirm(event: { value: string }) {
    input(event)
    if (!closed && options.singleLine) options.onSubmit()
  }
  function complete(event: { value: string }) {
    input(event)
    if (!closed) options.onBlur()
  }
  function close() {
    if (closed) return
    closed = true
    api.offKeyboardInput(input)
    api.offKeyboardConfirm(confirm)
    api.offKeyboardComplete(complete)
    api.hideKeyboard({})
  }
  function unavailable(reason: string) {
    console.warn(reason)
    Promise.resolve().then(() => { if (!closed) options.onBlur() })
  }
  // 原生键盘没有密码掩码能力，避免把密码填入明文输入栏。
  if (options.password) unavailable('小游戏暂不支持密码输入')
  else {
    api.onKeyboardInput(input)
    api.onKeyboardConfirm(confirm)
    api.onKeyboardComplete(complete)
    api.showKeyboard({
      defaultValue: value, multiple: !options.singleLine, maxLength: options.maxLength || 65535,
      ...(keyboardType && { keyboardType }), confirmType: 'done', confirmHold: false,
      fail: error => unavailable(error.errMsg),
    })
  }
  return {
    get value() { return value },
    set value(text) {
      value = text
      if (!closed && !options.password) api.updateKeyboard({ value })
    },
    setPassword(password) { if (password) options.onBlur() },
    setFormat() { /* 原生输入栏由宿主控制样式。 */ },
    close,
  }
}

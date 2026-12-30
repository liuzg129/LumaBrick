import type { InputOptions, StageInput, TextEditor } from '../../../libs/fairygui/src/core/UIHost'
import { convertToHtmlColor } from '../../../libs/fairygui/src/utils/ToolSet'

export function listenInput(canvas: HTMLCanvasElement, send: (input: StageInput) => void) {
  const active = new Map<number, StageInput>()
  const controller = new AbortController()
  const { signal } = controller

  function position(event: MouseEvent) {
    const bounds = canvas.getBoundingClientRect()
    return {
      x: event.clientX - bounds.left, y: event.clientY - bounds.top,
      shiftKey: event.shiftKey, ctrlKey: event.ctrlKey,
    }
  }

  function pointer(type: StageInput['type'], event: PointerEvent) {
    if (document.hidden) return
    const mouse = event.pointerType === 'mouse'
    const id = mouse ? 0 : event.pointerId
    if (type === 'down') {
      event.preventDefault()
      canvas.setPointerCapture(event.pointerId)
    } else if (!active.has(id) && !(mouse && type === 'move')) {
      return
    }
    const input = { ...position(event), type, id, primary: event.isPrimary, button: event.button }
    if (type === 'up' || type === 'cancel') active.delete(id)
    else if (type === 'down' || active.has(id)) active.set(id, input)
    send(input)
  }

  function cancelAll() {
    for (const input of active.values()) send({ ...input, type: 'cancel' })
    active.clear()
  }

  canvas.addEventListener('pointerdown', e => pointer('down', e), { signal })
  canvas.addEventListener('pointermove', e => pointer('move', e), { signal })
  canvas.addEventListener('pointerup', e => pointer('up', e), { signal })
  canvas.addEventListener('pointercancel', e => pointer('cancel', e), { signal })
  canvas.addEventListener('lostpointercapture', e => pointer('cancel', e), { signal })
  canvas.addEventListener('wheel', e => {
    e.preventDefault()
    send({ ...position(e), type: 'wheel', id: 0, primary: true, button: 0, deltaY: e.deltaY })
  }, { passive: false, signal })
  window.addEventListener('blur', cancelAll, { signal })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancelAll()
  }, { signal })
  return () => {
    controller.abort()
    cancelAll()
  }
}

// 仅编辑期间创建原生控件，避免在公共 UI 中依赖键盘、输入法和 DOM。
export function openTextInput(options: InputOptions): TextEditor {
  const field = options.singleLine ? document.createElement('input') : document.createElement('textarea')
  const { x, y, width, height, scaleX, scaleY } = options
  Object.assign(field.style, {
    position: 'fixed', left: x + 'px', top: y + 'px', width: width + 'px', height: height + 'px',
    transformOrigin: '0 0', transform: `scale(${scaleX}, ${scaleY})`,
    resize: 'none', outline: 'none', margin: '0', padding: '0', border: '0', background: 'transparent',
  })
  field.value = options.value
  if (options.maxLength > 0) field.maxLength = options.maxLength
  field.onkeydown = e => {
    if (options.singleLine && e.key === 'Enter' && !e.isComposing && !e.ctrlKey && !e.altKey && !e.metaKey)
      options.onSubmit()
    options.onKey(e.code)
  }
  field.oninput = e => options.onInput(field.value, (e as InputEvent).isComposing)
  field.addEventListener('compositionend', () => options.onInput(field.value, false))
  field.onblur = options.onBlur
  const editor: TextEditor = {
    get value() { return field.value },
    set value(value) { field.value = value },
    setPassword(password) {
      if (field instanceof HTMLInputElement) field.type = password ? 'password' : 'text'
    },
    setFormat(format, font) {
      field.style.font = `${format.size}px ${font}`
      field.style.color = convertToHtmlColor(format.color)
      field.style.webkitTextStroke = `${format.outline}px ${convertToHtmlColor(format.outlineColor)}`
      field.style.textAlign = format.align
    },
    close() {
      field.onblur = null
      field.remove()
    },
  }
  editor.setPassword(options.password)
  document.body.appendChild(field)
  field.focus()
  return editor
}

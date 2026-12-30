import type { StageInput } from '../interfaces'

/** 使用小游戏的触点标识跟踪整个手势。FGUI 为鼠标保留了 0。 */
export function createTouches(send: (event: StageInput) => void) {
  const active = new Map<number, StageInput>()
  let nextId = 1

  function update(type: 'down' | 'move' | 'up' | 'cancel', key: number, x: number, y: number) {
    const previous = active.get(key)
    if (type === 'down' ? previous : !previous) return
    const event: StageInput = {
      type, x, y, id: previous?.id ?? nextId++, primary: previous?.primary ?? active.size === 0,
      button: 0, shiftKey: false, ctrlKey: false,
    }
    if (type === 'up' || type === 'cancel') active.delete(key)
    else active.set(key, event)
    send(event)
  }

  function cancelAll() {
    for (const event of active.values()) send({ ...event, type: 'cancel' })
    active.clear()
  }
  return { update, cancelAll }
}

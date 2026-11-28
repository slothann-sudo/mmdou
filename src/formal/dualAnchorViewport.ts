export type MotFieldSize = { width: number; height: number }

// Fixed stimulus coordinates remain in the 760 × 400 logical field. Rendering
// maps each axis into the available viewport without scaling the ball element.
export function motDisplayPosition(x: number, y: number, field: MotFieldSize) {
  return { left: `${x / field.width * 100}%`, top: `${y / field.height * 100}%` }
}

type MotClientBall = { id: number; rect: Pick<DOMRectReadOnly, 'left' | 'top' | 'width' | 'height'> }

export function nearestMotClientBall(clientX: number, clientY: number, balls: readonly MotClientBall[], radiusScale: number) {
  let nearest: number | null = null
  let nearestDistance = Infinity
  for (const { id, rect } of balls) {
    const radiusX = rect.width / 2
    const radiusY = rect.height / 2
    if (radiusX <= 0 || radiusY <= 0) continue
    const dx = clientX - (rect.left + radiusX)
    const dy = clientY - (rect.top + radiusY)
    if (Math.hypot(dx / radiusX, dy / radiusY) > radiusScale) continue
    const distance = dx * dx + dy * dy
    if (distance < nearestDistance) {
      nearest = id
      nearestDistance = distance
    }
  }
  return nearest
}

export function motLogicalPosition(x: number, y: number, viewport: MotFieldSize, field: MotFieldSize) {
  return { x: x / viewport.width * field.width, y: y / viewport.height * field.height }
}

import React, { useState, useCallback, useMemo, memo, useRef } from 'react'
import { snapToTick, isDeletePosition, axisLineStyle } from './utils'
import type { LineProps } from '../index-types'

const RulerLineComponent = ({
  line,
  scale,
  offset,
  palette,
  vertical,
  canvasWidth,
  canvasHeight,
  width = 0,
  height = 0,
  thick = 16,
  lockLine = false,
  deleteLabel = '放开删除',
  isInScale = false,
  onUpdate,
  onDelete
}: LineProps) => {
  const [draggingPos, setDraggingPos] = useState<number | null>(null)
  const lineRef = useRef(line)
  lineRef.current = line

  const pos = line.position * scale + offset

  const style = useMemo(() => {
    const locked = line.locked || lockLine
    const cursor = locked ? 'default' : vertical ? 'ew-resize' : 'ns-resize'
    const pointerEvents: 'auto' | 'none' = locked || isInScale ? 'none' : 'auto'
    const border = `1px ${palette.guideLineStyle ?? 'dashed'} ${palette.guideLineColor}`
    return axisLineStyle(pos, vertical, vertical ? `${height}px` : `${width}px`, border, {
      cursor,
      pointerEvents
    })
  }, [
    pos,
    vertical,
    palette.guideLineColor,
    palette.guideLineStyle,
    line.locked,
    lockLine,
    width,
    height,
    isInScale
  ])

  const labelText = useMemo(() => {
    if (draggingPos !== null) {
      const limit = vertical ? canvasWidth : canvasHeight
      if (isDeletePosition(draggingPos, scale, offset, limit, thick)) {
        return deleteLabel
      }
    }
    return String(Math.round(line.position))
  }, [draggingPos, line.position, canvasWidth, canvasHeight, deleteLabel, vertical, scale, offset, thick])

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (lineRef.current.locked || lockLine) return
      e.preventDefault()
      e.stopPropagation()
      setDraggingPos(lineRef.current.position)

      const startMouse = vertical ? e.clientX : e.clientY
      const startPos = lineRef.current.position
      let shouldDelete = false

      const onMove = (moveEvent: MouseEvent) => {
        const currentMouse = vertical ? moveEvent.clientX : moveEvent.clientY
        const newPos = snapToTick(startPos + (currentMouse - startMouse) / scale, scale)

        setDraggingPos(newPos)

        // 越界或拖回标尺区域时，等鼠标放开时再删除；位置始终更新，让线可以跟随鼠标移出画布
        const limit = vertical ? canvasWidth : canvasHeight
        shouldDelete = isDeletePosition(newPos, scale, offset, limit, thick)

        onUpdate?.(lineRef.current.id, Math.round(newPos))
      }

      const onUp = () => {
        if (shouldDelete) {
          onDelete?.(lineRef.current.id)
        }
        document.removeEventListener('mousemove', onMove)
        document.removeEventListener('mouseup', onUp)
        setDraggingPos(null)
      }

      document.addEventListener('mousemove', onMove)
      document.addEventListener('mouseup', onUp)
    },
    [lockLine, vertical, scale, offset, canvasWidth, canvasHeight, thick, onUpdate, onDelete]
  )

  return (
    <div className="line" style={style} onMouseDown={handleMouseDown}>
      {!line.locked && (
        <span className="line-label" style={{ color: palette.hoverColor }}>
          {labelText}
        </span>
      )}
    </div>
  )
}

export default memo(RulerLineComponent)

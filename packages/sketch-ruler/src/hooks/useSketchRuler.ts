import { useState, useCallback, useMemo } from 'react'
import { useCanvasTransform } from './useCanvasTransform'
import { useGuideLines, lineTypeToGuideLines } from './useGuideLines'
import { splitGuideLines } from '../sketch-ruler/utils'
import type { LineType, ZoomMode, PaletteType } from '../index-types'

export { lineTypeToGuideLines }

export interface UseSketchRulerOptions {
  width?: number
  height?: number
  canvasWidth?: number
  canvasHeight?: number
  thick?: number
  scale?: number
  palette?: Partial<PaletteType>
  lines?: LineType
  snapThreshold?: number
  lockLine?: boolean
  minZoom?: number
  maxZoom?: number
  zoomStep?: number
  autoCenter?: boolean
  showRuler?: boolean
  initialOffset?: { x: number; y: number }
  enableAnimation?: boolean
}

export function useSketchRuler(options: UseSketchRulerOptions = {}) {
  const {
    width = 1400,
    height = 800,
    canvasWidth = 1000,
    canvasHeight = 700,
    thick = 16,
    scale: initialScale = 1,
    palette,
    lines: initialLines = { h: [], v: [] },
    minZoom = 0.1,
    maxZoom = 10,
    zoomStep = 0.25,
    autoCenter = true,
    initialOffset,
    enableAnimation = false
  } = options

  const { engine, scale, offset, setTransform, panBy, zoomBy, zoomTo, reset } = useCanvasTransform({
    initialScale,
    initialOffset,
    minZoom,
    maxZoom,
    enableAnimation,
    autoCenter,
    canvasSize: { width: canvasWidth, height: canvasHeight },
    viewportSize: { width, height },
    paddingRatio: 0.2
  })

  const [zoomMode, setZoomModeState] = useState<ZoomMode>('pointer')

  const { guideLines, addLine, removeLine, updateLine } = useGuideLines(undefined, initialLines)

  const { h: horizontalLines, v: verticalLines } = useMemo(
    () => splitGuideLines(guideLines),
    [guideLines]
  )

  const paletteCpu = useMemo(() => {
    return {
      bgColor: '#f6f7f9',
      tickColor: '#BABBBC',
      labelColor: '#7D8694',
      guideLineColor: '#51d6a9',
      guideLineLockedColor: '#d4d7dc',
      hoverBg: '#000',
      hoverColor: '#fff',
      borderColor: '#eeeeef',
      shadowColor: '#e9f7fe',
      guideLineStyle: 'dashed',
      ...palette
    }
  }, [palette])

  const zoomAtCenter = useCallback(
    (delta: number) => {
      zoomBy(delta, width / 2, height / 2)
    },
    [zoomBy, width, height]
  )

  const zoomIn = useCallback(() => {
    zoomAtCenter(zoomStep)
  }, [zoomAtCenter, zoomStep])

  const zoomOut = useCallback(() => {
    zoomAtCenter(-zoomStep)
  }, [zoomAtCenter, zoomStep])

  const setZoomMode = useCallback((mode: ZoomMode) => {
    setZoomModeState(mode)
  }, [])

  return {
    engine,
    scale,
    offset,
    rectWidth: width,
    rectHeight: height,
    zoomMode,
    guideLines,
    horizontalLines,
    verticalLines,
    paletteCpu,
    setTransform,
    panBy,
    zoomBy,
    zoomTo,
    zoomIn,
    zoomOut,
    reset,
    setZoomMode,
    addLine,
    removeLine,
    updateLine
  }
}

import { eye64, closeEye64 } from './cornerImg64'
import React, {
  useState,
  useEffect,
  useMemo,
  useImperativeHandle,
  useRef,
  useCallback
} from 'react'
import {
  PluginManager,
  importLines,
  exportLines,
  generateLineId,
  getZoomOrigin
} from '@sketch-ruler/core'
import type {
  TransformEngine,
  TransformState,
  SketchRulerPlugin,
  GuideLine
} from '@sketch-ruler/core'
import './index.less'
import RulerWrapper from './RulerWrapper'
import { splitGuideLines } from './utils'
import { useCanvasTransform } from '../hooks/useCanvasTransform'
import { useInputManager } from '../hooks/useInputManager'
import type { SketchRulerProps, PaletteType, SketchRulerMethods, ZoomMode } from '../index-types'

const ZOOM_PRESETS = [0.1, 0.25, 0.33, 0.5, 0.66, 1, 1.5, 2, 3, 4, 6, 8, 16]

const DEFAULT_LINES: { h: number[]; v: number[] } = { h: [], v: [] }
const DEFAULT_SHADOW = { x: 0, y: 0, width: 0, height: 0 }
const DEFAULT_INITIAL_OFFSET = { x: 0, y: 0 }
const NOOP = (): void => {}

const usePaletteConfig = (palette: PaletteType | undefined) =>
  useMemo(
    () => ({
      bgColor: palette?.bgColor ?? '#f6f7f9',
      tickColor: palette?.tickColor ?? '#BABBBC',
      labelColor: palette?.labelColor ?? '#7D8694',
      guideLineColor: palette?.guideLineColor ?? '#51d6a9',
      guideLineLockedColor: palette?.guideLineLockedColor ?? '#d4d7dc',
      hoverBg: palette?.hoverBg ?? 'transparent',
      hoverColor: palette?.hoverColor ?? '#000',
      borderColor: palette?.borderColor ?? '#eeeeef',
      shadowColor: palette?.shadowColor ?? '#e9f7fe',
      fontShadowColor: palette?.fontShadowColor ?? '#106ebe',
      guideLineStyle: palette?.guideLineStyle ?? 'dashed'
    }),
    [palette]
  )

const SketchRule = React.forwardRef<SketchRulerMethods, SketchRulerProps>(
  (
    {
      showRuler = true,
      scale: propScale = 1,
      thick = 16,
      width = 1400,
      height = 800,
      canvasWidth = 700,
      canvasHeight = 700,
      palette,
      lines = DEFAULT_LINES,
      isShowReferLine = true,
      lockLine = false,
      selfHandle = false,
      zoomStep = 0.25,
      minZoom = 0.1,
      maxZoom = 10,
      animationMode = 'ease-out',
      zoomMode = 'pointer',
      enableAnimation = false,
      plugins = [],
      autoCenter = true,
      paddingRatio = 0.2,
      shadow = DEFAULT_SHADOW,
      initialOffset = DEFAULT_INITIAL_OFFSET,
      showMinorTicks = false,
      eyeIcon,
      closeEyeIcon,
      deleteLabel = '放开删除',
      children,
      onUpdateScale,
      onZoomChange,
      onUpdateLines,
      onHandleCornerClick
    }: SketchRulerProps,
    ref
  ) => {
    const paletteConfig = usePaletteConfig(palette)
    const [showReferLine, setShowReferLine] = useState(isShowReferLine)
    const canvasEditRef = useRef<HTMLDivElement | null>(null)
    const [cursorClass, setCursorClass] = useState('default')

    const canvasSize = useMemo(
      () => ({ width: canvasWidth, height: canvasHeight }),
      [canvasWidth, canvasHeight]
    )
    const viewportSize = useMemo(() => ({ width, height }), [width, height])

    const { engine, scale, offset, setTransform, zoomBy, zoomTo, reset } = useCanvasTransform({
      initialScale: propScale,
      initialOffset,
      minZoom,
      maxZoom,
      enableAnimation,
      animationMode,
      autoCenter,
      canvasSize,
      viewportSize,
      paddingRatio
    })

    // 记录本组件通过回调上报给外部的 scale（滑动窗口），用于识别外部把同一个值回写为 scale prop。
    // 否则「引擎缩放 → 上报 → 外部 setState 回传 prop → 再次 zoomTo」会形成自我反馈，
    // 在连续滚轮或开启动画时会反复把引擎拉回旧值并围绕视口中心缩放，表现为画布跳跃。
    const reportedScalesRef = useRef<number[]>([])
    const pushReportedScale = useCallback((value: number) => {
      const list = reportedScalesRef.current
      const last = list[list.length - 1]
      if (last !== undefined && Math.abs(last - value) <= 1e-9) return
      list.push(value)
      if (list.length > 16) list.splice(0, list.length - 16)
    }, [])

    // 外部 prop 变化 → 同步到引擎（跳过首次渲染，避免覆盖 autoCenter 初始化）
    const prevPropScaleRef = useRef(propScale)
    useEffect(() => {
      if (Math.abs(propScale - prevPropScaleRef.current) <= 1e-10) return
      prevPropScaleRef.current = propScale
      const s = engine?.getState()
      const currentScale = s?.scale
      if (currentScale === undefined) return

      // 外部回传的是本组件上报过的值：属于状态回声，只消费掉，不再驱动引擎
      const reported = reportedScalesRef.current
      const echoIndex = reported.findIndex((v) => Math.abs(v - propScale) <= 1e-6)
      if (echoIndex !== -1) {
        reported.splice(0, echoIndex + 1)
        return
      }

      // 真正的外部受控缩放（如外部滑杆），以最新引擎状态重新计算缩放原点
      if (Math.abs(propScale - currentScale) > 1e-10) {
        reported.length = 0
        const origin = getZoomOrigin({
          mode: zoomMode,
          viewportSize: { width, height },
          contentSize: { width: canvasWidth, height: canvasHeight },
          offset: { x: s?.x ?? offset.x, y: s?.y ?? offset.y },
          scale: s?.scale ?? scale
        })
        zoomTo(propScale, origin.x, origin.y)
      }
    }, [propScale, engine, zoomMode, width, height, canvasWidth, canvasHeight, zoomTo])

    // 使用 InputManager 处理输入事件（光标样式通过 onCursorChange 推送，避免 100ms 轮询）
    const { inputManager } = useInputManager(engine, canvasEditRef, {
      zoomStep,
      zoomMode,
      selfHandle,
      viewportSize: { width, height },
      contentSize: { width: canvasWidth, height: canvasHeight },
      onCursorChange: setCursorClass
    })

    useEffect(() => {
      inputManager?.setZoomMode(zoomMode)
    }, [zoomMode, inputManager])

    useEffect(() => {
      if (animationMode) {
        engine?.setAnimationMode(animationMode)
      }
    }, [animationMode, engine])

    // === 插件系统 ===
    const pluginManagerRef = useRef(new PluginManager())
    useEffect(() => {
      const pm = pluginManagerRef.current
      pm.clear()
      for (const plugin of plugins) {
        pm.register(plugin)
      }
    }, [plugins])

    // === 参考线状态管理 ===
    const [guideLines, setGuideLines] = useState<GuideLine[]>(() => importLines(lines))

    const { h: horizontalLines, v: verticalLines } = useMemo(
      () => splitGuideLines(guideLines),
      [guideLines]
    )

    function syncGuideLines(newLines: { h: number[]; v: number[] }): void {
      const updated: GuideLine[] = []
      for (const orientation of ['h', 'v'] as const) {
        const existing = guideLines.filter((l) => l.orientation === orientation)
        newLines[orientation].forEach((pos, idx) => {
          updated.push(
            idx < existing.length
              ? { ...existing[idx], position: pos }
              : {
                  id: generateLineId(),
                  orientation,
                  position: pos,
                  visible: true,
                  locked: false
                }
          )
        })
      }
      setGuideLines(updated)
    }

    const linesKey = JSON.stringify(lines)
    useEffect(() => {
      syncGuideLines(lines)
    }, [linesKey])

    useEffect(() => {
      setShowReferLine(isShowReferLine)
    }, [isShowReferLine])

    const handleAddLine = (line: Omit<GuideLine, 'id'>): GuideLine => {
      const newLine: GuideLine = { ...line, id: generateLineId() }
      const next = [...guideLines, newLine]
      setGuideLines(next)
      pluginManagerRef.current.onLineCreate({ line: newLine })
      onUpdateLines?.(exportLines(next))
      return newLine
    }

    const handleUpdateLine = (id: string, position: number): GuideLine | undefined => {
      const line = guideLines.find((l) => l.id === id)
      if (!line) return undefined
      const from = line.position
      const updated: GuideLine = { ...line, position }
      const next = guideLines.map((l) => (l.id === id ? updated : l))
      setGuideLines(next)
      pluginManagerRef.current.onLineMove({ line: updated, from, to: position })
      onUpdateLines?.(exportLines(next))
      return updated
    }

    const handleDeleteLine = (id: string): GuideLine | undefined => {
      const line = guideLines.find((l) => l.id === id)
      const next = guideLines.filter((l) => l.id !== id)
      setGuideLines(next)
      if (line) {
        pluginManagerRef.current.onLineDelete({ line })
      }
      onUpdateLines?.(exportLines(next))
      return line
    }

    useEffect(() => {
      pluginManagerRef.current.setApi({
        getState: () => ({
          scale,
          offset: { ...offset },
          lines: guideLines
        }),
        zoomBy,
        zoomTo,
        panBy: (dx: number, dy: number) => engine?.panBy(dx, dy),
        setTransform,
        addLine: (line) => handleAddLine(line),
        updateLine: (id, position) => handleUpdateLine(id, position),
        removeLine: (id) => handleDeleteLine(id)
      })
    }, [scale, offset, guideLines, engine, zoomBy, zoomTo, setTransform, onUpdateLines])

    // === 通知外部缩放变化 ===
    useEffect(() => {
      pushReportedScale(scale)
      onUpdateScale?.(scale)
      onZoomChange?.({ scale, x: offset.x, y: offset.y })
    }, [scale, offset.x, offset.y, pushReportedScale])

    const getPointerOrigin = useCallback((): { x: number; y: number } => {
      const parent = canvasEditRef.current?.parentElement
      const rect = parent ? parent.getBoundingClientRect() : new DOMRect(0, 0, 0, 0)
      return { x: rect.width / 2, y: rect.height / 2 }
    }, [])

    /** 统一缩放流程：beforeZoom 钩子 → 应用缩放 → afterZoom 钩子 */
    const applyZoom = useCallback(
      async (
        computeTo: (from: number) => number,
        commit: (cx: number, cy: number) => void
      ): Promise<void> => {
        const { x: cx, y: cy } = getPointerOrigin()
        const from = scale
        const to = computeTo(from)
        const allowed = await pluginManagerRef.current.beforeZoom({
          from,
          to,
          center: { x: cx, y: cy },
          cancel: NOOP
        })
        if (allowed) {
          commit(cx, cy)
          pluginManagerRef.current.afterZoom({ from, to, center: { x: cx, y: cy } })
        }
      },
      [getPointerOrigin, scale]
    )

    const zoomIn = useCallback(
      () =>
        applyZoom(
          (s) => s + zoomStep,
          (cx, cy) => zoomBy(zoomStep, cx, cy)
        ),
      [applyZoom, zoomBy, zoomStep]
    )

    const zoomOut = useCallback(
      () =>
        applyZoom(
          (s) => s - zoomStep,
          (cx, cy) => zoomBy(-zoomStep, cx, cy)
        ),
      [applyZoom, zoomBy, zoomStep]
    )

    const handleCornerClick = useCallback(() => {
      const next = !showReferLine
      setShowReferLine(next)
      onHandleCornerClick?.(next)
    }, [showReferLine, onHandleCornerClick])

    const setZoomMode = useCallback(
      (mode: ZoomMode) => {
        inputManager?.setZoomMode(mode)
      },
      [inputManager]
    )

    const zoomToPreset = useCallback(
      (preset: number) => {
        const target =
          ZOOM_PRESETS.find((p) => p >= preset) ?? ZOOM_PRESETS[ZOOM_PRESETS.length - 1]
        return applyZoom(
          () => target,
          (cx, cy) => zoomTo(target, cx, cy)
        )
      },
      [applyZoom, zoomTo]
    )

    useImperativeHandle(ref, () => ({
      engine,
      reset,
      zoomIn,
      zoomOut,
      setTransform,
      setZoomMode,
      zoomToPreset,
      // AI+ 能力：供外部 AI Agent / MCP 桥接层发现与调用插件工具
      getPluginManifests: () => pluginManagerRef.current.getPluginManifests(),
      getAITools: () => pluginManagerRef.current.getAITools(),
      invokeTool: (name: string, args?: Record<string, unknown>) =>
        pluginManagerRef.current.invokeTool(name, args),
      getAIContext: () => pluginManagerRef.current.getAIContext()
    }))

    const cornerStyle = useMemo(() => {
      return {
        backgroundImage: showReferLine
          ? `url(${eyeIcon || eye64})`
          : `url(${closeEyeIcon || closeEye64})`,
        width: `${thick}px`,
        height: `${thick}px`,
        borderRight: `1px solid ${paletteConfig.borderColor}`,
        borderBottom: `1px solid ${paletteConfig.borderColor}`
      }
    }, [showReferLine, eyeIcon, closeEyeIcon, paletteConfig, thick])

    const rectStyle = useMemo(
      () => ({
        background: paletteConfig.bgColor,
        width: width + 'px',
        height: height + 'px',
        left: 0,
        top: 0
      }),
      [paletteConfig, width, height]
    )

    // 处理children：分离 default 和 toolbar
    const [defaultSlot, toolbarSlot] = React.Children.toArray(children).reduce(
      (acc: [React.ReactNode | null, React.ReactNode | null], child: React.ReactNode) => {
        if (typeof child === 'function') {
          acc[1] = child
        } else if (React.isValidElement(child)) {
          const el = child as React.ReactElement<any>
          if (el.props.slot === 'toolbar') {
            acc[1] = el
          } else {
            acc[0] = child
          }
        } else {
          acc[0] = child
        }
        return acc
      },
      [null, null]
    )

    const toolbarState = useMemo(
      () => ({
        scale,
        offset,
        zoomMode,
        showReferLine
      }),
      [scale, offset, zoomMode, showReferLine]
    )

    const toolbarTools = useMemo(
      () => ({
        zoomIn,
        zoomOut,
        reset,
        setZoomMode,
        zoomToPreset,
        toggleReferLine: handleCornerClick
      }),
      [zoomIn, zoomOut, reset, setZoomMode, zoomToPreset, handleCornerClick]
    )

    const rulerBaseProps = {
      thick,
      scale,
      offset,
      palette: paletteConfig,
      showReferLine,
      showMinorTicks,
      canvasWidth,
      canvasHeight,
      deleteLabel,
      lockLine,
      onAddLine: handleAddLine,
      onUpdateLine: handleUpdateLine,
      onDeleteLine: handleDeleteLine
    }

    return (
      <div className="sketch-ruler">
        {toolbarSlot && (
          <div className="sketch-ruler-toolbar">
            {typeof toolbarSlot === 'function'
              ? (toolbarSlot as any)({ tools: toolbarTools, state: toolbarState })
              : toolbarSlot}
          </div>
        )}
        <div className={'canvasedit-parent ' + cursorClass} style={rectStyle}>
          <div
            ref={canvasEditRef}
            className={'canvasedit ' + cursorClass}
            style={{
              width: canvasWidth + 'px',
              height: canvasHeight + 'px',
              transform: `matrix(${scale}, 0, 0, ${scale}, ${offset.x}, ${offset.y})`,
              transformOrigin: '0 0'
            }}
          >
            {defaultSlot}
          </div>
        </div>
        {showRuler && (
          <RulerWrapper
            {...rulerBaseProps}
            vertical={false}
            width={width}
            height={thick}
            lines={horizontalLines}
            shadowStart={shadow.x}
            shadowLength={shadow.width}
            canvasSize={canvasWidth}
          />
        )}
        {showRuler && (
          <RulerWrapper
            {...rulerBaseProps}
            vertical={true}
            width={thick}
            height={height}
            lines={verticalLines}
            shadowStart={shadow.y}
            shadowLength={shadow.height}
            canvasSize={canvasHeight}
          />
        )}
        {showRuler && <a className="corner" style={cornerStyle} onClick={handleCornerClick} />}
      </div>
    )
  }
)

export default SketchRule

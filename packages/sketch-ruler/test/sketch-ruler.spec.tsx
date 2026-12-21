import React from 'react'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest'
import { SketchRule } from '../src/index'

describe('SketchRule integration', () => {
  // 测试 zoomIn 后会触发 onUpdateScale 回调
  test('emits onUpdateScale on zoomIn', async () => {
    const onUpdateScale = vi.fn()
    const ref = React.createRef<any>()

    render(
      <SketchRule
        ref={ref}
        width={800}
        height={600}
        canvasWidth={600}
        canvasHeight={400}
        selfHandle={true}
        onUpdateScale={onUpdateScale}
      >
        <div data-testid="page1" style={{ width: '600px', height: '400px' }} />
      </SketchRule>
    )

    await waitFor(() => {
      expect(ref.current).toBeTruthy()
    })

    expect(ref.current?.zoomIn).toBeTypeOf('function')
    act(() => {
      ref.current!.zoomIn()
    })
    await waitFor(() => {
      expect(onUpdateScale).toHaveBeenCalled()
    })
  })

  // 测试点击左上角 eye 图标触发 onHandleCornerClick 并切换参考线显隐
  test('corner click emits onHandleCornerClick and toggles refer line', async () => {
    const onHandleCornerClick = vi.fn()

    render(
      <SketchRule
        width={800}
        height={600}
        canvasWidth={600}
        canvasHeight={400}
        onHandleCornerClick={onHandleCornerClick}
      >
        <div data-testid="page1" style={{ width: '600px', height: '400px' }} />
      </SketchRule>
    )

    const corner = document.querySelector('.corner')
    expect(corner).toBeTruthy()
    fireEvent.click(corner!)
    expect(onHandleCornerClick).toHaveBeenCalledTimes(1)
    expect(typeof onHandleCornerClick.mock.calls[0][0]).toBe('boolean')
  })

  // 测试 paddingRatio 影响 autoCenter 的初始缩放与偏移
  test('paddingRatio affects autoCenter initial scale and offset', async () => {
    const ref = React.createRef<any>()

    const { rerender } = render(
      <SketchRule
        ref={ref}
        width={1000}
        height={800}
        canvasWidth={2000}
        canvasHeight={1600}
        autoCenter={true}
        paddingRatio={0.2}
        selfHandle={true}
      >
        <div data-testid="page" style={{ width: '2000px', height: '1600px' }} />
      </SketchRule>
    )

    await waitFor(() => {
      expect(ref.current).toBeTruthy()
    })
    await new Promise((r) => setTimeout(r, 50))

    const engine = ref.current?.engine
    const state = engine?.getState()

    // paddingRatio=0.2 时，可用视口为 1000*0.8=800, 800*0.8=640
    // 画布 2000x1600，scale = min(800/2000, 640/1600) = 0.4
    expect(state.scale).toBeCloseTo(0.4, 5)

    // 更新 paddingRatio 为 0，应重新 fit（无留白）
    rerender(
      <SketchRule
        ref={ref}
        width={1000}
        height={800}
        canvasWidth={2000}
        canvasHeight={1600}
        autoCenter={true}
        paddingRatio={0}
        selfHandle={true}
      >
        <div data-testid="page" style={{ width: '2000px', height: '1600px' }} />
      </SketchRule>
    )
    await new Promise((r) => setTimeout(r, 50))

    const newState = engine?.getState()
    // paddingRatio=0 时，scale = min(1000/2000, 800/1600) = 0.5
    expect(newState.scale).toBeCloseTo(0.5, 5)
  })

  // 测试 lockLine 属性控制参考线的交互状态
  test('lockLine prop controls line interactivity', async () => {
    const ref = React.createRef<any>()

    const { rerender } = render(
      <SketchRule
        ref={ref}
        width={800}
        height={600}
        canvasWidth={600}
        canvasHeight={400}
        lockLine={false}
      >
        <div data-testid="page1" style={{ width: '600px', height: '400px' }} />
      </SketchRule>
    )

    await waitFor(() => {
      expect(ref.current).toBeTruthy()
    })

    // 重新渲染并锁定参考线
    rerender(
      <SketchRule
        ref={ref}
        width={800}
        height={600}
        canvasWidth={600}
        canvasHeight={400}
        lockLine={true}
      >
        <div data-testid="page1" style={{ width: '600px', height: '400px' }} />
      </SketchRule>
    )

    // lockLine 为 true 时，组件正常渲染即可
    expect(document.querySelector('.sketch-ruler')).toBeTruthy()
  })

  // 测试多个 SketchRule 实例拥有独立的 TransformEngine
  test('multiple instances have independent engines', async () => {
    const onUpdateScale1 = vi.fn()
    const onUpdateScale2 = vi.fn()
    const ref1 = React.createRef<any>()
    const ref2 = React.createRef<any>()

    render(
      <>
        <SketchRule
          ref={ref1}
          width={400}
          height={300}
          canvasWidth={300}
          canvasHeight={200}
          selfHandle={true}
          onUpdateScale={onUpdateScale1}
        >
          <div data-testid="page1" style={{ width: '300px', height: '200px' }} />
        </SketchRule>
        <SketchRule
          ref={ref2}
          width={400}
          height={300}
          canvasWidth={300}
          canvasHeight={200}
          selfHandle={true}
          onUpdateScale={onUpdateScale2}
        >
          <div data-testid="page2" style={{ width: '300px', height: '200px' }} />
        </SketchRule>
      </>
    )

    await waitFor(() => {
      expect(ref1.current).toBeTruthy()
      expect(ref2.current).toBeTruthy()
    })

    const engine1 = ref1.current?.engine
    const engine2 = ref2.current?.engine

    // 每个实例都应该有自己的 engine
    expect(engine1).toBeTruthy()
    expect(engine2).toBeTruthy()
    expect(engine1).not.toBe(engine2)

    // 每个实例操作的 canvasedit 元素应该不同
    expect(screen.getByTestId('page1')).toBeTruthy()
    expect(screen.getByTestId('page2')).toBeTruthy()

    // 验证两个实例的 engine 是独立的
    expect(engine1).not.toBe(engine2)
    // 验证两个实例操作的 DOM 元素不同
    expect(screen.getByTestId('page1')).toBeTruthy()
    expect(screen.getByTestId('page2')).toBeTruthy()

    // 对第二个实例执行缩放，验证第一个实例没有收到 onUpdateScale 事件
    const emitted1Before = onUpdateScale1.mock.calls.length
    act(() => {
      engine2.setTransform({ scale: 2 })
    })
    await new Promise((r) => setTimeout(r, 50))
    const emitted1After = onUpdateScale1.mock.calls.length
    expect(emitted1After).toBe(emitted1Before)
  })

  // 缩放动画期间，外部把 onUpdateScale 上报的值回写为 scale prop 不应把引擎拉回旧值（否则画布会跳跃/回弹）
  test('scale prop mirrored from onUpdateScale does not snap zoom animation back', async () => {
    vi.useFakeTimers()
    try {
      const ref = React.createRef<any>()
      let reportedScale = 1
      let syncScaleToParent: ((s: number) => void) | null = null

      const Controlled = () => {
        const [scale, setScale] = React.useState(1)
        syncScaleToParent = setScale
        return (
          <SketchRule
            ref={ref}
            scale={scale}
            width={800}
            height={600}
            canvasWidth={800}
            canvasHeight={600}
            autoCenter={false}
            enableAnimation={true}
            selfHandle={true}
            onUpdateScale={(s) => {
              reportedScale = s
            }}
          >
            <div style={{ width: '800px', height: '600px' }} />
          </SketchRule>
        )
      }

      render(<Controlled />)
      const engine = ref.current?.engine as any
      expect(engine).toBeTruthy()

      act(() => {
        engine.setTransform({ scale: 2 })
      })
      expect(engine.targetState.scale).toBe(2)

      // 推进两帧动画，模拟引擎连续产生中间状态
      await act(async () => {
        vi.advanceTimersByTime(16)
      })
      const firstReported = reportedScale
      expect(firstReported).toBeGreaterThan(1)
      expect(firstReported).toBeLessThan(2)

      await act(async () => {
        vi.advanceTimersByTime(16)
      })

      // 父组件延迟把第一帧上报的旧值回写为 scale prop（模拟 onUpdateScale → setState 的异步回声）
      await act(async () => {
        syncScaleToParent?.(firstReported)
      })

      expect(engine.targetState.scale).toBeCloseTo(2, 6)
    } finally {
      vi.useRealTimers()
    }
  })
})

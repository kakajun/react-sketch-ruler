import { getTickConfig } from '@sketch-ruler/core'

/** 吸附到最近主刻度（基于当前缩放级别的刻度间隔，不依赖可见刻度数组） */
export function snapToTick(worldPos: number, scale: number): number {
  const snapThreshold = 10 / scale
  const interval = getTickConfig(scale).interval
  const gridPos = Math.round(worldPos / interval) * interval
  return Math.abs(worldPos - gridPos) < snapThreshold ? gridPos : worldPos
}

/** 是否越出画布范围 */
export function isOutOfCanvas(pos: number, limit: number): boolean {
  return pos < 0 || pos > limit
}

/** 屏幕坐标是否落在标尺区域（参考线拖回标尺应删除） */
export function isOverRuler(screenPos: number, thick: number): boolean {
  return screenPos <= thick
}

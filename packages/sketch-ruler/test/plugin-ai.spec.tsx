import React from 'react'
import { render, waitFor, act } from '@testing-library/react'
import { describe, test, expect } from 'vitest'
import type { GuideLine } from '@sketch-ruler/core'
import { SketchRule } from '../src/index'
import { createCoreToolsPlugin, defineTool } from '../src/plugins'

describe('SketchRule AI plugin bridge', () => {
  test('exposes plugin tools and invokes them through ref', async () => {
    const plugins = [
      createCoreToolsPlugin(),
      {
        name: 'custom',
        description: 'Custom tool plugin',
        tools: [
          defineTool<{ text: string }>({
            name: 'echo',
            description: 'Echo text with current scale',
            parameters: {
              type: 'object',
              properties: { text: { type: 'string' } },
              required: ['text']
            },
            handler: (args, ctx) => ({
              text: args.text,
              scale: ctx.api.getState().scale
            })
          })
        ]
      }
    ]
    const ref = React.createRef<any>()

    render(
      <SketchRule
        ref={ref}
        width={800}
        height={600}
        canvasWidth={600}
        canvasHeight={400}
        selfHandle
        autoCenter={false}
        plugins={plugins}
      >
        <div data-testid="page1" style={{ width: '600px', height: '400px' }} />
      </SketchRule>
    )

    await waitFor(() => {
      expect(ref.current).toBeTruthy()
    })

    const toolNames = ref.current.getAITools().map((tool: { name: string }) => tool.name)
    expect(toolNames).toContain('ruler.get_state')
    expect(toolNames).toContain('custom.echo')

    let added: any
    await act(async () => {
      added = await ref.current.invokeTool('ruler.add_guide_line', {
        orientation: 'v',
        position: 150
      })
    })
    expect(added.ok).toBe(true)
    const line = added.data as GuideLine
    expect(line).toMatchObject({ orientation: 'v', position: 150 })

    await act(async () => {
      const moved = await ref.current.invokeTool('ruler.update_guide_line', {
        id: line.id,
        position: 250
      })
      expect(moved).toMatchObject({ ok: true, data: { id: line.id, position: 250 } })
    })

    await waitFor(() => {
      const context = ref.current.getAIContext()
      expect(context.tools.length).toBeGreaterThanOrEqual(9)
      expect(context.state.lines).toHaveLength(1)
      expect(context.state.lines[0].position).toBe(250)
    })

    await act(async () => {
      const echoed = await ref.current.invokeTool('custom.echo', { text: 'hi' })
      expect(echoed).toMatchObject({ ok: true, data: { text: 'hi' } })
    })

    const manifests = ref.current.getPluginManifests()
    expect(manifests.map((manifest: { name: string }) => manifest.name)).toEqual([
      'custom',
      'ruler'
    ])

    await act(async () => {
      const removed = await ref.current.invokeTool('ruler.remove_guide_line', { id: line.id })
      expect(removed.ok).toBe(true)
    })
    await waitFor(() => {
      expect(ref.current.getAIContext().state.lines).toHaveLength(0)
    })
  })
})

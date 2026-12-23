import React, { useEffect, useRef, forwardRef, useImperativeHandle } from 'react'
import VanillaSelecto, { SelectoOptions, SelectoMethods } from 'selecto'

interface ReactSelectoProps extends Partial<SelectoOptions> {
  [key: string]: any
}

export interface ReactSelectoRef {
  clickTarget: (event: any, target: any) => void
}

const ReactSelecto = forwardRef<ReactSelectoRef, ReactSelectoProps>((props, ref) => {
  const selectoRef = useRef<VanillaSelecto | null>(null)
  const propsRef = useRef(props)
  propsRef.current = props

  useEffect(() => {
    const options: Partial<SelectoOptions> = {}
    const optionKeys = [
      'dragContainer',
      'selectableTargets',
      'selectByClick',
      'selectFromInside',
      'toggleContinueSelect',
      'hitRate',
      'ratio',
      'keyContainer',
      'continueSelect',
      'continueSelectWithoutDeselect'
    ]

    optionKeys.forEach((key) => {
      const propValue = (props as Record<string, any>)[key]
      if (propValue !== undefined) {
        ;(options as any)[key] = propValue
      }
    })

    const selecto = new VanillaSelecto(options)

    selectoRef.current = selecto

    selecto.on('dragStart', (e: any) => propsRef.current.onDragStart?.(e))
    selecto.on('selectEnd', (e: any) => propsRef.current.onSelectEnd?.(e))
    selecto.on('select', (e: any) => propsRef.current.onSelect?.(e))

    return () => {
      selecto.destroy()
      selectoRef.current = null
    }
  }, [])

  useImperativeHandle(ref, () => ({
    clickTarget: (event: any, target: any) => {
      selectoRef.current?.clickTarget(event, target)
    }
  }))

  return null
})

ReactSelecto.displayName = 'ReactSelecto'

export default ReactSelecto

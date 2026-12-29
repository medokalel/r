import { useEffect, useRef, useState } from 'react'
import { fieldInputClassName } from '@/components/ui/fieldStyles'
import { cn } from '@/lib/utils'

const SCRIPT_FONT = '"Segoe Script", "Brush Script MT", "Snell Roundhand", cursive'

/** A signature as it was drawn or typed. */
export function SignatureMark({ value, label }: { value: string; label: string }) {
  return value.startsWith('data:image/png;base64,') ? (
    <img src={value} alt={label} className="h-14 w-auto max-w-full" />
  ) : (
    <span className="text-[26px] leading-none text-[#1a2b6b]" style={{ fontFamily: SCRIPT_FONT }}>{value}</span>
  )
}

interface SignaturePadProps {
  /** Typed text, or a PNG data URL when drawn; '' is no signature. */
  value: string
  onChange: (value: string) => void
  drawLabel: string
  typeLabel: string
  clearLabel: string
  typePlaceholder: string
  disabled?: boolean
}

/** Draw or type a signature. A drawing is returned as a PNG data URL, typing as plain text. */
export function SignaturePad({ value, onChange, drawLabel, typeLabel, clearLabel, typePlaceholder, disabled }: SignaturePadProps) {
  const [mode, setMode] = useState<'draw' | 'type'>(value && !value.startsWith('data:image/') ? 'type' : 'draw')
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const drawing = useRef(false)

  // Show an already-drawn signature when the pad opens.
  useEffect(() => {
    const canvas = canvasRef.current
    if (mode !== 'draw' || !canvas || !value.startsWith('data:image/')) return
    const image = new Image()
    image.onload = () => canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height)
    image.src = value
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode])

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!
    const rect = canvas.getBoundingClientRect()
    return { x: ((e.clientX - rect.left) * canvas.width) / rect.width, y: ((e.clientY - rect.top) * canvas.height) / rect.height }
  }
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = canvasRef.current?.getContext('2d')
    if (!ctx || disabled) return
    drawing.current = true
    e.currentTarget.setPointerCapture(e.pointerId)
    const { x, y } = point(e)
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineWidth = 3
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = '#1b2a5a'
  }
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return
    const { x, y } = point(e)
    const ctx = canvasRef.current!.getContext('2d')!
    ctx.lineTo(x, y)
    ctx.stroke()
  }
  const up = () => {
    if (!drawing.current) return
    drawing.current = false
    onChange(canvasRef.current!.toDataURL('image/png'))
  }
  const clear = () => {
    const canvas = canvasRef.current
    canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height)
    onChange('')
  }
  const choose = (next: 'draw' | 'type') => {
    if (next === mode) return
    setMode(next)
    onChange('')
  }

  return (
    <div className="space-y-2">
      <div className="inline-flex overflow-hidden rounded-[8px] border border-[#e2e2e2] text-[12px] font-semibold">
        {(['draw', 'type'] as const).map((m) => (
          <button
            key={m}
            type="button"
            disabled={disabled}
            onClick={() => choose(m)}
            className={cn('px-3 py-1.5', mode === m ? 'bg-primary text-white' : 'bg-white text-neutral-700 hover:bg-neutral-50')}
          >
            {m === 'draw' ? drawLabel : typeLabel}
          </button>
        ))}
      </div>
      {mode === 'draw' ? (
        <div>
          <canvas
            ref={canvasRef}
            width={600}
            height={160}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerLeave={up}
            className="h-32 w-full max-w-[420px] touch-none rounded-[8px] border border-dashed border-[#c9d3ee] bg-white"
          />
          <button type="button" disabled={disabled} onClick={clear} className="mt-1 text-[12px] font-medium text-neutral-500 underline-offset-2 hover:underline">
            {clearLabel}
          </button>
        </div>
      ) : (
        <input
          type="text"
          maxLength={100}
          value={value}
          disabled={disabled}
          placeholder={typePlaceholder}
          onChange={(e) => onChange(e.target.value)}
          className={cn(fieldInputClassName, 'h-14 w-full max-w-[420px] px-3 text-[26px]')}
          style={{ fontFamily: SCRIPT_FONT }}
        />
      )}
    </div>
  )
}

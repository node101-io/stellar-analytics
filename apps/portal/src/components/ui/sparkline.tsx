import { useMemo } from 'react'
import { cn } from '#/lib/cn'
import { paddedRange, smoothPath } from '#/lib/charts'

interface SparklineProps {
  points: number[]
  width?: number
  height?: number
  /** Dashed flat line, for sites with no data yet. */
  flat?: boolean
  className?: string
}

/** Decorative trend line (the exact numbers are always shown next to it). */
export function Sparkline({
  points,
  width = 112,
  height = 40,
  flat,
  className,
}: SparklineProps) {
  const spark = useMemo(() => {
    const [lo, hi] = paddedRange(points)
    return smoothPath(points, width, height, { l: 2, r: 5, t: 5, b: 5 }, lo, hi)
  }, [points, width, height])
  const last = spark.points[spark.points.length - 1]

  if (flat || !last || spark.points.length < 2) {
    return (
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        aria-hidden
        className={cn('flex-none', className)}
      >
        <line
          x1="2"
          x2={width - 5}
          y1={height - 8}
          y2={height - 8}
          stroke="var(--n101-line)"
          strokeWidth="2"
          strokeDasharray="3 5"
          strokeLinecap="round"
        />
      </svg>
    )
  }
  return (
    <svg
      key={`${points.length}:${points[0]}:${points[points.length - 1]}`}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden
      className={cn('flex-none overflow-visible', className)}
    >
      <path
        d={spark.area}
        fill="var(--n101-chart-2)"
        fillOpacity=".1"
        className="animate-fade-in"
      />
      <path
        d={spark.line}
        fill="none"
        stroke="var(--n101-chart-2)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength={1}
        strokeDasharray={1}
        className="animate-draw"
      />
      <circle
        className="animate-pop"
        style={{
          transformOrigin: `${last[0]}px ${last[1]}px`,
          animationDelay: '0.7s',
        }}
        cx={last[0]}
        cy={last[1]}
        r="3.2"
        fill="var(--n101-chart-2)"
        stroke="#fff"
        strokeWidth="1.5"
      />
    </svg>
  )
}

import { Link } from '@tanstack/react-router'
import { APP_NAME_PLAIN } from '#/config'

/** Text lockup "101 · ANALYTICS". No image asset. */
export function Logo({ size = 15 }: { size?: number }) {
  return (
    <Link
      to="/"
      aria-label={`${APP_NAME_PLAIN} home`}
      className="inline-flex items-baseline font-semibold tracking-[0.16em] text-brown no-underline hover:text-brown"
      style={{ fontSize: size }}
    >
      <span className="font-bold">101</span>
      <span className="mx-[3px] font-bold">·</span>
      <span>ANALYTICS</span>
    </Link>
  )
}

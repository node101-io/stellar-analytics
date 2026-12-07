import { Icon } from '../icons'
import { Logo } from '../layout/logo'
import { PulseDot } from '../ui/pill'
import { CONSENT_PILL } from '#/config'

const WORDS = ['Analytics', 'without', 'the', 'creepy', 'part']

const FEATURES = [
  {
    icon: 'cookie',
    title: 'No tracking cookies',
    body: "Your visitors' browsers store nothing.",
  },
  { icon: 'eyeOff', title: 'No IP stored', body: 'Never written to disk.' },
  {
    icon: 'globe',
    title: 'Free for Stellar',
    body: 'Every ecosystem project.',
  },
] as const

/** Left half of the login screen: animated sky, display headline, privacy facts. */
export function LoginHero() {
  return (
    <section className="relative isolate flex min-h-[620px] flex-1 basis-[560px] flex-col justify-between gap-9 overflow-hidden rounded-xl bg-[#e1f0f6] px-6 py-8 text-brown min-[700px]:px-[52px] min-[700px]:py-11">
      <div aria-hidden className="absolute inset-0 -z-10 overflow-hidden">
        <div
          className="hero-blob"
          style={{
            width: 620,
            height: 620,
            left: -140,
            top: -120,
            background:
              'radial-gradient(circle at 40% 40%,#4FA8D3,#C9E3EE 70%)',
            filter: 'blur(60px)',
            animation: 'hero-d1 9s ease-in-out infinite alternate',
          }}
        />
        <div
          className="hero-blob"
          style={{
            width: 560,
            height: 560,
            right: -160,
            top: 60,
            background:
              'radial-gradient(circle at 50% 50%,#7DBFE0,#D7EAF1 70%)',
            filter: 'blur(60px)',
            animation: 'hero-d2 11s ease-in-out infinite alternate',
          }}
        />
        <div
          className="hero-blob"
          style={{
            width: 360,
            height: 360,
            right: 80,
            bottom: -90,
            background:
              'radial-gradient(circle,#FFA94D,rgba(255,169,77,0) 70%)',
            filter: 'blur(50px)',
            opacity: 0.95,
            animation: 'hero-d3 8s ease-in-out infinite alternate',
          }}
        />
        <div
          className="hero-blob"
          style={{
            width: 520,
            height: 520,
            left: '20%',
            bottom: -220,
            background:
              'radial-gradient(circle,#FFFFFF,rgba(255,255,255,0) 70%)',
            filter: 'blur(50px)',
            animation: 'hero-d1 12s ease-in-out infinite alternate-reverse',
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: '-10%',
            top: '26%',
            width: '130%',
            height: 200,
            borderRadius: '50%',
            background:
              'linear-gradient(90deg,rgba(124,142,230,0),rgba(124,142,230,.85),rgba(120,196,230,.75),rgba(124,142,230,0))',
            filter: 'blur(40px)',
            animation: 'hero-sway 7s ease-in-out infinite alternate',
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: '-10%',
            top: '52%',
            width: '130%',
            height: 150,
            borderRadius: '50%',
            background:
              'linear-gradient(90deg,rgba(255,255,255,0),rgba(255,255,255,.9),rgba(255,169,77,.6),rgba(255,255,255,0))',
            filter: 'blur(36px)',
            animation: 'hero-sway 9s ease-in-out infinite alternate-reverse',
          }}
        />
        {/* Fine film grain over the whole sky. */}
        <svg
          width="100%"
          height="100%"
          className="absolute inset-0 opacity-20 mix-blend-multiply"
        >
          <filter id="hero-grain">
            <feTurbulence
              type="fractalNoise"
              baseFrequency=".85"
              numOctaves="2"
              stitchTiles="stitch"
            />
            <feColorMatrix values="0 0 0 0 .25  0 0 0 0 .25  0 0 0 0 .35  0 0 0 .7 0" />
          </filter>
          <rect width="100%" height="100%" filter="url(#hero-grain)" />
        </svg>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Logo />
        <span className="inline-flex items-center gap-2.5 rounded-full border border-white/80 bg-white/60 px-3.5 py-[7px] text-xs font-medium tracking-[0.1em] uppercase backdrop-blur-[10px]">
          <PulseDot className="size-2" />
          Free for the Stellar ecosystem
        </span>
      </div>

      <div className="flex max-w-[660px] flex-col gap-[30px]">
        <h1
          className="font-display-hero text-[clamp(34px,4vw,56px)] leading-[1.08]"
          style={{ fontFamily: 'var(--n101-font)' }}
        >
          {WORDS.map((w, i) => (
            <span
              key={w}
              className="hero-word"
              style={{ animationDelay: `${0.1 + i * 0.12}s, 1.6s` }}
            >
              {w}
            </span>
          ))}
        </h1>
        <p
          className="hero-rise max-w-[520px] text-lg"
          style={{ animationDelay: '0.8s' }}
        >
          Paste one script tag and see who visits. No tracking cookies, no IP
          addresses, no consent banner.
        </p>
        <div
          className="hero-rise grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-3.5"
          style={{ animationDelay: '1s' }}
        >
          {FEATURES.map((f) => (
            <div
              key={f.title}
              className="rounded-[18px] border border-white/75 bg-white/45 p-[18px] shadow-[0_10px_30px_rgba(73,27,8,0.06)] backdrop-blur-[16px] transition-[transform,background] duration-200 hover:-translate-y-[3px] hover:bg-white/60"
            >
              <span className="mb-3 flex size-[34px] items-center justify-center rounded-sm bg-white">
                <Icon name={f.icon} />
              </span>
              <div className="text-base font-semibold">{f.title}</div>
              <div className="mt-0.5 text-sm">{f.body}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-x-6 gap-y-2 text-[13px]">
        <span className="inline-flex items-center gap-2">
          <Icon name="shield" size={16} />
          {CONSENT_PILL}
        </span>
      </div>
    </section>
  )
}

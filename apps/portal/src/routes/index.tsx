import { createFileRoute } from '@tanstack/react-router'
import { APP_NAME } from '../config'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  return (
    <main className="app-ground">
      <div className="app-panel">
        <p className="eyebrow">Step 1.1 scaffold</p>
        <h1 className="app-title">{APP_NAME}</h1>
        <p className="app-lead">
          The portal builds and renders. Design tokens arrive in step 1.2.
        </p>
      </div>
    </main>
  )
}

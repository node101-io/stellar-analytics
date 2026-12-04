import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'

const searchSchema = z.object({
  site: z.string().optional().catch(undefined),
  step: z.enum(['domain', 'install', 'verify']).optional().catch(undefined),
})

export const Route = createFileRoute('/_app/sites/new')({
  validateSearch: searchSchema,
  component: () => <p>add site (step 1.6)</p>,
})

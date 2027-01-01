import { inspectRequestSchema } from '../../../lib/contract.ts'
import { isImage, route } from '../../../lib/llm/http.ts'
import { inspectFrame } from '../../../lib/llm/tasks.ts'

/** Two attempts of 25 seconds and a 1 second pause, plus a margin. */
export const maxDuration = 60

const body = inspectRequestSchema.refine(({ image }) => isImage(image), {
  path: ['image'],
  message: 'the data is not an image of the declared type',
})

export const POST = route(body, 1024 * 1024, inspectFrame)

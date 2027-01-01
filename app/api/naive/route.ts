import { naiveRequestSchema } from '../../../lib/contract.ts'
import { isImage, route } from '../../../lib/llm/http.ts'
import { askNaive } from '../../../lib/llm/tasks.ts'

/** One attempt of 50 seconds, plus a margin. */
export const maxDuration = 60

const body = naiveRequestSchema.refine(({ frames }) => frames.every(isImage), {
  path: ['frames'],
  message: 'the data of a frame is not an image of the declared type',
})

export const POST = route(body, 4 * 1024 * 1024, askNaive)

import type { ApiError, FrameReading, ImageData, InspectRequest, NaiveAnswer, NaiveRequest } from './contract.ts'
import { naiveInput } from './llm/prompts.ts'
import { LOOKS } from './recorded.ts'
import type { FrameId } from './scenarios.ts'
import type { View } from './state.ts'

/** The size our frames are drawn at, and the size a visitor's photo is fitted into. Both have the same shape. */
export const DRAWN = { width: 1120, height: 680 }
export const PHOTO = { width: 1568, height: 952 }
const MAX_BYTES = 400 * 1024

const WHY: Record<ApiError['error'], string> = {
  'not-configured': 'No live model is connected to this site. What is on screen has not changed.',
  'rate-limited': 'That was a lot of live runs in a short time. Try again in ten minutes.',
  'llm-failed': 'The model did not answer. Try again, or open the photo and set it by hand.',
  'bad-request': 'The server did not accept this photo. Try another one, or set it by hand.',
}

/** Draws a picture on black and returns it as a JPEG data URL of at most 400 KB. */
async function jpeg(url: string, { width, height }: typeof DRAWN): Promise<string> {
  const picture = new Image()
  picture.src = url
  await picture.decode()
  const canvas = document.createElement('canvas')
  Object.assign(canvas, { width, height })
  const g = canvas.getContext('2d')!
  const k = Math.min(width / picture.naturalWidth, height / picture.naturalHeight)
  const [w, h] = [picture.naturalWidth * k, picture.naturalHeight * k]
  g.fillRect(0, 0, width, height)
  g.drawImage(picture, (width - w) / 2, (height - h) / 2, w, h)
  for (const quality of [0.92, 0.8, 0.65, 0.5]) {
    const out = canvas.toDataURL('image/jpeg', quality)
    if (out.length * 0.75 <= MAX_BYTES) return out
  }
  return canvas.toDataURL('image/jpeg', 0.3)
}

/** A file the visitor chose, turned upright, made small and stripped of its metadata. */
export async function loadPhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    return await jpeg(url, PHOTO)
  } catch {
    throw new Error('This browser cannot open that file. Use a JPEG, PNG or WebP picture.')
  } finally {
    URL.revokeObjectURL(url)
  }
}

const dataUrl = (blob: Blob) =>
  new Promise<string>((done, failed) => {
    const reader = new FileReader()
    reader.onload = () => done(reader.result as string)
    reader.onerror = () => failed(reader.error)
    reader.readAsDataURL(blob)
  })

/** The bytes to send: our PNG files as they are, a drawing or a photo as a JPEG. */
async function toImage(url: string): Promise<ImageData> {
  const source = url.startsWith('data:image/svg')
    ? await jpeg(url, DRAWN)
    : url.startsWith('data:')
      ? url
      : await dataUrl(await (await fetch(url)).blob())
  const [, mediaType, data] = /^data:([^;]+);base64,(.+)$/.exec(source)!
  return { mediaType: mediaType as ImageData['mediaType'], data }
}

async function post<T>(url: string, body: InspectRequest | NaiveRequest, signal: AbortSignal): Promise<T> {
  let res: Response
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    })
  } catch (error) {
    if (signal.aborted) throw error
    throw new Error('The request did not get through. Check the connection and try again.')
  }
  const answer = await res.json().catch(() => null)
  if (res.ok && answer) return answer as T
  throw new Error(WHY[(answer as ApiError | null)?.error ?? 'llm-failed'])
}

interface LiveRun {
  view: View
  picture: (id: FrameId) => string
  signal: AbortSignal
  onRead: (id: FrameId, looks: FrameReading[]) => void
  onPrompt: (answer: NaiveAnswer) => void
}

/**
 * Reads every photo on the strip again. Each request carries one picture and nothing else, and a flash is looked
 * at three times. Next to it runs the comparison: one prompt that gets everything at once.
 */
export async function runLive({ view: { ids, venue, exposure }, picture, signal, onRead, onPrompt }: LiveRun): Promise<void> {
  const images = Object.fromEntries(await Promise.all(ids.map(async (id) => [id, await toImage(picture(id))] as const)))
  signal.throwIfAborted()
  // The comparison may fail on its own: the verdict does not depend on it.
  void post<NaiveAnswer>('/api/naive', naiveInput({ id: venue.id, venue, exposure }, images), signal).then(onPrompt, () => {})
  await Promise.all(
    ids.map(async (id) => {
      const look = () => post<FrameReading>('/api/inspect-frame', { image: images[id] }, signal)
      onRead(id, await Promise.all(Array.from({ length: venue.frames[id].flash ? LOOKS : 1 }, look)))
    }),
  )
}

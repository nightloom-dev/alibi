import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { frameSvg } from '../lib/frames.ts'
import { VENUES } from '../lib/scenarios.ts'

/** Draws every frame of both venues into `public/frames`. Run it again only when a drawing has to change:
 * the recorded answers of the model belong to these exact bytes. */
const dir = fileURLToPath(new URL('../public/frames/', import.meta.url))
await mkdir(dir, { recursive: true })
for (const { frames } of VENUES)
  for (const [id, spec] of Object.entries(frames)) {
    const { size } = await sharp(Buffer.from(frameSvg(spec)))
      // A blur leaves the outermost pixels slightly transparent.
      .removeAlpha()
      .png({ compressionLevel: 9 })
      .toFile(`${dir}${id}.png`)
    console.log(`${id}.png ${Math.round(size / 1024)} KB`)
  }

import type { FrameSpec } from './scenarios.ts'

/**
 * Draws one camera still. The same function makes the PNG files in `public/frames` and the pictures of
 * the visitor's own case in the browser, so it uses no Node APIs, no external fonts and no assets.
 *
 * Everything in the room is placed in metres and projected by one camera: x to the right, y up from the
 * floor, z away from the lens. That keeps the case, its sticker and its shadow in the same perspective.
 */
type Point = [x: number, y: number]
type Spot = [x: number, y: number, z: number]

const WIDTH = 1120
const HEIGHT = 680
const BAR = 84
const FOCAL = 900
const HORIZON = 205
const EYE = 1.9
const WALL = 8.2
const INK = '#121016'

const MONO = `'DejaVu Sans Mono', Menlo, Consolas, 'Liberation Mono', monospace`
const SANS = `'Noto Sans', 'Helvetica Neue', Arial, 'Liberation Sans', sans-serif`

const n = (value: number) => String(Math.round(value * 10) / 10)
/** Names of gates and places can be typed by a visitor. */
const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

const project = ([x, y, z]: Spot): Point => [WIDTH / 2 + (FOCAL * x) / z, HORIZON + (FOCAL * (EYE - y)) / z]
const flat = (points: Point[], fill: string, rest = '') =>
  `<polygon points="${points.map((p) => p.map(n).join()).join(' ')}" fill="${fill}" ${rest}/>`
const shape = (spots: Spot[], fill: string, rest = '') => flat(spots.map(project), fill, rest)
const line = (a: Spot, b: Spot, color: string, width: number, rest = '') => {
  const [[x1, y1], [x2, y2]] = [project(a), project(b)]
  return `<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" stroke="${color}" stroke-width="${width}" ${rest}/>`
}
/** A rectangle that faces the camera. */
const panel = (x0: number, x1: number, y0: number, y1: number, z: number, fill: string, rest = '') =>
  shape([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], fill, rest)
const ground = (x0: number, x1: number, z0: number, z1: number, fill: string, rest = '') =>
  shape([[x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1]], fill, rest)

/** A box parallel to the wall. Only the faces this camera can see are drawn. */
function box([x0, x1]: Point, [y0, y1]: Point, [z0, z1]: Point, [front, top, side]: string[]) {
  const x = x0 > 0 ? x0 : x1
  return [
    (x0 > 0 || x1 < 0) && shape([[x, y0, z0], [x, y1, z0], [x, y1, z1], [x, y0, z1]], side),
    y1 < EYE && shape([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], top),
    panel(x0, x1, y0, y1, z0, front),
  ].filter(Boolean).join('')
}

const range = (count: number) => Array.from({ length: count }, (_, i) => i)
const ring = (count: number, radius: (i: number) => number, turn = Math.PI / 2): Point[] =>
  range(count).map((i) => {
    const angle = turn + (2 * Math.PI * i) / count
    return [radius(i) * Math.cos(angle), radius(i) * Math.sin(angle)]
  })

/** Signs on the label, in units of half the label, y up. */
const ARM = 0.21
const SIGNS: Record<string, Point[][]> = {
  circle: [ring(72, () => 0.64)],
  square: [ring(4, () => 0.8, Math.PI / 4)],
  diamond: [ring(4, () => 0.78)],
  triangle: [[[0, 0.64], [0.7, -0.54], [-0.7, -0.54]]],
  star: [ring(10, (i) => (i % 2 ? 0.31 : 0.78))],
  cross: [[
    [-ARM, 0.66], [ARM, 0.66], [ARM, ARM], [0.66, ARM], [0.66, -ARM], [ARM, -ARM],
    [ARM, -0.66], [-ARM, -0.66], [-ARM, -ARM], [-0.66, -ARM], [-0.66, ARM], [-ARM, ARM],
  ]],
  stripes: [-0.75, -0.33, 0.09, 0.51].map((x) => [[x, 0.68], [x + 0.24, 0.68], [x + 0.24, -0.68], [x, -0.68]]),
}
const LABEL: Point[] = [[1, 1], [-1, 1], [-1, -1], [1, -1]].flatMap(([sx, sy], corner) =>
  range(7).map((i): Point => {
    const angle = ((corner + i / 6) * Math.PI) / 2
    return [sx * 0.86 + 0.14 * Math.cos(angle), sy * 0.86 + 0.14 * Math.sin(angle)]
  }),
)

/** Outline of a set of floor points: the shadow of a box is the hull of its corners moved along the light. */
function hull(points: Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const half = (list: Point[]) => {
    const out: Point[] = []
    for (const p of list) {
      while (out.length > 1) {
        const [[ax, ay], [bx, by]] = out.slice(-2)
        if ((bx - ax) * (p[1] - ay) - (by - ay) * (p[0] - ax) > 0) break
        out.pop()
      }
      out.push(p)
    }
    return out.slice(0, -1)
  }
  return [...half(sorted), ...half(sorted.reverse())]
}

interface Placing {
  /** Middle of the face, on the floor. */
  x: number
  z: number
  /** Radians. Positive: the right end is further away and the left side shows. */
  yaw: number
  /** How far the shadow of a point one metre up falls, along x and z. */
  light: Point
}

function flightCase({ x, z, yaw, light }: Placing, mark: string | null) {
  const [w, h, d, foot, lid] = [1.56, 1.1, 0.86, 0.17, 0.84]
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)]
  /** A point on or in the case: along the face from its left end, up from the underside, away from the face. */
  const on = (along: number, up: number, deep = 0): Spot => [
    x + c * (along - w / 2) - s * deep,
    foot + up,
    z + s * (along - w / 2) + c * deep,
  ]
  const front = (a0: number, a1: number, u0: number, u1: number, fill: string, rest = '') =>
    shape([on(a0, u0), on(a1, u0), on(a1, u1), on(a0, u1)], fill, rest)
  const end = yaw > 0 ? 0 : w
  const side = (d0: number, d1: number, u0: number, u1: number, fill: string, rest = '') =>
    shape([on(end, u0, d0), on(end, u0, d1), on(end, u1, d1), on(end, u1, d0)], fill, rest)

  const corners = [on(0, 0), on(w, 0), on(w, 0, d), on(0, 0, d)]
  const cast = (up: number) => corners.map(([cx, , cz]): Point => [cx + light[0] * up, cz + light[1] * up])
  const shadow = (from: number, to: number, opacity: number, blur: string) =>
    shape(hull([...cast(from), ...cast(to)]).map(([sx, sz]): Spot => [sx, 0, sz]), '#17131c', `opacity="${opacity}" filter="url(#${blur})"`)

  const wheel = (along: number, deep: number) => {
    const [cx, cy] = project(on(along, 0.07 - foot, deep))
    const r = (FOCAL * 0.07) / on(along, 0, deep)[2]
    return `${shape([on(along - 0.07, 0, deep), on(along + 0.07, 0, deep), on(along + 0.03, -0.09, deep), on(along - 0.03, -0.09, deep)], '#6d6c70')}
<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(r * 0.86)}" ry="${n(r)}" fill="#1f1d23"/><circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r * 0.36)}" fill="#8f8e90"/>`
  }
  const latch = (along: number) =>
    front(along - 0.085, along + 0.085, lid - 0.075, lid + 0.075, '#3c3b40') +
    front(along - 0.07, along + 0.07, lid - 0.06, lid + 0.06, '#c9c8c3') +
    front(along - 0.07, along + 0.07, lid - 0.006, lid + 0.006, '#3c3b40') +
    front(along - 0.022, along + 0.022, lid - 0.045, lid + 0.045, '#77767a')
  const knob = (along: number, up: number, deep = 0) => {
    const [cx, cy] = project(on(along, up, deep))
    return `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n((FOCAL * 0.034) / on(along, up, deep)[2])}" fill="#dcdbd5" stroke="#77767a" stroke-width="1.2"/>`
  }

  const [size, middle] = [0.335, 0.395]
  const label = (points: Point[], fill: string, shift = 0) =>
    shape(points.map(([px, py]) => on(w / 2 + px * size + shift, middle + py * size - shift)), fill)
  const sticker = mark === null ? '' : [
    `<g opacity="0.28">${label(LABEL, '#17131c', 0.014)}</g>`,
    label(LABEL, '#f7eed9'),
    ...(SIGNS[mark] ?? []).map((sign) => label(sign, '#1d1a21')),
  ].join('')

  const RAIL = 0.045
  return [
    shadow(0, h + foot, 0.34, 'soft'),
    shadow(0, 0.1, 0.5, 'tight'),
    wheel(end === 0 ? 0.13 : w - 0.13, d - 0.13),
    wheel(0.15, 0.06),
    wheel(w - 0.15, 0.06),
    // Lid, seen from above.
    shape([on(0, h), on(w, h), on(w, h, d), on(0, h, d)], '#d9d8d2', 'stroke="#d9d8d2"'),
    shape([on(0.07, h, 0.07), on(w - 0.07, h, 0.07), on(w - 0.07, h, d - 0.07), on(0.07, h, d - 0.07)], '#c4c4bf'),
    // The end in shade.
    side(0, d, 0, h, '#85858a'),
    side(RAIL, d - RAIL, RAIL, h - RAIL, '#65656c'),
    side(0, d, lid - 0.022, lid + 0.022, '#8f8f93'),
    side(0, d, lid - 0.004, lid + 0.004, '#2c2a31'),
    side(0.24, 0.62, 0.36, 0.6, '#3b3a41'),
    side(0.29, 0.57, 0.5, 0.545, '#a5a5a8'),
    // The face: panel, two dark bands, rails, lid line, latches.
    front(0, w, 0, h, '#dddcd6'),
    front(RAIL, w - RAIL, RAIL, h - RAIL, 'url(#face)'),
    front(0.14, 0.28, RAIL, h - RAIL, '#55555c'),
    front(w - 0.28, w - 0.14, RAIL, h - RAIL, '#55555c'),
    front(0, w, lid - 0.024, lid + 0.024, '#d2d1cb'),
    front(0, w, lid - 0.005, lid + 0.005, '#2c2a31'),
    latch(0.46),
    latch(w - 0.46),
    ...[0.02, w - 0.02].flatMap((a) => [knob(a, 0.02), knob(a, h - 0.02)]),
    knob(end, h - 0.02, d - 0.02),
    knob(end, 0.02, d - 0.02),
    sticker,
  ].join('\n')
}

function desk() {
  const tiles = range(7).flatMap((row) =>
    range(13).map((col) => {
      const [x, z] = [(col - 6.5) * 1.1, 2.6 + row * 0.8]
      return (row + col) % 2 ? ground(x, x + 1.1, z, z + 0.8, '#b9a07c') : ''
    }),
  )
  const holes = range(4).flatMap((row) =>
    range(7).map((col) => {
      const [x, y] = [1.62 + col * 0.42, 1.36 + row * 0.33]
      const card = (row * 5 + col * 3) % 4
      return (
        panel(x, x + 0.36, y, y + 0.27, WALL, '#4b2b22') +
        (card === 0 ? panel(x + 0.07, x + 0.25, y, y + 0.17, WALL, '#e9d9b6') : '') +
        (card === 1 ? panel(x + 0.16, x + 0.3, y, y + 0.21, WALL, '#c8643c') : '')
      )
    }),
  )
  const leaves = [-62, -40, -16, 8, 30, 54].map(
    (turn, i) =>
      `<path d="M0 0C-17 -30 -13 -74 0 -${100 + (i % 2) * 22}C13 -74 17 -30 0 0Z" transform="rotate(${turn})" fill="${i % 2 ? '#4f7a55' : '#3c6348'}"/>`,
  )
  const [potX, potY] = project([-2.45, 0.52, 7.6])
  const [lampX, lampY] = project([3.62, 1.14, 6.5])
  return [
    panel(-6, 6, 0, 4, WALL, '#e0bf8d'),
    `<rect width="${WIDTH}" height="${HEIGHT}" fill="url(#lamp)"/>`,
    panel(-6, 6, 0, 0.95, WALL, '#a9583d'),
    panel(-6, 6, 0.95, 1.02, WALL, '#7c3b2a'),
    ...range(12).map((i) => panel(-5.9 + i, -5.1 + i, 0.24, 0.84, WALL, '#b9654a')),
    panel(-6, 6, 0, 0.13, WALL, '#6b3225'),
    ground(-9, 9, 2, WALL, '#cdb48d'),
    ...tiles,
    `<rect y="${BAR}" width="${WIDTH}" height="${HEIGHT}" fill="url(#floor)"/>`,
    // The way out.
    panel(-4.72, -2.98, 0, 2.2, WALL, '#1f3f38'),
    ...[-4.62, -3.83].map((x) =>
      panel(x, x + 0.75, 0, 2.1, WALL, '#2f6a5b') +
      panel(x + 0.17, x + 0.58, 1.3, 1.9, WALL, '#bfd6bd') +
      panel(x + 0.17, x + 0.37, 1.3, 1.9, WALL, '#d5e5cf') +
      panel(x + 0.06, x + 0.69, 0.94, 1.02, WALL, '#d9c38f') +
      panel(x + 0.06, x + 0.69, 0.06, 0.3, WALL, '#26574a')),
    panel(-4.5, -3.2, 2.32, 2.84, WALL, '#14493b'),
    panel(-4.46, -3.24, 2.36, 2.8, WALL, '#1f8a68'),
    `<text x="${n(project([-3.85, 0, WALL])[0])}" y="${n(project([0, 2.44, WALL])[1])}" font-family="${SANS}" font-weight="700" font-size="40" letter-spacing="3" text-anchor="middle" fill="#f5fbef">EXIT</text>`,
    // Plant by the door.
    ground(-3.1, -2.25, 7.3, 7.7, '#17131c', 'opacity="0.22"'),
    `<g transform="translate(${n(potX)} ${n(potY)})">${leaves.join('')}<path d="M-27 -4H27L19 56H-19Z" fill="#e8dcc2"/><path d="M-27 -4H-4L-6 56H-19Z" fill="#cfc0a2"/></g>`,
    // Pigeonholes and the counter.
    panel(1.5, 4.66, 1.24, 2.76, WALL, '#7a4936'),
    ...holes,
    ground(1.0, 5.2, 5.5, 7.4, '#17131c', 'opacity="0.2" filter="url(#soft)"'),
    box([1.45, 6], [0, 1.06], [6.1, 7.2], ['#6a3c2c', '#f1e4c8', '#4a281e']),
    ...range(5).map((i) => panel(1.6 + i * 0.85, 2.3 + i * 0.85, 0.16, 0.9, 6.1, '#7d4a36')),
    box([1.38, 6], [1.06, 1.14], [6.02, 7.25], ['#dcc9a2', '#f4e9d0', '#b79f78']),
    // Papers, a screen turned to the clerk and a lamp.
    box([1.75, 2.15], [1.14, 1.2], [6.3, 6.6], ['#d9cdb5', '#fffaf0', '#b8ab92']),
    box([2.62, 2.74], [1.14, 1.3], [6.6, 6.7], ['#2b2830', '#3a3740', '#1f1d23']),
    panel(2.32, 3.06, 1.26, 1.72, 6.55, '#2b2830'),
    panel(2.36, 3.02, 1.3, 1.68, 6.55, '#3d3a44'),
    `<g transform="translate(${n(lampX)} ${n(lampY)})"><path d="M-20 0H20L15 -7H-15Z" fill="#3a2a22"/><path d="M-2.5 -5V-56H2.5V-5Z" fill="#c79b4b"/><path d="M-36 -52H36L21 -92H-21Z" fill="#f7cf73"/><path d="M-36 -52H36L34 -58H-34Z" fill="#fff0bd"/></g>`,
  ].join('\n')
}

function dock(spec: FrameSpec) {
  const gate = escape(spec.gate ?? '')
  const [left, right] = [0.62, 4.42]
  const [gateLeft, gateTop] = project([left, 2.18, WALL])
  const [gateRight, sill] = project([right, 0, WALL])
  const van = (x0: number, x1: number, y0: number, y1: number, fill: string, rest = '') =>
    panel(3.06 + x0, 3.06 + x1, y0, y1, 10.2, fill, rest)
  /** Roofs of the town below the dock: from, to and height, far away. */
  const roofs = [[2, 3.3, 0.5], [3.3, 4.6, -0.6], [9.4, 11.2, -0.2], [11.2, 12.3, 0.9], [12.3, 14.4, -0.9], [14.4, 15.3, 0.2], [15.3, 17, -0.5]]
  return [
    panel(-6, 6, 0, 4, WALL, '#6d6a80'),
    `<rect width="${WIDTH}" height="${HEIGHT}" fill="url(#sconce)"/>`,
    ...range(6).map((i) => line([-5.6 + i * 1.25, 0, WALL], [-5.6 + i * 1.25, 4, WALL], '#58556a', 2)),
    panel(-6, 6, 0, 0.9, WALL, '#4a475a'),
    panel(-6, 6, 0.9, 0.95, WALL, '#8d89a0'),
    ground(-9, 9, 2, WALL, '#a39a92'),
    ...[3.3, 4.5, 6.2].map((z) => line([-9, 0, z], [9, 0, z], '#8b827b', 2)),
    ...range(9).map((i) => line([-8 + i * 2, 0, 2], [-8 + i * 2, 0, WALL], '#8b827b', 2)),
    `<rect y="${BAR}" width="${WIDTH}" height="${HEIGHT}" fill="url(#floor)"/>`,
    // Open gate: evening outside and the back of a van.
    panel(left - 0.16, right + 0.16, 0, 2.34, WALL, '#2a2834'),
    `<clipPath id="opening"><rect x="${n(gateLeft)}" y="${n(gateTop)}" width="${n(gateRight - gateLeft)}" height="${n(sill - gateTop)}"/></clipPath>
<g clip-path="url(#opening)"><rect width="${WIDTH}" height="${HEIGHT}" fill="url(#dusk)"/>`,
    ...roofs.map(([x0, x1, top]) => panel(x0, x1, -6, top, 30, '#4a3f68')),
    ground(-9, 30, WALL, 13.5, '#45404f'),
    ground(-9, 30, 13.3, 13.5, '#8d8494'),
    ground(1.8, 4.5, 9.7, 11, '#17131c', 'opacity="0.45"'),
    van(-0.86, -0.56, 0, 0.5, '#18161c'),
    van(0.56, 0.86, 0, 0.5, '#18161c'),
    van(-1.04, 1.04, 0.3, 2.42, '#d8cdb9', 'stroke="#d8cdb9" stroke-width="14" stroke-linejoin="round"'),
    van(-0.98, 0.98, 0.52, 2.4, '#efe6d5'),
    van(-0.98, -0.01, 0.52, 2.4, '#e4dac7'),
    van(-0.86, -0.12, 1.5, 2.16, '#2c3047'),
    van(0.12, 0.86, 1.5, 2.16, '#2c3047'),
    van(0.12, 0.5, 1.5, 2.16, '#464b6a'),
    van(-0.012, 0.012, 0.52, 2.4, '#a2967f'),
    van(-0.1, -0.05, 1.1, 1.34, '#6f6656'),
    van(0.05, 0.1, 1.1, 1.34, '#6f6656'),
    van(-1.02, -0.88, 0.8, 1.3, '#d9412e'),
    van(0.88, 1.02, 0.8, 1.3, '#d9412e'),
    van(-0.28, 0.28, 0.66, 0.82, '#fbf6ea', 'stroke="#a2967f" stroke-width="1"'),
    van(-1.1, 1.1, 0.3, 0.48, '#4a4652'),
    '</g>',
    // Rolled-up shutter under the lintel.
    panel(left, right, 2.02, 2.18, WALL, '#4c495c'),
    ...range(2).map((i) => panel(left, right, 2.11 - i * 0.08, 2.18 - i * 0.08, WALL, i ? '#7f7c90' : '#9693a6')),
    `<text x="${n((gateLeft + gateRight) / 2)}" y="${n(project([0, 2.44, WALL])[1])}" font-family="${SANS}" font-weight="700" font-size="${n(Math.min(66, 620 / Math.max(gate.length, 1)))}" letter-spacing="8" text-anchor="middle" fill="#f4e7c9">${gate}</text>`,
    // Wall lamp, pallets and boxes on the left.
    `<path d="M196 ${BAR}V112" stroke="#2a2834" stroke-width="7"/><path d="M150 146Q156 110 196 108Q236 110 242 146Z" fill="#2a2834"/><path d="M158 146H234Q226 158 196 158Q166 158 158 146Z" fill="#ffe7a8"/>`,
    ground(-5.2, -2.7, 6.7, 7.8, '#17131c', 'opacity="0.3" filter="url(#soft)"'),
    ...range(3).map((i) => box([-5.2, -3.5], [i * 0.16, i * 0.16 + 0.1], [6.9, 7.8], ['#a97b4c', '#c99a66', '#7d5835'])),
    box([-5.0, -3.95], [0.42, 1.06], [7, 7.7], ['#c08a55', '#d9a872', '#8f6238']),
    panel(-4.55, -4.4, 0.42, 1.06, 7, '#d9b887'),
    box([-4.8, -4.15], [1.06, 1.5], [7.05, 7.6], ['#b57f4c', '#d09d68', '#875b34']),
    ...(spec.floorStripes ? hazard() : []),
  ].join('\n')
}

/** Yellow tape across the whole floor, in front of the gate. */
const hazard = () => {
  const [near, far] = [5.15, 5.95]
  return [
    ground(-9, 9, near, far, '#3a3532'),
    ...range(24).map((i) => {
      const x = -6.4 + i * 0.56
      return shape([[x, 0, near], [x + 0.28, 0, near], [x + 0.58, 0, far], [x + 0.3, 0, far]], '#e8b52e')
    }),
  ]
}

/** A camera on a tripod at the moment its flash goes off. It lights the room, so the scene washes out. */
function burst(x: number, z: number) {
  const [cx, cy] = project([x, 1.42, z])
  const star = (points: number, long: number, short: number, turn: number) =>
    flat(ring(points * 2, (i) => (i % 2 ? short : long * (i % 4 ? 0.62 : 1)), turn).map(([px, py]) => [cx + px, cy + py]), '#fff')
  const leg = (dx: number, dz: number) => line([x, 1.1, z], [x + dx, 0, z + dz], '#2b2830', 7, 'stroke-linecap="round"')
  return `<radialGradient id="glow" gradientUnits="userSpaceOnUse" cx="${n(cx)}" cy="${n(cy)}" r="640">
<stop offset="0" stop-color="#fff"/><stop offset="0.16" stop-color="#fffdf4" stop-opacity="0.95"/><stop offset="0.45" stop-color="#fffaf0" stop-opacity="0.6"/><stop offset="1" stop-color="#fff8ea" stop-opacity="0.34"/></radialGradient>
<rect width="${WIDTH}" height="${HEIGHT}" fill="url(#glow)"/>
${leg(-0.42, -0.1)}${leg(0.4, -0.14)}${leg(0.05, 0.4)}
${panel(x - 0.2, x + 0.2, 1.06, 1.32, z, '#2b2830')}${panel(x - 0.09, x + 0.09, 1.32, 1.37, z, '#2b2830')}
<circle cx="${n(cx)}" cy="${n(project([x, 1.19, z])[1])}" r="20" fill="#16141a" stroke="#6d6a74" stroke-width="4"/>
<g filter="url(#soft)">${star(8, 250, 34, 0.2)}</g>${star(8, 210, 22, 0.2)}<circle cx="${n(cx)}" cy="${n(cy)}" r="40" fill="#fff"/>`
}

const DEFS = `<defs>
<linearGradient id="face" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b7b7b4"/><stop offset="1" stop-color="#9b9b9b"/></linearGradient>
<linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0.5" stop-color="#17131c" stop-opacity="0"/><stop offset="1" stop-color="#17131c" stop-opacity="0.26"/></linearGradient>
<linearGradient id="dusk" gradientUnits="userSpaceOnUse" x1="0" y1="170" x2="0" y2="330"><stop offset="0" stop-color="#37406f"/><stop offset="0.55" stop-color="#c9727a"/><stop offset="0.8" stop-color="#f4b06a"/></linearGradient>
<radialGradient id="lamp" gradientUnits="userSpaceOnUse" cx="1060" cy="235" r="620"><stop offset="0" stop-color="#fff0c2" stop-opacity="0.85"/><stop offset="1" stop-color="#fff0c2" stop-opacity="0"/></radialGradient>
<radialGradient id="sconce" gradientUnits="userSpaceOnUse" cx="196" cy="150" r="420"><stop offset="0" stop-color="#ffedc8" stop-opacity="0.62"/><stop offset="1" stop-color="#ffedc8" stop-opacity="0"/></radialGradient>
<filter id="soft" x="-20%" y="-40%" width="140%" height="180%"><feGaussianBlur stdDeviation="6"/></filter>
<filter id="tight" x="-20%" y="-40%" width="140%" height="180%"><feGaussianBlur stdDeviation="2.5"/></filter>
<filter id="exposure" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="0.8"/></filter>
</defs>`

/**
 * A long exposure that catches a change of second records each digit for part of the time. Every layer is a
 * whole opaque plate and layer k has opacity 1/k, so the result is the plain average of all of them.
 * The digits are large and thin on purpose: bold ones cover each other, and then nobody can tell 5 from 6.
 */
const clockPlate = (clock: string[]) =>
  clock
    .map(
      (time, i) => `<g opacity="${(1 / (i + 1)).toFixed(4)}"><rect x="690" y="-9" width="440" height="${BAR + 9}" fill="${INK}"/>
<text x="1094" y="71" font-family="${MONO}" font-size="80" text-anchor="end" fill="#fff">${escape(time)}</text></g>`,
    )
    .join('')

export function frameSvg(spec: FrameSpec): string {
  const onDesk = spec.camera === 'A'
  const placing: Placing = onDesk
    ? { x: 0.12, z: 4.35, yaw: 0.36, light: [-0.75, 0.35] }
    : { x: -0.95, z: 4.3, yaw: -0.38, light: [0.8, 0.3] }
  const content = [
    onDesk ? desk() : dock(spec),
    spec.flash ? burst(placing.x, 4.9) : flightCase(placing, spec.mark),
    `<rect x="-9" y="-9" width="${WIDTH + 18}" height="${BAR + 9}" fill="${INK}"/>`,
    `<circle cx="40" cy="42" r="9" fill="#e5533c"/>`,
    `<text x="66" y="56" font-family="${MONO}" font-weight="700" font-size="40" fill="#f6efe0">CAM ${spec.camera}</text>`,
    `<text x="262" y="56" font-family="${MONO}" font-size="40" fill="#c9c2b4">${escape(spec.place)}</text>`,
    clockPlate(spec.clock),
  ].join('\n')
  const blurred = spec.clock.length > 1 ? `<g filter="url(#exposure)">${content}</g>` : content
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}">
${DEFS}
${blurred}
</svg>
`
}

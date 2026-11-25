import { expect, mock, test } from 'claude-code/testing'
import { dots, heat } from '../hooks/register'

const USAGE = {
  startedAt: 0,
  context: { window: 1000000, tokens: 245000, percent: 24 },
  rateLimits: [{ kind: 'five_hour', percentUsed: 58 }, { kind: 'seven_day', percentUsed: 47 }],
  cost: { usd: 3.4 },
}

const PROPS = {
  hasSurvey: false,
  isWorking: false,
  maxRows: 4,
  bodyColumns: 100,
  scroll: { offset: 0, bodyRows: 4 },
  view: {},
} as const

test('the gauges fill five rounds by half steps and leave the rest hollow', async () => {
  expect(dots(0)).toEqual({ on: '', started: '', off: '○○○○○' })
  expect(dots(24)).toEqual({ on: '●', started: '○', off: '○○○' })
  expect(dots(40)).toEqual({ on: '●●', started: '', off: '○○○' })
  expect(dots(100)).toEqual({ on: '●●●●●', started: '', off: '' })
  expect(dots(130)).toEqual({ on: '●●●●●', started: '', off: '' })
})

test('a round of 20 points shows its outline up to 10, half from 10, full from 17', async () => {
  expect(dots(41)).toEqual({ on: '●●', started: '○', off: '○○' })
  expect(dots(49)).toEqual({ on: '●●', started: '○', off: '○○' })
  expect(dots(50)).toEqual({ on: '●●◐', started: '', off: '○○' })
  expect(dots(56)).toEqual({ on: '●●◐', started: '', off: '○○' })
  expect(dots(57)).toEqual({ on: '●●●', started: '', off: '○○' })
  expect(dots(60)).toEqual({ on: '●●●', started: '', off: '○○' })
  expect(dots(96)).toEqual({ on: '●●●●◐', started: '', off: '' })
  expect(dots(97)).toEqual({ on: '●●●●●', started: '', off: '' })
  // The fill is rounded to a whole percent first: 49.6 reads as 50, so as a half.
  expect(dots(49.6)).toEqual({ on: '●●◐', started: '', off: '○○' })
  expect(dots(0.4)).toEqual({ on: '', started: '', off: '○○○○○' })
})

test('the gauge colour runs green, yellow, orange, then red from 95%', async () => {
  const rgb = (pct: number) => {
    const h = heat(pct)
    return { r: parseInt(h.slice(1, 3), 16), g: parseInt(h.slice(3, 5), 16), b: parseInt(h.slice(5, 7), 16) }
  }
  const green = rgb(0)
  const yellow = rgb(47.5)
  const orange = rgb(71.25)
  const red = rgb(95)
  expect(green.g).toBeGreaterThan(green.r)
  expect(Math.abs(yellow.r - yellow.g)).toBeLessThan(8)
  expect(orange.r).toBeGreaterThan(orange.g)
  expect(orange.g).toBeGreaterThan(orange.b)
  expect(red.g).toBe(red.b)
  expect(heat(100)).toBe(heat(95))
})

test('the 7-day window shows as a 7D gauge after CTX', async ($, on) => {
  mock.store(on)
  mock.clock(on, { now: Date.parse('2098-12-31T22:00:00Z') })
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({ value: USAGE }))
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })

  const band = await $.ui.mount({ plugin: 'ribbon', surface: 'desktop', component: 'AbovePrompt', props: PROPS })
  // 47% fills two rounds and starts the third: its outline takes the gauge colour, the rest stay grey.
  expect(await band.find({ text: '●●' })).toBeDefined()
  const outlines = (await band.findAll({ text: '○' })).map(t => t.props.color)
  expect(outlines).toContain(heat(47))
  expect(outlines).toContain(heat(24))
  const all = JSON.stringify(await band.find({ type: 'Box' }))
  expect(all.indexOf('CTX')).toBeLessThan(all.indexOf('7D'))
  expect(all.indexOf('7D')).toBeLessThan(all.indexOf('$3.40'))
  await band.unmount()
})

test('a rate-limit measurement moves the 7D gauge, and none hides it', async ($, on) => {
  mock.store(on)
  mock.clock(on, { now: Date.parse('2098-12-31T22:00:00Z') })
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({ value: { ...USAGE, rateLimits: [] } }))
  on('session.measure', ($, e) => ({ changed: e.changed }))
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })

  let band = await $.ui.mount({ plugin: 'ribbon', surface: 'desktop', component: 'AbovePrompt', props: PROPS })
  expect(JSON.stringify(await band.find({ type: 'Box' })).includes('7D')).toBe(false)
  await band.unmount()

  await $.session.measure({
    context: USAGE.context,
    rateLimits: [{ kind: 'seven_day', percentUsed: 91.5 }],
    cost: USAGE.cost,
    changed: ['rateLimits'],
  })
  band = await $.ui.mount({ plugin: 'ribbon', surface: 'desktop', component: 'AbovePrompt', props: PROPS })
  expect(await band.find({ text: '●●●●◐' })).toBeDefined()
  await band.unmount()
})

test('a gauge reveals its percent on hover below 97%, and prints it beside the rounds from 97%', async ($, on) => {
  mock.store(on)
  mock.clock(on, { now: Date.parse('2098-12-31T22:00:00Z') })
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({ value: USAGE }))
  on('session.measure', ($, e) => ({ changed: e.changed }))
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })

  type Node = { type?: string; props?: Record<string, unknown>; hover?: unknown; children?: unknown[] }
  // The hover layers (hidden Boxes) and the percents drawn outside of them.
  const scan = (n: unknown, inHidden = false, out = { hovers: [] as Node[], printed: [] as string[] }) => {
    if (typeof n === 'string') {
      if (!inHidden && n.includes('%')) out.printed.push(n.trim())
      return out
    }
    if (!n || typeof n !== 'object') return out
    if (Array.isArray(n)) { n.forEach(c => scan(c, inHidden, out)); return out }
    const node = n as Node
    const hidden = inHidden || (node.type === 'Box' && node.props?.display === 'none')
    if (node.type === 'Box' && node.props?.display === 'none') out.hovers.push(node)
    scan(node.children, hidden, out)
    return out
  }
  const drawn = async (bodyColumns: number) => {
    const band = await $.ui.mount({ plugin: 'ribbon', surface: 'desktop', component: 'AbovePrompt', props: { ...PROPS, bodyColumns } })
    const out = scan(await band.drawn())
    await band.unmount()
    return out
  }

  for (const bodyColumns of [100, 36]) {
    // 24% and 47%: nothing printed, one hover layer per gauge.
    const low = await drawn(bodyColumns)
    expect(low.printed).toEqual([])
    expect(low.hovers).toHaveLength(2)
    for (const p of low.hovers) {
      expect(p.hover).toEqual({ display: 'flex' })
      expect(p.props?.position).toBe('absolute')
    }
    expect(JSON.stringify(low.hovers[0])).toContain('24%')
    expect(JSON.stringify(low.hovers[1])).toContain('47%')
  }

  await $.session.measure({
    context: { ...USAGE.context, percent: 96.4 },
    rateLimits: [{ kind: 'seven_day', percentUsed: 97 }],
    cost: USAGE.cost,
    changed: ['context', 'rateLimits'],
  })
  for (const bodyColumns of [100, 36]) {
    // 96.4 rounds to 96: still a hover. 97 prints beside the 7D rounds and drops its hover.
    const mixed = await drawn(bodyColumns)
    expect(mixed.printed).toEqual(['97%'])
    expect(mixed.hovers).toHaveLength(1)
    expect(JSON.stringify(mixed.hovers[0])).toContain('96%')
  }

  await $.session.measure({ context: { ...USAGE.context, percent: 100 }, rateLimits: [{ kind: 'seven_day', percentUsed: 98 }], cost: USAGE.cost, changed: ['context', 'rateLimits'] })
  const full = await drawn(100)
  expect(full.printed).toEqual(['100%', '98%'])
  expect(full.hovers).toHaveLength(0)
})

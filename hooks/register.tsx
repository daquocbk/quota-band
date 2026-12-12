import { atom, read, update } from 'claude-code'
import type { CoreEngineInterface, Register } from 'claude-code'

import type { SlotQ, Win } from '../types'

const slotsAtom = atom({ plugin: 'quota-band', key: 'slots' } as const, [] as SlotQ[])
const errorAtom = atom({ plugin: 'quota-band', key: 'error' } as const, '')

const SCRIPT = 'H:/My Drive/THP/00_SYSTEM/tools/quota_line.py'

const tone = (left: number | null) => (left === null ? undefined : left < 10 ? 'error' : left < 30 ? 'warning' : 'success')
const dur = (s: number) =>
  s < 86400 ? `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}m` : `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h`
const label = (k: string) => (k === 'Tuan' ? 'Week' : k)

const apply = async ($: CoreEngineInterface, slots: SlotQ[], error: string) => {
  await update($, slotsAtom, () => slots)
  await update($, errorAtom, () => error)
  $.ui.invalidate('ui.render')
}

const refresh = async ($: CoreEngineInterface) => {
  try {
    const r = await $.process.run(['py', '-I', SCRIPT, '--json'], { timeoutMs: 20000 })
    if (r.exitCode === 0 && r.stdout.trim()) await apply($, JSON.parse(r.stdout.trim()) as SlotQ[], '')
    else await apply($, [], 'exit=' + r.exitCode + ' ' + String(r.stderr).slice(0, 120))
  } catch (err) {
    await apply($, [], String(err).slice(0, 140))
  }
}

export const register: Register = on => {
  let started = false

  on('session.start', async ($, e, next) => {
    if (!started) {
      started = true
      await refresh($)
      $.clock.every(60000, () => refresh($))
    }
    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    await refresh($)
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const slots = await read($, slotsAtom)
    const error = await read($, errorAtom)
    const { Box, Text } = $.ui.resolve(e)

    const row = (s: SlotQ) => (
      <Box key={s.slot} flexDirection="row" gap="md">
        <Box width={7}><Text size="caption" bold>{s.slot}</Text></Box>
        <Box width={17}><Text size="caption" dimColor>{s.who}</Text></Box>
        {s.w.length === 0 ? <Text size="caption" dimColor>chưa có số</Text> : null}
        {s.w.filter((w: Win) => w.k === '5h' || w.k === 'Tuan').map((w: Win) => (
          <Box key={w.k} flexDirection="row" gap="xs">
            <Box width={6}><Text size="caption" bold color="claude">{label(w.k)}:</Text></Box>
            <Box width={5}><Text size="caption" bold tabular color={tone(w.left)}>{w.left === null ? '?' : `${w.left}%`}</Text></Box>
            <Box width={8}>{w.reset !== null ? <Text size="caption" tabular dimColor>{dur(w.reset)}</Text> : null}</Box>
          </Box>
        ))}
      </Box>
    )

    return (
      <Box flexDirection="column">
        {await next(e)}
        {error ? <Text key="err" size="caption" color="error">quota: lỗi {error}</Text> : null}
        {slots.map(row)}
      </Box>
    )
  })
}

import { describe, expect, it } from 'vitest'
import { analyzeLrc, processLrc } from '../lrcParser'

const SAMPLE = `[ti:测试]
[ar:注律]
[offset:10]
[00:00.00]作词：某人
[00:04.80]晚风轻轻吹过海港

[00:09.60][00:21.60]灯火在远处摇晃
[02:53.038]我把心事写进月光`

describe('analyzeLrc', () => {
  it('keeps metadata, blank lines and credits while collecting only lyric lines', () => {
    const analysis = analyzeLrc(SAMPLE)
    expect(analysis.lyricLines).toEqual([
      '晚风轻轻吹过海港',
      '灯火在远处摇晃',
      '我把心事写进月光',
    ])
    expect(analysis.rows.find((row) => row.kind === 'credit')?.content).toContain('作词')
    expect(analysis.rows.filter((row) => row.kind === 'blank')).toHaveLength(1)
  })
})

describe('processLrc', () => {
  it('injects a paired line with identical tags and preserves every original line', async () => {
    const output = await processLrc(SAMPLE, (lines) =>
      lines.map((line) => `译：${line}`),
    )
    const lines = output.split('\n')

    expect(lines).toContain('[00:00.00]作词：某人')
    expect(lines).not.toContain('[00:00.00]译：作词：某人')
    expect(lines).toContain('[00:04.80]晚风轻轻吹过海港')
    expect(lines).toContain('[00:04.80]译：晚风轻轻吹过海港')
    expect(lines).toContain('[00:09.60][00:21.60]灯火在远处摇晃')
    expect(lines).toContain('[00:09.60][00:21.60]译：灯火在远处摇晃')
    expect(lines).toContain('[02:53.038]我把心事写进月光')
    expect(lines).toContain('[02:53.038]译：我把心事写进月光')
    expect(lines).toContain('')

    const originalCount = SAMPLE.split('\n').length
    expect(lines.length).toBe(originalCount + 3)
  })

  it('preserves CRLF and a final newline', async () => {
    const input = '[ti:测试]\r\n[00:01.00]你好\r\n'
    const output = await processLrc(input, () => ['nei5 hou2'])
    expect(output).toBe('[ti:测试]\r\n[00:01.00]你好\r\n[00:01.00]nei5 hou2\r\n')
  })

  it('does not call the transform for an empty LRC', async () => {
    let called = false
    const output = await processLrc('[ti:空]', () => {
      called = true
      return []
    })
    expect(called).toBe(false)
    expect(output).toBe('[ti:空]')
  })

  it('rejects a transform result with a different line count', async () => {
    await expect(processLrc('[00:01.00]你好', () => ['one', 'two'])).rejects.toThrow(
      '行数不匹配',
    )
  })
})

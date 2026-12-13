import { describe, expect, it, vi } from 'vitest'
import {
  translateLines,
  TranslationCancelledError,
  type FetchResponseLike,
  type Fetcher,
} from '../translator'

function jsonResponse(payload: unknown, status = 200): FetchResponseLike {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 200 ? 'OK' : 'Error',
    async text() {
      return JSON.stringify(payload)
    },
  }
}

function completion(content: string): FetchResponseLike {
  return jsonResponse({
    choices: [{ message: { role: 'assistant', content } }],
  })
}

describe('translateLines', () => {
  it('preserves line counts and empty lines while sending only non-empty lines', async () => {
    const fetcher = vi.fn<Fetcher>(async () =>
      completion('```json\n["Hello","World"]\n```'),
    )

    const result = await translateLines(['你好', '', '世界'], {
      baseUrl: 'https://example.com/v1',
      apiKey: 'test-key',
      model: 'test-model',
      sourceLang: 'zh',
      targetLang: 'en',
      fetcher,
    })

    expect(result).toEqual(['Hello', '', 'World'])
    expect(fetcher).toHaveBeenCalledTimes(1)

    const body = JSON.parse(fetcher.mock.calls[0][1].body) as {
      messages: Array<{ content: string }>
    }
    const payload = JSON.parse(body.messages[1].content) as { lines: string[] }
    expect(payload.lines).toEqual(['你好', '世界'])
  })

  it('splits long inputs into sequential batches', async () => {
    const fetcher = vi.fn<Fetcher>(async (_url, init) => {
      const body = JSON.parse(init.body) as {
        messages: Array<{ content: string }>
      }
      const payload = JSON.parse(body.messages[1].content) as { lines: string[] }
      return completion(JSON.stringify(payload.lines.map((line) => `T:${line}`)))
    })

    const result = await translateLines(['一', '二', '三', '四', '五'], {
      baseUrl: 'https://example.com/v1',
      apiKey: 'test-key',
      model: 'test-model',
      sourceLang: 'zh',
      targetLang: 'en',
      maxLinesPerBatch: 2,
      fetcher,
    })

    expect(result).toEqual(['T:一', 'T:二', 'T:三', 'T:四', 'T:五'])
    expect(fetcher).toHaveBeenCalledTimes(3)
  })

  it('throws when the API returns a different number of lines', async () => {
    await expect(
      translateLines(['一', '二'], {
        baseUrl: 'https://example.com/v1',
        apiKey: 'test-key',
        model: 'test-model',
        sourceLang: 'zh',
        targetLang: 'en',
        fetcher: async () => completion('["only one"]'),
      }),
    ).rejects.toThrow('行数不一致')
  })

  it('supports local services without an API key', async () => {
    const fetcher = vi.fn<Fetcher>(async () => completion('["Hello"]'))
    const result = await translateLines(['你好'], {
      baseUrl: 'http://localhost:11434/v1',
      apiKey: '',
      model: 'qwen2.5:7b',
      sourceLang: 'zh',
      targetLang: 'en',
      fetcher,
    })
    expect(result).toEqual(['Hello'])
    expect(fetcher.mock.calls[0][1].headers.Authorization).toBeUndefined()
  })

  it('reports cancellation', async () => {
    const controller = new AbortController()
    controller.abort()

    await expect(
      translateLines(['你好'], {
        baseUrl: 'https://example.com/v1',
        apiKey: 'test-key',
        model: 'test-model',
        sourceLang: 'zh',
        targetLang: 'en',
        signal: controller.signal,
        fetcher: async () => completion('["Hello"]'),
      }),
    ).rejects.toBeInstanceOf(TranslationCancelledError)
  })

  it('normalizes newlines inside a translated line to avoid breaking LRC output', async () => {
    const result = await translateLines(['你好'], {
      baseUrl: 'https://example.com/v1',
      apiKey: 'test-key',
      model: 'test-model',
      sourceLang: 'zh',
      targetLang: 'en',
      fetcher: async () => completion('["Hello\\nWorld"]'),
    })
    expect(result).toEqual(['Hello World'])
  })
})

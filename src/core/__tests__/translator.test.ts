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

function googleResponse(value: string): FetchResponseLike {
  return jsonResponse([[[value, 'source', null, null, 10]]])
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

    const body = JSON.parse(fetcher.mock.calls[0][1].body ?? '{}') as {
      messages: Array<{ content: string }>
    }
    const payload = JSON.parse(body.messages[1].content) as { lines: string[] }
    expect(payload.lines).toEqual(['你好', '世界'])
  })

  it('splits long inputs into sequential batches', async () => {
    const fetcher = vi.fn<Fetcher>(async (_url, init) => {
      const body = JSON.parse(init.body ?? '{}') as {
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

describe('translateLines · Google free provider', () => {
  it('needs no API key and preserves line counts through newline batching', async () => {
    const fetcher = vi.fn<Fetcher>(async (url, init) => {
      expect(init.method).toBe('GET')
      const parsed = new URL(url)
      expect(parsed.searchParams.get('sl')).toBe('zh-CN')
      expect(parsed.searchParams.get('tl')).toBe('en')
      expect(parsed.searchParams.get('q')).toBe('你好\n世界')
      return googleResponse('Hello\nWorld')
    })

    const result = await translateLines(['你好', '', '世界'], {
      provider: 'google',
      baseUrl: '',
      apiKey: '',
      model: '',
      sourceLang: 'zh',
      targetLang: 'en',
      fetcher,
    })

    expect(result).toEqual(['Hello', '', 'World'])
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('falls back to individual requests when the provider merges lines', async () => {
    const fetcher = vi.fn<Fetcher>(async (url) => {
      const query = new URL(url).searchParams.get('q')
      if (query === '你好\n世界') return googleResponse('Hello World')
      if (query === '你好') return googleResponse('Hello')
      if (query === '世界') return googleResponse('World')
      throw new Error(`unexpected query: ${query}`)
    })

    const result = await translateLines(['你好', '世界'], {
      provider: 'google',
      baseUrl: '',
      apiKey: '',
      model: '',
      sourceLang: 'auto',
      targetLang: 'en',
      fetcher,
    })

    expect(result).toEqual(['Hello', 'World'])
    expect(fetcher).toHaveBeenCalledTimes(3)
  })

  it('supports custom language names through the free provider', async () => {
    const fetcher = vi.fn<Fetcher>(async (url) => {
      const parsed = new URL(url)
      expect(parsed.searchParams.get('sl')).toBe('auto')
      expect(parsed.searchParams.get('tl')).toBe('ja')
      return googleResponse('こんにちは')
    })

    const result = await translateLines(['Hello'], {
      provider: 'google',
      baseUrl: '',
      apiKey: '',
      model: '',
      sourceLang: 'Auto',
      targetLang: 'Japanese',
      fetcher,
    })

    expect(result).toEqual(['こんにちは'])
  })

  it('reports Google rate-limit errors with a helpful message', async () => {
    await expect(
      translateLines(['你好'], {
        provider: 'google',
        baseUrl: '',
        apiKey: '',
        model: '',
        sourceLang: 'zh',
        targetLang: 'en',
        fetcher: async () => ({
          ok: false,
          status: 429,
          statusText: 'Too Many Requests',
          async text() {
            return ''
          },
        }),
      }),
    ).rejects.toThrow('公共接口可能已限流')
  })
})

describe('translateLines · Microsoft Azure provider', () => {
  it('sends a batch request with Azure headers and preserves line count', async () => {
    const fetcher = vi.fn<Fetcher>(async (url, init) => {
      expect(init.method).toBe('POST')
      expect(url).toBe(
        'https://api.cognitive.microsofttranslator.com/translate?api-version=3.0&from=zh-Hans&to=en',
      )
      expect(init.headers['Ocp-Apim-Subscription-Key']).toBe('ms-key')
      expect(init.headers['Ocp-Apim-Subscription-Region']).toBe('eastasia')
      expect(JSON.parse(init.body ?? '[]')).toEqual([
        { Text: '你好' },
        { Text: '世界' },
      ])
      return jsonResponse([
        { translations: [{ text: 'Hello', to: 'en' }] },
        { translations: [{ text: 'World', to: 'en' }] },
      ])
    })

    const result = await translateLines(['你好', '', '世界'], {
      provider: 'microsoft',
      baseUrl: '',
      apiKey: '',
      model: '',
      microsoftApiKey: 'ms-key',
      microsoftRegion: 'eastasia',
      sourceLang: 'zh',
      targetLang: 'en',
      fetcher,
    })

    expect(result).toEqual(['Hello', '', 'World'])
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('supports a custom Microsoft endpoint and omits auto source', async () => {
    const fetcher = vi.fn<Fetcher>(async (url) => {
      expect(url).toBe(
        'https://api.translator.azure.cn/translate?api-version=3.0&to=zh-Hans',
      )
      return jsonResponse([{ translations: [{ text: '你好' }] }])
    })

    const result = await translateLines(['Hello'], {
      provider: 'microsoft',
      baseUrl: '',
      apiKey: '',
      model: '',
      microsoftApiKey: 'ms-key',
      microsoftEndpoint: 'https://api.translator.azure.cn/',
      sourceLang: 'auto',
      targetLang: 'zh',
      fetcher,
    })

    expect(result).toEqual(['你好'])
  })

  it('requires a Microsoft API key', async () => {
    await expect(
      translateLines(['你好'], {
        provider: 'microsoft',
        baseUrl: '',
        apiKey: '',
        model: '',
        sourceLang: 'zh',
        targetLang: 'en',
      }),
    ).rejects.toThrow('Azure Translator 订阅 Key')
  })
})

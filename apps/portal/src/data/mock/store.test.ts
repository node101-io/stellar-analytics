import { describe, expect, it, vi } from 'vitest'
import { createMockStore } from './store'

function fakeStorage() {
  const m = new Map<string, string>()
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  }
}

describe('mock store', () => {
  it('persists and reloads state', () => {
    const storage = fakeStorage()
    createMockStore(storage).update((s) => ({ ...s, scenario: 'empty' }))
    expect(createMockStore(storage).read().scenario).toBe('empty')
  })
  it('notifies subscribers and supports unsubscribe', () => {
    const store = createMockStore()
    const fn = vi.fn()
    const off = store.subscribe(fn)
    store.update((s) => ({ ...s, scenario: 'slow' }))
    expect(fn).toHaveBeenCalledTimes(1)
    off()
    store.update((s) => ({ ...s, scenario: 'error' }))
    expect(fn).toHaveBeenCalledTimes(1)
  })
  it('survives corrupt storage and resets', () => {
    const storage = fakeStorage()
    storage.setItem('n101.mock.v1', '{not json')
    const store = createMockStore(storage)
    expect(store.read().scenario).toBe('default')
    store.update((s) => ({ ...s, scenario: 'empty' }))
    store.reset()
    expect(store.read().scenario).toBe('default')
  })
})

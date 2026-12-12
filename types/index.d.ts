export type Win = { k: string; left: number | null; reset: number | null }
export type SlotQ = { slot: string; service: string; who: string; age: number | null; w: Win[] }

declare module 'claude-code' {
  interface PluginState {
    'quota-band': { slots: SlotQ[]; error: string }
  }
}

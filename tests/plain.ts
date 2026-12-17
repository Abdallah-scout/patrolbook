import type { State } from '../src/core/state'

/** A state as plain sorted data, for comparing. */
export const plain = (s: State) => JSON.parse(JSON.stringify(s, (_, v) => (v instanceof Map ? [...v].sort(([a], [b]) => (a < b ? -1 : 1)) : v))) as unknown

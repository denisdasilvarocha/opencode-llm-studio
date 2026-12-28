import { EventEmitter, on } from "node:events"
import { setTimeout as sleep } from "node:timers/promises"
import plugin from "../../src/index.ts"

type Context = Parameters<typeof plugin.setup>[0]

export type FakeModel = {
  id: string
  modelID?: string
  variants?: { id: string; settings?: Record<string, unknown> }[]
  compatibility?: { reasoningField?: string }
}

export async function until(condition: () => boolean) {
  const deadline = Date.now() + 2_000
  while (!condition()) {
    if (Date.now() > deadline) throw new Error("Condition not met in time")
    await sleep(5)
  }
}

export const settle = () => sleep(50)

export async function startPlugin(input: {
  settings?: Record<string, unknown>
  savedKey?: string
  models: FakeModel[]
}) {
  const events = new EventEmitter()
  const state = {
    settings: input.settings,
    savedKey: input.savedKey,
    models: structuredClone(input.models),
    reloads: 0,
  }
  let transform = (_: unknown) => {}

  const rebuild = () => {
    state.models = structuredClone(input.models)
    transform({
      list: (providerID: string) => (providerID === "lmstudio" ? state.models : []),
      update: (_: string, id: string, change: (model: FakeModel) => void) =>
        change(state.models.find((model) => model.id === id)!),
    })
  }

  const ctx = {
    model: {
      async transform(callback: typeof transform) {
        transform = callback
        rebuild()
      },
      async reload() {
        state.reloads++
        rebuild()
      },
    },
    provider: {
      async get() {
        if (!state.settings) throw { _tag: "ProviderNotFoundError", providerID: "lmstudio" }
        return { data: { settings: state.settings } }
      },
    },
    integration: {
      connection: {
        async active(integrationID: string) {
          return integrationID === "lmstudio" && state.savedKey ? { type: "credential", id: "saved" } : undefined
        },
        async resolve() {
          return { type: "key", key: state.savedKey }
        },
      },
    },
    event: {
      async *subscribe({ types, signal }: { types: string[]; signal: AbortSignal }) {
        for await (const [type] of on(events, "event", { signal })) if (types.includes(type)) yield { type }
      },
    },
  }

  const cleanup = await plugin.setup(ctx as unknown as Context)
  return {
    state,
    emit: (type: string) => events.emit("event", type),
    listeners: () => events.listenerCount("event"),
    model: (id: string) => state.models.find((model) => model.id === id)!,
    cleanup: () => cleanup?.(),
  }
}

import { isDeepStrictEqual } from "node:util"
import { Plugin } from "@opencode/plugin"
import { savedKey } from "./reasoning/credential.ts"
import { fetchVariants } from "./reasoning/lmstudio.ts"
import { applyVariants, type Variants } from "./reasoning/variants.ts"

const PROVIDER_ID = "lmstudio"
const REFRESH_INTERVAL_MS = 30_000
const REFRESH_EVENTS = ["config.updated", "provider.updated", "credential.switched"] as const

export default Plugin.define({
  id: "opencode-llm-studio",
  async setup(ctx) {
    const unload = new AbortController()
    const { signal } = unload
    let current = new Map<string, Variants>()
    let requested = false
    let running = false

    await ctx.model.transform((models) => {
      for (const { id, modelID } of models.list(PROVIDER_ID)) {
        const variants = current.get(modelID ?? id)
        if (variants) models.update(PROVIDER_ID, id, (model) => applyVariants(model, variants))
      }
    })

    const update = async () => {
      const { data: provider } = await ctx.provider.get({ providerID: PROVIDER_ID })
      const next = await fetchVariants(provider.settings, await savedKey(ctx, PROVIDER_ID), signal)
      if (signal.aborted || isDeepStrictEqual(next, current)) return
      current = next
      await ctx.model.reload()
    }

    const refresh = async () => {
      requested = true
      if (running) return
      running = true
      while (requested && !signal.aborted) {
        requested = false
        await update().catch(() => {})
      }
      running = false
    }

    const watch = async () => {
      for await (const _ of ctx.event.subscribe({ types: REFRESH_EVENTS, signal })) {
        void refresh()
      }
    }

    void watch().catch(() => {})
    void refresh()
    const timer = setInterval(refresh, REFRESH_INTERVAL_MS)

    return () => {
      clearInterval(timer)
      unload.abort()
    }
  },
})

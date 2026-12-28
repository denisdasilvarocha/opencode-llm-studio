import { Model } from "@opencode/plugin"
import type { ModelEditor } from "@opencode/plugin/promise/model"

type EditableModel = Parameters<Parameters<ModelEditor["update"]>[2]>[0]

const EFFORTS = new Map([
  ["off", "none"],
  ...["none", "minimal", "low", "medium", "high", "xhigh"].map((effort) => [effort, effort] as const),
])

export function toVariants(allowedOptions: readonly string[]) {
  const efforts = new Set(allowedOptions.flatMap((option) => EFFORTS.get(option) ?? []))
  return [...efforts].map((effort) => ({
    id: Model.VariantID.make(effort),
    settings: { reasoningEffort: effort },
  }))
}

export type Variants = ReturnType<typeof toVariants>

export function applyVariants(model: EditableModel, variants: Variants) {
  const existing = model.variants ?? []
  const added = variants.filter(({ id }) => !existing.some((variant) => variant.id === id))
  model.variants = [...existing, ...structuredClone(added)]
  model.compatibility = { reasoningField: "reasoning_content", ...model.compatibility }
}

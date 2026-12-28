import { z } from "zod"
import { toVariants, type Variants } from "./variants.ts"

const REQUEST_TIMEOUT_MS = 15_000

const Settings = z.object({ baseURL: z.string(), apiKey: z.string().optional() })

const Models = z.object({
  models: z.array(
    z.object({
      key: z.string(),
      capabilities: z
        .object({ reasoning: z.object({ allowed_options: z.array(z.string()) }).optional() })
        .optional(),
    }),
  ),
})

function modelsURL(baseURL: string) {
  const url = new URL(baseURL)
  const prefix = url.pathname.replace(/\/+$/, "").replace(/\/(?:api\/)?v1$/, "")
  url.pathname = `${prefix}/api/v1/models`
  return url
}

export async function fetchVariants(
  settings: unknown,
  savedKey: string | undefined,
  signal: AbortSignal,
): Promise<Map<string, Variants>> {
  const { baseURL, apiKey: configuredKey } = Settings.parse(settings)
  const apiKey = savedKey ?? configuredKey
  const response = await fetch(modelsURL(baseURL), {
    headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
    signal: AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]),
  })
  const { models } = Models.parse(await response.json())
  return new Map(
    models.flatMap(({ key, capabilities }) =>
      capabilities?.reasoning ? [[key, toVariants(capabilities.reasoning.allowed_options)] as const] : [],
    ),
  )
}

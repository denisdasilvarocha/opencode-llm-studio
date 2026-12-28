import type { Plugin } from "@opencode/plugin"

export async function savedKey(ctx: Plugin.Context, integrationID: string) {
  const connection = await ctx.integration.connection.active(integrationID)
  if (!connection) return
  const credential = await ctx.integration.connection.resolve(connection).catch(() => undefined)
  return credential?.type === "key" ? credential.key : undefined
}

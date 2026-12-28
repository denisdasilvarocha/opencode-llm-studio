import { once } from "node:events"
import { createServer } from "node:http"
import type { AddressInfo } from "node:net"

export async function startLMStudio(options: Record<string, string[] | undefined>) {
  const requests: { url?: string; authorization?: string }[] = []
  const state = { options, gate: Promise.resolve() }
  const server = createServer(async (request, response) => {
    requests.push({ url: request.url, authorization: request.headers.authorization })
    await state.gate
    response.end(
      JSON.stringify({
        models: Object.entries(state.options).map(([key, allowed]) => ({
          key,
          ...(allowed && { capabilities: { reasoning: { allowed_options: allowed, default: allowed[0] } } }),
        })),
      }),
    )
  })
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  const { port } = server.address() as AddressInfo
  return {
    baseURL: `http://127.0.0.1:${port}/v1`,
    requests,
    state,
    stop() {
      server.close()
      server.closeAllConnections()
    },
  }
}

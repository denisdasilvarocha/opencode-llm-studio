import assert from "node:assert/strict"
import { test, type TestContext } from "node:test"
import { startLMStudio } from "./support/lmstudio.ts"
import { settle, startPlugin, until } from "./support/opencode.ts"

async function serve(t: TestContext, options: Record<string, string[] | undefined>) {
  const lmstudio = await startLMStudio(options)
  t.after(() => lmstudio.stop())
  return lmstudio
}

async function load(t: TestContext, input: Parameters<typeof startPlugin>[0]) {
  const opencode = await startPlugin(input)
  t.after(() => opencode.cleanup())
  return opencode
}

const effort = (id: string) => ({ id, settings: { reasoningEffort: id } })

test("maps LM Studio options to accepted efforts", async (t) => {
  const lmstudio = await serve(t, {
    qwen: ["off", "low", "low", "none", "xhigh", "on", "turbo"],
    toggle: ["on"],
    plain: undefined,
  })
  const opencode = await load(t, {
    settings: { baseURL: lmstudio.baseURL, apiKey: "" },
    models: [{ id: "alias", modelID: "qwen" }, { id: "toggle" }, { id: "plain" }],
  })
  await until(() => opencode.state.reloads === 1)

  assert.deepEqual(opencode.model("alias").variants, [effort("none"), effort("low"), effort("xhigh")])
  assert.equal(opencode.model("alias").compatibility?.reasoningField, "reasoning_content")
  assert.deepEqual(opencode.model("toggle").variants, [])
  assert.deepEqual(opencode.model("plain"), { id: "plain" })
  assert.deepEqual(lmstudio.requests, [{ url: "/api/v1/models", authorization: undefined }])
})

test("keeps configured variants and reasoning field", async (t) => {
  const lmstudio = await serve(t, { qwen: ["low", "high"] })
  const low = { id: "low", settings: { reasoningEffort: "minimal" } }
  const opencode = await load(t, {
    settings: { baseURL: lmstudio.baseURL },
    models: [{ id: "qwen", variants: [low], compatibility: { reasoningField: "reasoning" } }],
  })
  await until(() => opencode.state.reloads === 1)

  assert.deepEqual(opencode.model("qwen").variants, [low, effort("high")])
  assert.equal(opencode.model("qwen").compatibility?.reasoningField, "reasoning")
})

test("sends the API key when one is set", async (t) => {
  const lmstudio = await serve(t, {})
  await load(t, { settings: { baseURL: lmstudio.baseURL, apiKey: "secret" }, models: [] })
  await until(() => lmstudio.requests.length === 1)

  assert.equal(lmstudio.requests[0]?.authorization, "Bearer secret")
})

test("a saved key wins over the configured one", async (t) => {
  const lmstudio = await serve(t, {})
  await load(t, { settings: { baseURL: lmstudio.baseURL, apiKey: "configured" }, savedKey: "saved", models: [] })
  await until(() => lmstudio.requests.length === 1)

  assert.equal(lmstudio.requests[0]?.authorization, "Bearer saved")
})

for (const [path, url] of [
  ["/v1/", "/api/v1/models"],
  ["/api/v1", "/api/v1/models"],
  ["/lmstudio/v1", "/lmstudio/api/v1/models"],
]) {
  test(`a base URL ending in ${path} requests ${url}`, async (t) => {
    const lmstudio = await serve(t, {})
    await load(t, { settings: { baseURL: new URL(path!, lmstudio.baseURL).href }, models: [] })
    await until(() => lmstudio.requests.length === 1)

    assert.equal(lmstudio.requests[0]?.url, url)
  })
}

for (const type of ["config.updated", "provider.updated", "credential.switched"]) {
  test(`${type} refreshes and reloads only on change`, async (t) => {
    const lmstudio = await serve(t, { qwen: ["low"] })
    const opencode = await load(t, { settings: { baseURL: lmstudio.baseURL }, models: [{ id: "qwen" }] })
    await until(() => opencode.state.reloads === 1)

    opencode.emit(type)
    await until(() => lmstudio.requests.length === 2)
    await settle()
    assert.equal(opencode.state.reloads, 1)

    lmstudio.state.options = { qwen: ["high"] }
    opencode.emit(type)
    await until(() => opencode.state.reloads === 2)
    assert.deepEqual(opencode.model("qwen").variants, [effort("high")])
  })
}

test("a slow response from the old host does not replace the new one", async (t) => {
  const slow = await serve(t, { qwen: ["low"] })
  const fast = await serve(t, { qwen: ["high"] })
  const gate = Promise.withResolvers<void>()
  slow.state.gate = gate.promise
  const opencode = await load(t, { settings: { baseURL: slow.baseURL }, models: [{ id: "qwen" }] })
  await until(() => slow.requests.length === 1)

  opencode.state.settings = { baseURL: fast.baseURL }
  opencode.emit("config.updated")
  await settle()
  gate.resolve()
  await until(() => fast.requests.length === 1)
  await settle()

  assert.deepEqual(opencode.model("qwen").variants, [effort("high")])
})

test("keeps the last value while LM Studio or the provider is missing", async (t) => {
  const lmstudio = await serve(t, { qwen: ["low"] })
  const opencode = await load(t, { settings: { baseURL: lmstudio.baseURL }, models: [{ id: "qwen" }] })
  await until(() => opencode.state.reloads === 1)

  lmstudio.stop()
  opencode.emit("config.updated")
  await settle()
  opencode.state.settings = undefined
  opencode.emit("provider.updated")
  await settle()

  assert.equal(opencode.state.reloads, 1)
  assert.deepEqual(opencode.model("qwen").variants, [effort("low")])
})

test("picks up a provider that appears after startup", async (t) => {
  const lmstudio = await serve(t, { qwen: ["low"] })
  const opencode = await load(t, { models: [{ id: "qwen" }] })
  await settle()

  opencode.state.settings = { baseURL: lmstudio.baseURL }
  opencode.emit("provider.updated")
  await until(() => opencode.state.reloads === 1)

  assert.deepEqual(opencode.model("qwen").variants, [effort("low")])
})

test("the timer refreshes until cleanup", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] })
  const lmstudio = await serve(t, { qwen: ["low"] })
  const opencode = await load(t, { settings: { baseURL: lmstudio.baseURL }, models: [{ id: "qwen" }] })
  await until(() => opencode.state.reloads === 1)

  lmstudio.state.options = { qwen: ["high"] }
  t.mock.timers.tick(30_000)
  await until(() => opencode.state.reloads === 2)

  await opencode.cleanup()
  t.mock.timers.tick(60_000)
  opencode.emit("config.updated")
  await settle()

  assert.equal(opencode.listeners(), 0)
  assert.equal(lmstudio.requests.length, 2)
  assert.equal(opencode.state.reloads, 2)
})

test("cleanup during a request prevents the reload", async (t) => {
  const lmstudio = await serve(t, { qwen: ["low"] })
  const gate = Promise.withResolvers<void>()
  lmstudio.state.gate = gate.promise
  const opencode = await load(t, { settings: { baseURL: lmstudio.baseURL }, models: [{ id: "qwen" }] })
  await until(() => lmstudio.requests.length === 1)

  await opencode.cleanup()
  gate.resolve()
  await settle()

  assert.equal(opencode.state.reloads, 0)
})

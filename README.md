# opencode-llm-studio

Pick the reasoning effort of your LM Studio models in OpenCode.

[![CI](https://img.shields.io/github/actions/workflow/status/denisdasilvarocha/opencode-llm-studio/ci.yml?branch=main)](https://github.com/denisdasilvarocha/opencode-llm-studio/actions/workflows/ci.yml)

## Quick start

```sh
opencode plugin add github:denisdasilvarocha/opencode-llm-studio#main
lms server start
```

Open OpenCode, select an LM Studio model, and press `Ctrl+T` to cycle its reasoning variants.

| LM Studio reports | OpenCode offers |
| --- | --- |
| `low`, `medium`, `high`, `xhigh` | `low`, `medium`, `high`, `xhigh` |
| `off`, `low`, `on` | `none`, `low` |

## Features

- Reads the reasoning options of every model from LM Studio, with no per-model config
- Refreshes every 30 seconds and when your config, provider, or API key changes
- Keeps the last known variants while LM Studio is offline
- Sends earlier reasoning back in `reasoning_content`, the field LM Studio uses
- Lets variants and compatibility settings in your own config win

## Install

Requires OpenCode 2.6.7 or later and LM Studio 0.4.8 or later.

```sh
opencode plugin add github:denisdasilvarocha/opencode-llm-studio#main
```

Or add it to `opencode.json` yourself:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["github:denisdasilvarocha/opencode-llm-studio#main"]
}
```

To remove it:

```sh
opencode plugin remove github:denisdasilvarocha/opencode-llm-studio#main
```

## Usage

Add `#variant` to the model name:

```sh
opencode run --model "lmstudio/meta/muse-glimmer-1.5#low" "What is 17*23?"
```

LM Studio options map to variants like this:

| LM Studio option | Variant |
| --- | --- |
| `off` | `none` |
| `none`, `minimal`, `low`, `medium`, `high`, `xhigh` | same name |
| `on`, anything else | not added |

LM Studio's chat API rejects `off` and `on`, so the plugin never sends them. To use a model's default reasoning, select no variant.

## Configuration

The plugin has no options of its own. It uses the settings of OpenCode's `lmstudio` provider:

| Setting | Default | Description |
| --- | --- | --- |
| `baseURL` | `http://127.0.0.1:1234/v1` | LM Studio server URL |
| `apiKey` | none | API token, needed only if LM Studio requires authentication. A key saved with `/connect` wins. |

```json
{
  "$schema": "https://opencode.ai/config.json",
  "providers": {
    "lmstudio": {
      "settings": {
        "baseURL": "http://gpu-host:1234/v1",
        "apiKey": "{env:LM_API_TOKEN}"
      }
    }
  }
}
```

## Development

Requires Node.js 26 and pnpm.

```sh
git clone https://github.com/denisdasilvarocha/opencode-llm-studio.git
cd opencode-llm-studio
pnpm install
pnpm test
pnpm typecheck
```

To try a local checkout, add its absolute path to `plugins` in `opencode.json`.

> [!NOTE]
> This plugin fills a gap in OpenCode. You can remove it once [anomalyco/opencode#63921](https://github.com/anomalyco/opencode/issues/63921) ships.

## Contributing

Issues and pull requests are welcome.

## License

[MIT](LICENSE)

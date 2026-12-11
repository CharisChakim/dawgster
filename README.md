# Dawgster

Dawgster runs personal AI agents on a homelab server. This development branch builds the web dashboard and the Bun runtime from a [Nouride](https://github.com/nouverse/nouride) code base. The Rust prototype is on [`main`](https://github.com/CharisChakim/dawgster/tree/main).

## Run from source

Use Git and Bun 1.4.4, the version pinned in [`.bun-version`](./.bun-version). Clone without submodules for the standalone build.

```sh
git clone --branch dawgster-dev --single-branch git@github.com:CharisChakim/dawgster.git dawgster-preview
cd dawgster-preview
bun install --frozen-lockfile
bun run build:dashboard
NOURIDE_HOME="$PWD" HOST=127.0.0.1 PORT=18254 bun run start
```

Open [the dashboard](http://127.0.0.1:18254/) on the server. On a fresh install, use the one-time password from the startup output to finish setup. In the wizard, connect a supported coding CLI or configure your own model endpoint. Pick a different port if another service already uses 18254.

Use a separate checkout for this preview. `NOURIDE_HOME` puts its `.nouride/` data directory at the root of that checkout. The directory holds the configuration, database, Vault, and agent files. Keep it out of Git. [`config.example.toml`](./config.example.toml) lists available settings.

## Dashboard guide

| Where | What you can do |
| --- | --- |
| **Chats** | Open an agent's conversation history or start a new chat. Click the current model in the header to search the agent's catalog, choose a model, or change reasoning effort. The selection applies to the next message in that conversation. |
| **Agents** | Open the **Files** tab to manage the agent's files, or **Look** to change its coat, clothing, and accessories. Office, chat avatars, and the mascot share the same character style. |
| **Models** | Manage model endpoints and coding CLI accounts. When an account reports quota, its logo and rings appear in the desktop sidebar or mobile header. Open a ring to see the reset times and refresh the reading. |
| **Usage** | Administrators can view recorded calls, tokens, and estimated API cost over 7 or 30 days. Filter by agent and inspect totals by agent, model, or day. |
| **Workflows** and **Automations** | Build a workflow from a review or handoff template. Automations can run on a schedule, via webhook, or manually. Open a run to see its steps and approval requests. |
| **Connectors** and **Vault** | Configure MCP tools and store credentials. Vault grants can be limited to named commands. All-command grants require separate system users for agents and an encryption key outside the installation. |

The model picker follows the provider configured for the agent. Claude, OpenAI for Codex, Antigravity, and Grok have brand marks. Custom connections use a terminal icon. Two quota rings show the five-hour and weekly windows when both are reported. Quota support depends on the connected account.

Open **What's new** in the sidebar for the Dawgster changelog. This preview is distributed as source. A Dawgster release channel and a multi-server switcher are still pending.

## Verify a change

Run the checks from a checkout path without spaces. Some upstream test scripts use the path directly from a file URL.

```sh
bun run lint:check
bun run test
bun run build:dashboard
```

The runtime layout and test conventions follow [Nouride's architecture](./docs/ARCHITECTURE.md) and [contributing guide](./docs/CONTRIBUTING.md). [Nouride's upstream getting started guide](https://github.com/nouverse/nouride/blob/3b2b1767680a4c03a74b549650e8b5322786a3c8/GETTING_STARTED.md) covers its own installers and images. Use the source commands above for Dawgster.

## Licence and credits

Dawgster's Bun preview is based on Nouride 0.8.63, copyright 2026 Nouverse Technologies. The [Functional Source License 1.1, ALv2 Future License](./LICENSE) applies and lists components with separate terms. Provider logo assets come from [Lobe Icons](https://github.com/lobehub/lobe-icons). Their [licence notice](./apps/dashboard/public/licenses/lobe-icons.txt) ships with the dashboard.

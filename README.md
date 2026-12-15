# Dawgster

Run a team of AI agents on your home server. Open the Office to see who is working, pick a dog to resume a conversation, or check the Inbox for decisions that need your attention.

[Install Dawgster](#install-dawgster) · [Run from source](#run-from-source) · [Connect a model](#connect-a-model) · [Customize an agent](#customize-an-agent) · [Rust prototype](https://github.com/CharisChakim/dawgster/tree/main)

![Dawgster Home showing Scout, the team list, Office and Inbox with sample data](./docs/preview/dawgster.png)

You are on `dawgster-dev`, the Bun edition of Dawgster. It builds on [Nouride](https://github.com/nouverse/nouride) with a dashboard designed around personal agents. The Rust prototype on `main` has its own setup and data format.

## Install Dawgster

The desktop packages include the dashboard, runtime, skills and Nougate. You do not need Docker, Bun or a separate gateway. Both packages install for your user account. Check `Dawgster-version.txt` in the application folder to identify the desktop build.

**Windows x64**. Open `Dawgster-Windows-x64.exe` on Windows 10 or 11. Select **Open Dawgster** at the end of setup. You can reopen it from Start. The installer is unsigned. Compare the result of `Get-FileHash .\Dawgster-Windows-x64.exe` in PowerShell with the supplied `SHA256SUMS.txt` before running it.

**Linux x64**. Use a Linux desktop or server with glibc. Open a terminal in the download directory. Compare the first command’s output with `SHA256SUMS.txt`, then install and start Dawgster.

```sh
sha256sum Dawgster-Linux-x64.run
sh Dawgster-Linux-x64.run
"$HOME/.local/bin/dawgster"
```

Keep the terminal open. Sign in at [your dashboard](http://127.0.0.1:18254/dashboard/) with the username and temporary password shown there. Change the password when prompted. Press Ctrl+C to stop the server.

New desktop installations start Nougate on the same computer. Open **Models** to connect an account. Dawgster suggests a connected gateway profile for new agents. You can choose a direct endpoint or a coding app instead. Installing an update keeps your existing settings. The dashboard and gateway use local ports `18254` and `18256`.

To remove the app, use Windows **Installed apps** or run `"$HOME/.local/bin/dawgster" uninstall` on Linux. Both leave your agents, settings and history in place. Back up the data folder before upgrading.

* Windows uses `%LOCALAPPDATA%\Dawgster\Data`.
* Linux uses `~/.local/share/dawgster`.

**Updating from an earlier desktop build**. Stop Dawgster and back up the entire data folder before you install the update. If you use a separate PostgreSQL database for Nougate, back that up too. The first launch adds a marker to the usage log so each request counts once. Let the first maintenance pass finish before comparing daily totals. To return to the old build, restore its matching backup. Running both versions against the same database can distort usage totals.

<details>
<summary>Build both installers from source</summary>

Use Linux x64 with Git, the pinned Bun version, Python 3, Bash, GNU coreutils, tar, gzip and NSIS. Install the workspace dependencies and follow the optional gateway instructions through the frontend build. Run `bash scripts/dawgster/package.sh` from the repository root. The script builds both executables and writes the installers and SHA256 checksums to `dist/installers/`. The first Windows build downloads the matching runtime.

To test a package, install it in a clean user account, connect a local test model and send a chat. Close the app, install the same package again, and confirm the agent can continue the chat. Uninstall and check that the data directory remains.

</details>

## Run from source

Use Git and [Bun](https://bun.sh/) at the version in [`.bun-version`](./.bun-version). Choose a directory without spaces so the test scripts can find their files. The standard build needs no submodules.

```sh
git clone --branch dawgster-dev --single-branch https://github.com/CharisChakim/dawgster.git dawgster
cd dawgster
bun install --frozen-lockfile
bun run build:dashboard
NOURIDE_HOME="$PWD" HOST=127.0.0.1 PORT=18254 bun run start
```

1. Open [Dawgster on this machine](http://127.0.0.1:18254/dashboard/). Use the initial password shown in the terminal and set your own password.
2. Connect a provider and name your first agent. New installations suggest **Scout** as team lead. Existing agents keep their names and history.
3. Choose **New chat**. Try asking Scout to plan a weekly homelab check. Use **History** to come back to it later.

The example listens on this machine only. For a remote server, keep it on loopback and use an SSH tunnel. From your computer, replace `user@server` with your SSH destination and run the following command, then open the same dashboard link.

```sh
ssh -N -L 18254:127.0.0.1:18254 user@server
```

Dawgster keeps the database, agent files, configuration and Vault under `.nouride/` in the directory set by `NOURIDE_HOME`. Give each install its own directory. Keep that directory private and back it up before upgrading. See [the configuration example](./config.example.toml) for available settings.

## Connect a model

| Connection | When to use it | What to do |
| --- | --- | --- |
| Coding app | You already use a supported provider CLI | Open **Models**, select the app and follow its sign in flow. Assign the account to an agent. |
| Direct endpoint | You run a local model or have an API account | Add the endpoint and choose its model. API use may be billed separately from your subscription. |
| Nougate | Several agents use a gateway profile | Use the gateway included with the desktop installer, connect an existing server or build the optional gateway below. |

Check what your provider allows for your account. A subscription does not automatically include API or gateway access. A quota ring shows the limits reported by the provider. Open the ring to see each window and its reset time, then choose **View account** for details. **Usage** shows recorded calls, tokens and estimated costs.

Agents on a shared provider profile reuse a client. With the bundled gateway enabled, supported model requests go directly to its handler with the usual key checks. Remote gateways use HTTP. Coding apps run separately with their own session and permission boundaries. Dawgster can stop idle processes that support resuming a conversation. The first reply after a restart may take longer.

The bundled gateway reads each authenticated chat payload once. It updates daily usage totals in SQLite or PostgreSQL for completed UTC days with new activity. A late request updates the original day. If a write fails, that day stays pending for the next pass.

<details>
<summary>Build with the optional Nougate gateway</summary>

This requires access to the pinned [Nougate](https://github.com/nouverse/nougate) submodule. From the repository root, run these commands.

```sh
git submodule update --init --depth=1 -- internals/nougate
(cd internals/nougate && bun install --frozen-lockfile --ignore-scripts)
(cd internals/nougate/apps/frontend && bun run build)
bash scripts/dawgster/test-gateway.sh
bun run build:dashboard
bun run scripts/build-binary.ts --require-gateway
```

The build applies the edits in [the gateway directory](./scripts/dawgster/gateway) to a temporary copy. The submodule stays untouched. Each `.rcs` file contains the output of `diff -n` between the pinned source and the edited file. [The manifest](./scripts/dawgster/gateway/manifest.json) records the SHA256 digest of both versions. If a digest differs, the build stops. Check the submodule revision before updating the edits.

Stop the source server before starting the packaged server with the same data directory.

```sh
NOURIDE_HOME="$PWD" HOST=127.0.0.1 PORT=18254 dist/nouride start
```

The executable keeps its original name for compatibility. Open **Models → Nougate** to enable the gateway, then select a gateway profile for the agents that should use it.

</details>

## Customize an agent

Open **Agents**, select a teammate and choose **Look**. Preview the same dog at rest, waiting for you and asleep. The **Ears** menu offers Folded, Floppy and Upright pairs. Choose Mixed for one folded ear and one floppy ear, or Match coat to follow the pattern. Save to apply the look in chats and the Office.

![Scout wearing floppy ears in the Look editor, with three pose previews](./docs/preview/appearance.png)

## Working with your team

* Search the sidebar by name or role. Pin frequent teammates or choose **Needs you** to see open questions. The pencil starts a new chat.
* Press **Ctrl K** or **⌘ K** to find a tool or an agent. On a phone, open **More** and tap **Search**.
* Open a page from a reply beside the conversation. Choose **Pin to Home** to keep a shortcut in this browser.
* Start with a review or handoff template in **Workflows**. Use **Automations** to schedule runs and check their results.
* Connect tools through **Connectors**. Limit Vault grants to the commands that need them.
* Open **What’s new** for recent changes. **Full changelog** shows earlier notes and the running version.

## Development

```sh
bun run build:dashboard
bun run lint:check
bun run test
```

[Architecture](./docs/ARCHITECTURE.md) covers the runtime and module boundaries. The [contributing guide](./docs/CONTRIBUTING.md) covers testing. The upstream installers and images install Nouride. Use the [Dawgster packages](#install-dawgster) or build this branch from source.

## Licence and credits

[Nougate](https://github.com/nouverse/nougate#license) lists internal use only. Check distribution rights with Nouverse before sharing a build that includes it. The standard source build works without Nougate.

Dawgster’s Bun edition is based on [Nouride 0.8.64](https://github.com/nouverse/nouride/tree/5ab528c68f068c231341282dededfc519bda8d5c), copyright 2026 Nouverse Technologies. See the [Functional Source License 1.1, ALv2 Future License](./LICENSE) and its notices for components with separate terms.

[OpenBot](https://github.com/nightly-labs/openbot) inspired the sidebar and quota cards. Provider marks come from [Lobe Icons](https://github.com/lobehub/lobe-icons). The dashboard includes their [licence notice](./apps/dashboard/public/licenses/lobe-icons.txt).

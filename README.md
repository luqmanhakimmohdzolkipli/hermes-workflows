# Workflows for Hermes Desktop

**Independent community beta · 5.9.0 · MIT**

Visual workflow builder for Hermes Desktop with local agent selection, scheduling and human approval.

[Install in Hermes](https://luqmanhakimmohdzolkipli.github.io/hermes-workflows/) · [Releases](https://github.com/luqmanhakimmohdzolkipli/hermes-workflows/releases) · [Report an issue](https://github.com/luqmanhakimmohdzolkipli/hermes-workflows/issues) · [Build from source](BUILD.md)

```sh
hermes plugins install luqmanhakimmohdzolkipli/hermes-workflows --no-enable
```

Review the source and the Hermes prompts before enabling the plugin. Open **Capabilities → Plugins**, enable **Workflows**, then open it from the sidebar. Requires a compatible Hermes Desktop (target: 1.0.8 or later). The preview images use fictional data. This is a direct GitHub install, not an official Hermes endorsement.

## Try it without an AI account

Open **Templates → Approval sandbox**, choose **Run → Start run**, then approve the review. The output stays in the workflow. No agent, external message or model charge is needed for that example.

![The approval sandbox with two local branches](docs/approval.png)

## Use your own agents

1. Open **Draft review**. Choose a local Hermes agent for each unassigned card. The two checks on a new draft are intentional. Select your own profiles, not the author’s.
2. Give the cards instructions, then use **Check workflow**. Add an approval *before* any step that can take action. Approval after a step cannot undo it.
3. Run manually first. Inspect the result, run history, costs and failures before turning on a schedule. Use the AI builder for a new graph or add cards yourself.

## Boundaries and data

- Desktop only. Supports Windows and macOS. Chrome tests use an isolated Desktop SDK fixture with no live accounts. Keep Desktop open and the computer awake for schedules. No scheduling or background service is started on install.
- Five starter templates use local output and no enabled agent tools. Newly added agent steps can use their selected profile's normal tool permissions. Treat workflow text and attachments as sensitive. Scheduled steps may invoke those same tools, spend credits or take external actions. Only select trusted local agents.
- Graphs, attachments and run history are saved in local plugin storage. The Desktop SDK discovers local routes, model metadata and avatars, creates sessions, passes prompts and supplied files to the selected profile, reads results, opens sessions and can show notifications. Hermes/provider retention applies. No telemetry, credential reads, shell installer or self-updater.
- This package does not include the optional private connector. Its background handoff, external event sources and outbound delivery options require a separately paired local bridge and are unavailable here. The bridge client has an unpaired marker and refuses requests before contacting loopback. Use **Local result** or a Hermes notification. Legacy publication graphs are not supported. The plugin does not install a publishing workflow or a social account.
- Do not replace another plugin with the same ID (`workflows`) or a paired standalone copy. Back up local work before switching installations. Stop schedules and active runs before updates or removal.

## Maintenance

```sh
hermes plugins update workflows
hermes plugins remove workflows
```

Review changes before updating. Uninstalling a plugin is not secure erasure of local history or model sessions. See [Security](SECURITY.md).

## Windows

Use native Hermes Desktop and its matching CLI under the same Windows user. In PowerShell, run the install command above. Review the plugin and enable it in **Capabilities → Plugins**. Reopen Desktop if needed. Start with **Approval sandbox**. There is no additional shell, WSL or Mac helper to install. For file steps, use a local agent with file access. The plugin checks the attachment receipt without sending absolute Windows paths to the model.

# Using production-deployer

Open the trusted Smart-School project root in a new Codex session. The project agent definition is .codex/agents/production-deployer.toml. Ask Codex to “Use production-deployer to inspect git status, run deploy:check and generate a read-only production preview. Stop before any write.” Review the resulting plan yourself. Authorize an exact digest and action in a separate step.

The CLI runs independently. The local TOML and Codex configuration read were checked. This CLI did not enumerate the standalone agent in config/read. Verify agent discovery in a new project session before relying on delegation. Do not paste database passwords, private keys, backup keys or tokens into chat.

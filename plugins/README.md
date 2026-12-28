# Plugin packages

- `chatgpt/` is the source for the ChatGPT and Codex plugin directory package (Agent Plugins format). Build the upload ZIP from inside that folder: `zip -r ../doesitarm-chatgpt-plugin.zip plugin.json mcp.json assets skills`. The ZIP itself is not committed.
- The MCP server it points to is `workers/mcp`, live at https://mcp.doesitarm.com/mcp.

- `claude-code/` is the Claude plugin (MCP connector plus the inventory skill), pointing at the same URL as the Claude directory connector. Submit it at https://claude.ai/directory/manage with repository `ThatGuySam/doesitarm` and plugin path `plugins/claude-code`, then pair it with the Does It ARM connector. The directory's automatic check refuses versions whose text contains install steps, shell commands, package manager names or settings file names, so its skill and README differ from the other copies. Keep that text out, and raise `version` in `plugin.json` with each release.
- `cursor/` is the Cursor plugin (MCP server plus the inventory skill). The repo-root `.cursor-plugin/marketplace.json` points Cursor at it. Submit `https://github.com/ThatGuySam/doesitarm` at https://cursor.com/marketplace/publish.

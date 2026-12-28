# Does It ARM plugin for Claude

This plugin connects Claude to the public Does It ARM catalog, which tracks whether Mac apps, games and command-line tools run natively on Apple Silicon, through Rosetta 2, or not at all. It bundles the Does It ARM MCP server with the `doesitarm-inventory` skill for checking Mac software inventories.

## What you can do

- Ask whether a single app or game runs on Apple Silicon, for example "Does Blender run natively on Apple Silicon?"
- Check a list of apps at once before buying or upgrading Macs.
- Check a software inventory export from an MDM tool such as Jamf, Iru, Intune or Fleet. The skill walks through exporting the list, removing device details locally, and checking the apps. Every result links back to the matching Does It ARM page.

## Setup

No account or sign-in is needed. The plugin connects to the read-only server at `https://mcp.doesitarm.com/mcp`, the same URL as the Claude directory connector. After adding the plugin, connect the Does It ARM connector when Claude asks.

## Links

- Connector listing: https://claude.ai/directory/connectors/doesitarm
- Documentation: https://github.com/ThatGuySam/doesitarm/blob/master/docs/mcp.md
- Local inventory importer: https://github.com/ThatGuySam/doesitarm/tree/master/tools/inventory-import
- Privacy policy: https://doesitarm.com/privacy
- Terms of use: https://doesitarm.com/terms
- Support: https://github.com/ThatGuySam/doesitarm/issues

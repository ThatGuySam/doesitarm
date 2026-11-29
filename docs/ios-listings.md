# iPhone and iPad apps on Apple silicon Macs

Apple calls this feature **iPhone and iPad apps on Mac with Apple silicon**. In the Mac App Store, look for **Designed for iPad** or **Designed for iPhone** and a Mac entry under Compatibility. The iPhone or iPad build can be offered on Macs with Apple silicon. Check the individual app for a minimum macOS version, the storefront region and any verification or feature limitations. [Apple’s Mac App Store guide](https://support.apple.com/guide/app-store/use-iphone-and-ipad-apps-fird2c7092da/mac)

Compatible apps may be offered automatically. Developers can opt out in App Store Connect, set a minimum macOS version and verify their app for Mac. Device-specific features and touch interactions can have limitations. A store listing for a separate macOS build with the same name does not establish mobile-build availability. [App Store Connect availability controls](https://developer.apple.com/help/app-store-connect/manage-your-apps-availability/manage-availability-of-iphone-and-ipad-apps-on-macs-with-apple-silicon/), [Apple’s iOS apps on Mac documentation](https://developer.apple.com/documentation/apple-silicon/running-your-ios-apps-in-macos)

## Add a pair

1. Find the existing macOS listing under `/app/` or `/game/`. Add a missing macOS listing through the [normal catalog process](app-flow.md).
2. Confirm the exact mobile product and App Store listing. Open its Mac storefront view and check Compatibility. Record the storefront, date, macOS minimum, and Apple’s verification note if present.
3. Add one entry to [`data/ios-listings.json`](../data/ios-listings.json). Use the App Store product name, a unique `slug` ending in `-ios`, the canonical `macEndpoint`, an ISO date in `checkedAt`, and the `appStoreUrl`. Use `storeLabel` for the Apple label on a supported build. Use `note` for requirements, verification caveats, or the reason for unavailability. Set `relatedTitle: true` for a different game in the same series, such as The Sims FreePlay.
4. Choose the status supported by the evidence.

   | Status | Use when |
   | --- | --- |
   | `ios-runs` | Apple lists an Apple silicon Mac under Compatibility for the iPhone/iPad build, or the publisher confirms official Mac App Store availability. Record any unverified-for-macOS caveat. |
   | `ios-not-available` | The publisher confirms an opt-out or the checked storefront shows the iPhone/iPad build is unavailable for Mac. Attribute the decision to the developer only when a source confirms it. |
   | `ios-unknown` | The mobile product is known and the available sources leave official Mac availability unclear. |

The build creates the mobile listing at `/app/<slug>` and generates both directions of the link. An iPhone/iPad status is independent of the desktop build’s status. For a video that identifies a mobile build, add its mobile endpoint to `allow` in [video overrides](../helpers/video-metadata/overrides.json). Add the desktop endpoint to `deny` if the video covers only the mobile build. A same-title mobile video can still appear on the Mac listing’s benchmark page.

## Seed evidence

| macOS listing | Mobile listing and U.S. App Store result |
| --- | --- |
| [The Sims 4](https://www.ea.com/games/the-sims/the-sims-4/buy) · [EA support on Rosetta 2](https://forums.ea.com/discussions/the-sims-4-technical-issues-ru/%D1%81%D0%B8%D0%BC%D1%81-4-%D0%BD%D0%B0-%D0%BC%D0%B0%D0%BA%D0%B1%D1%83%D0%BA-%D0%BC1/11064782) | [The Sims FreePlay](https://apps.apple.com/us/app/the-sims-freeplay/id466965151) lists iPhone and iPad. It is a separate game. EA sunset [The Sims Mobile](https://www.ea.com/ea-play/news/the-sims-mobile-our-final-update) on January 20, 2026. |
| [Genshin Impact supported platforms](https://support.hoyoverse.com/hc/en-us/articles/52089402685593-What-are-the-system-requirements-to-play-Genshin-Impact) | [Genshin Impact](https://apps.apple.com/us/app/genshin-impact/id1517783697) lists iPhone and iPad. The old “Native” scan identified a Parallels Windows shortcut. Historical videos show the mobile build on iPad or via unofficial methods on Mac. |
| [Baba Is You](https://store.steampowered.com/app/736260/Baba_Is_You/) | [Designed for iPad](https://apps.apple.com/us/app/baba-is-you/id1517281887?platform=mac), listed for M1 or later. |
| [Dicey Dungeons](https://diceydungeons.com/) | [Designed for iPad](https://apps.apple.com/us/app/dicey-dungeons/id1368013995?platform=mac), listed for M1 or later. |
| [Geometry Dash](https://store.steampowered.com/app/322170/Geometry_Dash/) | [Designed for iPad](https://apps.apple.com/us/app/geometry-dash/id625334537?platform=mac), listed for M1 or later. |
| [The Witness](https://apps.apple.com/us/app/the-witness/id1167726849?mt=12) | [Designed for iPad](https://apps.apple.com/us/app/the-witness/id1230231705?platform=mac), listed for M1 or later. |

Apple marks all four listed iPad builds as unverified for macOS. The availability claims come from the U.S. storefront, checked November 29, 2026. The four desktop listings have their own macOS downloads and an unverified Apple Silicon status.

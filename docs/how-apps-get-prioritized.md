# How apps get prioritized

Does It ARM is maintained by one person, Sam, and there are usually more
submissions than time. This page explains what gets looked at first and how you
can move your app along.

**The short version: the more of the checking you've already done, the sooner we
can list your app.** The most useful thing you can add is an
[app scan](https://doesitarm.com/apple-silicon-app-test/).

## What gets reviewed first

1. **Apps that are already live.** These only need a reply with the link.
2. **Listings that are wrong or out of date.** People are relying on them now.
3. **Established apps.** People already use them, and you can see that outside
   the app's own website: independent reviews, a history of releases, or a
   Homebrew listing, for example.
4. **New apps that come with a scan.**
5. **New apps without a scan.** We'll ask for one, and the request waits until
   it's there.

Within each group, the submission with the most complete information goes first.
This is an order, not a schedule, so we can't promise a date.

## How to help your app along

Add as much of this as you can to your issue or pull request:

- **A scan of the current version.** Open the
  [Apple Silicon App Test](https://doesitarm.com/apple-silicon-app-test/), scan
  the same download your users get, and attach a screenshot showing the app
  name, version and result. The scan runs in your browser and your app file is
  never uploaded. The [privacy policy](https://doesitarm.com/privacy#scanner)
  lists what a shared scan includes.
- **The exact version you checked**, and whether it's a stable release or a beta.
- **The official download page.**
- **A link to that version's release or release notes.** A link that always
  points to the newest download can't show which version was checked.
- **What the app does, and who already uses it.** Link to independent reviews,
  discussions or a public release history if you have them. If the app is brand
  new, just say so.
- **A pull request with the finished line.** Follow the
  [listing format](../.github/PULL_REQUEST_TEMPLATE/app_addition_template.md)
  and put it in alphabetical order.

Before you submit, [search the site](https://doesitarm.com/) to see if the app is
already listed. If you've already opened an issue or pull request, add the
missing details there instead of opening another one.

## New apps and apps built with AI

Both are welcome. Using AI to build an app doesn't count against it, and it's
fine if your agent does the whole submission. We just ask that the work is real:
a complete submission, with links that show what it says.

Not every app gets listed, though. We want each listing to be accurate and
useful to someone looking for Mac software. If an app is new and there isn't
much public information about it yet, we'll lean on what you can show us,
starting with the scan.

## Other ways to help

**While you wait,** we may suggest an older listing to check. You can do it
yourself or hand it to your AI agent, using
[these instructions](help-check-a-listing.md). It's optional. A useful answer can
move your submission up among similar ones, but it doesn't guarantee a listing.

You don't need to have made an app to help:

- [Report a listing that's wrong or out of date](https://github.com/ThatGuySam/doesitarm/issues/new?template=app-update-template.yml)
- [Help with an app that needs testing](https://github.com/ThatGuySam/doesitarm/issues?q=is%3Aopen+is%3Aissue+label%3A%22Needs+M1+Testing%22)
- [Request an app you use](https://github.com/ThatGuySam/doesitarm/issues/new?template=app-request-template.yml)

# Disk management

![](images/art.jpg)

See how much space is left on your Mac, which developer caches take the most, and have an agent clean them up.

![Disk management in Mako, with sizes for Xcode, AI models, simulators and package caches](images/panel.jpg)

- **Find and clean** starts an agent that searches your Mac for more, such as Docker images and old build folders. It shows you one list, and cleans only what you agree to.
- **Clean up** does the same for the places you pick.
- **Safe to clear** has what tools make again by themselves: npm, pnpm, Yarn, Bun, Deno, pip, uv, Poetry, Go, Rust, Gradle, Composer, CocoaPods, Swift, Homebrew, Xcode and JetBrains.
- **Look first** has what you may still need: simulators, emulators, Xcode archives, Maven, Dart and Conda packages, Rust toolchains, test browsers and AI models.

## Install

**Let an agent do it.** Paste this into any chat in Mako:

```text
Install the "Disk management" plugin for Mako on this Mac. Download https://raw.githubusercontent.com/charoiteset/mako-plugin-disk-management/main/install.sh, read it, tell me in a sentence or two what it does, then run it with: sh install.sh
If something is missing, such as Node, ask me before you install it. Don't allow the plugin's permissions for me, I'll do that in Mako. Never ask me for a key or password in this chat.
```

**Or from Mako's store.** Open Settings > Plugins > Registries and add `https://github.com/charoiteset/mako-plugin-disk-management`. Install Disk management under Find plugins, allow what it asks for, open it, and press **Set up**. That gives you a prompt that finishes the job.

**Or in Terminal.** `curl -fsSL https://raw.githubusercontent.com/charoiteset/mako-plugin-disk-management/main/install.sh | sh`

Update and remove it in Mako, under Settings > Plugins. Its helper follows by itself.

## Good to know

- Needs a Mac, Mako 0.32.3 or later, and [Node](https://nodejs.org). The agent is the one you already use in Mako, and to pick another model, press Command+K and run **Disk management: choose a model**.
- The plugin only measures. It never deletes anything itself, and the agent is told to wait for your OK.
- Sizes stay on your Mac, until you start an agent: its prompt holds the names, sizes and paths of the places it's about.
- Places under 200 MB are left out, and so are caches you moved elsewhere.

The package is signed with the key fingerprint `85af-15c2-763d-c46d-2a2d-e364-690b-0b0f`. Something broken? [Open an issue](https://github.com/charoiteset/mako-plugin-disk-management/issues). [MIT licence](LICENSE).

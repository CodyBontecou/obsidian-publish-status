# Publish Status Indicator

An Obsidian plugin that shows whether the active note is **published**, **stale**, or a **draft** — right in the status bar.

## How It Works

The plugin reads two frontmatter fields from your markdown notes:

| Field           | Type      | Purpose                              |
| --------------- | --------- | ------------------------------------ |
| `published`     | `boolean` | Whether the note is published        |
| `publish_date`  | `string`  | ISO timestamp of last publish        |

Based on these fields and the file's last-modified time, each note gets one of three states:

| Status              | Meaning                                          |
| ------------------- | ------------------------------------------------ |
| ✅ **Published**    | `published: true` and file hasn't changed since `publish_date` |
| ⚠️ **Stale**       | `published: true` but file was modified after `publish_date`   |
| ❌ **Draft**        | `published` is `false` or missing                              |

## Features

- **Status bar indicator** — shows the publish state of the active note
- **Click to toggle** — click the status bar item to publish/unpublish the current note (automatically sets `publish_date` to now)
- **List unpublished notes** — command palette → "List unpublished notes" opens a modal listing all draft and stale notes with clickable links
- **Configurable field names** — change the frontmatter field names in Settings → Publish Status Indicator

## Example Frontmatter

```yaml
---
published: true
publish_date: "2025-03-15T10:30:00.000Z"
---
```

## Installation

### From Community Plugins

1. Open **Settings → Community Plugins → Browse**
2. Search for "Publish Status Indicator"
3. Click **Install**, then **Enable**

### Manual

1. Clone or download this repository into your vault's `.obsidian/plugins/publish-status-indicator/` folder
2. Install dependencies and build:
   ```bash
   npm install
   npm run build
   ```
3. In Obsidian, go to **Settings → Community plugins → Installed plugins** and enable **Publish Status Indicator**

### From Release

1. Download `main.js`, `manifest.json`, and `styles.css` from the latest release
2. Place them in `.obsidian/plugins/publish-status-indicator/`
3. Enable the plugin in Obsidian settings

## Configuration

Open **Settings → Publish Status Indicator** to configure:

- **Published field** — the frontmatter key for the boolean flag (default: `published`)
- **Publish date field** — the frontmatter key for the ISO date string (default: `publish_date`)

## Development

```bash
npm install
npm run dev     # watch mode (dev build)
npm run build   # production build (with type checking)
```


## Inspiration

This plugin was built in response to a request by u/katgravityrush_ in [this Reddit thread](https://www.reddit.com/r/ObsidianMD/comments/1r8vw0w/anyone_have_a_plugin_request/) — a status bar indicator for publish state.

## License

MIT

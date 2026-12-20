# Aqua Dictionary

Manage your [Aqua Voice](https://aquavoice.com) dictionary words from Raycast, without opening the Aqua app. Changes apply to your Aqua account, so they show up on every device.

## Setup

1. Create a **User key** at [app.aquavoice.com/api-dashboard](https://app.aquavoice.com/api-dashboard). An App key cannot access customizations.
2. Paste the key into this extension's `apiKey` preference in Raycast.

Fallback: if the preference is empty, the extension reads the key from a local config file at `~/.config/raycast/aqua-dictionary.json` containing `{"apiKey": "..."}`. This is a per-machine file — it must never be committed to a repository. If neither the preference nor the file provides a key, the command opens and shows an error telling you to set the key in the extension preferences.

## Command

- **Aqua Dictionary** — the single command. It lists your dictionary words with exact-match filtering: an empty search shows every word, and a non-empty search shows only the word that exactly equals what you typed (case-insensitive whole-string match — no substring or fuzzy matching).
  - If no word exactly matches what you typed, an `Add "<word>"` item appears: press **Enter** to add the typed word, or **Cmd+Enter** for the same explicit add action. A word that already exists is never added again.
  - If a word exactly matches, pressing Enter on it does nothing.
  - Press **Cmd+K** on a word to open its actions: **Edit Word** (opens a form prefilled with the word; saving replaces it and returns to the refreshed list), **Delete Word** (asks for confirmation first), and **Reload**.

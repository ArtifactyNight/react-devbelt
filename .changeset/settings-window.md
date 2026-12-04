---
"react-devbelt": minor
---

**More tools** opens a Settings window in place of a dropdown: panes down the side with a search,
the version in the sidebar (a link to the repository), General (panel mode, collapse, hide, Reset layout), Tools (open, run and pin) and a pane per plugin
with options. The plugin API gains `settings: { Component, keywords }`, `useToolbar().closeSettings()`,
and `SettingsGroup`, `SettingsRow`, `SettingsAction`, `SettingsSwitch` and `SettingsChoices` in
`react-devbelt/ui`. A plugin with only a `MenuSection` offers it as an Options menu in its pane.

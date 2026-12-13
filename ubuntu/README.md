# Segah for Ubuntu

Segah is a GNOME Shell extension for Jalali, Gregorian, and lunar Hijri dates
and Iranian occasions. Hover over the top-bar clock to open the calendar.
The card uses Vazirmatn by Saber Rastikerdar.

| Ubuntu Desktop | GNOME Shell |
| --- | --- |
| 24.04 LTS | 46 |
| 26.04 LTS | 50 |

The versions above were smoke-tested in headless Wayland sessions.
Check your Shell version with `gnome-shell --version`. Segah installs in
your account and requires no administrator privileges.

## Install or upgrade

Get `segah@segah-calendar.shell-extension.zip` from a release that includes
it, or [build it from this checkout](#package-from-source). Run the following
from the directory containing the ZIP:

```sh
gnome-extensions install --force 'segah@segah-calendar.shell-extension.zip'
data_dir="${XDG_DATA_HOME:-$HOME/.local/share}"
install -Dm644 \
  "$data_dir/gnome-shell/extensions/segah@segah-calendar/fonts/Vazirmatn-Variable.ttf" \
  "$data_dir/fonts/segah/Vazirmatn-Variable.ttf"
```

Sign out and back in so GNOME Shell loads the extension and font, then enable it:

```sh
gnome-extensions enable 'segah@segah-calendar'
```

To start with a clean install, [remove the earlier version](#uninstall)
before installing the new ZIP. For a normal upgrade, `--force` replaces the
previous bundle.

## Use

- **Clock visible.** Hover over the clock. Clicking it still opens GNOME’s
  date and notification menu.
- **Clock hidden.** Pause at the center of the display's top edge. The trigger
  spans 144 × 10 logical pixels and also works on displays without a clock.
- **Activities overview.** Press Super. If the clock appears, hover over it
  there.
- Move onto the card to read or open an occasion. Move away to dismiss it.

Segah calculates Jalali and Gregorian dates locally. It requests the public
time.ir calendar on the first hover of the day and shows occasions when the
page date matches the computer's local date. When the site is unavailable,
Segah still shows the local dates and marks the calculated lunar date as
approximate.

## Uninstall

```sh
gnome-extensions disable 'segah@segah-calendar'
gnome-extensions uninstall 'segah@segah-calendar'
```

To also remove the font copy installed for Segah, run:

```sh
data_dir="${XDG_DATA_HOME:-$HOME/.local/share}"
rm -f -- "$data_dir/fonts/segah/Vazirmatn-Variable.ttf"
```

## Package from source

From the repository root, run:

```sh
gnome-extensions pack --force \
  --extra-source=calendar.js --extra-source=fonts --extra-source=README.md \
  ubuntu
```

This creates `segah@segah-calendar.shell-extension.zip` in the current
directory. Use the [installation steps](#install-or-upgrade) to test it.

## Report a bug

Open an **Ubuntu extension bug** in the repository's issue tracker. Include
the steps to reproduce it, what you expected, and what happened. For hover
issues, say whether the clock was visible, hidden, or visible only in
Activities. If another extension hides the bar, include its name. A screenshot
and relevant GNOME Shell log lines can help.

```sh
. /etc/os-release && printf '%s\n' "$PRETTY_NAME"
gnome-shell --version
printf 'Session type: %s\n' "$XDG_SESSION_TYPE"
gnome-extensions info 'segah@segah-calendar'
journalctl --user -b _COMM=gnome-shell --no-pager -n 100
```

[GitHub issue tracker](https://github.com/ayub-kokabi/segah/issues)

## Font license

Vazirmatn by Saber Rastikerdar is distributed under the SIL Open Font License
1.1. See [fonts/OFL.txt](fonts/OFL.txt) and the [upstream font project](https://github.com/rastikerdar/vazirmatn).

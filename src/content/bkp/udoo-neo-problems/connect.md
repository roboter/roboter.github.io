# UDOO Neo Connection Guide

- **Host / IP (Wi-Fi):** `192.168.8.126`
- **Username:** `udooer`
- **Password (SSH / sudo / VNC):** `udooer`

## SSH

```bash
ssh udooer@192.168.8.126
```

## Remote Desktop (VNC / LightDM / i3)

Open from Mac:

```bash
open vnc://192.168.8.126:5900
```

At the LightDM login screen you can pick **i3** (tiling WM), **MATE**, or **Openbox**.

### i3 Shortcuts from macOS Screen Sharing (`$mod = Option / ⌥`)

- `Option + Return` — Open terminal
- `Option + d` — App launcher (`dmenu`)
- `Option + Shift + q` — Close focused window
- `Option + 1..9` — Switch to workspace `1..9`
- `Option + Shift + 1..9` — Move window to workspace `1..9`
- `Option + Arrow keys` — Move focus
- `Option + Shift + Arrow keys` — Move window
- `Option + h` / `Option + v` — Split horizontal / vertical
- `Option + f` — Toggle fullscreen
- `Option + w` / `Option + s` / `Option + e` — Tabbed / stacked / tiling layout
- `Option + Shift + e` — Log out of i3

## Web Interfaces

- **ivaCAM UI:** http://192.168.8.126:8767 (`ivac-web.service`)
- **ivaCAM API:** `http://127.0.0.1:8766` on the board (`ivac-server.service`)
- **CNCjs:** http://192.168.8.126:8080

## Service Management (on UDOO Neo)

```bash
sudo systemctl status ivac-server ivac-web
sudo systemctl restart ivac-server ivac-web
```

## USB Diagnostics (Mac)

Check USB enumeration and serial device:

```bash
ioreg -p IOUSB -l -w 0 | grep -E "USB Product Name|USB Vendor Name|idVendor|idProduct"
ls -la /dev/cu.usbmodem*
```

- **`Multifunction Composite Gadget` (`SECO-AIDILABiProduct=UDOONEO`)**: Linux booted normally (note: macOS does not include a built-in RNDIS driver for `192.168.7.2` over USB).
- **`SE Blank PELE` (`0x15a2:0x0071`)**: Boot ROM fallback (failed to load U-Boot SPL from microSD — reseat microSD and check external 6–15 V DC power).

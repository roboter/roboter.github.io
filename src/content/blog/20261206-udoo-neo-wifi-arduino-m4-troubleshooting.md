---
title: 'UDOO Neo (i.MX 6SoloX) Troubleshooting: Wi-Fi Setup, Broken APT Repo, Arduino M4 Support & Uploader Fix'
description: 'Practical fixes for four common UDOO Neo Linux issues: connecting Wi-Fi without a password prompt via nmcli, disabling the dead repository-test.udoo.org APT source, restoring Arduino Cortex-M4 board support after apt upgrade, and fixing udooneo-m4uploader reset lockups.'
pubDate: '2026-12-06T21:58:00'
heroImage: '/images/20261206-udoo-neo-problems/hero.jpg'
categories: ['ARM', 'arduino', 'electronics']
tags: ['UDOO Neo', 'NXP', 'i.MX 6SoloX', 'Cortex-M4', 'Arduino', 'Wi-Fi', 'nmcli', 'Ubuntu', 'Troubleshooting', 'Embedded']
authors: ['robby.roboter']
---

The **UDOO Neo** is a remarkably interesting and powerful single-board computer built around the **NXP i.MX 6SoloX** SoC—combining a 1 GHz **ARM Cortex-A9** Linux processor with a **200+ MHz ARM Cortex-M4** real-time microcontroller on the same die. Despite its credit-card footprint, it packs a rich set of onboard interfaces (**Wi-Fi 802.11 b/g/n**, **Bluetooth 4.0 BLE**, **Ethernet**, **micro-HDMI**, **9-axis motion sensors**, **USB**, and **microSD**) alongside **Arduino-compatible pin headers** that let you run Linux apps and real-time Arduino/Cortex-M4 firmware side by side.

> ⚠️ **Hardware Warning — 3.3V Logic Levels Only:** Although the UDOO Neo uses a standard Arduino Uno header layout, **all GPIO and Arduino-compatible pins operate at 3.3V logic and are NOT 5V-tolerant**. Applying 5V directly to any I/O or analog pin (for example from a classic 5V Arduino shield or 5V UART/sensor) can permanently damage the i.MX 6SoloX SoC. Always use a **bi-directional logic level shifter** (or voltage divider) when interfacing with 5V peripherals.

However, if you are setting up a UDOO Neo with UDOObuntu / Ubuntu 18.04 today, you will quickly run into legacy repository errors, Wi-Fi setup quirks, and broken Cortex-M4 firmware uploads from the Arduino IDE.

This guide documents the exact symptoms, root causes, and working fixes for every issue encountered while bringing up the board (including for our [grblHAL + CNCjs shared-memory setup](/blog/20261127-udoo-neo-imx6sx-grblhal-cncjs-shared-memory/)).

---

## 1. Wi-Fi Setup Fails Without Asking for a Password

### Symptom
During initial setup or desktop network selection, the UDOO Neo attempts to connect to a Wi-Fi network **without prompting for a password**, leaving the interface disconnected or stuck without an IP address.

### Fix
Connect manually from the terminal (or serial console) using NetworkManager's `nmcli`:

```bash
# 1. Scan available Wi-Fi networks
nmcli device wifi list

# 2. Connect with explicit SSID and password
sudo nmcli device wifi connect "<SSID>" password "<PASSWORD>"

# 3. Verify IP assignment
ip addr show wlan0
```

Once connected, you can manage the board over the network via SSH or VNC (see the [Connection & Diagnostics Quick Reference](#5-connection-usb-otg-direct-link--diagnostics-reference) below).

---

## 2. Unreachable UDOO APT Repository (`repository-test.udoo.org`)

### Symptom
Running `sudo apt update` fails with DNS resolution errors because the legacy UDOO test repository is no longer online:

```text
Could not resolve 'repository-test.udoo.org'
Err:4 http://repository-test.udoo.org/modular/imx6-viv622 bionic InRelease
  Could not resolve 'repository-test.udoo.org'
Err:5 http://repository-test.udoo.org/modular/udoo-utils bionic InRelease
  Could not resolve 'repository-test.udoo.org'
```

### Fix
Move the dead repository list out of `/etc/apt/sources.list.d/` into a backup folder and refresh `apt`:

```bash
sudo mkdir -p /root/apt-disabled
sudo mv /etc/apt/sources.list.d/udoo.list /root/apt-disabled/
sudo apt update
```

---

## 3. Arduino Loses Cortex-M4 Board Settings After `apt upgrade`

### Symptom
After running `sudo apt upgrade`, the **Arduino IDE** updates to a newer upstream package that **loses all UDOO Neo Cortex-M4 board settings**, compiler toolchain paths, and `udooneo-m4uploader` integration.

### Why It Happens
UDOObuntu ships a **customized Arduino package + board core (`UDOO Neo (Cortex-M4)`)**. A standard `apt upgrade` replaces it with an upstream Ubuntu version that does not include the `i.MX 6SoloX` M4 board definition or `mqx_upload_on_m4SoloX` uploader.

### How to Fix
1. **Remove the generic upstream Arduino package** if it replaced the UDOO build, and reinstall the **UDOO Neo Arduino IDE + M4 Board Support Package**:
   - In the Arduino IDE, open **File → Preferences**, add the UDOO Boards Manager URL (`https://udooboard.github.io/arduino-board-index/package_udoo_index.json`), and install **`UDOO Neo (i.MX 6SoloX)`** from **Tools → Board → Boards Manager** (or reinstall the archived UDOO `arduino` / `udoo-neo-m4` `.deb` packages if installing offline).
   - Select **Tools → Board → UDOO Neo (Cortex-M4)**.
2. **Prevent `apt upgrade` from overwriting UDOO packages again** by pinning/holding them:

```bash
# Hold UDOO-specific packages so apt upgrade skips them
sudo apt-mark hold arduino arduino-core udooneo-m4uploader
```

---

## 4. Arduino Cannot Load Firmware into the Cortex-M4 Chip

### Symptom
Even with the UDOO Neo M4 board selected in Arduino IDE, uploading a sketch with `udooneo-m4uploader` (`mqx_upload_on_m4SoloX` v2.2.0) fails after stopping the previous M4 sketch:

```text
0x00000800 => mqx exit
Failed to Start M4 firmware. Please try to reboot the board!
WARNING: M4 firmware is running, however loops are blocked!
Failed to Stop M4 firmware: please reboot your system!
```

Once this happens, subsequent upload attempts fail until you power-cycle the entire board.

### Root Cause
Disassembly of `/usr/bin/mqx_upload_on_m4SoloX` (v2.2.0) combined with live Cortex-M4 canary testing revealed **two bugs** in the stock uploader:

1. **Asserting `m4p_rst` locks up the M4 core:**
   The uploader sets **`SRC_SCR |= 0x1000` (`m4p_rst`, M4 platform reset)** *before* holding the M4 core in reset (`m4c_non_sclr_rst`, `0x10`). On kernel `4.1.15-g23c6c7b4d23a`, asserting `m4p_rst` on an already-booted M4 core hangs the M4 subsystem until a full reboot.
2. **Stale `M4_TRACE_FLAGS`:**
   It never clears `M4_TRACE_FLAGS` (`0xBFF0FFF4`) before restarting the M4 core, so the uploader immediately reads back the previous `0x00000800` (`mqx exit`) flag and reports failure.

### Solution
Replace `mqx_upload_on_m4SoloX` with a clean loader (`/usr/local/bin/udooneo-m4load`) that handles reset and shared flags properly:

1. **Cooperative stop:** Write `0xAA` to `M4_STOP_FLAG` (`0xBFF0FFFF`), wait for `0x00000800`, clear `0xBFF0FFFF = 0`, and sleep `0.5s`.
2. **Safe core reset:** Hold M4 in reset using **only `m4c_non_sclr_rst` (`0x10`)** — never assert `m4p_rst` (`0x1000`).
3. **Clean memory & boot:** Clear `M4_TRACE_FLAGS` (`0xBFF0FFF4`) and `M4_STOP_FLAG` (`0xBFF0FFFF`), copy the firmware `.bin` to DDR (`0x84000000`) and `[SP, Reset_Handler]` to `TCML` (`0x007F8000`), then release `m4c_non_sclr_rst`.
4. **Wire into Arduino IDE:**
   - Back up `/usr/bin/udooneo-m4uploader` to `/usr/bin/udooneo-m4uploader.orig` and wrap `/usr/bin/udooneo-m4uploader` to invoke `sudo -n /usr/local/bin/udooneo-m4load`.
   - Add a `/etc/sudoers.d/udooneo-m4load` rule granting passwordless `sudo` for `/usr/local/bin/udooneo-m4load` to the `dialout` group (used by Arduino IDE and `udooer`).

```bash
# 1. Back up the stock udooneo-m4uploader wrapper
sudo cp /usr/bin/udooneo-m4uploader /usr/bin/udooneo-m4uploader.orig

# 2. Replace /usr/bin/udooneo-m4uploader to invoke the fixed loader
sudo tee /usr/bin/udooneo-m4uploader > /dev/null << 'EOF'
#!/bin/sh
exec sudo -n /usr/local/bin/udooneo-m4load "$1"
EOF
sudo chmod +x /usr/bin/udooneo-m4uploader

# 3. Allow dialout group (Arduino IDE / udooer) to run udooneo-m4load without a password prompt
echo '%dialout ALL=(root) NOPASSWD: /usr/local/bin/udooneo-m4load' | sudo tee /etc/sudoers.d/udooneo-m4load > /dev/null
sudo chmod 0440 /etc/sudoers.d/udooneo-m4load

# 4. Test uploading an Arduino sketch binary manually
udooneo-m4uploader /path/to/sketch.ino.bin
```

If you ever need to restore the stock uploader:

```bash
sudo mv /usr/bin/udooneo-m4uploader.orig /usr/bin/udooneo-m4uploader
```

---

## 5. Connection, USB-OTG Direct Link & Diagnostics Reference

You can access the UDOO Neo over **Wi-Fi / Ethernet** or directly by plugging a **Micro-USB cable** into the board's **USB-OTG** port and connecting it to your host computer. Over USB-OTG, the board enumerates as a composite gadget exposing both a virtual **USB Serial** port and a **USB-Ethernet (RNDIS)** network interface at **`192.168.7.2`** (usable for SSH, VNC, and web UIs without a router).

| Access Method | Address / Command | Notes |
| :--- | :--- | :--- |
| **SSH (Network / USB-OTG)** | `ssh udooer@<BOARD_IP>` | Default user/pass: `udooer` / `udooer` (`192.168.7.2` over USB-OTG) |
| **VNC (macOS / Desktop)** | `open vnc://<BOARD_IP>:5900` | LightDM supports **i3**, **MATE**, **Openbox** |
| **USB Serial (macOS)** | `ls -la /dev/cu.usbmodem*` | Works without RNDIS when connecting to the serial console |

### Host OS Requirements for USB-OTG (`192.168.7.2`)

- **Linux:** Works **out of the box** — the kernel already includes RNDIS / CDC Ethernet drivers, so the `usb0` network interface comes up automatically when you plug in the Micro-USB cable.
- **Windows:** Requires manually assigning the built-in **RNDIS** driver in **Device Manager**:
  1. Connect the UDOO Neo Micro-USB OTG port to your PC.
  2. Open **Device Manager**, right-click the unrecognized **RNDIS** / unknown device, and choose **Update driver → Browse my computer for drivers → Let me pick from a list of device drivers on my computer**.
  3. Select **Network adapters → Microsoft Corporation → Remote NDIS compatible device**.
  4. Once installed, you can SSH to `udooer@192.168.7.2`.
- **macOS:** Does **not** include a built-in RNDIS driver for `192.168.7.2`:
  - Older macOS releases could use the third-party **HoRNDIS** kernel extension (plus a USB serial driver).
  - On modern macOS / Apple Silicon (where third-party kexts are restricted), use the **USB Serial** console (`/dev/cu.usbmodem*`) to configure Wi-Fi via `nmcli`, or connect over **Wi-Fi / Ethernet**.

### Official UDOO Neo Documentation
- [UDOO Neo Official Documentation](https://www.udoo.org/docs-neo/)
- [UDOO Neo — USB Direct Connection Guide](https://www.udoo.org/docs-neo/Basic_Setup/Usb_Direct_Connection.html)

### Checking USB Enumeration on macOS
If the board is connected over USB and you are unsure whether Linux booted:

```bash
ioreg -p IOUSB -l -w 0 | grep -E "USB Product Name|USB Vendor Name|idVendor|idProduct"
```

- **`Multifunction Composite Gadget` (`SECO-AIDILABiProduct=UDOONEO`)**: Linux booted normally.
- **`SE Blank PELE` (`0x15a2:0x0071`)**: NXP Boot ROM fallback — U-Boot SPL failed to load from the microSD card (reseat the microSD card and verify external `6–15 V DC` power).

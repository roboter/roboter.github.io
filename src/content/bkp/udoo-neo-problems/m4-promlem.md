# UDOO Neo M4 Uploader Problem

## Problem
Uploading M4 firmware with `udooneo-m4uploader` (`mqx_upload_on_m4SoloX` v2.2.0) fails after stopping the previous sketch:
- `0x00000800 => mqx exit`
- `Failed to Start M4 firmware. Please try to reboot the board!`
- `WARNING: M4 firmware is running, however loops are blocked!`
- `Failed to Stop M4 firmware: please reboot your system!`

## Reason
Disassembly of `/usr/bin/mqx_upload_on_m4SoloX` + live M4 canary testing proved two bugs in v2.2.0:
1. It asserts **`SRC_SCR |= 0x1000` (`m4p_rst`, M4 platform reset)** before holding the M4 core in reset (`m4c_non_sclr_rst`, `0x10`). On this board/kernel (`4.1.15-g23c6c7b4d23a`), asserting `m4p_rst` on an already-booted M4 locks up the M4 core completely until a full reboot.
2. It does not clear `M4_TRACE_FLAGS` (`0xBFF0FFF4`) before restarting M4, so it keeps reading the old `0x00000800` (`mqx exit`) flag.

## Solution
Replaced `mqx_upload_on_m4SoloX` with `/usr/local/bin/udooneo-m4load` on the UDOO Neo (`192.168.8.126`):
1. Cooperatively stops M4 via `0xBFF0FFFF = 0xAA`, waits for `0x00000800`, clears `0xBFF0FFFF = 0`, sleeps `0.5s`.
2. Holds M4 in reset using **only `m4c_non_sclr_rst` (`0x10`)** — never asserts `m4p_rst` (`0x1000`).
3. Clears `M4_TRACE_FLAGS` (`0xBFF0FFF4`) and `M4_STOP_FLAG` (`0xBFF0FFFF`), copies the binary to `0x84000000` and `[SP, Reset_Handler]` to `TCML` (`0x007F8000`), then releases `m4c_non_sclr_rst`.
4. Wired `/usr/bin/udooneo-m4uploader` to call `sudo -n /usr/local/bin/udooneo-m4load` (backup: `/usr/bin/udooneo-m4uploader.orig`) and added `/etc/sudoers.d/udooneo-m4load` for passwordless `dialout` access (Arduino IDE / `udooer`).

**Revert if needed:**
```bash
sudo mv /usr/bin/udooneo-m4uploader.orig /usr/bin/udooneo-m4uploader
```

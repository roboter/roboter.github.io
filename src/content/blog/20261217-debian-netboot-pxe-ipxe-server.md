---
title: 'Debian Network Boot Server (PXE / iPXE / HTTP / NFS / Hiren’s BootCD PE)'
description: 'Build a Debian 12 PXE/iPXE netboot server on ODROID-X2 using PXE-filtered dnsmasq, nginx, unfs3, and wimboot to boot Linux Live ISOs and Hiren’s BootCD PE.'
pubDate: '2026-12-17T16:25:00'
heroImage: '/images/20261217-debian-netboot-pxe-ipxe-server/hero.jpg'
categories: ['embedded', 'electronics', 'ARM']
tags: ['Netboot', 'PXE', 'iPXE', 'Debian', 'ODROID-X2', 'dnsmasq', 'nginx', 'NFS', 'wimboot', 'Linux', 'Homelab']
authors: ['robby.roboter']
---

> **Source & Build Scripts:** [github.com/roboter/odroidx2](https://github.com/roboter/odroidx2) (pre-integrated into the [ODROID-X2 Debian Bookworm + Sway + Embeetle IDE](/blog/20261216-odroid-x2-armbian-sway-embeetle/) image)

Set up a Debian 12 (Bookworm) network boot server using `dnsmasq` (PXE-filtered DHCP + TFTP), `nginx` (HTTP), `unfs3` (NFSv3), `vsftpd` (optional anonymous FTP), and `wimboot` (with a `newc` CPIO bundle for legacy BIOS `pxelinux.0`) to boot **Linux Live ISOs** and **Hiren’s BootCD PE x64**.

> **Security notice:** This configuration provides unauthenticated access on your local network (anonymous read-only FTP, `nginx` directory listing with `autoindex on`, and NFS `no_root_squash`). Run it only on a trusted LAN.

---

## Architecture Overview

| Service               | Role                                                                | Port(s)                                         |
| :-------------------- | :------------------------------------------------------------------ | :---------------------------------------------- |
| **`dnsmasq`**         | PXE/iPXE DHCP responder (`port=0`, DNS disabled) + TFTP             | `67/udp`, `69/udp` (+ ephemeral UDP data ports) |
| **`nginx`**           | Fast HTTP server for iPXE scripts, kernels, initrds, and `boot.wim` | `80/tcp`                                        |
| **`rpcbind`**         | ONC RPC portmapper required by `unfs3`                              | `111/tcp+udp`                                   |
| **`unfs3` (`unfsd`)** | User-space NFSv3 server for Linux live root filesystems             | `2049/tcp+udp`                                  |
| **`vsftpd`**          | Optional read-only anonymous FTP access to `/srv/netboot`           | `21/tcp`, `40000–40100/tcp`                     |
| **`wimboot`**         | iPXE loader for Windows PE (`bootmgr` / `BCD` / `boot.wim`)         | — (served via HTTP)                             |

Storage layout under `/srv/netboot`:

```text
/srv/netboot/
├── isos/                      # Original ISO files
├── images/                    # Extracted boot files + NFS root trees
│   ├── hbcd-pe-x64/           # Hiren's BootCD PE x64 (WinPE)
│   └── mint-22.3-x64/         # Example Linux Live ISO (casper + NFS)
└── tftp/                      # TFTP root
    ├── boot.ipxe              # Auto-generated UEFI & iPXE boot menu
    ├── wimboot                # iPXE WinPE loader
    ├── ipxe.efi               # UEFI x86_64 iPXE binary
    ├── pxelinux.0             # Legacy BIOS PXELINUX binary
    ├── ldlinux.c32 libcom32.c32 libutil.c32 menu.c32 vesamenu.c32
    ├── pxelinux.cfg/default   # Auto-generated BIOS PXELINUX boot menu
    └── images/                # Kernels & initrds for TFTP/HTTP
```

---

## 1. Prerequisites & Storage Setup

- **Server IP:** Static LAN IP on `eth0` (examples below use `192.168.8.146/24`, subnet `192.168.8.0/24`).
- **Client Firmware:** Disable **Secure Boot** on the target PC (`ipxe.efi` and `wimboot` are not Secure Boot signed).
- **Client RAM:** At least **3–4 GB RAM** for Hiren’s BootCD PE x64 (`boot.wim` is ~`2.0 GB` and loads into RAM).
- **Network Speed Note:** On boards with 10/100 Mbps Ethernet (such as the ODROID-X2, ~11 MB/s max), downloading Hiren’s `~2.0 GB` `boot.wim` over HTTP takes ~3 minutes.

If using a dedicated SD card or USB drive for `/srv/netboot`, format it with label `NETBOOT` and add it to `/etc/fstab`:

```bash
# Replace /dev/mmcblkXp1 with your dedicated partition
sudo mkfs.ext4 -L NETBOOT /dev/mmcblkXp1
sudo mkdir -p /srv/netboot
```

Add to `/etc/fstab`:

```fstab
LABEL=NETBOOT /srv/netboot ext4 defaults,noatime,nofail,x-systemd.device-timeout=5 0 2
```

Mount it and install the required Debian packages:

```bash
sudo mount -a
sudo apt-get update
sudo apt-get install -y --no-install-recommends \
  dnsmasq ipxe pxelinux syslinux-common nginx vsftpd rpcbind \
  p7zip-full curl wget tcpdump
```

---

## 2. Install `unfs3` (User-Space NFSv3 Server)

`unfs3` runs in user space without requiring kernel `nfsd` modules. We build `unfs3-0.11.0` from source so behavior is consistent across Debian releases and custom SBC kernels (where `unfs3` may be older or absent):

```bash
sudo apt-get install -y --no-install-recommends \
  git gcc libc6-dev make flex bison autoconf automake pkg-config libtirpc-dev

git clone --depth 1 --branch unfs3-0.11.0 https://github.com/unfs3/unfs3.git /tmp/unfs3
cd /tmp/unfs3
./bootstrap || autoreconf -fi
./configure --prefix=/usr/local --sbindir=/usr/local/sbin
make -j"$(nproc)"
sudo install -m 755 unfsd /usr/local/sbin/unfsd
cd / && rm -rf /tmp/unfs3
```

Create `/etc/exports`:

```text
/srv/netboot/images 192.168.8.0/24(ro,no_root_squash)
```

Create `/etc/systemd/system/unfs3.service`:

```ini
[Unit]
Description=UNFS3 user-space NFSv3 server
After=network-online.target rpcbind.service srv-netboot.mount
Requires=rpcbind.service
RequiresMountsFor=/srv/netboot/images

[Service]
ExecStart=/usr/local/sbin/unfsd -d -e /etc/exports
Restart=on-failure
RestartSec=3

[Install]
WantedBy=multi-user.target
```

Enable and start `rpcbind` and `unfs3`:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now rpcbind.service unfs3.service
```

---

## 3. Configure `dnsmasq` (PXE-Filtered DHCP + TFTP)

> **Why not `proxyDHCP` here?** While `proxyDHCP` (`dhcp-range=192.168.8.0,proxy`) avoids issuing IP leases, older BIOS PXE ROMs (`UNDI:002001`) often fail with `PXE-E78: Could not locate boot server`, and `pxe-service` cannot pass `http://` URLs to iPXE. The working configuration below filters DHCP with `dhcp-ignore=tag:!nb` so `dnsmasq` replies only to `PXEClient`, `Linux ipconfig`, and `iPXE`, and uses `pxelinux.0` (which reuses its initial lease without sending a second competing `DHCPDISCOVER`).
>
> **Important coexistence note:** Your router’s DHCP server will still race with `dnsmasq` for `PXEClient` requests unless the router’s DHCP is disabled or loses the race. Keep the `dhcp-range` pool (`192.168.8.100–192.168.8.145`) outside your router’s active DHCP pool.

Create `/etc/dnsmasq.d/netboot.conf`:

```ini
port=0
interface=eth0
bind-interfaces
dhcp-range=192.168.8.100,192.168.8.145,255.255.255.0,12h
dhcp-option=3,192.168.8.1
dhcp-option=6,192.168.8.1
dhcp-vendorclass=set:nb,PXEClient
dhcp-vendorclass=set:nb,Linux ipconfig
dhcp-userclass=set:nb,iPXE
dhcp-ignore=tag:!nb
enable-tftp
tftp-root=/srv/netboot/tftp
log-dhcp
dhcp-match=set:efi-x86_64,option:client-arch,7
dhcp-match=set:efi-x86_64,option:client-arch,9
dhcp-userclass=set:ipxe,iPXE
dhcp-boot=tag:!ipxe,tag:!efi-x86_64,pxelinux.0
dhcp-boot=tag:!ipxe,tag:efi-x86_64,ipxe.efi
dhcp-boot=tag:ipxe,http://192.168.8.146/tftp/boot.ipxe
```

Add `/etc/systemd/system/dnsmasq.service.d/wait-net.conf` so `dnsmasq` waits for `eth0` and `/srv/netboot/tftp`:

```ini
[Unit]
After=network-online.target srv-netboot.mount
Wants=network-online.target
RequiresMountsFor=/srv/netboot/tftp

[Service]
Restart=on-failure
RestartSec=3
```

---

## 4. Configure `nginx` (HTTP) and `vsftpd` (Optional FTP)

### `nginx` (Required for fast iPXE / `wimboot` HTTP transfers)

Create `/etc/nginx/sites-available/netboot`:

```nginx
server {
    listen 80 default_server;
    server_name _;
    root /srv/netboot;
    autoindex on;
    location / {
        try_files $uri $uri/ =404;
    }
}
```

```bash
sudo rm -f /etc/nginx/sites-enabled/default
sudo ln -sf /etc/nginx/sites-available/netboot /etc/nginx/sites-enabled/netboot
sudo systemctl enable --now nginx.service
```

### `vsftpd` (Optional — LAN File/ISO Browsing)

FTP is not used during PXE booting itself, but provides convenient read-only LAN access to `/srv/netboot`. Edit the existing keys in `/etc/vsftpd.conf` (do not append duplicate keys):

```ini
anonymous_enable=YES
no_anon_password=YES
anon_root=/srv/netboot
write_enable=NO
pasv_min_port=40000
pasv_max_port=40100
```

Enable and restart once after editing `/etc/vsftpd.conf`:

```bash
sudo systemctl enable vsftpd.service
sudo systemctl restart vsftpd.service
```

---

## 5. Populate TFTP Bootloaders & `wimboot`

Copy only the required PXELINUX, Syslinux, and iPXE binaries into `/srv/netboot/tftp/`:

```bash
sudo mkdir -p /srv/netboot/tftp/pxelinux.cfg /srv/netboot/tftp/images /srv/netboot/images /srv/netboot/isos

sudo cp -L \
  /usr/lib/PXELINUX/pxelinux.0 \
  /usr/lib/syslinux/modules/bios/ldlinux.c32 \
  /usr/lib/syslinux/modules/bios/libcom32.c32 \
  /usr/lib/syslinux/modules/bios/libutil.c32 \
  /usr/lib/syslinux/modules/bios/menu.c32 \
  /usr/lib/syslinux/modules/bios/vesamenu.c32 \
  /usr/lib/ipxe/ipxe.efi \
  /srv/netboot/tftp/
```

Download [`wimboot`](https://github.com/ipxe/wimboot/releases) (`v2.9.0`):

```bash
sudo wget -O /srv/netboot/tftp/wimboot \
  https://github.com/ipxe/wimboot/releases/download/v2.9.0/wimboot
sudo chmod 755 /srv/netboot/tftp/wimboot
```

---

## 6. Add Boot Images

> **Important:** `/srv/netboot/tftp/boot.ipxe` and `/srv/netboot/tftp/pxelinux.cfg/default` are **generated and overwritten** by `/usr/local/sbin/netboot-rebuild-menu` (Section 7). Do not edit them manually—configure each image with a `meta.env` file instead.

### Option A: Hiren’s BootCD PE x64 (`wimboot` over HTTP)

```bash
sudo wget -c -O /srv/netboot/isos/HBCD_PE_x64.iso \
  https://www.hirensbootcd.org/files/HBCD_PE_x64.iso

sudo mkdir -p /srv/netboot/images/hbcd-pe-x64
sudo 7z x -y -o/srv/netboot/images/hbcd-pe-x64 /srv/netboot/isos/HBCD_PE_x64.iso \
  bootmgr bootmgr.efi boot/bcd boot/boot.sdi efi/microsoft/boot/bcd sources/boot.wim
```

Because `nginx` on `ext4` is **case-sensitive**, verify the extracted paths match the lowercase URLs (`bootmgr`, `bootmgr.efi`, `boot/bcd`, `boot/boot.sdi`, `efi/microsoft/boot/bcd`, `sources/boot.wim`):

```bash
ls -R /srv/netboot/images/hbcd-pe-x64
ls -lh /srv/netboot/images/hbcd-pe-x64/sources/boot.wim
```

For legacy BIOS `pxelinux.0` (which cannot pass multiple named files to `wimboot` or use `http://` URLs, and cannot chain `ipxe.lkrn` without hitting `PXE-EC8`), pack `bootmgr`, `bcd`, `boot.sdi`, and `boot.wim` into a `newc` CPIO archive and symlink it into the TFTP tree:

```bash
mkdir -p /tmp/cpio_stage /srv/netboot/tftp/images/hbcd-pe-x64
cp -f /srv/netboot/images/hbcd-pe-x64/bootmgr /tmp/cpio_stage/bootmgr
cp -f /srv/netboot/images/hbcd-pe-x64/boot/bcd /tmp/cpio_stage/bcd
cp -f /srv/netboot/images/hbcd-pe-x64/boot/boot.sdi /tmp/cpio_stage/boot.sdi
ln -sf /srv/netboot/images/hbcd-pe-x64/sources/boot.wim /tmp/cpio_stage/boot.wim
(cd /tmp/cpio_stage && ls -1 bootmgr bcd boot.sdi boot.wim | sudo cpio -L -H newc -o > /srv/netboot/images/hbcd-pe-x64/hbcd.cpio)
rm -rf /tmp/cpio_stage
sudo ln -sf /srv/netboot/images/hbcd-pe-x64/hbcd.cpio /srv/netboot/tftp/images/hbcd-pe-x64/hbcd.cpio
```

Create `/srv/netboot/images/hbcd-pe-x64/meta.env`:

```sh
SLUG="hbcd-pe-x64"
TITLE="Hirens BootCD PE x64"
TYPE="wimboot"
```

![Hiren’s BootCD PE x64 booted over network](/images/20261217-debian-netboot-pxe-ipxe-server/hirens-bootcd-pe.png)

### Option B: Linux Live ISO over NFSv3 (Example: Linux Mint 22.3)

1. Extract the ISO’s live tree (`casper` and `.disk` for Ubuntu/Mint ISOs) into `/srv/netboot/images/mint-22.3-x64/`:

```bash
sudo mkdir -p /srv/netboot/images/mint-22.3-x64 /srv/netboot/tftp/images/mint-22.3-x64
sudo 7z x -y -o/srv/netboot/images/mint-22.3-x64 \
  /srv/netboot/isos/linuxmint-22.3-cinnamon-64bit.iso casper .disk
```

2. Copy the kernel and initrd into `/srv/netboot/tftp/images/mint-22.3-x64/` (separate from the NFS tree so TFTP and HTTP boot paths can fetch them cleanly):

```bash
sudo cp -f /srv/netboot/images/mint-22.3-x64/casper/vmlinuz /srv/netboot/tftp/images/mint-22.3-x64/vmlinuz
sudo cp -f /srv/netboot/images/mint-22.3-x64/casper/initrd.lz /srv/netboot/tftp/images/mint-22.3-x64/initrd.lz
```

3. Create `/srv/netboot/images/mint-22.3-x64/meta.env` (include `vers=3` for `unfs3` and `edd=off` to prevent BIOS EDD hangs):

```sh
SLUG="mint-22.3-x64"
TITLE="Linux Mint 22.3 Cinnamon (64-bit)"
TYPE="linux"
KERNEL="vmlinuz"
INITRD="initrd.lz"
APPEND_ARGS="boot=casper netboot=nfs nfsroot=192.168.8.146:/srv/netboot/images/mint-22.3-x64,vers=3 ip=dhcp edd=off ---"
```

---

## 7. Menu Generator Script (`/usr/local/sbin/netboot-rebuild-menu`)

Create `/usr/local/sbin/netboot-rebuild-menu` (resetting all variables on each loop iteration so `set -eu` never leaks values or aborts on omitted fields):

```sh
#!/bin/sh
set -eu
TFTP_DIR="/srv/netboot/tftp"
IMG_DIR="/srv/netboot/images"
SERVER_IP=$(ip -4 -o addr show eth0 2>/dev/null | awk '{print $4}' | cut -d/ -f1 | head -n1)
[ -z "$SERVER_IP" ] && SERVER_IP="192.168.8.146"

mkdir -p "$TFTP_DIR/pxelinux.cfg"

cat > "$TFTP_DIR/pxelinux.cfg/default" << EOM
DEFAULT vesamenu.c32
PROMPT 0
TIMEOUT 100
MENU TITLE ODROID-X2 Network Boot Menu

LABEL local
  MENU LABEL ^0. Boot from Local Disk
  LOCALBOOT 0
EOM

cat > "$TFTP_DIR/boot.ipxe" << EOM
#!ipxe
:start
menu ODROID-X2 Network Boot Menu (UEFI/iPXE)
item --gap -- Available Images:
item local 0. Boot from Local Disk
EOM

i=1
for meta in "$IMG_DIR"/*/meta.env; do
  [ -f "$meta" ] || continue
  SLUG="" TITLE="" TYPE="" KERNEL="" INITRD="" APPEND_ARGS=""
  . "$meta"
  if [ "$TYPE" = "wimboot" ]; then
    cat >> "$TFTP_DIR/pxelinux.cfg/default" << EOM

LABEL $SLUG
  MENU LABEL ^${i}. $TITLE
  LINUX wimboot
  INITRD images/${SLUG}/hbcd.cpio
EOM
  else
    cat >> "$TFTP_DIR/pxelinux.cfg/default" << EOM

LABEL $SLUG
  MENU LABEL ^${i}. $TITLE
  KERNEL images/${SLUG}/${KERNEL}
  INITRD images/${SLUG}/${INITRD}
  APPEND ${APPEND_ARGS:-}
EOM
  fi
  cat >> "$TFTP_DIR/boot.ipxe" << EOM
item ${SLUG} ${i}. ${TITLE}
EOM
  i=$((i + 1))
done

cat >> "$TFTP_DIR/boot.ipxe" << EOM
item --gap --
item shell iPXE Shell
item reboot Reboot
choose --timeout 10000 --default local target && goto \${target} || goto local

:local
exit

:shell
shell

:reboot
reboot
EOM

for meta in "$IMG_DIR"/*/meta.env; do
  [ -f "$meta" ] || continue
  SLUG="" TITLE="" TYPE="" KERNEL="" INITRD="" APPEND_ARGS=""
  . "$meta"
  if [ "$TYPE" = "wimboot" ]; then
    cat >> "$TFTP_DIR/boot.ipxe" << EOM

:${SLUG}
kernel http://${SERVER_IP}/tftp/wimboot
iseq \${platform} efi && initrd -n bootmgfw.efi http://${SERVER_IP}/images/${SLUG}/bootmgr.efi || initrd -n bootmgr http://${SERVER_IP}/images/${SLUG}/bootmgr
iseq \${platform} efi && initrd -n bcd http://${SERVER_IP}/images/${SLUG}/efi/microsoft/boot/bcd || initrd -n bcd http://${SERVER_IP}/images/${SLUG}/boot/bcd
initrd -n boot.sdi http://${SERVER_IP}/images/${SLUG}/boot/boot.sdi
initrd -n boot.wim http://${SERVER_IP}/images/${SLUG}/sources/boot.wim
boot || prompt Press any key to continue... && goto start
EOM
  else
    cat >> "$TFTP_DIR/boot.ipxe" << EOM

:${SLUG}
kernel http://${SERVER_IP}/tftp/images/${SLUG}/${KERNEL} ${APPEND_ARGS:-}
initrd http://${SERVER_IP}/tftp/images/${SLUG}/${INITRD}
boot || prompt Press any key to continue... && goto start
EOM
  fi
done
```

Generate the menus and start `dnsmasq`:

```bash
sudo chmod 755 /usr/local/sbin/netboot-rebuild-menu
sudo /usr/local/sbin/netboot-rebuild-menu
sudo systemctl daemon-reload
sudo systemctl enable --now dnsmasq.service
```

---

## 8. Verification & Testing

### Verify Server Endpoints

```bash
systemctl is-active dnsmasq nginx vsftpd rpcbind unfs3
curl -I http://127.0.0.1/tftp/boot.ipxe
curl -I http://127.0.0.1/tftp/wimboot
curl -I http://127.0.0.1/images/hbcd-pe-x64/sources/boot.wim
```

### Optional: PXE Test with Plain QEMU (Separate `x86_64` Host)

Run this on a **separate `x86_64` Linux machine** on the same LAN (do not run an `x86_64` `4096 MB` VM on a `2 GB` ARMv7 SBC). Requires `qemu-system-x86`, `ovmf`, a host bridge `br0`, and `allow br0` in `/etc/qemu/bridge.conf`:

```bash
# 1. Test UEFI PXE (ipxe.efi -> boot.ipxe -> wimboot)
sudo qemu-system-x86_64 -m 4096 -smp 2 \
  -bios /usr/share/ovmf/OVMF.fd \
  -boot n -nic bridge,br=br0,model=virtio-net-pci

# 2. Test Legacy BIOS PXE (pxelinux.0 -> ipxe.lkrn / Linux)
sudo qemu-system-x86_64 -m 4096 -smp 2 \
  -boot n -nic bridge,br=br0,model=e1000
```

![Docker QEMU PXE client booting ODROID-X2 Network Boot Menu](/images/20261217-debian-netboot-pxe-ipxe-server/docker-pxe-boot.jpg)

### Troubleshooting

- **PXE timeouts (`PXE-E53` / `PXE-E55` / `PXE-E70`):** Inspect DHCP/proxyDHCP/TFTP packets on `eth0`:
  ```bash
  sudo tcpdump -i eth0 -n "port 67 or port 68 or port 4011 or port 69"
  ```
- **Client hangs at `Probing EDD` (Linux):** Ensure `edd=off` is present in `APPEND_ARGS`.
- **NFS mount fails on Linux live boot:** Confirm `vers=3` is in `nfsroot=...,vers=3` and `rpcbind` + `unfs3` are active.
- **Filesystem errors after unclean shutdown:** Unmount `/srv/netboot` and run `fsck`:
  ```bash
  sudo umount /srv/netboot
  sudo fsck.ext4 -y /dev/disk/by-label/NETBOOT
  sudo mount /srv/netboot
  ```

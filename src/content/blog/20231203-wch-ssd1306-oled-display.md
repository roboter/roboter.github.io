---
title: 'WCH CH32V003 SSD1306 OLED Display Driver in Embeetle IDE'
description: 'Bare-metal I2C SSD1306 OLED driver and text rendering example for the WCH CH32V003F4P6 RISC-V microcontroller using Embeetle IDE.'
pubDate: '2023-12-03T12:10:47.520Z'
heroImage: '/images/20231203-wch/wch.jpg'
categories: ['WCH']
tags: ['WCH', 'CH32V003', 'embeetle', 'c', 'ssd1306', 'OLED', 'I2C']
author: '["robby.roboter"]'
---

Driving a standard **128×64 SSD1306 I²C OLED display** from the ultra-low-cost **WCH CH32V003F4P6** RISC-V microcontroller is a great first project because it verifies your toolchain, programmer, and hardware I²C bus in one step.

This project started from an existing CH32V003 example ([ch32v003-maker-projects](https://pallavaggarwal.in/2023/10/26/ch32v003-maker-projects/)) that only supported large digits and limited strings. I adapted the SSD1306 driver to support arbitrary text rendering with `OLED_print()` alongside pixel-level drawing (`OLED_drawPixel()`), and packaged it cleanly for **Embeetle IDE**.

![Embeetle IDE workspace showing the WCH CH32V003 SSD1306 project](/images/20231203-wch/embeetle.png)

## Hardware Overview & Wiring

The CH32V003 communicates with the SSD1306 over hardware **I²C**, requiring only four connections between the microcontroller board and the display module (`SDA`, `SCL`, `VCC`, and `GND`).

![Hardware wiring schematic for CH32V003 and SSD1306 OLED](/images/20231203-wch/schematic.svg)

![SSD1306 OLED display running the CH32V003 text output](/images/20231203-wch/preview.png)

## Firmware Walkthrough

In `main.c`, the startup sequence initializes system delays and `USART` debug output at `115200` baud, brings up the I²C peripheral with `I2C_init()`, initializes the OLED controller with `OLED_init()`, clears the display buffer, and flushes `"Hello World!\n"` to the screen:

```c
// ===================================================================================
// Update Function
// ===================================================================================
void update(void) {
	OLED_drawPixel(0, 0, 1);
	char str[] = "Hello World!\n";
	OLED_print(&str);
	OLED_update();
}

int main(void)
{
	Delay_Init();
	USART_Printf_Init(115200);
	printf("SystemClk:%d\r\n",SystemCoreClock);

	// Setup internal peripherals
	I2C_init();

	// Setup external peripherals
	OLED_init();
	OLED_clear();
	update();

	Delay_Ms(500);
}
```

### How the Display Update Cycle Works

1. **`I2C_init()`** configures the CH32V003 hardware I²C peripheral so commands and pixel data can be sent to the SSD1306 controller.
2. **`OLED_init()`** sends the initialization command sequence (display off, mux ratio, clock divide, charge pump enable, addressing mode, and display on).
3. **`OLED_clear()`** resets the in-memory pixel buffer before drawing a new frame.
4. **`OLED_drawPixel(0, 0, 1)`** and **`OLED_print(&str)`** write into the RAM framebuffer without sending partial updates over I²C.
5. **`OLED_update()`** transfers the framebuffer to the SSD1306 GDDRAM in one pass, keeping screen updates flicker-free.

> **Interactive Tool:** If you are designing layouts or custom icons for a 128×64 OLED, you can test bitmaps in the browser using the [OLED Simulator](/tools/oled-simulator/). For a full multi-channel RF project using this exact CH32V003 + SSD1306 driver, check out the [Embeetle CH32V003 + Si5351A Signal Generator Tutorial](/blog/20261120-embeetle-wch-ch32v003-si5351a-ssd1306-signal-generator/).

## Source Code

The complete Embeetle project and SSD1306 driver source files are available on GitHub:

- [roboter/Hardware — `WCH/ch32v003f4p6-evt-r0-1v1-i2c`](https://github.com/roboter/Hardware/tree/main/WCH/ch32v003f4p6-evt-r0-1v1-i2c)

## Running the Project in Embeetle IDE (3 Steps)

Embeetle integrated this project directly into its built-in WCH project templates, so only 3 steps are needed to create, build, and flash it to your board:

![Embeetle step 1 — select WCH CH32V003 SSD1306 template](/images/20231203-wch/screenshot_01.png)

![Embeetle step 2 — project dashboard and probe configuration](/images/20231203-wch/screenshot_02.png)

![Embeetle step 3 — build and flash firmware to CH32V003](/images/20231203-wch/screenshot_03.png)

## References

- [SSD1306 Controller Explained (YouTube playlist)](https://www.youtube.com/watch?v=StjnSeM30-Y&list=PLs00gIc4luIDke2g0jVK1qH7EwiB-SKYP&index=12)
- [Embeetle IDE — WCH `ch32v003f4p6-evt-r0-1v1` Support](https://embeetle.com/#supported-hardware/wch/boards/ch32v003f4p6-evt-r0-1v1)
- [SSD1306 Bitmap Font Reference (`ME433_2020`)](https://github.com/ndm736/ME433_2020/tree/master/ssd1306)
- [Original CH32V003 Inspiration (`ch32v003-maker-projects`)](https://pallavaggarwal.in/2023/10/26/ch32v003-maker-projects/)
- [WCH CH32V003 Datasheet & Reference Manual](https://www.wch-ic.com/products/CH32V003.html)

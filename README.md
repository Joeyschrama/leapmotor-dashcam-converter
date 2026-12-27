<h1 align="center">Leapmotor Dashcam Converter</h1>

<p align="center">
  Turn the raw <code>.h264</code> recordings from your Leapmotor's built-in dashcam into normal <code>.mp4</code> videos.<br>
  Right in your browser: nothing to install, nothing uploaded.
</p>

<p align="center">
  <a href="https://joeyschrama.github.io/leapmotor-dashcam-converter/"><b>▶&nbsp; Open the converter</b></a>
</p>

<p align="center">
  <a href="https://github.com/Joeyschrama/leapmotor-dashcam-converter/releases/latest"><img src="https://raw.githubusercontent.com/Joeyschrama/leapmotor-dashcam-converter/badges/release.svg" alt="Latest release"></a>
  <a href="https://github.com/Joeyschrama/leapmotor-dashcam-converter/releases"><img src="https://raw.githubusercontent.com/Joeyschrama/leapmotor-dashcam-converter/badges/downloads.svg" alt="Number of downloads of the offline copy"></a>
  <a href="https://github.com/Joeyschrama/leapmotor-dashcam-converter/stargazers"><img src="https://raw.githubusercontent.com/Joeyschrama/leapmotor-dashcam-converter/badges/stars.svg" alt="Number of stars"></a>
  <img src="https://raw.githubusercontent.com/Joeyschrama/leapmotor-dashcam-converter/badges/install.svg" alt="No install needed">
  <img src="https://raw.githubusercontent.com/Joeyschrama/leapmotor-dashcam-converter/badges/uploads.svg" alt="Nothing is uploaded">
  <img src="https://raw.githubusercontent.com/Joeyschrama/leapmotor-dashcam-converter/badges/quality.svg" alt="Lossless">
  <a href="LICENSE"><img src="https://raw.githubusercontent.com/Joeyschrama/leapmotor-dashcam-converter/badges/license.svg" alt="MIT license"></a>
</p>

<p align="center">
  <img src="docs/overview.jpg" alt="The converter in light and dark mode. Light: the drop zone, a merged trip as a film strip, the list of clips, and the options with a car seen from above to pick cameras. Dark: the preview of a trip with the date and VIN blacked out, the trim slider and the Edit options. The pictures in the clips are illustrations." width="860">
</p>

---

> [!NOTE]
> **Help wanted:** this tool was built and tested with a **Leapmotor B05**. Do you drive a C10, C11, C16, T03, B10 or another model? [Try it and tell us how it went](https://github.com/Joeyschrama/leapmotor-dashcam-converter/issues/new?template=model_report.yml). It takes a minute and helps every owner of that model.

## Contents

- [Features](#features)
- [How to use](#how-to-use)
- [Lossless and Edit](#lossless-and-edit)
- [Buttons](#buttons)
- [Settings](#settings)
- [Languages](#languages)
- [Compatible Leapmotor models](#compatible-leapmotor-models)
- [Supported browsers and devices](#supported-browsers-and-devices)
- [Privacy](#privacy)
- [Troubleshooting](#troubleshooting)
- [About the dashcam files](#about-the-dashcam-files)
- [Development](#development)
- [Contributing](#contributing)
- [Credits and license](#credits-and-license)

## Features

| | |
|---|---|
| 🧩 **No installation** | A single web page. No command line, Python or ffmpeg. Works offline too. |
| 🔒 **Private** | Your videos never leave your device. The page is technically blocked from making any network request. |
| ⚡ **Lossless and fast** | The video is repackaged, not re-encoded: same quality, a fraction of a second per clip. |
| 🎥 **Cameras** | Save only the front camera, leave one out, or save every camera as its own video. |
| 🙈 **Hide details** | Black out the speed, the date and time, or the VIN before you share a video. |
| ⏱️ **Correct speed** | Uses the timestamp the car stores in every frame, so 3 minutes of driving is exactly 3 minutes of video. |
| 🚗 **Trips** | Clips recorded back to back are merged into one video per trip. |
| 🗂️ **Tidy list** | Clips are always sorted by recording time, also when you add more later. Remove the ones you don't need. |
| 👀 **Preview** | Watch any clip or trip in the page before saving it, and see when it was recorded. |
| ✂️ **Trim** | Drag two handles to save only the part you need, still lossless. |
| 📷 **Photos** | Step to the exact frame and save it as a picture, of one camera or all of them. Handy for a number plate or an insurance claim. |
| 📤 **Share** | On phones and tablets: send a smaller copy straight to a chat app. |
| 📱 **Any device** | Computer, phone or tablet. Dates appear in your device's own format. |
| 🌍 **12 languages** | English, Nederlands, Deutsch, Français, Español, Italiano, Português, Polski, Svenska, Dansk, Türkçe and 简体中文. The page starts in English; pick another language at the top right. |
| 🌗 **Light and dark mode** | Follows your device, or switch with the button at the top right. |

## How to use

1. **Get the files.** Take the USB stick out of the car and plug it into your computer. Most phones and tablets with USB-C can read it directly.
2. **Open the converter:** <https://joeyschrama.github.io/leapmotor-dashcam-converter/>
3. **Add the `.h264` files.** Drag files or a whole folder anywhere onto the page, or use **Choose files** or **Choose folder**. Subfolders are searched too, and other files are skipped. (On phones and tablets you choose files.) You can add more files later; the list is always sorted by recording time.
4. **Wait for the check.** Each clip then shows its first picture (front camera), recording date and length. Clips that belong together appear under **Trips**, as a film strip with one piece per clip.
5. **Save** a trip, a single clip, or everything at once (see [Buttons](#buttons)).

> [!TIP]
> **Offline use:** download [the offline copy](https://github.com/Joeyschrama/leapmotor-dashcam-converter/releases/latest/download/leapmotor-dashcam-converter-offline.zip), unzip it and double-click `index.html`.

## Lossless and Edit

Under **Options** you choose how videos are saved. Your choice is remembered. On a wide window the options sit beside your clips. On a smaller one, a bar at the bottom shows what is chosen now, and its **Options** button opens them. You pick cameras on a car seen from above: a chosen camera lights up the area it films.

**Lossless** *(default)*: the video is repackaged without touching the picture. Instant, same quality.

- **Camera:** all four *(default, also each time you open the page)*, or only Front, Rear, Left or Right. With one camera, players show only that camera, but **the file still contains all four**: another player or tool could show them, and the file is as large as the full one. To really remove cameras, use Edit.

**Edit**: the video is re-encoded in your browser. Quality stays close to the original. It's slower, and how much depends on your device's graphics chip (GPU): for example about 3 minutes for a 14-minute trip on a computer. The button shows the progress; click it again to cancel.

- **Cameras:** tick the cameras you want. One camera gives a 640×480 video, two are placed side by side, three keep the 2×2 layout with the left-out camera black.
- **Save each camera as a separate file:** one video per ticked camera, named for example `… front.mp4`.
- **Hide:** Speed (front camera), Date and time (rear camera), VIN (right camera). Each is covered with a black box; the original pixels are not in the file. **Hiding the date also removes the recording date from the file and from the file names**, which become `video 1.mp4`, `trip 1.mp4` and so on.

Options apply right away, to everything you save from then on. The preview in Edit mode shows the original video with black boxes where the saved video will be black.

Edit needs a browser that can encode video (WebCodecs). See [Supported browsers](#supported-browsers-and-devices).

## Buttons

| Button | What it does |
|---|---|
| **Preview** | Plays the clip or trip in the page (clicking its picture or film strip does the same), with the [trim and photo](#trimming-and-photos) controls below it. Use **✕ Close preview** to close it. |
| **Download** | Saves the `.mp4` to your Downloads folder. |
| 🗀 **Save as…** | Lets you pick the folder and file name yourself. With separate camera files you pick a folder.¹ |
| **Share** | Makes a smaller copy (about 40 MB instead of 95 for a 3-minute clip) with the chosen cameras and hidden details, and opens the share sheet of your phone or tablet. If preparing takes long, the button asks for a second tap. Where the browser can't re-encode video, the full-size video is shared.³ |
| **Download all** | Downloads every clip as a separate `.mp4`. Your browser may ask once to allow multiple downloads. |
| **Save all to folder…** | Pick one folder; every clip is saved there. Existing files are never overwritten: a new copy gets ` (2)` added to its name.¹ |
| 🗑 **Remove** | Takes a clip off the list; trips update right away. Only the list in the page changes: the file on your USB stick or computer is not touched. |
| **Remove all** | Clears the whole list, to start over with other files. |

¹ Only in Chrome and Edge on a computer. Other browsers don't support choosing a location, so these buttons are hidden there.<br>
³ Only on phones and tablets.

### Trimming and photos

Under the preview, you can save just a part of the clip or trip:

1. Drag the left handle to where the part should begin and the right one to where it should end. The video follows along. Or play to a moment and click **Set start** or **Set end**.
2. Use ⏮ and ⏭ to go one frame back or forward.
3. Click **Download trimmed** (or **Save trimmed as…**¹, or **Share trimmed**³).

In Lossless mode the video is cut without re-encoding, so the quality stays the same; in Edit mode only the chosen part is re-encoded. A video can only begin on a keyframe (about one per second), so the trimmed video may start up to a second before the point you chose. Trimmed files get `_trim` added to the original name, or, with date and time names, the start and end time of the part, for example `2026-01-01 12-03-00 to 12-04-30.mp4`.

**Save photo** saves the frame you see as a `.png`. Choose one camera or all of them next to the button. In Edit mode, the parts you hide are black in the photo too. The photo is named after the video plus the position, for example `2026-01-01_120000Z+0100_0172_0-12.4.png`, or, with date and time names, after the moment itself: `2026-01-01 12-00-12.png`.

## Settings

**File names** and **Time format** sit under **Options**, below the camera options, with an example of the file name you will get. Your choices are remembered in this browser, just like your light or dark mode choice.

| Setting | Options | Example file name |
|---|---|---|
| **File names** | Original name from the car *(default)* | `2026-01-01_120000Z+0100_0172.mp4` |
| | Date and time | `2026-01-01 12-00-00.mp4` |
| **Time format** | Automatic: follows your device *(default)* | |
| | 24-hour | `2026-01-01 12-00-00.mp4` |
| | 12-hour | `2026-01-01 12-00-00 PM.mp4` |

- **Trips** are named after their start and end time, for example `2026-01-01 12-00-00 to 12-15-00.mp4`. With original names, a trip is called `2026-01-01_120000Z+0100_trip.mp4`.
- File names use `-` instead of `:` because `:` isn't allowed in file names on Windows.
- File names always start with year-month-day, so they sort in recording order. With the 12-hour format, files from the same day don't sort in time order (`01-00-00 PM` comes before `11-00-00 AM`).
- The time format also changes how times are shown on the page. Dates on the page follow your device's region, for example `Jan 1, 2026` in the US and `1 Jan 2026` in the Netherlands, with month names in the language of the page.

## Languages

The page is available in English, Dutch, German, French, Spanish, Italian, Portuguese, Polish, Swedish, Danish, Turkish and Simplified Chinese. It starts in English, whatever language your device uses. To change it, use the language menu at the top right; your choice is remembered.

File names always stay in English and numbers, whatever language you choose, so they sort and work the same everywhere.

**Missing your language, or a translation that sounds wrong?** Adding or fixing one is a good first contribution, and no programming is needed. See [Translating](CONTRIBUTING.md#translating).

## Compatible Leapmotor models

| Model | Status |
|---|---|
| **B05** | ✅ Tested |
| **C10** | ❓ Probably works (a script for C10 files exists, see [Credits](#credits-and-license)). Not tested with this tool yet |
| **B10** | ❓ Not tested yet |
| **C11, C16, T03, other models** | ❓ Not tested yet |

Leapmotor stores the dashcam as raw `.h264` files on the USB stick, so other models most likely work too. Please [send a model report](https://github.com/Joeyschrama/leapmotor-dashcam-converter/issues/new?template=model_report.yml) (works or not) and this table will be updated.

## Supported browsers and devices

| | Convert, preview and download | Edit mode | Save as… / Save all to folder… |
|---|:---:|:---:|:---:|
| Chrome, Edge (Windows, macOS, Linux) | ✅ | ✅ | ✅ |
| Firefox, Safari (computer) | ✅ | ✅² | — |
| Android: Chrome | ✅ | ✅² | — |
| Android: Firefox | ✅ | — | — |
| iPhone and iPad: Safari | ✅ | ✅² | — |

² Should work in recent versions, but only Chrome on Windows has been tested. Where it isn't available, the Edit option is greyed out.

A recent browser version is needed. Most testing was done in Chrome on Windows; on phones and tablets the layout was only checked at phone size. If something doesn't work on your device, please [open an issue](https://github.com/Joeyschrama/leapmotor-dashcam-converter/issues).

## Privacy

- All processing happens on your own device. There is no server and no account, and nothing is tracked.
- The page includes a [Content-Security-Policy](index.html) that tells your browser to block every network request the page could make. It can't upload anything, even by accident.
- No external libraries are used: what you see in this repository is all the code that runs.

## Troubleshooting

<details>
<summary><b>Can't I just open the .h264 file in VLC or another player?</b></summary>

Sometimes, but raw H.264 has no timing information in a container: many players play it too fast, can't skip around, and don't show the recording time. Converting to .mp4 fixes that, and most apps, phones and editors can open the result.
</details>

<details>
<summary><b>"No .h264 files found"</b></summary>

The files or the folder you chose contain no `.h264` files. On the USB stick, choose the dashcam folder, or open it and select the `.h264` files (Ctrl+A / Cmd+A selects them all).
</details>

<details>
<summary><b>My browser asks to "upload" the folder</b></summary>

Firefox and Safari use that word for every folder you give to a web page. Nothing is uploaded: the page only reads the files on your own device, and it is [blocked from using the network](#privacy).
</details>

<details>
<summary><b>Download all only saves one file</b></summary>

Your browser blocked the extra downloads. Look for a message near the address bar, allow multiple downloads for this site, then click **Download all** again.
</details>

<details>
<summary><b>A trip takes a moment before it starts</b></summary>

All clips of the trip are combined first. A trip of about 15 minutes takes a second or two; a trip of an hour a few seconds. While it's busy, the button shows <i>Preparing…</i>.
</details>

<details>
<summary><b>There's a short pause in a merged trip</b></summary>

That's where the car stopped recording for a moment between two clips. Clips up to 10 seconds apart count as the same trip; inside the video, a gap longer than 1 second is shortened to 1 second.
</details>

<details>
<summary><b>A file shows an error</b></summary>

The file is probably damaged or incomplete, for example because the car was switched off while it was writing. The other files still convert normally.
</details>

## About the dashcam files

The car stores files named like `2026-01-01_120000Z+0100_0172.h264`:

| Part | Meaning |
|---|---|
| `2026-01-01_120000` | Start date and time (12:00:00) |
| `+0100` | Time zone of the car's clock |
| `0172` | Number of keyframes in the file (about one per second) |

Each file is a raw H.264 video stream of up to about 3 minutes: 1280×960, about 24–25 frames per second, with all four cameras in one image. Raw H.264 has no container, so most players can't play it, or play it too fast. Every frame also carries a small data block (an SEI message) with the exact time in nanoseconds. This tool uses those timestamps to get the speed exactly right, instead of assuming a fixed frame rate.

The converter splits the stream into frames and writes them into an MP4 container together with the correct timing, without touching the video data itself. The MP4 also stores the recording date and time. Files larger than 4 GB are supported.

Built and tested with recordings from a **Leapmotor B05**. Other Leapmotor models probably use the same format but haven't been tested. Files without the timestamps still convert, at an assumed 25 fps, but can't be grouped into trips.

## Development

There is no build step and there are no dependencies.

| File | Purpose |
|---|---|
| [`index.html`](index.html) | Page layout, styling and the Content-Security-Policy |
| [`theme.js`](theme.js) | Applies light or dark mode (saved choice, or the device's) before the page is drawn |
| [`app.js`](app.js) | User interface: file list, trips, settings, preview and saving |
| [`i18n.js`](i18n.js) | Translation helper: language choice, placeholders, plurals |
| [`lang/`](lang) | One file per language, with all texts of the page |
| [`converter.js`](converter.js) | The conversion: H.264 parsing and MP4 writing, single-camera crop. Also works in Node.js |
| [`encoder.js`](encoder.js) | Edit mode: camera layout, black boxes, re-encoding with WebCodecs. Also makes the small pictures in the list |
| [`test.js`](test.js) | Self-check against real recordings |
| [`test-lang.js`](test-lang.js) | Checks that every language has all texts |

To run the self-check (Node.js 18 or newer):

```bash
node test.js path/to/*.h264
```

`node test-lang.js` checks the translations (no files needed). `node test.js` converts every file, checks that the fast and the basic conversion produce identical frames, merges all files into one trip, checks trimming across clips, stepping per frame, the >4 GB file layout, the single-camera crop, and the Edit mode layouts and black boxes. Re-encoding itself only runs in a browser and is checked by hand.

To try the page locally, open `index.html` in your browser. No server is needed.

## Contributing

Bug reports, model reports, ideas and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md), and [Discussions](https://github.com/Joeyschrama/leapmotor-dashcam-converter/discussions) for questions and ideas. To report a security problem, see [SECURITY.md](SECURITY.md).

If the tool helped you, a ⭐ on GitHub helps other Leapmotor owners find it.

## Credits and license

Inspired by [Benny93/leapmotor-dashcam-converter](https://github.com/Benny93/leapmotor-dashcam-converter), a script-based converter for the Leapmotor C10.

Released under the [MIT License](LICENSE). Not affiliated with Leapmotor.

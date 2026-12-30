# Video Stabilizer

A mobile-first browser app for reducing handheld camera shake. Video decoding, motion analysis, stabilization and recording happen locally in the user's browser. The video file is never uploaded to an application server.

## Features

- Select a video from a phone or computer.
- Estimate frame-to-frame camera translation with OpenCV.js optical flow.
- Smooth the camera path and compensate unwanted movement.
- Adjust stabilization strength.
- Export using a recording format supported by the current browser (MP4 or WebM when available).
- Responsive dark interface designed for mobile screens.

## Privacy and network use

The selected video is processed locally with browser APIs and is not sent to a backend. The first version loads the OpenCV.js runtime from the OpenCV documentation CDN, so an internet connection is needed to load that library. No video upload endpoint or application backend is used.

## Run locally

Requirements: Node.js 20.19+ or 22.12+.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. For phone testing, use an HTTPS deployment or a secure local development tunnel. Keep the page open while processing; mobile browsers may pause work when the tab is backgrounded or the screen is locked.

## Build

```bash
npm run build
npm run preview
```

## Current limitations

- The initial stabilizer compensates translational shake; it does not yet estimate rotation or rolling-shutter distortion.
- Export format and codec depend on browser support. The app does not promise MP4 on every device.
- Long or high-resolution videos can require substantial memory and processing time on phones.
- Audio is not included in this first canvas-based export.
- OpenCV.js is loaded from a CDN in this version; the video itself stays on-device.

## License

MIT. See [LICENSE](LICENSE).

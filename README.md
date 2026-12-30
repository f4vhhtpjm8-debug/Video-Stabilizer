# Video Stabilizer

A mobile-first browser app for reducing handheld camera shake. Video decoding, motion analysis, stabilization and recording happen locally in the user's browser. The video file is never uploaded to an application server.

## Features

- Select a video from a phone or computer.
- Estimate frame-to-frame camera translation with OpenCV.js optical flow.
- Smooth the camera path and compensate unwanted movement.
- Adjust stabilization strength.
- Export using a recording format supported by the current browser (MP4 or WebM when available).
- Responsive dark interface designed for mobile screens.

## Local processing and offline use

The selected video is processed in the browser and is never sent to an application server.

The build and development startup scripts download the pinned OpenCV.js 4.13.0 runtime from the official OpenCV documentation distribution into `public/vendor/opencv.js`. The deployed app serves this runtime from the same origin instead of loading it from a third-party CDN. The service worker precaches the app shell, app assets, and the OpenCV runtime, so after the first successful online load the app can be opened again without a network connection, subject to the browser retaining its site cache.

OpenCV 4.13.0 is distributed under the Apache License 2.0. See [OpenCV license](https://opencv.org/license/) and the included [license text](public/OPENCV-LICENSE.txt).

## Run locally

Requirements: Node.js 20.19+ or 22.12+.

```bash
npm install
npm run dev
```

The development command downloads the OpenCV.js runtime before starting Vite. Open the local URL printed by Vite. For phone testing, use an HTTPS deployment or a secure local development tunnel. Keep the page open while processing; mobile browsers may pause work when the tab is backgrounded or the screen is locked.

## Build

```bash
npm run build
npm run preview
```

The build command downloads the pinned OpenCV.js runtime before creating the production bundle.

## Current limitations

- The initial stabilizer compensates translational shake; it does not yet estimate rotation or rolling-shutter distortion.
- Export format and codec depend on browser support. The app does not promise MP4 on every device.
- Long or high-resolution videos can require substantial memory and processing time on phones.
- Audio is not included in this first canvas-based export.
- Offline availability depends on the browser retaining the service-worker cache. The first visit/build requires internet access to obtain the app and OpenCV.js runtime.

## License

MIT for this application. OpenCV.js is a separate dependency distributed under Apache License 2.0; see [public/OPENCV-LICENSE.txt](public/OPENCV-LICENSE.txt).

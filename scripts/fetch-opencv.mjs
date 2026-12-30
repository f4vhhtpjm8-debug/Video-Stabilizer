import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const OPENCV_VERSION = '4.13.0';
const OPENCV_URL = `https://docs.opencv.org/${OPENCV_VERSION}/opencv.js`;
const outputDir = resolve(dirname(fileURLToPath(import.meta.url)), '../public/vendor');
const outputFile = resolve(outputDir, 'opencv.js');

console.log(`Downloading OpenCV.js ${OPENCV_VERSION} from the official OpenCV documentation build…`);
const response = await fetch(OPENCV_URL, {
  headers: { 'user-agent': 'Video-Stabilizer-build/1.0' },
  redirect: 'follow',
});
if (!response.ok) {
  throw new Error(`OpenCV.js download failed: HTTP ${response.status} from ${OPENCV_URL}`);
}
const bytes = Buffer.from(await response.arrayBuffer());
if (bytes.byteLength < 500_000) {
  throw new Error(`Downloaded OpenCV.js looks incomplete (${bytes.byteLength} bytes).`);
}
await mkdir(outputDir, { recursive: true });
await writeFile(outputFile, bytes);
console.log(`Saved OpenCV.js ${OPENCV_VERSION}: ${(bytes.byteLength / 1024 / 1024).toFixed(2)} MiB`);

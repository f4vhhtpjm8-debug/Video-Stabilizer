import './style.css';

const $ = (id) => document.getElementById(id);
const input = $('videoInput');
const video = $('sourceVideo');
const processBtn = $('processBtn');
const strength = $('strength');
let sourceUrl = null;
let outputUrl = null;
let cvReady = null;
let previous = null;

function setProgress(percent, title, hint) {
  $('progressPanel').classList.remove('hidden');
  $('progressBar').style.width = percent + '%';
  $('percentText').textContent = Math.round(percent) + '%';
  $('statusText').textContent = title;
  $('statusHint').textContent = hint || 'Не закривай вкладку під час обробки.';
}
function waitEvent(target, event) {
  return new Promise((resolve, reject) => {
    const done = () => { cleanup(); resolve(); };
    const fail = () => { cleanup(); reject(new Error('Не вдалося прочитати відео.')); };
    const cleanup = () => { target.removeEventListener(event, done); target.removeEventListener('error', fail); };
    target.addEventListener(event, done, { once: true });
    target.addEventListener('error', fail, { once: true });
  });
}
function loadOpenCV() {
  if (cvReady) return cvReady;
  cvReady = new Promise((resolve, reject) => {
    let settled = false;
    let promiseHandled = false;
    let lastRuntimeError = '';
    const cleanup = () => {
      window.removeEventListener('error', onWindowError);
      window.removeEventListener('unhandledrejection', onUnhandledRejection);
    };
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      cleanup();
      error ? reject(error) : resolve(value);
    };
    const onWindowError = event => {
      const source = event.filename || '';
      if (source.includes('opencv.js') || /WebAssembly|wasm|out of memory/i.test(event.message || '')) {
        lastRuntimeError = event.message || 'Помилка виконання OpenCV.js';
        finish(new Error('Помилка запуску OpenCV: ' + lastRuntimeError));
      }
    };
    const onUnhandledRejection = event => {
      const reason = event.reason;
      lastRuntimeError = reason?.message || String(reason || 'невідома помилка');
      finish(new Error('Помилка WebAssembly: ' + lastRuntimeError));
    };
    window.addEventListener('error', onWindowError);
    window.addEventListener('unhandledrejection', onUnhandledRejection);
    const timeout = setTimeout(() => {
      const detail = lastRuntimeError ? ' Деталі: ' + lastRuntimeError : '';
      finish(new Error('OpenCV не завершив запуск WebAssembly за 3 хвилини.' + detail + ' Перезавантаж сторінку й спробуй ще раз.'));
    }, 180000);
    const check = () => {
      if (settled) return;
      const candidate = window.cv;
      if (candidate?.Mat) return finish(null, candidate);
      if (candidate && typeof candidate.then === 'function' && !promiseHandled) {
        promiseHandled = true;
        Promise.resolve(candidate).then(runtime => {
          if (runtime?.Mat) finish(null, runtime);
          else finish(new Error('OpenCV.js завантажився, але не надав cv.Mat.'));
        }).catch(error => {
          lastRuntimeError = error?.message || String(error);
          finish(new Error('Не вдалося ініціалізувати OpenCV: ' + lastRuntimeError));
        });
        return;
      }
      setTimeout(check, 250);
    };
    if (window.cv?.Mat) return finish(null, window.cv);
    window.Module = {
      onRuntimeInitialized() {
        if (window.cv?.Mat) finish(null, window.cv);
        else check();
      },
      onAbort(reason) {
        lastRuntimeError = String(reason || 'Emscripten перервав запуск');
        finish(new Error('OpenCV перервав запуск WebAssembly: ' + lastRuntimeError));
      },
      printErr(message) {
        lastRuntimeError = String(message || 'помилка Emscripten');
      }
    };
    const script = document.createElement('script');
    script.src = `${import.meta.env.BASE_URL}vendor/opencv.js`;
    script.async = true;
    script.onload = () => {
      setProgress(3, 'Запуск рушія…', 'Файл завантажено. Очікуємо завершення ініціалізації WebAssembly.');
      check();
    };
    script.onerror = () => finish(new Error('Не вдалося завантажити локальний OpenCV. Перевір інтернет і відкрий сайт ще раз.'));
    document.head.appendChild(script);
    check();
  }).catch(error => {
    cvReady = null;
    throw error;
  });
  return cvReady;
}
function seekTo(time) {
  if (video.readyState >= 2 && Math.abs(video.currentTime - time) < 0.01) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const onSeek = () => { cleanup(); resolve(); };
    const onError = () => { cleanup(); reject(new Error('Помилка декодування кадру.')); };
    const timeout = setTimeout(() => {
      cleanup();
      reject(new Error('Відео не встигло перейти до наступного кадру. Спробуй коротший файл або інший формат.'));
    }, 10000);
    const cleanup = () => {
      clearTimeout(timeout);
      video.removeEventListener('seeked', onSeek);
      video.removeEventListener('error', onError);
    };
    video.addEventListener('seeked', onSeek, { once: true });
    video.addEventListener('error', onError, { once: true });
    const target = Math.min(time, Math.max(0, video.duration - 0.001));
    if (Math.abs(video.currentTime - target) < 0.001 && video.readyState >= 2) {
      cleanup();
      resolve();
      return;
    }
    video.currentTime = target;
  });
}
function median(values) {
  if (!values.length) return 0;
  values.sort((a,b) => a-b);
  return values[Math.floor(values.length / 2)];
}
function smooth(values, radius) {
  return values.map((_, i) => {
    let sum = 0, weight = 0;
    for (let j = Math.max(0, i-radius); j <= Math.min(values.length-1, i+radius); j++) {
      const w = 1 - Math.abs(i-j)/(radius+1);
      sum += values[j] * w; weight += w;
    }
    return sum / weight;
  });
}
function supportedMime() {
  const types = ['video/mp4;codecs=avc1.42E01E','video/mp4','video/webm;codecs=vp9','video/webm'];
  return types.find(t => window.MediaRecorder?.isTypeSupported(t)) || '';
}

input.addEventListener('change', () => {
  const file = input.files?.[0];
  if (!file) return;
  if (!file.type.startsWith('video/')) { alert('Обери відеофайл.'); return; }
  if (sourceUrl) URL.revokeObjectURL(sourceUrl);
  if (outputUrl) URL.revokeObjectURL(outputUrl);
  outputUrl = null;
  sourceUrl = URL.createObjectURL(file);
  video.src = sourceUrl;
  $('previewPanel').classList.remove('hidden');
  $('fileName').textContent = file.name;
  $('fileInfo').textContent = (file.size / 1024 / 1024).toFixed(1) + ' МБ';
  $('resultPanel').classList.add('hidden');
  $('progressPanel').classList.add('hidden');
  processBtn.disabled = false;
});
strength.addEventListener('input', () => $('strengthValue').textContent = strength.value + '%');

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL })
      .catch(() => { $('engineNotice').textContent = 'Можна відкрити інтерфейс офлайн після першого завантаження. Для першого запуску рушія OpenCV потрібен інтернет.'; });
  });
}

const dropzone = $('dropzone');
dropzone.addEventListener('dragover', e => { e.preventDefault(); dropzone.classList.add('drag'); });
dropzone.addEventListener('dragleave', () => dropzone.classList.remove('drag'));
dropzone.addEventListener('drop', e => {
  e.preventDefault(); dropzone.classList.remove('drag');
  const file = e.dataTransfer.files?.[0];
  if (file) { const transfer = new DataTransfer(); transfer.items.add(file); input.files = transfer.files; input.dispatchEvent(new Event('change')); }
});

processBtn.addEventListener('click', async () => {
  if (!video.src) return;
  processBtn.disabled = true;
  $('resultPanel').classList.add('hidden');
  const originalTime = video.currentTime;
  let recorder;
  try {
    if (video.readyState < 1) await waitEvent(video, 'loadedmetadata');
    if (!Number.isFinite(video.duration) || video.duration <= 0) throw new Error('Не вдалося визначити тривалість відео.');
    setProgress(2, 'Завантаження рушія аналізу…', 'Завантажуємо локальний OpenCV. На першому запуску це може зайняти час; не перемикай вкладку.');
    const cv = await loadOpenCV();
    if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) {
      throw new Error('Цей браузер не підтримує запис обробленого відео. Спробуй останню версію Safari.');
    }
    if (video.readyState < 1) await waitEvent(video, 'loadedmetadata');
    const width = video.videoWidth, height = video.videoHeight;
    if (!width || !height) throw new Error('Не вдалося визначити розмір відео.');
    const duration = video.duration;
    const fps = 12;
    const count = Math.max(2, Math.min(900, Math.ceil(duration * fps)));
    const times = Array.from({length:count}, (_,i) => Math.min(i/fps, Math.max(0,duration-.001)));
    const prevCanvas = document.createElement('canvas');
    const currCanvas = document.createElement('canvas');
    prevCanvas.width = currCanvas.width = Math.min(width, 640);
    prevCanvas.height = currCanvas.height = Math.round(height * prevCanvas.width / width);
    const w = prevCanvas.width, h = prevCanvas.height;
    const pctx = prevCanvas.getContext('2d', {willReadFrequently:true});
    const cctx = currCanvas.getContext('2d', {willReadFrequently:true});
    previous = null;
    const pathX = [0], pathY = [0];
    setProgress(5, 'Аналіз руху…', 'Визначаємо зміщення між кадрами.');
    for (let i=0;i<count;i++) {
      await seekTo(times[i]);
      cctx.drawImage(video,0,0,w,h);
      const image = cctx.getImageData(0,0,w,h);
      const current = cv.matFromImageData(image);
      const gray = new cv.Mat();
      cv.cvtColor(current, gray, cv.COLOR_RGBA2GRAY);
      if (previous) {
        const points = new cv.Mat();
        const next = new cv.Mat();
        const status = new cv.Mat();
        const error = new cv.Mat();
        cv.goodFeaturesToTrack(previous, points, 180, .01, 8);
        if (points.rows > 0) {
          cv.calcOpticalFlowPyrLK(previous, gray, points, next, status, error);
          const dx=[], dy=[];
          for(let j=0;j<status.rows;j++) if(status.data[j]===1) {
            const x0=points.data32F[j*2], y0=points.data32F[j*2+1];
            const x1=next.data32F[j*2], y1=next.data32F[j*2+1];
            if(Math.hypot(x1-x0,y1-y0)<80){dx.push(x1-x0);dy.push(y1-y0);}
          }
          pathX.push(pathX[pathX.length-1] + median(dx));
          pathY.push(pathY[pathY.length-1] + median(dy));
        } else { pathX.push(pathX[pathX.length-1]); pathY.push(pathY[pathY.length-1]); }
        points.delete(); next.delete(); status.delete(); error.delete();
      }
      if(previous) previous.delete();
      previous = gray;
      current.delete();
      setProgress(5 + (i/count)*45, 'Аналіз руху…', 'Кадр ' + (i+1) + ' із ' + count);
      await new Promise(r => setTimeout(r,0));
    }
    const lastPathX = pathX.slice(0,count), lastPathY = pathY.slice(0,count);
    const radius = Math.max(2,Math.round((Number(strength.value)/100)*fps*.75));
    const avgX=smooth(lastPathX,radius), avgY=smooth(lastPathY,radius);
    const cropFactor = 1 + Number(strength.value)/250;
    const outCanvas=document.createElement('canvas');
    outCanvas.width=width; outCanvas.height=height;
    const outCtx=outCanvas.getContext('2d');
    const mime=supportedMime();
    if(!mime) throw new Error('Браузер не має підтримуваного формату запису MP4/WebM.');
    const chunks=[];
    recorder=new MediaRecorder(outCanvas.captureStream(fps),{mimeType:mime,videoBitsPerSecond:Math.min(16000000,Math.max(4000000,width*height*3))});
    recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
    const stopped=new Promise((resolve,reject)=>{recorder.onstop=resolve;recorder.onerror=()=>reject(new Error('Помилка запису відео.'));});
    recorder.start(500);
    setProgress(50,'Стабілізація та експорт…','Застосовуємо плавну компенсацію тремтіння.');
    for(let i=0;i<count;i++){
      await seekTo(times[i]);
      const correctionX=(avgX[i]-lastPathX[i])*(Number(strength.value)/100);
      const correctionY=(avgY[i]-lastPathY[i])*(Number(strength.value)/100);
      outCtx.fillStyle='#000';outCtx.fillRect(0,0,width,height);
      outCtx.save();
      outCtx.translate(width/2+correctionX*(width/w),height/2+correctionY*(height/h));
      outCtx.scale(cropFactor,cropFactor);
      outCtx.drawImage(video,-width/2,-height/2,width,height);
      outCtx.restore();
      setProgress(50+(i/count)*48,'Стабілізація та експорт…','Оброблено кадрів: '+(i+1)+' із '+count);
      await new Promise(r=>setTimeout(r,1000/fps));
    }
    recorder.stop();
    await stopped;
    const blob=new Blob(chunks,{type:mime});
    outputUrl=URL.createObjectURL(blob);
    const ext=mime.includes('mp4')?'mp4':'webm';
    $('downloadBtn').href=outputUrl;
    $('downloadBtn').download='stabilized-video.'+ext;
    $('resultInfo').textContent='Файл '+(blob.size/1024/1024).toFixed(1)+' МБ · '+ext.toUpperCase()+' · оброблено локально.';
    $('resultPanel').classList.remove('hidden');
    setProgress(100,'Готово','Відео збережене у пам’яті браузера. Завантаж його, щоб не втратити.');
  } catch(err) {
    if(recorder && recorder.state!=='inactive') recorder.stop();
    setProgress(0, 'Не вдалося завершити', err?.message || 'Невідома помилка.');
  } finally {
    if (previous) { try { previous.delete(); } catch {} }
    try{await seekTo(originalTime);}catch{}
    processBtn.disabled=false;
  }
});

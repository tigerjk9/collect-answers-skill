// QR 만들기와 카메라로 읽기. vendor/ 의 qrcode-generator(MIT)와 jsQR(Apache-2.0)를 쓰고, 바깥 서버를 부르지 않는다. MIT License.
import qrcode from './vendor/qrcode-generator.mjs';

/** 글 → SVG 요소. 어두운 화면에서도 읽히게 흰 바탕과 빈 띠를 함께 그린다. */
export function qrSvg(text, label = 'QR 코드') {
  const qr = qrcode(0, 'L'), quiet = 4; // 화면에 띄우는 QR 은 때가 타지 않으니 칸이 가장 굵은 L 을 쓴다
  qr.addData(String(text)); qr.make();
  const n = qr.getModuleCount(), size = n + quiet * 2;
  let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x + quiet},${y + quiet}h1v1h-1z`;
  const make = (tag, attrs) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
  const svg = make('svg', { viewBox: `0 0 ${size} ${size}`, role: 'img', 'aria-label': label, 'shape-rendering': 'crispEdges' });
  svg.append(make('path', { d: `M0,0h${size}v${size}h${-size}z`, fill: '#fff' }), make('path', { d, fill: '#000' }));
  return svg;
}

let loading = null;
const loadJsQr = () => globalThis.jsQR ? Promise.resolve(globalThis.jsQR) : (loading ??= new Promise((ok, no) => {
  const tag = document.createElement('script');
  tag.src = new URL('./vendor/jsQR.js', import.meta.url).href;
  tag.onload = () => ok(globalThis.jsQR);
  tag.onerror = () => { loading = null; no(new Error('jsQR')); };
  document.head.append(tag);
}));
async function nativeReader() {
  try { return (await BarcodeDetector.getSupportedFormats()).includes('qr_code') ? new BarcodeDetector({ formats: ['qr_code'] }) : null; } catch { return null; }
}

/**
 * 카메라를 켜고 QR 글을 읽을 때마다 onText(글)를 부른다. 같은 글은 2초 안에 다시 알리지 않는다.
 * 돌려주는 stop() 이 카메라를 끈다. 영상은 저장하지도 보내지도 않는다. facing: 'environment' | 'user'
 */
export async function startScan(video, onText, { facing = 'environment' } = {}) {
  if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('no camera'), { name: 'NotFoundError' });
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 1280 } }, audio: false });
  let stopped = false, timer = 0, last = '', lastAt = 0;
  const stop = () => { stopped = true; clearTimeout(timer); stream.getTracks().forEach((t) => t.stop()); video.srcObject = null; };
  try {
    Object.assign(video, { srcObject: stream, muted: true, playsInline: true });
    await video.play();
    const reader = await nativeReader(), jsQR = reader ? null : await loadJsQr();
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
    const tick = async () => {
      if (stopped) return;
      let text = '';
      try {
        if (video.readyState >= 2 && reader) text = (await reader.detect(video))[0]?.rawValue ?? '';
        else if (video.readyState >= 2) {
          const k = Math.min(1, 1280 / video.videoWidth);
          canvas.width = Math.round(video.videoWidth * k); canvas.height = Math.round(video.videoHeight * k);
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
          text = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' })?.data ?? '';
        }
      } catch { /* 한 장 못 읽은 것은 넘어간다 */ }
      const now = Date.now();
      if (!stopped && text && (text !== last || now - lastAt > 2000)) { last = text; lastAt = now; onText(text); }
      if (!stopped) timer = setTimeout(tick, 150);
    };
    tick();
  } catch (e) { stop(); throw e; }
  return stop;
}

/** 카메라가 안 켜진 까닭과 할 일 */
export const sayCamera = (e) => ({
  NotAllowedError: '카메라가 막혀 있어요. 주소창의 카메라 표시를 눌러 허용한 뒤 다시 눌러 주세요.',
  NotFoundError: '카메라를 찾지 못했어요. 링크를 붙여 넣어 걷어 주세요.',
  NotReadableError: '다른 앱이 카메라를 쓰고 있어요. 그 앱을 닫고 다시 눌러 주세요.',
})[e?.name] ?? '카메라를 켜지 못했어요. 링크를 붙여 넣어 걷어 주세요.';

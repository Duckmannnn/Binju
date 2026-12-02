const cameraVideo = document.getElementById('cameraVideo');
const cameraStart = document.getElementById('startCamera');
let cameraStream = null;
let facingMode = 'environment';

async function startDeviceCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    toast('Camera access needs HTTPS or localhost. You can choose a photo instead.');
    return;
  }
  try {
    stopDeviceCamera();
    cameraStream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: facingMode } } });
    if (activePanel !== 1) { stopDeviceCamera(); return; }
    cameraVideo.srcObject = cameraStream;
    await cameraVideo.play();
    cameraVideo.hidden = false;
    cameraStart.hidden = true;
  } catch (error) {
    stopDeviceCamera();
    const denied = error?.name === 'NotAllowedError' || error?.name === 'PermissionDeniedError';
    toast(denied ? 'Camera permission was denied. Allow access or choose a photo.' : 'Could not open the camera. Try choosing a photo.');
  }
}
function stopDeviceCamera() {
  cameraStream?.getTracks().forEach(track => track.stop());
  cameraStream = null;
  cameraVideo.srcObject = null;
  cameraVideo.hidden = true;
  cameraStart.hidden = false;
}
window.stopBinjuCamera = stopDeviceCamera;

function imageToDataUrl(source, width, height) {
  const scale = Math.min(1, 1200 / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.78);
}

cameraStart.addEventListener('click', startDeviceCamera);
document.getElementById('shutterButton').addEventListener('click', () => {
  if (!cameraStream || !cameraVideo.videoWidth) { startDeviceCamera(); return; }
  const photo = imageToDataUrl(cameraVideo, cameraVideo.videoWidth, cameraVideo.videoHeight);
  stopDeviceCamera();
  preparePhoto(photo);
});
document.getElementById('flipButton').addEventListener('click', () => {
  facingMode = facingMode === 'environment' ? 'user' : 'environment';
  startDeviceCamera();
});
document.getElementById('galleryButton').addEventListener('click', () => photoInput.click());
photoInput.addEventListener('change', event => {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file) return;
  if (!file.type.startsWith('image/')) { toast('Please choose a photo.'); return; }
  const image = new Image();
  const url = URL.createObjectURL(file);
  image.onload = () => {
    const photo = imageToDataUrl(image, image.naturalWidth, image.naturalHeight);
    URL.revokeObjectURL(url);
    stopDeviceCamera();
    preparePhoto(photo);
  };
  image.onerror = () => { URL.revokeObjectURL(url); toast('Could not read this photo. Try another one.'); };
  image.src = url;
});
window.addEventListener('pagehide', stopDeviceCamera);

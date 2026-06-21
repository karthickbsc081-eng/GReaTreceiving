import React from 'https://esm.sh/react@18.2.0';
const h = React.createElement;

function describeError(e) {
  const name = e?.name || '';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') {
    return {
      title: 'No camera was found',
      detail: "This device doesn't seem to have a camera connected, or your browser can't see one. Use Upload instead.",
    };
  }
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return {
      title: 'Camera access was blocked',
      detail: 'Your browser blocked camera permission for this site. Click the camera icon in your browser\u2019s address bar to allow it, then try again — or use Upload instead.',
    };
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return {
      title: 'Camera is already in use',
      detail: "Another app or browser tab seems to be using your camera right now. Close it and try again, or use Upload instead.",
    };
  }
  return {
    title: 'Could not access a camera',
    detail: 'Check that a camera is connected and permitted for this site, or use Upload instead.',
  };
}

// CameraCapture: opens the device camera, auto-selecting the first available
// camera (skips a device-picker UI step where the browser allows it — note
// that the OS/browser permission prompt itself can't be skipped, that's a
// browser security boundary, not something this app controls).
export function CameraCapture({ onCapture, onCancel, onUploadInstead, title }) {
  const videoRef = React.useRef(null);
  const streamRef = React.useRef(null);
  const [error, setError] = React.useState(null);
  const [ready, setReady] = React.useState(false);
  const [attempt, setAttempt] = React.useState(0);
  const fileInputRef = React.useRef(null);

  React.useEffect(() => {
    let cancelled = false;
    async function start() {
      setError(null);
      setReady(false);
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          setError({ title: 'Camera not supported', detail: "This browser doesn't support camera access. Use Upload instead." });
          return;
        }
        // Auto-pick first available camera, preferring the rear camera on phones.
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (cancelled) { stream.getTracks().forEach(t => t.stop()); return; }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setReady(true);
      } catch (e) {
        if (!cancelled) setError(describeError(e));
      }
    }
    start();
    return () => {
      cancelled = true;
      if (streamRef.current) streamRef.current.getTracks().forEach(t => t.stop());
    };
  }, [attempt]);

  function shoot() {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    if (streamRef.current) streamRef.current.getTracks().forEach(t => t.stop());
    onCapture(dataUrl);
  }

  function handleFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => onCapture(reader.result);
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  return h('div', null,
    title && h('p', { style: { fontSize: '13.5px', color: 'var(--muted)', marginBottom: '10px' } }, title),
    error
      ? h('div', { className: 'login-error', style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
          h('div', null,
            h('strong', { style: { display: 'block', marginBottom: '3px' } }, error.title),
            error.detail
          ),
          h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
            h('button', { type: 'button', className: 'btn btn-secondary', style: { padding: '7px 12px', fontSize: '13px' }, onClick: () => setAttempt(a => a + 1) }, 'Try again'),
            h('button', { type: 'button', className: 'btn btn-primary', style: { padding: '7px 12px', fontSize: '13px' }, onClick: () => fileInputRef.current?.click() }, '\u2191 Upload instead')
          )
        )
      : h('div', { className: 'cam-wrap' },
          h('video', { ref: videoRef, playsInline: true, muted: true }),
          ready && h('div', { className: 'cam-frame' })
        ),
    h('input', { ref: fileInputRef, type: 'file', accept: 'image/*', style: { display: 'none' }, onChange: handleFile }),
    h('div', { className: 'cam-controls' },
      h('button', { className: 'btn btn-secondary', onClick: onCancel }, 'Cancel'),
      !error && h('button', {
        className: 'shutter-btn',
        onClick: shoot,
        disabled: !ready,
        'aria-label': 'Capture photo',
      })
    )
  );
}

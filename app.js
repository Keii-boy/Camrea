// ── CONFIG: fill in your values here ──────────────────────
const GCS_BUCKET = 'YOUR_BUCKET_NAME';   // e.g. 'my-camera-bucket'
const API_KEY    = 'YOUR_API_KEY';       // GCS + Vision API key
// ──────────────────────────────────────────────────────────

let stream          = null;
let capturedBlob    = null;
let capturedDataUrl = null;

// ── Logging ────────────────────────────────────────────────
function log(msg) {
  const el = document.getElementById('log');
  const ts = new Date().toLocaleTimeString('ja-JP');
  el.value += `[${ts}] ${msg}\n`;
  el.scrollTop = el.scrollHeight;
}

// ── Progress bar ───────────────────────────────────────────
function setLoading(active) {
  document.getElementById('progress-bar').classList.toggle('loading', active);
}

function setFooter(txt) {
  document.getElementById('footer-status').textContent = txt;
}

// ── Camera ─────────────────────────────────────────────────
async function startCamera() {
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }
    });

    const video = document.getElementById('video');
    video.srcObject = stream;
    video.style.display = 'block';

    document.getElementById('cam-placeholder').style.display = 'none';
    document.getElementById('cam-dot').className = 'status-dot active';
    document.getElementById('btn-start').disabled = true;
    document.getElementById('btn-capture').disabled = false;

    setFooter('カメラ起動中');
    log('✓ カメラ起動しました');
  } catch (e) {
    log('✗ カメラエラー: ' + e.message);
    alert('カメラへのアクセスが拒否されました。\n' + e.message);
  }
}

// ── Capture & Upload ───────────────────────────────────────
async function captureAndUpload() {
  const video  = document.getElementById('video');
  const canvas = document.getElementById('canvas');

  // Capture frame from video
  canvas.width  = video.videoWidth  || 640;
  canvas.height = video.videoHeight || 480;
  canvas.getContext('2d').drawImage(video, 0, 0);

  capturedDataUrl      = canvas.toDataURL('image/jpeg', 0.9);
  const base64Data     = capturedDataUrl.split(',')[1];

  canvas.toBlob(async (blob) => {
    capturedBlob      = blob;
    const filename    = `capture_${Date.now()}.jpg`;

    log(`📷 撮影完了: ${canvas.width}×${canvas.height}px`);
    setLoading(true);
    setFooter('アップロード中...');
    document.getElementById('btn-capture').disabled = true;
    document.getElementById('res-dot').className = 'status-dot active';

    try {
      // ── Step 1: Upload to GCS ──────────────────────────
      const uploadUrl = [
        `https://storage.googleapis.com/upload/storage/v1/b/`,
        encodeURIComponent(GCS_BUCKET),
        `/o?uploadType=media&name=`,
        encodeURIComponent(filename),
        `&key=`,
        API_KEY
      ].join('');

      log(`⬆ GCSアップロード中: ${filename}`);

      const uploadRes = await fetch(uploadUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'image/jpeg' },
        body: blob
      });

      if (!uploadRes.ok) {
        const err = await uploadRes.text();
        throw new Error(`GCS upload failed (${uploadRes.status}): ${err}`);
      }

      const uploadData = await uploadRes.json();
      log(`✓ GCSアップロード成功: gs://${GCS_BUCKET}/${filename}`);
      log(`  サイズ: ${uploadData.size} bytes`);

      // ── Step 2: Show the captured image ───────────────
      showUploadedImage(capturedDataUrl);

      // ── Step 3: Vision API ─────────────────────────────
      setFooter('Vision API 解析中...');
      log('🔍 Vision API で人物検出中...');

      const visionRes = await fetch(
        `https://vision.googleapis.com/v1/images:annotate?key=${API_KEY}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            requests: [{
              image: { content: base64Data },
              features: [
                { type: 'OBJECT_LOCALIZATION', maxResults: 20 },
                { type: 'LABEL_DETECTION',     maxResults: 10 }
              ]
            }]
          })
        }
      );

      if (!visionRes.ok) {
        const err = await visionRes.text();
        throw new Error(`Vision API failed (${visionRes.status}): ${err}`);
      }

      const visionData = await visionRes.json();
      processVisionResult(visionData, canvas.width, canvas.height);

      document.getElementById('res-dot').className = 'status-dot success';
      setFooter('解析完了');

    } catch (e) {
      log('✗ エラー: ' + e.message);
      console.error(e);
      setFooter('エラー発生');
      document.getElementById('res-dot').className = 'status-dot';
    } finally {
      setLoading(false);
      document.getElementById('btn-capture').disabled = false;
    }
  }, 'image/jpeg', 0.9);
}

// ── Show image in result panel ─────────────────────────────
function showUploadedImage(dataUrl) {
  const img = document.getElementById('uploaded-img');
  img.src = dataUrl;
  img.style.display = 'block';
  document.getElementById('img-placeholder').style.display = 'none';
  document.getElementById('person-badge').style.display   = 'none';
}

// ── Process Vision API response ────────────────────────────
function processVisionResult(data, imgW, imgH) {
  if (!data.responses || !data.responses[0]) {
    log('✗ Vision API レスポンスが空です');
    return;
  }

  const response = data.responses[0];

  // Labels
  if (response.labelAnnotations) {
    const labels = response.labelAnnotations
      .map(l => `${l.description}(${(l.score * 100).toFixed(0)}%)`)
      .join(', ');
    log(`🏷 ラベル: ${labels}`);
  }

  // Objects
  const objects      = response.localizedObjectAnnotations || [];
  const persons      = objects.filter(o => o.name.toLowerCase() === 'person');
  const otherObjects = objects.filter(o => o.name.toLowerCase() !== 'person');

  log(`📦 検出オブジェクト数: ${objects.length} (人物: ${persons.length})`);

  if (otherObjects.length > 0) {
    log(`   その他: ${otherObjects.map(o => o.name).join(', ')}`);
  }

  // Draw bounding boxes
  drawBoundingBoxes(persons, otherObjects, imgW, imgH);

  // Person count badge
  const badge = document.getElementById('person-badge');
  document.getElementById('person-count').textContent = persons.length;

  if (persons.length > 0) {
    badge.style.display = 'flex';
    log(`✓ ${persons.length}人の人物を検出しました`);
    persons.forEach((p, i) => {
      log(`  人物${i + 1}: 信頼度 ${(p.score * 100).toFixed(1)}%`);
    });
  } else {
    badge.style.display = 'none';
    log('ℹ 人物は検出されませんでした');
  }
}

// ── Draw bounding boxes ────────────────────────────────────
function drawBoundingBoxes(persons, others, imgW, imgH) {
  const img           = document.getElementById('uploaded-img');
  const overlayCanvas = document.getElementById('overlay-canvas');
  const wrap          = img.parentElement;

  const draw = () => {
    const rect     = img.getBoundingClientRect();
    const wrapRect = wrap.getBoundingClientRect();

    const displayW = rect.width;
    const displayH = rect.height;
    const offsetX  = rect.left - wrapRect.left;
    const offsetY  = rect.top  - wrapRect.top;

    overlayCanvas.width        = wrapRect.width;
    overlayCanvas.height       = wrapRect.height;
    overlayCanvas.style.width  = wrapRect.width  + 'px';
    overlayCanvas.style.height = wrapRect.height + 'px';

    const ctx = overlayCanvas.getContext('2d');
    ctx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);

    // Persons — solid red boxes
    persons.forEach((p, i) => {
      const verts = p.boundingPoly.normalizedVertices;
      if (!verts || verts.length < 2) return;

      const xMin = Math.min(...verts.map(v => v.x || 0));
      const xMax = Math.max(...verts.map(v => v.x || 0));
      const yMin = Math.min(...verts.map(v => v.y || 0));
      const yMax = Math.max(...verts.map(v => v.y || 0));

      const x = offsetX + xMin * displayW;
      const y = offsetY + yMin * displayH;
      const w = (xMax - xMin) * displayW;
      const h = (yMax - yMin) * displayH;

      // Glow box
      ctx.strokeStyle = '#ff3c3c';
      ctx.lineWidth   = 2.5;
      ctx.shadowColor = '#ff3c3c';
      ctx.shadowBlur  = 8;
      ctx.strokeRect(x, y, w, h);

      // Corner accents
      ctx.shadowBlur = 0;
      const cs = 12;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x, y + cs);         ctx.lineTo(x, y);         ctx.lineTo(x + cs, y);         ctx.stroke(); // TL
      ctx.beginPath(); ctx.moveTo(x + w - cs, y);     ctx.lineTo(x + w, y);     ctx.lineTo(x + w, y + cs);     ctx.stroke(); // TR
      ctx.beginPath(); ctx.moveTo(x, y + h - cs);     ctx.lineTo(x, y + h);     ctx.lineTo(x + cs, y + h);     ctx.stroke(); // BL
      ctx.beginPath(); ctx.moveTo(x + w - cs, y + h); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w, y + h - cs); ctx.stroke(); // BR

      // Label
      ctx.font      = '700 11px Space Mono, monospace';
      ctx.fillStyle = '#ff3c3c';
      ctx.shadowColor = '#000';
      ctx.shadowBlur  = 4;
      ctx.fillText(`PERSON ${i + 1}  ${(p.score * 100).toFixed(0)}%`, x + 4, y - 6);
      ctx.shadowBlur = 0;
    });

    // Other objects — dashed green boxes
    others.forEach(o => {
      const verts = o.boundingPoly?.normalizedVertices;
      if (!verts || verts.length < 2) return;

      const xMin = Math.min(...verts.map(v => v.x || 0));
      const xMax = Math.max(...verts.map(v => v.x || 0));
      const yMin = Math.min(...verts.map(v => v.y || 0));
      const yMax = Math.max(...verts.map(v => v.y || 0));

      const x = offsetX + xMin * displayW;
      const y = offsetY + yMin * displayH;
      const w = (xMax - xMin) * displayW;
      const h = (yMax - yMin) * displayH;

      ctx.strokeStyle = 'rgba(60,255,160,0.6)';
      ctx.lineWidth   = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(x, y, w, h);
      ctx.setLineDash([]);

      ctx.font      = '10px Space Mono, monospace';
      ctx.fillStyle = 'rgba(60,255,160,0.8)';
      ctx.fillText(`${o.name} ${(o.score * 100).toFixed(0)}%`, x + 4, y - 4);
    });
  };

  if (img.complete && img.naturalWidth) {
    draw();
  } else {
    img.onload = draw;
  }
}

// ── Init ───────────────────────────────────────────────────
log('CAM·DETECT システム起動');
log('カメラ起動ボタンを押してください');

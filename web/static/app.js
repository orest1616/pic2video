(() => {
  const dropzone = document.getElementById('dropzone');
  const chooseBtn = document.getElementById('chooseBtn');
  const fileInput = document.getElementById('fileInput');
  const thumbs = document.getElementById('thumbs');

  const morphForm = document.getElementById('morphForm');
  const methodSel = document.getElementById('method');
  const framesInput = document.getElementById('frames');
  const fpsInput = document.getElementById('fps');
  const generateBtn = document.getElementById('generateBtn');
  const clearBtn = document.getElementById('clearBtn');
  const demoBtn = document.getElementById('demoBtn');
  const statusEl = document.getElementById('status');

  const resultEl = document.getElementById('result');
  const videoEl = document.getElementById('video');
  const downloadEl = document.getElementById('download');

  const MAX_FILES = 10; // синхронізовано з дефолтом на бекенді
  const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png']);

  let selectedFiles = []; // Array<File>
  let isProcessing = false;
  let blobUrl = null;

  const updateButtonState = () => {
    generateBtn.disabled = isProcessing || selectedFiles.length < 2;
  };

  const showStatus = (message, { type = 'info', withSpinner = false } = {}) => {
    const spinner = withSpinner ? '<span class="spinner" aria-hidden="true"></span>' : '';
    const cls = type === 'error' ? 'error' : type === 'success' ? 'success' : '';
    statusEl.innerHTML = `${spinner}<span class="msg ${cls}">${message}</span>`;
  };

  const clearStatus = () => { statusEl.innerHTML = ''; };

  const renderThumbs = () => {
    thumbs.innerHTML = '';
    selectedFiles.forEach((file, idx) => {
      const url = URL.createObjectURL(file);
      const wrap = document.createElement('div');
      wrap.className = 'thumb';
      wrap.innerHTML = `
        <img alt="image ${idx+1}" src="${url}" />
        <span class="thumb__label">${idx + 1}</span>
        <button class="thumb__remove" title="Видалити" aria-label="Видалити">×</button>
      `;
      wrap.querySelector('.thumb__remove').addEventListener('click', (e) => {
        e.preventDefault();
        selectedFiles.splice(idx, 1);
        renderThumbs();
        updateButtonState();
      });
      thumbs.appendChild(wrap);
    });
  };

  const addFiles = (fileList) => {
    const incoming = Array.from(fileList || []);
    let added = 0;
    for (const f of incoming) {
      if (!ALLOWED_TYPES.has(f.type)) {
        showStatus(`Непідтримуваний тип файлу: ${f.name}`, { type: 'error' });
        continue;
      }
      if (selectedFiles.length >= MAX_FILES) {
        showStatus(`Максимум ${MAX_FILES} зображень. Зайві не додані.`, { type: 'error' });
        break;
      }
      selectedFiles.push(f);
      added++;
    }
    if (added > 0) clearStatus();
    renderThumbs();
    updateButtonState();
  };

  const resetAll = () => {
    selectedFiles = [];
    renderThumbs();
    clearStatus();
    resultEl.hidden = true;
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    blobUrl = null;
    fileInput.value = '';
    updateButtonState();
  };

  // Drag & drop handlers
  const prevent = (e) => { e.preventDefault(); e.stopPropagation(); };
  ['dragenter', 'dragover'].forEach(evt => dropzone.addEventListener(evt, (e) => {
    prevent(e);
    dropzone.classList.add('dropzone--over');
  }));
  ;['dragleave', 'drop'].forEach(evt => dropzone.addEventListener(evt, (e) => {
    prevent(e);
    dropzone.classList.remove('dropzone--over');
  }));
  dropzone.addEventListener('drop', (e) => {
    const dt = e.dataTransfer;
    if (dt && dt.files) addFiles(dt.files);
  });

  // File choose button
  chooseBtn.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', (e) => addFiles(e.target.files));
  clearBtn.addEventListener('click', resetAll);

  // Submit handler
  morphForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (isProcessing) return;
    if (selectedFiles.length < 2) {
      showStatus('Додайте щонайменше 2 зображення.', { type: 'error' });
      return;
    }

    const frames = parseInt(framesInput.value || '30', 10);
    const fps = parseInt(fpsInput.value || '30', 10);
    let method = methodSel.value || 'classical';
    // Узгодження з бекендом: DiffMorpher → використати значення 'diffusion'
    if (method === 'diffmorpher') method = 'diffusion';

    const fd = new FormData();
    selectedFiles.forEach(f => fd.append('files', f));
    fd.append('frames_per_transition', String(frames));
    fd.append('fps', String(fps));
    fd.append('method', method);

    isProcessing = true;
    updateButtonState();
    showStatus('Генеруємо відео…', { withSpinner: true });
    resultEl.hidden = true;
    if (blobUrl) { URL.revokeObjectURL(blobUrl); blobUrl = null; }

    try {
      const res = await fetch('/api/v1/morph', { method: 'POST', body: fd });
      const ctype = res.headers.get('content-type') || '';
      if (!res.ok) {
        let detail = `HTTP ${res.status}`;
        try { const j = await res.json(); detail = j?.detail || JSON.stringify(j); } catch (_) { detail = await res.text() || detail; }
        throw new Error(detail);
      }

      if (ctype.startsWith('video/')) {
        const blob = await res.blob();
        blobUrl = URL.createObjectURL(blob);
        videoEl.src = blobUrl;
        downloadEl.href = blobUrl;
        showStatus('Готово!', { type: 'success' });
        resultEl.hidden = false;
        // Автовідтворення за бажанням:
        try { await videoEl.play(); } catch (_) { /* автоплей може бути заблокований */ }
      } else {
        // Можливо JSON / текст
        let msg = 'Отримано неочікувану відповідь.';
        try { const j = await res.json(); msg = j?.detail || JSON.stringify(j); } catch (_) { msg = await res.text() || msg; }
        throw new Error(msg);
      }
    } catch (err) {
      console.error(err);
      const msg = (err && err.message) ? err.message : 'Сталася помилка під час генерації відео.';
      // Дружнє повідомлення для непідтримуваних методів
      const friendly = /not implemented|NotImplemented|501|не підтрим|unsupported/i.test(msg)
        ? 'Обраний метод поки що не підтримується на сервері.'
        : msg;
      showStatus(friendly, { type: 'error' });
    } finally {
      isProcessing = false;
      updateButtonState();
    }
  });

  // Генерація демо-зображень (без мережі), викликається по кліку
  const createSampleImage = (title, opts = {}) => {
    const width = opts.width || 800;
    const height = opts.height || 600;
    const bg1 = opts.bg1 || '#4f46e5';
    const bg2 = opts.bg2 || '#22c55e';
    const emoji = opts.emoji || '🌄';
    const fg = opts.fg || '#ffffff';
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, bg1); grad.addColorStop(1, bg2);
    ctx.fillStyle = grad; ctx.fillRect(0, 0, width, height);
    // Decor: circles
    ctx.globalAlpha = 0.15; ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 6; i++) {
      const r = 40 + Math.random() * 120;
      const x = Math.random() * width;
      const y = Math.random() * height;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Emoji
    ctx.font = `${Math.floor(height * 0.25)}px sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(emoji, width / 2, height / 2 - height * 0.1);
    // Title
    ctx.fillStyle = fg;
    ctx.font = `bold ${Math.floor(height * 0.08)}px system-ui, sans-serif`;
    ctx.fillText(title, width / 2, height / 2 + height * 0.15);
    return new Promise((resolve) => {
      canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.9);
    });
  };

  demoBtn.addEventListener('click', async () => {
    try {
      if (selectedFiles.length >= MAX_FILES) {
        showStatus(`Максимум ${MAX_FILES} зображень. Демо не додано.`, { type: 'error' });
        return;
      }
      const remaining = Math.min(2, MAX_FILES - selectedFiles.length);
      const palette = [
        ['#0ea5e9', '#8b5cf6', '🖼️', 'Sample A'],
        ['#ef4444', '#22c55e', '🌇', 'Sample B'],
      ];
      const blobs = [];
      for (let i = 0; i < remaining; i++) {
        const [bg1, bg2, emoji, title] = palette[i % palette.length];
        // eslint-disable-next-line no-await-in-loop
        const b = await createSampleImage(title, { bg1, bg2, emoji });
        blobs.push(b);
      }
      blobs.forEach((b, i) => selectedFiles.push(new File([b], `sample_${Date.now()}_${i + 1}.jpg`, { type: 'image/jpeg' })));
      renderThumbs();
      updateButtonState();
      showStatus(`Додано ${blobs.length} демо-зобр.`);
    } catch (err) {
      console.error(err);
      showStatus('Не вдалося створити демо‑зображення.', { type: 'error' });
    }
  });

  // Ініціалізація
  updateButtonState();
})();

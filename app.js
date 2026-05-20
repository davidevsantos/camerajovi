/* ============================================================
   CameraJovi - App de Câmera
   ============================================================ */

(function () {
  'use strict';

  // === Estado da Aplicação ===
  const state = {
    stream: null,
    facingMode: 'user', // 'user' = frontal, 'environment' = traseira
    currentZoom: 1,
    currentMode: 'noite',
    flashMode: 'off', // 'off', 'on', 'auto'
    hdrEnabled: false,
    timerMode: 0, // 0, 3, 10
    isRecording: false,
    recordingStartTime: null,
    recordingInterval: null,
    mediaRecorder: null,
    recordedChunks: [],
    photos: [], // Array de objetos de mídia
    gridEnabled: false,
    soundEnabled: true,
    resolution: 'fhd',
    zoomTrack: null,
    zoomCapabilities: null,
    galleryHistory: [], // Histórico de navegação interno da galeria
    activePhotoId: null, // ID da foto ativa em detalhes
    currentCity: 'Rio De Janeiro', // Cidade para geolocalização simples
  };

  // === Referências DOM ===
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  const els = {
    preview: $('#camera-preview'),
    canvas: $('#photo-canvas'),
    flashOverlay: $('#flash-overlay'),
    focusIndicator: $('#focus-indicator'),
    recordingIndicator: $('#recording-indicator'),
    recTimer: $('#rec-timer'),
    timerCountdown: $('#timer-countdown'),
    countdownNumber: $('#countdown-number'),
    gridOverlay: $('#grid-overlay'),
    toast: $('#toast'),

    // Botões superiores
    btnFlash: $('#btn-flash'),
    btnHdr: $('#btn-hdr'),
    btnTimer: $('#btn-timer'),
    btnSettings: $('#btn-settings'),

    // Zoom
    zoomBtns: $$('.zoom-btn'),

    // Modos
    modeBtns: $$('.mode-btn'),

    // Botões inferiores
    btnGallery: $('#btn-gallery'),
    btnCapture: $('#btn-capture'),
    btnSwitchCamera: $('#btn-switch-camera'),
    galleryThumb: $('#gallery-thumb'),

    // Galeria (Tema Claro Novo)
    galleryModal: $('#gallery-modal'),
    tabTopPhotos: $('#tab-top-photos'),
    tabTopAlbums: $('#tab-top-albums'),
    tabFootPhotos: $('#tab-foot-photos'),
    tabFootAlbums: $('#tab-foot-albums'),
    galleryViewPhotos: $('#gallery-view-photos'),
    galleryViewAlbums: $('#gallery-view-albums'),
    galleryViewIaFilters: $('#gallery-view-ia-filters'),
    galleryViewDynamicIa: $('#gallery-view-dynamic-ia'),
    gridPhotosToday: $('#grid-photos-today'),
    gridPhotosMonday: $('#grid-photos-monday'),
    gridPhotosDynamicIa: $('#grid-photos-dynamic-ia'),
    albumThumbCamera: $('#album-thumb-camera'),
    albumThumbVideos: $('#album-thumb-videos'),
    albumThumbFavorites: $('#album-thumb-favorites'),
    albumThumbCaptures: $('#album-thumb-captures'),
    toolAi: $('#tool-ai'),
    androidBtnBack: $('#android-btn-back'),
    galleryImageDetail: $('#gallery-image-detail'),
    detailImage: $('#detail-image'),
    btnCloseDetail: $('#btn-close-detail'),
    btnDownloadDetail: $('#btn-download-detail'),
    btnFavoriteDetail: $('#btn-favorite-detail'),
    galleryPhotosEmpty: $('#gallery-photos-empty'),
    galleryPhotosContainer: $('#gallery-photos-container'),
    dynamicIaEmpty: $('#dynamic-ia-empty'),
    btnDeleteDetail: $('#btn-delete-detail'),
    dynamicAiAlbumsContainer: $('#dynamic-ai-albums-container'),
    dynamicIaTitle: $('#dynamic-ia-title'),
    iaFiltersEmpty: $('#ia-filters-empty'),

    // Configurações
    settingsModal: $('#settings-modal'),
    btnCloseSettings: $('#btn-close-settings'),
    settingResolution: $('#setting-resolution'),
    settingGrid: $('#setting-grid'),
    settingSound: $('#setting-sound'),
  };

  // === Inicialização ===
  async function init() {
    loadPhotosFromStorage();
    setupEventListeners();
    updateLocation();
    await startCamera();
    updateGalleryThumb();
  }

  // === Câmera ===
  async function startCamera() {
    try {
      if (state.stream) {
        state.stream.getTracks().forEach((t) => t.stop());
      }

      const resolutions = {
        hd: { width: 1280, height: 720 },
        fhd: { width: 1920, height: 1080 },
        '4k': { width: 3840, height: 2160 },
      };

      const res = resolutions[state.resolution] || resolutions.fhd;

      const constraints = {
        video: {
          facingMode: state.facingMode,
          width: { ideal: res.width },
          height: { ideal: res.height },
        },
        audio: state.currentMode === 'video',
      };

      state.stream = await navigator.mediaDevices.getUserMedia(constraints);
      els.preview.srcObject = state.stream;

      // Atualizar classe de espelhamento
      if (state.facingMode === 'environment') {
        els.preview.classList.add('rear');
      } else {
        els.preview.classList.remove('rear');
      }

      // Checar capacidade de zoom
      const videoTrack = state.stream.getVideoTracks()[0];
      state.zoomTrack = videoTrack;
      const capabilities = videoTrack.getCapabilities?.();
      if (capabilities && capabilities.zoom) {
        state.zoomCapabilities = capabilities.zoom;
      } else {
        state.zoomCapabilities = null;
      }

      // Remover mensagem de permissão se existir
      const permMsg = els.preview.parentElement.querySelector('.permission-message');
      if (permMsg) permMsg.remove();

    } catch (err) {
      console.error('Erro ao acessar câmera:', err);
      showPermissionError();
    }
  }

  function showPermissionError() {
    const container = $('#viewfinder-container');
    const existing = container.querySelector('.permission-message');
    if (existing) return;

    const msg = document.createElement('div');
    msg.className = 'permission-message';
    msg.innerHTML = `
      <span class="material-icons-outlined">videocam_off</span>
      <p>Permita o acesso à câmera para usar o CameraJovi</p>
      <button onclick="location.reload()">Tentar Novamente</button>
    `;
    container.appendChild(msg);
  }

  // === Event Listeners ===
  function setupEventListeners() {
    // Flash
    els.btnFlash.addEventListener('click', toggleFlash);

    // HDR
    els.btnHdr.addEventListener('click', toggleHdr);

    // Timer
    els.btnTimer.addEventListener('click', toggleTimer);

    // Settings
    els.btnSettings.addEventListener('click', () => {
      els.settingsModal.classList.remove('hidden');
    });

    els.btnCloseSettings.addEventListener('click', () => {
      els.settingsModal.classList.add('hidden');
    });

    // Zoom
    els.zoomBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const zoom = parseFloat(btn.dataset.zoom);
        setZoom(zoom);
      });
    });

    // Modos
    els.modeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        setMode(btn.dataset.mode);
      });
    });

    // Captura
    els.btnCapture.addEventListener('click', handleCapture);

    // Trocar câmera
    els.btnSwitchCamera.addEventListener('click', switchCamera);

    // Galeria
    els.btnGallery.addEventListener('click', openGallery);
    els.androidBtnBack.addEventListener('click', handleAndroidBack);

    // Cliques nas Abas
    els.tabTopPhotos.addEventListener('click', () => switchGalleryTab('photos'));
    els.tabTopAlbums.addEventListener('click', () => switchGalleryTab('albums'));
    els.tabFootPhotos.addEventListener('click', () => switchGalleryTab('photos'));
    els.tabFootAlbums.addEventListener('click', () => switchGalleryTab('albums'));

    // Navegação interna
    els.toolAi.addEventListener('click', () => navigateToGalleryView('ia-filters'));

    // Fechar visualização em tela cheia da galeria
    els.btnCloseDetail.addEventListener('click', closeDetailView);
    els.btnDownloadDetail.addEventListener('click', downloadCurrentDetailPhoto);
    els.btnFavoriteDetail.addEventListener('click', toggleFavoriteActivePhoto);
    els.btnDeleteDetail.addEventListener('click', deleteActivePhoto);

    // Toque para foco
    els.preview.addEventListener('click', handleTapToFocus);

    // Configurações
    els.settingResolution.addEventListener('change', (e) => {
      state.resolution = e.target.value;
      startCamera();
      showToast('Resolução alterada');
    });

    els.settingGrid.addEventListener('change', (e) => {
      state.gridEnabled = e.target.checked;
      els.gridOverlay.classList.toggle('hidden', !state.gridEnabled);
    });

    els.settingSound.addEventListener('change', (e) => {
      state.soundEnabled = e.target.checked;
    });

    // Gestos de pinça para zoom (pinch-to-zoom)
    setupPinchZoom();
  }

  // === Flash ===
  function toggleFlash() {
    const modes = ['off', 'on', 'auto'];
    const currentIndex = modes.indexOf(state.flashMode);
    state.flashMode = modes[(currentIndex + 1) % modes.length];

    let svgContent = '';
    if (state.flashMode === 'off') {
      svgContent = `<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
        <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" />
        <line x1="3" y1="21" x2="21" y2="3" />
      </svg>`;
      els.btnFlash.classList.remove('active');
    } else if (state.flashMode === 'on') {
      svgContent = `<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="#ffd214" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
        <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" fill="#ffd214" />
      </svg>`;
      els.btnFlash.classList.add('active');
    } else { // auto
      svgContent = `<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="#ffd214" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
        <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" />
        <text x="16" y="21" font-family="sans-serif" font-size="9" font-weight="bold" fill="#ffd214" stroke="none">A</text>
      </svg>`;
      els.btnFlash.classList.add('active');
    }

    els.btnFlash.innerHTML = svgContent;
    showToast(`Flash: ${state.flashMode === 'off' ? 'Desligado' : state.flashMode === 'on' ? 'Ligado' : 'Automático'}`);
  }

  // === HDR ===
  function toggleHdr() {
    state.hdrEnabled = !state.hdrEnabled;
    els.btnHdr.classList.toggle('active', state.hdrEnabled);
    showToast(`HDR: ${state.hdrEnabled ? 'Ativado' : 'Desativado'}`);
  }

  // === Timer ===
  function toggleTimer() {
    const timers = [0, 3, 10];
    const currentIndex = timers.indexOf(state.timerMode);
    state.timerMode = timers[(currentIndex + 1) % timers.length];

    let svgContent = '';
    if (state.timerMode === 0) {
      svgContent = `<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="12" r="9" />
        <line x1="3" y1="21" x2="21" y2="3" />
      </svg>`;
      els.btnTimer.classList.remove('active');
    } else if (state.timerMode === 3) {
      svgContent = `<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="#ffd214" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="12" r="9" />
        <text x="12" y="15.5" font-family="sans-serif" font-size="10" font-weight="bold" fill="#ffd214" text-anchor="middle" stroke="none">3</text>
      </svg>`;
      els.btnTimer.classList.add('active');
    } else { // 10
      svgContent = `<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="#ffd214" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="12" r="9" />
        <text x="12" y="15" font-family="sans-serif" font-size="9" font-weight="bold" fill="#ffd214" text-anchor="middle" stroke="none">10</text>
      </svg>`;
      els.btnTimer.classList.add('active');
    }

    els.btnTimer.innerHTML = svgContent;
    showToast(`Timer: ${state.timerMode === 0 ? 'Desligado' : state.timerMode + 's'}`);
  }

  // === Zoom ===
  function setZoom(level) {
    state.currentZoom = level;

    // Atualizar UI
    els.zoomBtns.forEach((btn) => {
      btn.classList.toggle('active', parseFloat(btn.dataset.zoom) === level);
    });

    // Aplicar zoom real se suportado
    if (state.zoomTrack && state.zoomCapabilities) {
      const minZoom = state.zoomCapabilities.min;
      const maxZoom = state.zoomCapabilities.max;
      const clampedZoom = Math.min(Math.max(level, minZoom), maxZoom);
      try {
        state.zoomTrack.applyConstraints({ advanced: [{ zoom: clampedZoom }] });
      } catch (e) {
        console.warn('Zoom não suportado:', e);
      }
    }

    // Fallback: zoom visual via CSS transform
    if (!state.zoomCapabilities) {
      els.preview.style.transform = `scale(${level})${state.facingMode === 'user' ? ' scaleX(-1)' : ''}`;
    }
  }

  // === Modos ===
  function setMode(mode) {
    state.currentMode = mode;

    els.modeBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mode === mode);
    });

    // Atualizar visual do botão de captura
    if (mode === 'video') {
      els.btnCapture.classList.add('video-mode');
    } else {
      els.btnCapture.classList.remove('video-mode');
      els.btnCapture.classList.remove('recording');
    }

    // Se estava gravando e mudou de modo, parar
    if (state.isRecording && mode !== 'video') {
      stopRecording();
    }

    // Reiniciar câmera se mudou para/do modo vídeo (para incluir áudio)
    if (mode === 'video' || state.stream?.getAudioTracks().length === 0 && mode !== 'video') {
      startCamera();
    }
  }

  // === Captura ===
  function handleCapture() {
    if (state.currentMode === 'video') {
      handleVideoCapture();
    } else {
      handlePhotoCapture();
    }
  }

  function handlePhotoCapture() {
    if (state.timerMode > 0) {
      startCountdown(state.timerMode, () => takePhoto());
    } else {
      takePhoto();
    }
  }

  function startCountdown(seconds, callback) {
    els.timerCountdown.classList.remove('hidden');
    let remaining = seconds;

    function tick() {
      if (remaining <= 0) {
        els.timerCountdown.classList.add('hidden');
        callback();
        return;
      }

      els.countdownNumber.textContent = remaining;
      remaining--;
      setTimeout(tick, 1000);
    }

    tick();
  }

  function takePhoto() {
    const video = els.preview;
    const canvas = els.canvas;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const ctx = canvas.getContext('2d');

    // Espelhar se câmera frontal
    if (state.facingMode === 'user') {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }

    // Aplicar zoom digital no Canvas caso a câmera não use zoom por hardware
    const zoom = state.currentZoom || 1;
    if (!state.zoomCapabilities && zoom > 1) {
      const sWidth = video.videoWidth / zoom;
      const sHeight = video.videoHeight / zoom;
      const sx = (video.videoWidth - sWidth) / 2;
      const sy = (video.videoHeight - sHeight) / 2;

      ctx.drawImage(
        video,
        sx, sy, sWidth, sHeight,
        0, 0, canvas.width, canvas.height
      );
    } else {
      ctx.drawImage(video, 0, 0);
    }

    // Reset transform
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // Aplicar filtros simulados por modo
    if (state.currentMode === 'noite') {
      applyNightFilter(ctx, canvas.width, canvas.height);
    }

    // Flash visual
    triggerFlashAnimation();

    // Som do obturador
    if (state.soundEnabled) {
      playShutterSound();
    }

    // Capturar imagem do canvas
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);

    // Criar objeto de foto instantaneamente sem classificar ainda
    const photoObj = {
      id: Date.now(),
      src: dataUrl,
      timestamp: Date.now(),
      type: 'photo',
      favorite: false,
      category: 'normal',
      label: 'Geral',
      scanned: false,
      boundingBoxes: []
    };

    state.photos.unshift(photoObj);
    savePhotosToStorage();

    // Atualizar thumbnail da galeria imediatamente
    updateGalleryThumb();

    showToast('📸 Foto capturada!');

    // Disparar análise de IA silenciosa em background de imediato
    processSinglePhotoIA(photoObj);
  }

  // === Análise de Imagem por IA (Análise Heurística de Pixels) ===
  function analyzeImageWithIA(canvas) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;

    // Amostragem de pixels rápida
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    let skinPixels = 0;
    let greenPixels = 0;
    let whitePixels = 0;
    let darkPixels = 0;
    let totalPixels = 0;

    // Varrer a cada 40 pixels (rápido e leve)
    for (let i = 0; i < data.length; i += 160) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      totalPixels++;

      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      // Detecção heurística de pele humana (tons bege/rosa/marrom)
      if (r > 95 && g > 40 && b > 20 && r > g && r > b && (r - g) > 15 && Math.abs(r - b) > 15) {
        skinPixels++;
      }

      // Detecção heurística de verde (plantas/natureza)
      if (g > 65 && g > r * 1.1 && g > b * 1.1) {
        greenPixels++;
      }

      // Detecção de brancos com alta luminosidade (documentos/papel)
      if (r > 200 && g > 200 && b > 200) {
        whitePixels++;
      }

      // Detecção de penumbra/noturno
      if (lum < 55) {
        darkPixels++;
      }
    }

    const skinRatio = skinPixels / totalPixels;
    const greenRatio = greenPixels / totalPixels;
    const whiteRatio = whitePixels / totalPixels;
    const darkRatio = darkPixels / totalPixels;

    let category = 'Geral';
    let label = 'Geral';
    let boundingBoxes = [];

    // Priorizar modo de captura ou aplicar detecção baseada nos ratios de cores
    if (state.currentMode === 'retrato' || skinRatio > 0.05) {
      category = 'Pessoas';
      label = 'Pessoas';
      boundingBoxes.push({
        label: 'Pessoa (94%)',
        x: 35, y: 22, w: 30, h: 42
      });
    } else if (state.currentMode === 'pdf' || (whiteRatio > 0.22 && state.currentMode !== 'noite')) {
      category = 'Documentos';
      label = 'Documentos';
      boundingBoxes.push({
        label: 'Documento / Texto (96%)',
        x: 15, y: 12, w: 70, h: 76
      });
    } else if (greenRatio > 0.12) {
      category = 'Paisagens';
      label = 'Paisagens e Natureza';
    } else if (state.currentMode === 'noite' || darkRatio > 0.55) {
      category = 'Noturno';
      label = 'Cena Noturna';
    } else if (whiteRatio > 0.10 && darkRatio > 0.20) {
      category = 'Sala de Aula';
      label = 'Sala de Aula / Lousa';
      boundingBoxes.push({
        label: 'Quadro Escolar (89%)',
        x: 18, y: 20, w: 64, h: 44
      });
    }

    return { category, label, boundingBoxes };
  }

  // Processar uma única foto em background de forma silenciosa
  function processSinglePhotoIA(photo) {
    const tempImg = new Image();
    tempImg.src = photo.src;
    tempImg.onload = () => {
      const tempCanvas = document.createElement('canvas');
      tempCanvas.width = tempImg.width || 400;
      tempCanvas.height = tempImg.height || 400;
      const tempCtx = tempCanvas.getContext('2d');
      tempCtx.drawImage(tempImg, 0, 0);

      const analysis = analyzeImageWithIA(tempCanvas);
      photo.category = analysis.category;
      photo.label = analysis.label;
      photo.boundingBoxes = analysis.boundingBoxes;
      photo.scanned = true;

      savePhotosToStorage();
    };
  }

  function applyNightFilter(ctx, w, h) {
    const imageData = ctx.getImageData(0, 0, w, h);
    const data = imageData.data;
    for (let i = 0; i < data.length; i += 4) {
      // Aumentar brilho e reduzir ruído simulado
      data[i] = Math.min(255, data[i] * 1.3);     // R
      data[i + 1] = Math.min(255, data[i + 1] * 1.2); // G
      data[i + 2] = Math.min(255, data[i + 2] * 1.1); // B
    }
    ctx.putImageData(imageData, 0, 0);
  }

  function triggerFlashAnimation() {
    els.flashOverlay.classList.add('flash');
    setTimeout(() => {
      els.flashOverlay.classList.remove('flash');
    }, 300);
  }

  function playShutterSound() {
    // Criar som de obturador via Web Audio API
    try {
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const oscillator = audioCtx.createOscillator();
      const gainNode = audioCtx.createGain();

      oscillator.connect(gainNode);
      gainNode.connect(audioCtx.destination);

      oscillator.type = 'square';
      oscillator.frequency.setValueAtTime(1200, audioCtx.currentTime);
      oscillator.frequency.exponentialRampToValueAtTime(400, audioCtx.currentTime + 0.08);

      gainNode.gain.setValueAtTime(0.15, audioCtx.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.08);

      oscillator.start(audioCtx.currentTime);
      oscillator.stop(audioCtx.currentTime + 0.08);
    } catch (e) {
      // Audio não disponível, ignorar
    }
  }

  // === Vídeo ===
  function handleVideoCapture() {
    if (state.isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  }

  function startRecording() {
    if (!state.stream) return;

    try {
      const options = { mimeType: 'video/webm;codecs=vp9' };
      if (!MediaRecorder.isTypeSupported(options.mimeType)) {
        options.mimeType = 'video/webm';
      }

      state.mediaRecorder = new MediaRecorder(state.stream, options);
      state.recordedChunks = [];

      state.mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          state.recordedChunks.push(e.data);
        }
      };

      state.mediaRecorder.onstop = () => {
        const blob = new Blob(state.recordedChunks, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        
        const videoObj = {
          id: Date.now(),
          src: url,
          timestamp: Date.now(),
          type: 'video',
          favorite: false,
          category: 'normal'
        };

        state.photos.unshift(videoObj);
        savePhotosToStorage();
        updateGalleryThumb();
        showToast('🎬 Vídeo salvo!');
      };

      state.mediaRecorder.start(100);
      state.isRecording = true;
      state.recordingStartTime = Date.now();

      // UI
      els.btnCapture.classList.add('recording');
      els.recordingIndicator.classList.remove('hidden');

      // Atualizar timer de gravação
      state.recordingInterval = setInterval(updateRecordingTimer, 1000);
      updateRecordingTimer();

    } catch (e) {
      console.error('Erro ao iniciar gravação:', e);
      showToast('Erro ao gravar vídeo');
    }
  }

  function stopRecording() {
    if (state.mediaRecorder && state.isRecording) {
      state.mediaRecorder.stop();
      state.isRecording = false;
      clearInterval(state.recordingInterval);

      // UI
      els.btnCapture.classList.remove('recording');
      els.recordingIndicator.classList.add('hidden');
    }
  }

  function updateRecordingTimer() {
    if (!state.recordingStartTime) return;
    const elapsed = Math.floor((Date.now() - state.recordingStartTime) / 1000);
    const mins = String(Math.floor(elapsed / 60)).padStart(2, '0');
    const secs = String(elapsed % 60).padStart(2, '0');
    els.recTimer.textContent = `${mins}:${secs}`;
  }

  // === Trocar câmera ===
  async function switchCamera() {
    // Animação de rotação
    els.btnSwitchCamera.querySelector('.material-icons-outlined').style.transition = 'transform 0.4s ease';
    els.btnSwitchCamera.querySelector('.material-icons-outlined').style.transform = 'rotate(180deg)';

    setTimeout(() => {
      els.btnSwitchCamera.querySelector('.material-icons-outlined').style.transform = 'rotate(0deg)';
    }, 400);

    state.facingMode = state.facingMode === 'user' ? 'environment' : 'user';
    await startCamera();
    showToast(state.facingMode === 'user' ? 'Câmera frontal' : 'Câmera traseira');
  }

  // === Foco ===
  function handleTapToFocus(e) {
    const rect = els.preview.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    els.focusIndicator.style.left = x + 'px';
    els.focusIndicator.style.top = y + 'px';
    els.focusIndicator.classList.remove('hidden');

    // Remover indicador após animação
    setTimeout(() => {
      els.focusIndicator.classList.add('hidden');
    }, 1200);
  }

  // === Pinch to Zoom ===
  function setupPinchZoom() {
    let initialDistance = 0;
    let initialZoom = 1;

    els.preview.addEventListener('touchstart', (e) => {
      if (e.touches.length === 2) {
        initialDistance = getDistance(e.touches[0], e.touches[1]);
        initialZoom = state.currentZoom;
      }
    }, { passive: true });

    els.preview.addEventListener('touchmove', (e) => {
      if (e.touches.length === 2) {
        const currentDistance = getDistance(e.touches[0], e.touches[1]);
        const scale = currentDistance / initialDistance;
        let newZoom = Math.round(initialZoom * scale);
        newZoom = Math.max(1, Math.min(10, newZoom));
        if (newZoom !== state.currentZoom) {
          setZoom(newZoom);
        }
      }
    }, { passive: true });
  }

  function getDistance(touch1, touch2) {
    const dx = touch1.clientX - touch2.clientX;
    const dy = touch1.clientY - touch2.clientY;
    return Math.sqrt(dx * dx + dy * dy);
  }

  // === LocalStorage e Persistência ===
  function loadPhotosFromStorage() {
    try {
      const saved = localStorage.getItem('camera_jovi_photos');
      state.photos = saved ? JSON.parse(saved) : [];
    } catch (e) {
      console.warn('Erro ao ler do localStorage:', e);
      state.photos = [];
    }
  }

  function savePhotosToStorage() {
    try {
      localStorage.setItem('camera_jovi_photos', JSON.stringify(state.photos));
    } catch (e) {
      console.warn('Erro ao salvar no localStorage (cota excedida?):', e);
      // Se estourar o limite de 5MB, mantém apenas os 8 itens mais recentes para evitar travamentos
      if (state.photos.length > 8) {
        state.photos = state.photos.slice(0, 8);
        try {
          localStorage.setItem('camera_jovi_photos', JSON.stringify(state.photos));
        } catch (err) {
          console.error('Falha ao limpar e salvar no localStorage:', err);
        }
      }
    }
  }

  // === Geolocalização Simples ===
  function updateLocation() {
    state.currentCity = 'Rio De Janeiro'; // Fallback
    try {
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(async (pos) => {
          try {
            const lat = pos.coords.latitude;
            const lon = pos.coords.longitude;
            const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}`);
            const data = await res.json();
            state.currentCity = data.address.city || data.address.town || data.address.village || 'Rio De Janeiro';
          } catch (e) {
            // Ignora e usa padrão
          }
        });
      }
    } catch (e) {
      // Ignora
    }
  }

  // === Galeria ===
  function openGallery() {
    els.galleryModal.classList.remove('hidden');
    switchGalleryTab('photos');
  }

  function closeGallery() {
    els.galleryModal.classList.add('hidden');
    closeDetailView();
  }

  // Alterna entre abas principais
  function switchGalleryTab(tabName) {
    state.galleryHistory = [tabName]; // Limpar histórico e iniciar com a aba raiz
    
    // Atualizar UI dos botões ativos
    const isPhotos = tabName === 'photos';
    
    els.tabTopPhotos.classList.toggle('active', isPhotos);
    els.tabTopAlbums.classList.toggle('active', !isPhotos);
    els.tabFootPhotos.classList.toggle('active', isPhotos);
    els.tabFootAlbums.classList.toggle('active', !isPhotos);
    
    // Mostrar a view correspondente
    els.galleryViewPhotos.classList.toggle('hidden', !isPhotos);
    els.galleryViewAlbums.classList.toggle('hidden', isPhotos);
    
    // Ocultar subtelas adicionais
    els.galleryViewIaFilters.classList.add('hidden');
    els.galleryViewDynamicIa.classList.add('hidden');

    if (isPhotos) {
      renderPhotosGrid();
    } else {
      renderAlbumsGrid();
    }
  }

  // Navegar para uma subtela específica
  function navigateToGalleryView(viewName) {
    state.galleryHistory.push(viewName);
    
    // Ocultar todas as views principais e subtelas
    els.galleryViewPhotos.classList.add('hidden');
    els.galleryViewAlbums.classList.add('hidden');
    els.galleryViewIaFilters.classList.add('hidden');
    els.galleryViewDynamicIa.classList.add('hidden');
    
    // Mostrar a view requisitada
    if (viewName === 'ia-filters') {
      els.galleryViewIaFilters.classList.remove('hidden');
      renderIaFiltersGrid();
    }
  }

  // Navegar para uma pasta dinâmica da IA
  function navigateToDynamicIaView(category) {
    state.galleryHistory.push({ type: 'dynamic-ia', category: category });

    els.galleryViewPhotos.classList.add('hidden');
    els.galleryViewAlbums.classList.add('hidden');
    els.galleryViewIaFilters.classList.add('hidden');
    els.galleryViewDynamicIa.classList.remove('hidden');

    renderDynamicIaGrid(category);
  }

  // Manipular botão voltar do Android na Galeria
  function handleAndroidBack() {
    if (els.galleryModal.classList.contains('hidden')) {
      return;
    }

    // Se estiver visualizando foto em detalhes
    if (!els.galleryImageDetail.classList.contains('hidden')) {
      closeDetailView();
      return;
    }

    // Se houver histórico
    if (state.galleryHistory.length > 1) {
      state.galleryHistory.pop(); // Remove tela atual
      const prevView = state.galleryHistory[state.galleryHistory.length - 1];
      
      els.galleryViewPhotos.classList.add('hidden');
      els.galleryViewAlbums.classList.add('hidden');
      els.galleryViewIaFilters.classList.add('hidden');
      els.galleryViewDynamicIa.classList.add('hidden');
      
      if (typeof prevView === 'string') {
        if (prevView === 'photos') {
          els.tabTopPhotos.classList.add('active');
          els.tabTopAlbums.classList.remove('active');
          els.tabFootPhotos.classList.add('active');
          els.tabFootAlbums.classList.remove('active');
          els.galleryViewPhotos.classList.remove('hidden');
        } else if (prevView === 'albums') {
          els.tabTopPhotos.classList.remove('active');
          els.tabTopAlbums.classList.add('active');
          els.tabFootPhotos.classList.remove('active');
          els.tabFootAlbums.classList.add('active');
          els.galleryViewAlbums.classList.remove('hidden');
        } else if (prevView === 'ia-filters') {
          els.galleryViewIaFilters.classList.remove('hidden');
          renderIaFiltersGrid();
        }
      } else if (prevView && prevView.type === 'dynamic-ia') {
        els.galleryViewDynamicIa.classList.remove('hidden');
        renderDynamicIaGrid(prevView.category);
      }
    } else {
      closeGallery();
    }
  }

  // Formata o timestamp de maneira amigável
  function getDayLabel(timestamp) {
    const photoDate = new Date(timestamp);
    const today = new Date();
    
    const d1 = new Date(photoDate.getFullYear(), photoDate.getMonth(), photoDate.getDate());
    const d2 = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    
    const diffTime = d2.getTime() - d1.getTime();
    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
    
    if (diffDays === 0) return 'Hoje';
    if (diffDays === 1) return 'Ontem';
    
    const daysOfWeek = ['Domingo', 'Segunda-Feira', 'Terça-Feira', 'Quarta-Feira', 'Quinta-Feira', 'Sexta-Feira', 'Sábado'];
    if (diffDays < 7) return daysOfWeek[photoDate.getDay()];
    
    return photoDate.toLocaleDateString('pt-BR');
  }

  // Renderizar o Grid de Fotos agrupados dinamicamente por data
  function renderPhotosGrid() {
    const container = els.galleryPhotosContainer;
    container.innerHTML = '';

    if (state.photos.length === 0) {
      els.galleryPhotosEmpty.classList.remove('hidden');
      return;
    }

    els.galleryPhotosEmpty.classList.add('hidden');

    // Agrupar mídias por dia
    const groups = {};
    state.photos.forEach((photo) => {
      const label = getDayLabel(photo.timestamp);
      if (!groups[label]) {
        groups[label] = [];
      }
      groups[label].push(photo);
    });

    // Criar seções para cada grupo de dia
    Object.keys(groups).forEach((label) => {
      const groupPhotos = groups[label];
      
      const section = document.createElement('div');
      section.className = 'gallery-section';
      
      const header = document.createElement('div');
      header.className = 'gallery-section-header';
      header.innerHTML = `<h3>${label}</h3><span>${state.currentCity || 'Rio De Janeiro'}</span>`;
      
      const grid = document.createElement('div');
      grid.className = 'gallery-photo-grid cols-4';
      
      groupPhotos.forEach((photo) => {
        const item = document.createElement('div');
        item.className = 'grid-item';
        if (photo.type === 'video') {
          item.classList.add('video-item');
        }
        
        const img = document.createElement('img');
        img.src = photo.src;
        img.alt = 'Mídia do usuário';
        img.loading = 'lazy';
        
        item.appendChild(img);

        if (photo.type === 'video') {
          const playOverlay = document.createElement('div');
          playOverlay.className = 'grid-video-overlay';
          playOverlay.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 3 20 12 6 21 6 3"></polygon></svg>`;
          item.appendChild(playOverlay);
        }

        item.addEventListener('click', () => openDetailView(photo.id));
        grid.appendChild(item);
      });

      section.appendChild(header);
      section.appendChild(grid);
      container.appendChild(section);
    });
  }

  // Renderizar a aba de Álbuns
  function renderAlbumsGrid() {
    // 1. Álbum Câmera (Todas as mídias)
    const cameraCount = state.photos.length;
    $('#album-card-camera .album-card-info span').textContent = cameraCount;
    
    const cameraThumb = els.albumThumbCamera;
    if (cameraCount > 0) {
      cameraThumb.innerHTML = `<img src="${state.photos[0].src}" alt="Capa Câmera">`;
    } else {
      cameraThumb.innerHTML = `<div class="album-thumb-placeholder"><span class="material-icons-outlined">photo_library</span></div>`;
    }
    
    $('#album-card-camera').onclick = () => {
      switchGalleryTab('photos');
    };

    // 2. Álbum Vídeos
    const videos = state.photos.filter(p => p.type === 'video');
    const videosCount = videos.length;
    $('#album-card-videos .album-card-info span').textContent = videosCount;
    
    const videosThumb = els.albumThumbVideos;
    if (videosCount > 0) {
      videosThumb.innerHTML = `<img src="${videos[0].src}" alt="Capa Vídeo"><div class="play-overlay"><svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 3 20 12 6 21 6 3"></polygon></svg></div>`;
    } else {
      videosThumb.innerHTML = `<div class="album-thumb-placeholder"><span class="material-icons-outlined">videocam</span></div>`;
    }

    $('#album-card-videos').onclick = () => {
      if (videosCount > 0) {
        openDetailView(videos[0].id);
      } else {
        showToast('Nenhum vídeo gravado ainda');
      }
    };

    // 3. Álbum Favoritos
    const favorites = state.photos.filter(p => p.favorite);
    const favoritesCount = favorites.length;
    $('#album-card-favorites .album-card-info span').textContent = favoritesCount;
    
    const favoritesThumb = els.albumThumbFavorites;
    if (favoritesCount > 0) {
      favoritesThumb.innerHTML = `<img src="${favorites[0].src}" alt="Capa Favoritos"><div class="heart-overlay"><svg width="18" height="18" viewBox="0 0 24 24" fill="%23ffd214"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"></path></svg></div>`;
    } else {
      favoritesThumb.innerHTML = `<div class="album-thumb-placeholder"><span class="material-icons-outlined">favorite_border</span></div>`;
    }

    $('#album-card-favorites').onclick = () => {
      if (favoritesCount > 0) {
        openDetailView(favorites[0].id);
      } else {
        showToast('Nenhuma foto favoritada ainda');
      }
    };

    // 4. Álbum Capturas (Categoria normal)
    const captures = state.photos.filter(p => p.category === 'normal' && p.type === 'photo');
    const capturesCount = captures.length;
    $('#album-card-captures .album-card-info span').textContent = capturesCount;
    
    const capturesThumb = els.albumThumbCaptures;
    if (capturesCount > 0) {
      capturesThumb.innerHTML = `<img src="${captures[0].src}" alt="Capa Capturas"><div class="watermark-badge">Marca d'água</div>`;
    } else {
      capturesThumb.innerHTML = `<div class="album-thumb-placeholder"><span class="material-icons-outlined">camera_alt</span></div>`;
    }

    $('#album-card-captures').onclick = () => {
      if (capturesCount > 0) {
        openDetailView(captures[0].id);
      } else {
        showToast('Nenhuma foto normal capturada');
      }
    };

    // Atualização de Ferramentas
    const approximateSize = (state.photos.length * 0.18).toFixed(1);
    $('.tool-list-item:nth-child(2) .tool-value').textContent = `${approximateSize} MB`;
  }

  // Renderizar subtela Filtros com IA de forma dinâmica (Processamento Silencioso em Background)
  function renderIaFiltersGrid() {
    const unscannedPhotos = state.photos.filter(p => p.scanned === false && p.type === 'photo');

    if (unscannedPhotos.length > 0) {
      let processedCount = 0;

      // Processar mídias imediatamente de forma silenciosa
      unscannedPhotos.forEach((photo) => {
        const tempImg = new Image();
        tempImg.src = photo.src;
        tempImg.onload = () => {
          const tempCanvas = document.createElement('canvas');
          tempCanvas.width = tempImg.width || 400;
          tempCanvas.height = tempImg.height || 400;
          const tempCtx = tempCanvas.getContext('2d');
          tempCtx.drawImage(tempImg, 0, 0);

          const analysis = analyzeImageWithIA(tempCanvas);
          photo.category = analysis.category;
          photo.label = analysis.label;
          photo.boundingBoxes = analysis.boundingBoxes;
          photo.scanned = true;

          processedCount++;

          if (processedCount === unscannedPhotos.length) {
            savePhotosToStorage();
            renderIaFiltersGridReal();
          }
        };
        tempImg.onerror = () => {
          photo.category = 'Geral';
          photo.label = 'Geral';
          photo.scanned = true;
          processedCount++;

          if (processedCount === unscannedPhotos.length) {
            savePhotosToStorage();
            renderIaFiltersGridReal();
          }
        };
      });
    } else {
      renderIaFiltersGridReal();
    }
  }

  // Renderizar de fato a grade após classificação
  function renderIaFiltersGridReal() {
    const container = els.dynamicAiAlbumsContainer;
    container.innerHTML = '';

    // Achar todas as categorias únicas de IA nas mídias (ignorar 'normal' e 'Geral')
    const aiCategories = [...new Set(
      state.photos
        .map(p => p.category)
        .filter(c => c && c !== 'normal' && c !== 'Geral')
    )];

    if (aiCategories.length === 0) {
      els.iaFiltersEmpty.classList.remove('hidden');
      return;
    }

    els.iaFiltersEmpty.classList.add('hidden');

    aiCategories.forEach((cat) => {
      const catPhotos = state.photos.filter(p => p.category === cat);
      const catLabel = catPhotos[0]?.label || cat;

      const card = document.createElement('div');
      card.className = 'album-card ai-card';
      
      // Criar miniatura
      const thumb = document.createElement('div');
      thumb.className = 'album-card-thumb';
      
      if (catPhotos.length > 0) {
        thumb.innerHTML = `<img src="${catPhotos[0].src}" alt="${catLabel}">`;
      } else {
        thumb.className = 'album-card-thumb ai-thumb-generic';
        thumb.innerHTML = `<span class="material-icons-outlined">folder</span>`;
      }

      const info = document.createElement('div');
      info.className = 'album-card-info';
      info.innerHTML = `
        <h4>${catLabel}</h4>
        <span>${catPhotos.length}</span>
      `;

      card.appendChild(thumb);
      card.appendChild(info);

      card.addEventListener('click', () => {
        navigateToDynamicIaView(cat);
      });

      container.appendChild(card);
    });
  }

  // Renderizar o grid da pasta dinâmica selecionada
  function renderDynamicIaGrid(category) {
    const grid = els.gridPhotosDynamicIa;
    grid.innerHTML = '';

    const catPhotos = state.photos.filter(p => p.category === category);
    const catLabel = catPhotos[0]?.label || category;

    // Atualizar título
    els.dynamicIaTitle.textContent = `Filtros com IA > ${catLabel}`;

    if (catPhotos.length === 0) {
      els.dynamicIaEmpty.classList.remove('hidden');
      return;
    }

    els.dynamicIaEmpty.classList.add('hidden');

    catPhotos.forEach((photo) => {
      const item = document.createElement('div');
      item.className = 'grid-item';

      const img = document.createElement('img');
      img.src = photo.src;
      img.alt = catLabel;
      img.loading = 'lazy';

      item.appendChild(img);
      item.addEventListener('click', () => openDetailView(photo.id));
      grid.appendChild(item);
    });
  }

  // Abrir foto em detalhes (sem marcações visuais de IA)
  function openDetailView(photoId) {
    const photo = state.photos.find(p => p.id === photoId);
    if (!photo) return;
    
    state.activePhotoId = photoId;
    els.detailImage.src = photo.src;
    
    els.btnFavoriteDetail.classList.toggle('favorited', !!photo.favorite);
    els.galleryImageDetail.classList.remove('hidden');
  }

  // Fechar foto em detalhes
  function closeDetailView() {
    els.galleryImageDetail.classList.add('hidden');
    
    // Atualizar telas de fundo
    const currentView = state.galleryHistory[state.galleryHistory.length - 1];
    if (currentView === 'photos') {
      renderPhotosGrid();
    } else if (currentView === 'albums') {
      renderAlbumsGrid();
    } else if (currentView === 'ia-filters') {
      renderIaFiltersGrid();
    } else if (currentView && currentView.type === 'dynamic-ia') {
      renderDynamicIaGrid(currentView.category);
    }
  }

  // Alterna o estado de favorito na foto aberta no detalhe
  function toggleFavoriteActivePhoto() {
    const photo = state.photos.find(p => p.id === state.activePhotoId);
    if (!photo) return;
    
    photo.favorite = !photo.favorite;
    savePhotosToStorage();
    
    els.btnFavoriteDetail.classList.toggle('favorited', photo.favorite);
    showToast(photo.favorite ? '❤️ Adicionado aos Favoritos' : '💔 Removido dos Favoritos');
  }

  // Download da foto da visualização de detalhes
  function downloadCurrentDetailPhoto() {
    const photo = state.photos.find(p => p.id === state.activePhotoId);
    if (!photo) return;
    
    const link = document.createElement('a');
    link.href = photo.src;
    link.download = `camerajovi_${photo.id}.jpg`;
    link.click();
    showToast('📥 Mídia salva com sucesso!');
  }

  // Excluir a foto aberta no detalhe
  function deleteActivePhoto() {
    const photo = state.photos.find(p => p.id === state.activePhotoId);
    if (!photo) return;

    const confirmDelete = confirm('Deseja excluir esta mídia permanentemente?');
    if (!confirmDelete) return;

    // Remover do array de fotos
    state.photos = state.photos.filter(p => p.id !== state.activePhotoId);
    savePhotosToStorage();

    // Fechar detalhe
    closeDetailView();

    // Atualizar thumbnail da galeria na câmera
    updateGalleryThumb();

    showToast('🗑️ Foto excluída com sucesso!');
  }

  // Atualizar thumbnail da galeria na câmera
  function updateGalleryThumb() {
    if (state.photos.length > 0) {
      const lastPhoto = state.photos[0];
      els.galleryThumb.innerHTML = `<img src="${lastPhoto.src}" alt="Última foto">`;
    } else {
      els.galleryThumb.innerHTML = `<span class="material-icons-outlined">photo_library</span>`;
    }
  }

  // === Toast ===
  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.remove('hidden');

    // Force reflow
    void els.toast.offsetWidth;
    els.toast.classList.add('show');

    setTimeout(() => {
      els.toast.classList.remove('show');
      setTimeout(() => {
        els.toast.classList.add('hidden');
      }, 300);
    }, 2000);
  }

  // === Iniciar app ===
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

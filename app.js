(() => {
  const DATA = window.EXAM_DATA;
  if (!DATA) {
    console.error('EXAM_DATA not loaded.');
    return;
  }

  // Views
  const portalView = document.getElementById('portalView');
  const resultView = document.getElementById('resultView');

  // Portal DOM
  const portalSearchForm = document.getElementById('portalSearchForm');
  const portalInput = document.getElementById('portalInput');
  const portalClearBtn = document.getElementById('portalClearBtn');
  const portalSuggestions = document.getElementById('portalSuggestions');
  const portalError = document.getElementById('portalError');
  const portalInfo = document.getElementById('portalInfo');

  // Result DOM
  const backBtn = document.getElementById('backBtn');
  const deptHeaderBadge = document.getElementById('deptHeaderBadge');
  const quickSearchForm = document.getElementById('quickSearchForm');
  const quickInput = document.getElementById('quickInput');
  const quickSuggestions = document.getElementById('quickSuggestions');
  const resultError = document.getElementById('resultError');
  const resultInfo = document.getElementById('resultInfo');
  const showSeatToggle = document.getElementById('showSeatToggle');
  const downloadPdfBtn = document.getElementById('downloadPdfBtn');
  const downloadPngBtn = document.getElementById('downloadPngBtn');
  const printBtn = document.getElementById('printBtn');
  const sheetDept = document.getElementById('sheetDept');
  const studentIdVal = document.getElementById('studentIdVal');
  const studentNameVal = document.getElementById('studentNameVal');
  const studentExamCount = document.getElementById('studentExamCount');
  const excelTable = document.getElementById('excelTable');
  const scheduleBody = document.getElementById('scheduleBody');
  const rowConfettiHost = document.getElementById('rowConfettiHost');
  const toastEl = document.getElementById('toast');
  const notFoundModal = document.getElementById('notFoundModal');
  const notFoundAudio = document.getElementById('notFoundAudio');
  const memeCloseBtn = document.getElementById('memeCloseBtn');
  const memePlayFallbackBtn = document.getElementById('memePlayFallbackBtn');

  // Pre-index all students for O(1) lookup + fast autocomplete
  const studentList = Object.entries(DATA.students).map(([code, info]) => ({
    code,
    name: info.name,
    dept: info.dept,
    normName: normalizeArabic(info.name),
    exams: info.exams
  }));

  let currentStudent = null;
  let currentRows = [];
  let currentTheme = DATA.themes.portal;
  let toastTimer = null;
  let memeFallbackTimer = null;
  let lastCompletionSignature = '';

  // =========================================================
  // EXAM COMPLETION DETECTION (EGYPT TIME UTC+2)
  // =========================================================
  function getEffectiveNow() {
    try {
      const p = new URLSearchParams(window.location.search);
      const override = p.get('now');
      if (override) {
        const parsed = new Date(override);
        if (!Number.isNaN(parsed.getTime())) return parsed;
      }
    } catch {}
    return new Date();
  }

  function getExamEndTimestamp(course) {
    if (!course || !course.isoDate || !course.time) return Infinity;
    const parts = String(course.time).split('-');
    const endPart = (parts[1] || parts[0] || '').trim();
    const match = endPart.match(/(\d{1,2})\s*:\s*(\d{2})/);
    if (!match) return Infinity;

    let hour = parseInt(match[1], 10);
    const minute = parseInt(match[2], 10);
    // All university exams run during daytime (08:00 - 19:00):
    // 10:00 - 12:00 => ends 12:00 (noon), 01:00 - 03:00 => ends 15:00 (3 PM)
    if (hour >= 1 && hour <= 7) hour += 12;

    const hh = String(hour).padStart(2, '0');
    const mm = String(minute).padStart(2, '0');
    const dt = new Date(`${course.isoDate}T${hh}:${mm}:00+02:00`);
    return Number.isNaN(dt.getTime()) ? Infinity : dt.getTime();
  }

  function isCourseCompleted(course, nowDate) {
    const nowMs = (nowDate || getEffectiveNow()).getTime();
    return nowMs >= getExamEndTimestamp(course);
  }

  // =========================================================
  // ROW-CONFINED CELEBRATION RIBBONS & CONFETTI ENGINE
  // Strictly clipped inside each completed row's exact bounds
  // =========================================================
  const CONFETTI_COLORS = [
    '#0F7B61',
    '#10B981',
    '#F59E0B',
    '#FBBF24',
    '#F43F5E',
    '#06B6D4',
    '#8B5CF6',
    '#34D399'
  ];

  const rowConfettiLayers = [];
  let confettiRafId = null;
  let confettiLastTs = 0;
  const reducedMotionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  function clearRowConfetti() {
    if (confettiRafId) {
      cancelAnimationFrame(confettiRafId);
      confettiRafId = null;
    }
    rowConfettiLayers.length = 0;
    if (rowConfettiHost) rowConfettiHost.innerHTML = '';
  }

  function spawnAmbientParticle(w, h, startRandomY) {
    const roll = Math.random();
    const kind = roll < 0.44 ? 'ribbon' : roll < 0.80 ? 'strip' : 'sparkle';
    const color = CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)];
    // Concentrate slightly more around the right side (DONE seal), while still decorating the full row
    const x = Math.random() < 0.42
      ? w * (0.68 + Math.random() * 0.30)
      : Math.random() * w;

    if (kind === 'sparkle') {
      return {
        kind,
        color: Math.random() < 0.65 ? '#EAB308' : '#0F7B61',
        x,
        y: Math.random() * h,
        size: 3.2 + Math.random() * 3.8,
        phase: Math.random() * Math.PI * 2,
        phaseSpeed: 1.6 + Math.random() * 2.2,
        vx: (Math.random() - 0.5) * 4,
        vy: (Math.random() - 0.5) * 3,
        burst: false
      };
    }

    return {
      kind,
      color,
      x,
      y: startRandomY ? Math.random() * h : -8 - Math.random() * 14,
      vx: (Math.random() - 0.5) * 24,
      vy: 14 + Math.random() * 20,
      length: kind === 'ribbon' ? 11 + Math.random() * 9 : 6 + Math.random() * 5,
      width: kind === 'ribbon' ? 2.1 + Math.random() * 1.1 : 3.2 + Math.random() * 2.2,
      angle: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 4.2,
      wavePhase: Math.random() * Math.PI * 2,
      waveSpeed: 3.5 + Math.random() * 3.5,
      flipPhase: Math.random() * Math.PI * 2,
      flipSpeed: 4 + Math.random() * 4.5,
      alpha: 0.72 + Math.random() * 0.24,
      burst: false
    };
  }

  function addBurstParticles(layer, originX) {
    const { w, h } = layer;
    const cx = typeof originX === 'number' ? originX : w * 0.84;
    const cy = h * 0.5;
    const count = Math.min(34, Math.max(20, Math.round(w / 28)));

    for (let i = 0; i < count; i++) {
      const fromEnds = i % 3 === 0;
      const sx = fromEnds
        ? (i % 6 === 0 ? 12 + Math.random() * 30 : w - 12 - Math.random() * 30)
        : cx + (Math.random() - 0.5) * 85;
      const sy = cy + (Math.random() - 0.5) * (h * 0.55);
      const speed = 55 + Math.random() * 135;
      const ang = fromEnds
        ? (sx < w / 2 ? (Math.random() - 0.5) * 0.9 : Math.PI + (Math.random() - 0.5) * 0.9)
        : Math.random() * Math.PI * 2;
      const isRibbon = Math.random() < 0.55;

      layer.particles.push({
        kind: isRibbon ? 'ribbon' : 'strip',
        color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
        x: sx,
        y: sy,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed * 0.45 - 12,
        length: isRibbon ? 13 + Math.random() * 9 : 6.5 + Math.random() * 5,
        width: isRibbon ? 2.3 + Math.random() * 1.1 : 3.5 + Math.random() * 2,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 7.5,
        wavePhase: Math.random() * Math.PI * 2,
        waveSpeed: 5 + Math.random() * 4,
        flipPhase: Math.random() * Math.PI * 2,
        flipSpeed: 6 + Math.random() * 5,
        alpha: 0.95,
        life: 0,
        maxLife: 1.55 + Math.random() * 0.9,
        burst: true
      });
    }
  }

  function drawFourPointStar(ctx, x, y, r, color, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.translate(x, y);
    ctx.beginPath();
    const inner = r * 0.34;
    for (let i = 0; i < 8; i++) {
      const rad = i % 2 === 0 ? r : inner;
      const a = (i * Math.PI) / 4;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawConfettiParticle(ctx, p) {
    if (p.kind === 'sparkle') {
      const twinkle = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(p.phase));
      drawFourPointStar(ctx, p.x, p.y, p.size * (0.75 + 0.35 * twinkle), p.color, twinkle * 0.85);
      return;
    }

    ctx.save();
    ctx.globalAlpha = p.alpha;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);

    if (p.kind === 'ribbon') {
      const half = p.length / 2;
      const amp = 2.6 + Math.sin(p.wavePhase) * 1.8;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = p.width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-half, 0);
      ctx.bezierCurveTo(-half * 0.35, -amp, half * 0.35, amp, half, 0);
      ctx.stroke();
    } else {
      const flipScale = Math.max(0.22, Math.abs(Math.cos(p.flipPhase)));
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.length / 2, (-p.width * flipScale) / 2, p.length, p.width * flipScale);
    }
    ctx.restore();
  }

  function stepRowConfetti(ts) {
    if (document.hidden || rowConfettiLayers.length === 0) {
      confettiRafId = null;
      return;
    }
    const dt = Math.min(0.05, confettiLastTs ? (ts - confettiLastTs) / 1000 : 0.016);
    confettiLastTs = ts;

    for (const layer of rowConfettiLayers) {
      const { ctx, w, h, particles } = layer;
      ctx.clearRect(0, 0, w, h);

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        if (p.burst) {
          p.life += dt;
          if (p.life >= p.maxLife) {
            particles.splice(i, 1);
            continue;
          }
          p.vx *= Math.pow(0.24, dt);
          p.vy += 42 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.angle += p.spin * dt;
          p.wavePhase += p.waveSpeed * dt;
          p.flipPhase += p.flipSpeed * dt;
          p.alpha = Math.max(0, 1 - p.life / p.maxLife) * 0.95;
          drawConfettiParticle(ctx, p);
        } else if (p.kind === 'sparkle') {
          p.phase += p.phaseSpeed * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.x < 4) p.x = w - 4;
          if (p.x > w - 4) p.x = 4;
          if (p.y < 4) p.y = h - 4;
          if (p.y > h - 4) p.y = 4;
          drawConfettiParticle(ctx, p);
        } else {
          p.wavePhase += p.waveSpeed * dt;
          p.flipPhase += p.flipSpeed * dt;
          p.x += (p.vx + Math.sin(p.wavePhase) * 10) * dt;
          p.y += p.vy * dt;
          p.angle += p.spin * dt;

          if (p.y > h + 12) {
            p.y = -10;
            p.x = Math.random() < 0.42
              ? w * (0.68 + Math.random() * 0.30)
              : Math.random() * w;
          }
          if (p.x < -14) p.x = w + 10;
          if (p.x > w + 14) p.x = -10;
          drawConfettiParticle(ctx, p);
        }
      }
    }

    confettiRafId = requestAnimationFrame(stepRowConfetti);
  }

  function positionConfettiLayer(layer) {
    if (!rowConfettiHost || !layer.rowEl || !layer.rowEl.isConnected) return;
    const hostRect = rowConfettiHost.getBoundingClientRect();
    const rowRect = layer.rowEl.getBoundingClientRect();
    const w = Math.max(1, Math.round(rowRect.width));
    const h = Math.max(1, Math.round(rowRect.height));
    const top = Math.round(rowRect.top - hostRect.top);

    layer.el.style.top = `${top}px`;
    layer.el.style.width = `${w}px`;
    layer.el.style.height = `${h}px`;

    if (layer.w !== w || layer.h !== h) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      layer.w = w;
      layer.h = h;
      layer.canvas.width = Math.round(w * dpr);
      layer.canvas.height = Math.round(h * dpr);
      layer.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  function syncRowConfetti(withBurst) {
    clearRowConfetti();
    if (!rowConfettiHost || !excelTable || resultView.classList.contains('hidden')) return;

    const doneRows = Array.from(scheduleBody.querySelectorAll('tr.row-done'));
    if (doneRows.length === 0) return;

    const reduceMotion = Boolean(reducedMotionQuery && reducedMotionQuery.matches);

    doneRows.forEach(rowEl => {
      const layerEl = document.createElement('div');
      layerEl.className = 'row-confetti-layer';
      const canvas = document.createElement('canvas');
      canvas.className = 'row-confetti-canvas';
      layerEl.appendChild(canvas);
      rowConfettiHost.appendChild(layerEl);

      const ctx = canvas.getContext('2d');
      const layer = {
        rowEl,
        courseKey: rowEl.dataset.courseKey || '',
        el: layerEl,
        canvas,
        ctx,
        w: 0,
        h: 0,
        particles: []
      };
      positionConfettiLayer(layer);

      const ambientCount = Math.min(26, Math.max(16, Math.round(layer.w / 42)));
      for (let i = 0; i < ambientCount; i++) {
        layer.particles.push(spawnAmbientParticle(layer.w, layer.h, true));
      }

      if (withBurst && !reduceMotion) {
        addBurstParticles(layer);
      }

      if (reduceMotion) {
        ctx.clearRect(0, 0, layer.w, layer.h);
        layer.particles.forEach(p => drawConfettiParticle(ctx, p));
      }

      rowConfettiLayers.push(layer);
    });

    if (!reduceMotion && rowConfettiLayers.length > 0) {
      confettiLastTs = 0;
      confettiRafId = requestAnimationFrame(stepRowConfetti);
    }
  }

  function repositionRowConfetti() {
    if (rowConfettiLayers.length === 0) return;
    const reduceMotion = Boolean(reducedMotionQuery && reducedMotionQuery.matches);
    rowConfettiLayers.forEach(layer => {
      positionConfettiLayer(layer);
      if (reduceMotion) {
        layer.ctx.clearRect(0, 0, layer.w, layer.h);
        layer.particles.forEach(p => drawConfettiParticle(layer.ctx, p));
      }
    });
  }

  function triggerRowBurstByKey(courseKey) {
    const layer = rowConfettiLayers.find(l => l.courseKey === courseKey);
    if (!layer) return;
    addBurstParticles(layer, layer.w * 0.84);
    if (!confettiRafId && !(reducedMotionQuery && reducedMotionQuery.matches)) {
      confettiLastTs = 0;
      confettiRafId = requestAnimationFrame(stepRowConfetti);
    }
  }

  // Show floating popup + play sound, then close & return to Portal Home when audio ends
  function closeNotFoundPopup() {
    clearTimeout(memeFallbackTimer);
    if (notFoundAudio) {
      notFoundAudio.pause();
      notFoundAudio.currentTime = 0;
    }
    notFoundModal.classList.add('hidden');
    memePlayFallbackBtn.classList.add('hidden');
    showPortalView();
  }

  function showNotFoundPopup() {
    if (!notFoundModal.classList.contains('hidden')) return;
    clearTimeout(memeFallbackTimer);
    hideSuggestions(portalSuggestions);
    hideSuggestions(quickSuggestions);
    clearNotice(portalError);
    clearNotice(portalInfo);
    clearNotice(resultError);
    clearNotice(resultInfo);

    // Blur active input so mobile keyboard closes cleanly behind popup
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }

    memePlayFallbackBtn.classList.add('hidden');
    notFoundModal.classList.remove('hidden');

    if (notFoundAudio) {
      notFoundAudio.pause();
      notFoundAudio.currentTime = 0;
      const playPromise = notFoundAudio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise.catch(() => {
          // If browser autoplay policy blocked playback (e.g. strict iOS Safari on input event),
          // show a 1-tap sound button so user can play it and auto-close when done.
          memePlayFallbackBtn.classList.remove('hidden');
        });
      }
    } else {
      memeFallbackTimer = setTimeout(closeNotFoundPopup, 6500);
    }
  }

  function toEnglishDigits(str) {
    return String(str)
      .replace(/[\u0660-\u0669]/g, ch => String(ch.charCodeAt(0) - 0x0660))
      .replace(/[\u06F0-\u06F9]/g, ch => String(ch.charCodeAt(0) - 0x06F0));
  }

  function normalizeArabic(str) {
    return toEnglishDigits(str)
      .trim()
      .replace(/[أإآ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/\s+/g, ' ')
      .toLowerCase();
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600);
  }

  function getThemeForDept(dept) {
    if (DATA.themes[dept]) return DATA.themes[dept];
    return DATA.themes.portal;
  }

  function applyTheme(themeKey) {
    const t = DATA.themes[themeKey] || DATA.themes.portal;
    currentTheme = t;
    document.body.setAttribute('data-theme', t.id);
  }

  function clearNotice(el) {
    el.classList.add('hidden');
    el.textContent = '';
  }

  function setNotice(el, msg) {
    el.textContent = msg;
    el.classList.remove('hidden');
  }

  // Switch back to Neutral Academic Navy Portal Landing
  function showPortalView() {
    clearRowConfetti();
    currentStudent = null;
    currentRows = [];
    lastCompletionSignature = '';
    applyTheme('portal');

    resultView.classList.add('hidden');
    portalView.classList.remove('hidden');

    portalInput.value = '';
    portalClearBtn.classList.add('hidden');
    quickInput.value = '';
    hideSuggestions(portalSuggestions);
    hideSuggestions(quickSuggestions);
    clearNotice(portalError);
    clearNotice(portalInfo);
    clearNotice(resultError);
    clearNotice(resultInfo);

    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('id');
      window.history.replaceState(null, '', url.toString());
    } catch {}

    window.scrollTo({ top: 0, behavior: 'smooth' });
    portalInput.focus();
  }

  // Switch to Student Schedule Page with Automatic Department Theme
  function showStudentView(student) {
    currentStudent = student;
    const theme = getThemeForDept(student.dept);
    applyTheme(theme.id);

    // Collect student's registered exams in chronological order
    const registeredRows = DATA.courses
      .filter(c => Boolean(student.exams[c.key]))
      .map(c => ({ course: c, exam: student.exams[c.key] }));

    currentRows = registeredRows;

    // Header badge & spreadsheet info
    const deptLabels = {
      IS: 'قسم نظم المعلومات (IS)',
      IT: 'قسم تكنولوجيا المعلومات (IT)',
      MM: 'قسم الوسائط المتعددة (MM)',
      CS: 'قسم علوم الحاسب (CS)',
      G: 'الشعبة العامة (G)'
    };
    deptHeaderBadge.textContent = deptLabels[student.dept] || `قسم ${student.dept}`;
    sheetDept.textContent = `Department: ${student.dept}`;
    studentIdVal.textContent = student.code;
    studentNameVal.textContent = student.name;
    studentExamCount.textContent = String(registeredRows.length);

    clearNotice(resultError);
    clearNotice(resultInfo);

    if (!['IS', 'IT', 'MM'].includes(student.dept)) {
      setNotice(
        resultInfo,
        `تم العثور على الطالب (${student.name}) — قسم ${student.dept}. تظهر أدناه المواد المشتركة الموجودة في كشوف أقسام IS / IT / MM فقط.`
      );
    } else if (student.dept === 'IS' && student.exams.IS314) {
      setNotice(
        resultInfo,
        `ملاحظة: تم إدراج مادة Information Security (IS314) تلقائياً في جدولك لأنها مسجلة لك في كشوف اللجان الرسمية.`
      );
    }

    portalView.classList.add('hidden');
    resultView.classList.remove('hidden');
    renderScheduleRows(true);
    quickInput.value = '';
    hideSuggestions(portalSuggestions);
    hideSuggestions(quickSuggestions);

    try {
      const url = new URL(window.location.href);
      url.searchParams.set('id', student.code);
      window.history.replaceState(null, '', url.toString());
    } catch {}

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderDoneBadgeHtml(courseKey, exam) {
    return `
      <div class="done-cell-wrap">
        <button type="button" class="done-badge" data-burst-course="${courseKey}" title="تم الانتهاء من هذا الامتحان بنجاح — اضغط للاحتفال 🎉">
          <svg class="done-accent-svg" viewBox="0 0 20 38" fill="none" aria-hidden="true">
            <path d="M16 5 C11 7, 9 11, 4 12" stroke="#D99B26" stroke-width="1.6" stroke-linecap="round"/>
            <path d="M17 31 C11 29, 9 25, 4 24" stroke="#0F7B61" stroke-width="1.5" stroke-linecap="round"/>
            <circle cx="5" cy="18" r="1.8" fill="#10B981"/>
            <path d="M11 21 L12 23.5 L14.5 24.5 L12 25.5 L11 28 L10 25.5 L7.5 24.5 L10 23.5 Z" fill="#EAB308"/>
          </svg>
          <svg class="done-seal-svg" viewBox="0 0 44 44" fill="none" aria-hidden="true">
            <path d="M22 2.2 L25.5 5.1 L30.1 4.4 L32.2 8.5 L36.7 9.7 L36.9 14.3 L40.5 17.2 L38.8 21.5 L40.9 25.6 L37.6 28.8 L37.9 33.4 L33.5 34.9 L31.8 39.2 L27.2 38.8 L24 42 L20 39.6 L15.5 41 L12.8 37.3 L8.2 37 L7.2 32.5 L3.2 30.3 L4.3 25.8 L1.7 22 L4.3 18.2 L3.2 13.7 L7.2 11.5 L8.2 7 L12.8 6.7 L15.5 3 L20 4.4 Z" fill="#0F7B61"/>
            <circle cx="22" cy="22" r="13.2" stroke="rgba(255,255,255,0.68)" stroke-width="1.35" fill="none"/>
            <path d="M16 22.4 L20.1 26.5 L28.4 17.8" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
          <span class="done-text-stack">
            <span class="done-en-row">
              <span>DONE</span>
              <svg class="done-check-icon" viewBox="0 0 18 18" fill="none" aria-hidden="true">
                <rect x="1" y="1" width="16" height="16" rx="4" fill="#22C55E"/>
                <path d="M5 9.2 L7.8 12 L13.2 6.4" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
            </span>
            <span class="done-ar-row" dir="rtl">تمت بنجاح</span>
          </span>
          <svg class="done-accent-svg" viewBox="0 0 20 38" fill="none" aria-hidden="true">
            <path d="M3 6 C8 8, 10 12, 16 11" stroke="#0F7B61" stroke-width="1.5" stroke-linecap="round"/>
            <path d="M3 32 C9 30, 11 26, 16 26" stroke="#D99B26" stroke-width="1.6" stroke-linecap="round"/>
            <circle cx="15" cy="18" r="1.7" fill="#F43F5E"/>
            <path d="M10 13 L11 15.5 L13.5 16.5 L11 17.5 L10 20 L9 17.5 L6.5 16.5 L9 15.5 Z" fill="#EAB308"/>
          </svg>
        </button>
        <span class="done-room-sub" dir="rtl">${exam.room}</span>
      </div>
    `;
  }

  function renderScheduleRows(triggerBurst = false) {
    const showSeat = showSeatToggle.checked;
    const now = getEffectiveNow();
    const completionFlags = currentRows.map(({ course }) => isCourseCompleted(course, now));
    lastCompletionSignature = completionFlags.map(f => (f ? '1' : '0')).join('');

    scheduleBody.innerHTML = currentRows
      .map(({ course, exam }, idx) => {
        const done = completionFlags[idx];
        const seatHtml = showSeat && exam.seat
          ? `<span class="room-seat">رقم الكشف: ${exam.seat}</span>`
          : '';
        const roomContent = done
          ? renderDoneBadgeHtml(course.key, exam)
          : `<span class="room-main">${exam.room}</span>${seatHtml}`;

        return `
          <tr class="${done ? 'row-done' : ''}" data-course-key="${course.key}">
            <td class="cell-date">${course.date}</td>
            <td class="cell-day">${course.day}</td>
            <td class="cell-time">${course.time}</td>
            <td class="cell-subject"><span>${course.subject}</span></td>
            <td class="cell-room" dir="rtl">${roomContent}</td>
          </tr>
        `;
      })
      .join('');

    requestAnimationFrame(() => syncRowConfetti(triggerBurst));
  }

  function hideSuggestions(box) {
    box.classList.add('hidden');
    box.innerHTML = '';
    box.dataset.activeIdx = '-1';
  }

  function renderSuggestions(query, box) {
    const cleaned = toEnglishDigits(query).trim();
    if (!cleaned || cleaned.length < 2) {
      hideSuggestions(box);
      return;
    }

    const isNumeric = /^\d+$/.test(cleaned);
    let matches = [];

    if (isNumeric) {
      matches = studentList.filter(s => s.code.startsWith(cleaned)).slice(0, 8);
    } else {
      const normQ = normalizeArabic(cleaned);
      const terms = normQ.split(' ').filter(Boolean);
      matches = studentList
        .filter(s => terms.every(t => s.normName.includes(t)))
        .slice(0, 8);
    }

    if (matches.length === 0) {
      hideSuggestions(box);
      return;
    }

    if (isNumeric && cleaned.length === 6 && matches.length === 1 && matches[0].code === cleaned) {
      hideSuggestions(box);
      return;
    }

    box.dataset.activeIdx = '-1';
    box.innerHTML = matches
      .map((s, idx) => `
        <button type="button" class="suggestion-item" data-code="${s.code}" data-idx="${idx}" role="option">
          <span class="sug-name">${s.name}</span>
          <span class="sug-meta">
            <span class="sug-dept dept-${s.dept}">${s.dept}</span>
            <span class="sug-code">${s.code}</span>
          </span>
        </button>
      `)
      .join('');
    box.classList.remove('hidden');
  }

  function selectStudentByCode(code) {
    const info = DATA.students[code];
    if (!info) return false;
    showStudentView({ code, ...info });
    return true;
  }

  function handleSearch(rawQuery, errorEl, infoEl, suggestBox) {
    clearNotice(errorEl);
    clearNotice(infoEl);
    hideSuggestions(suggestBox);

    const cleaned = toEnglishDigits(rawQuery).trim();
    if (!cleaned) return;

    if (/^\d{6}$/.test(cleaned)) {
      if (!selectStudentByCode(cleaned)) {
        showNotFoundPopup();
      }
      return;
    }

    if (/^\d+$/.test(cleaned)) {
      const matches = studentList.filter(s => s.code.startsWith(cleaned));
      if (matches.length === 1) {
        selectStudentByCode(matches[0].code);
      } else if (matches.length > 1) {
        renderSuggestions(cleaned, suggestBox);
        setNotice(infoEl, `أكمل كتابة الكود الجامعي (6 أرقام) أو اختر من القائمة (${matches.length} نتيجة).`);
      } else {
        showNotFoundPopup();
      }
      return;
    }

    const normQ = normalizeArabic(cleaned);
    const terms = normQ.split(' ').filter(Boolean);
    const matches = studentList.filter(s => terms.every(t => s.normName.includes(t)));
    if (matches.length === 1) {
      selectStudentByCode(matches[0].code);
    } else if (matches.length > 1) {
      renderSuggestions(cleaned, suggestBox);
      setNotice(infoEl, `تم العثور على ${matches.length} طلاب بهذا الاسم — اختر اسمك من القائمة.`);
    } else {
      showNotFoundPopup();
    }
  }

  function bindSearchInput(inputEl, formEl, suggestBox, errorEl, infoEl, clearButtonEl) {
    formEl.addEventListener('submit', e => {
      e.preventDefault();
      handleSearch(inputEl.value, errorEl, infoEl, suggestBox);
    });

    inputEl.addEventListener('input', () => {
      const val = inputEl.value;
      if (clearButtonEl) clearButtonEl.classList.toggle('hidden', val.length === 0);
      clearNotice(errorEl);
      clearNotice(infoEl);

      const cleaned = toEnglishDigits(val).trim();
      if (!cleaned || /^\d+$/.test(cleaned)) {
        hideSuggestions(suggestBox);
        return;
      }

      renderSuggestions(cleaned, suggestBox);
    });

    inputEl.addEventListener('keydown', e => {
      const items = suggestBox.querySelectorAll('.suggestion-item');
      if (suggestBox.classList.contains('hidden') || items.length === 0) return;

      let activeIdx = Number(suggestBox.dataset.activeIdx ?? -1);
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        activeIdx = (activeIdx + 1) % items.length;
        suggestBox.dataset.activeIdx = String(activeIdx);
        items.forEach((el, i) => el.classList.toggle('active', i === activeIdx));
        items[activeIdx].scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        activeIdx = (activeIdx - 1 + items.length) % items.length;
        suggestBox.dataset.activeIdx = String(activeIdx);
        items.forEach((el, i) => el.classList.toggle('active', i === activeIdx));
        items[activeIdx].scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Enter' && activeIdx >= 0) {
        e.preventDefault();
        selectStudentByCode(items[activeIdx].dataset.code);
      } else if (e.key === 'Escape') {
        hideSuggestions(suggestBox);
      }
    });

    suggestBox.addEventListener('click', e => {
      const btn = e.target.closest('.suggestion-item');
      if (!btn) return;
      selectStudentByCode(btn.dataset.code);
    });
  }

  // =========================================================
  // HIGH-RESOLUTION SPREADSHEET CANVAS RENDERER (DYNAMIC THEME)
  // Automatically uses the student's department palette (IS/IT/MM/Portal)
  // =========================================================
  async function renderScheduleCanvas() {
    if (!currentStudent || currentRows.length === 0) return null;

    if (document.fonts && document.fonts.ready) {
      try { await document.fonts.ready; } catch {}
    }

    const theme = currentTheme;
    const scale = 2.5;
    const pad = 28;
    const cardW = 1040;
    const bannerH = 98;
    const studentBarH = 54;
    const theadH = 48;
    const showSeat = showSeatToggle.checked;
    const rowH = showSeat ? 66 : 54;
    const footerH = 66;
    const cardH = bannerH + studentBarH + theadH + currentRows.length * rowH + footerH;

    const totalW = cardW + pad * 2;
    const totalH = cardH + pad * 2;

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(totalW * scale);
    canvas.height = Math.round(totalH * scale);
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, totalW, totalH);

    const x0 = pad;
    const y0 = pad;
    const radius = 10;

    function roundRectPath(x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    }

    ctx.save();
    roundRectPath(x0, y0, cardW, cardH, radius);
    ctx.clip();

    // 1. Department Banner
    ctx.fillStyle = theme.banner;
    ctx.fillRect(x0, y0, cardW, bannerH);

    ctx.direction = 'ltr';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = theme.bannerSub;
    ctx.font = '700 18px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
    ctx.fillText(DATA.meta.title, x0 + cardW / 2, y0 + 28);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 30px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
    ctx.fillText(`Department: ${currentStudent.dept}`, x0 + cardW / 2, y0 + 66);

    // 2. Student Info Bar
    let curY = y0 + bannerH;
    ctx.fillStyle = theme.tint;
    ctx.fillRect(x0, curY, cardW, studentBarH);

    ctx.direction = 'ltr';
    ctx.fillStyle = theme.rowAlt;
    roundRectPath(x0 + 20, curY + 14, 90, 26, 5);
    ctx.fill();
    ctx.fillStyle = theme.bannerDark;
    ctx.font = '800 11px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('STUDENT ID', x0 + 65, curY + 27);

    ctx.textAlign = 'left';
    ctx.fillStyle = theme.bannerDark;
    ctx.font = '800 17px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
    ctx.fillText(currentStudent.code, x0 + 120, curY + 27);

    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#182026';
    ctx.font = '800 19px "Cairo", "Segoe UI", Tahoma, Arial, sans-serif';
    ctx.fillText(currentStudent.name, x0 + cardW / 2 + 20, curY + 27, 540);

    ctx.direction = 'ltr';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#5B6470';
    ctx.font = '700 13px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
    ctx.fillText(`EXAMS: ${currentRows.length}`, x0 + cardW - 22, curY + 27);

    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x0, curY + studentBarH);
    ctx.lineTo(x0 + cardW, curY + studentBarH);
    ctx.stroke();

    // 3. Table Column Layout (total = 1040)
    const cols = [
      { key: 'date', label: 'DATE', w: 145, align: 'center' },
      { key: 'day', label: 'DAY', w: 85, align: 'center' },
      { key: 'time', label: 'TIME', w: 155, align: 'center' },
      { key: 'subject', label: 'SUBJECT', w: 325, align: 'left' },
      { key: 'room', label: 'EXAM ROOM', w: 330, align: 'center' }
    ];

    // Table Header (#222222)
    curY += studentBarH;
    ctx.fillStyle = '#222222';
    ctx.fillRect(x0, curY, cardW, theadH);

    let colX = x0;
    ctx.direction = 'ltr';
    ctx.font = '800 13.5px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
    cols.forEach((col, i) => {
      ctx.fillStyle = '#FFFFFF';
      if (col.align === 'left') {
        ctx.textAlign = 'left';
        ctx.fillText(col.label, colX + 20, curY + theadH / 2);
      } else {
        ctx.textAlign = 'center';
        ctx.fillText(col.label, colX + col.w / 2, curY + theadH / 2);
      }
      if (i < cols.length - 1) {
        ctx.strokeStyle = '#3B3B3B';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(colX + col.w, curY);
        ctx.lineTo(colX + col.w, curY + theadH);
        ctx.stroke();
      }
      colX += col.w;
    });

    // 4. Table Rows (alternating department rowAlt & white, with DONE badge + row-clipped celebration for finished exams)
    curY += theadH;
    const nowForExport = getEffectiveNow();

    function drawCanvasDoneBadge(cellX, cellY, cellW, cellH, roomText) {
      const centerX = cellX + cellW / 2;
      const badgeCenterY = cellY + cellH / 2 - 6;

      // Subtle static festive ribbons & sparkles flanking badge inside cell
      ctx.save();
      ctx.strokeStyle = '#D99B26';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(centerX - 88, badgeCenterY - 12);
      ctx.quadraticCurveTo(centerX - 100, badgeCenterY - 4, centerX - 108, badgeCenterY - 8);
      ctx.moveTo(centerX + 86, badgeCenterY + 11);
      ctx.quadraticCurveTo(centerX + 98, badgeCenterY + 5, centerX + 108, badgeCenterY + 8);
      ctx.stroke();

      ctx.strokeStyle = '#0F7B61';
      ctx.beginPath();
      ctx.moveTo(centerX - 88, badgeCenterY + 12);
      ctx.quadraticCurveTo(centerX - 99, badgeCenterY + 8, centerX - 106, badgeCenterY + 14);
      ctx.moveTo(centerX + 86, badgeCenterY - 11);
      ctx.quadraticCurveTo(centerX + 96, badgeCenterY - 14, centerX + 106, badgeCenterY - 9);
      ctx.stroke();

      drawFourPointStar(ctx, centerX - 96, badgeCenterY + 2, 4.2, '#EAB308', 0.9);
      drawFourPointStar(ctx, centerX + 96, badgeCenterY - 2, 4.2, '#EAB308', 0.9);
      ctx.fillStyle = '#10B981';
      ctx.beginPath();
      ctx.arc(centerX - 110, badgeCenterY + 1, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F43F5E';
      ctx.beginPath();
      ctx.arc(centerX + 109, badgeCenterY + 1, 2, 0, Math.PI * 2);
      ctx.fill();

      // Scalloped emerald rosette seal
      const sealX = centerX - 48;
      const sealY = badgeCenterY;
      const petals = 14;
      const outerR = 16.5;
      const innerR = 13.8;
      ctx.fillStyle = '#0F7B61';
      ctx.beginPath();
      for (let i = 0; i < petals * 2; i++) {
        const r = i % 2 === 0 ? outerR : innerR;
        const a = (i * Math.PI) / petals - Math.PI / 2;
        const px = sealX + Math.cos(a) * r;
        const py = sealY + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(255,255,255,0.72)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(sealX, sealY, 10.6, 0, Math.PI * 2);
      ctx.stroke();

      // White checkmark inside seal
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(sealX - 4.8, sealY + 0.4);
      ctx.lineTo(sealX - 1.2, sealY + 4.1);
      ctx.lineTo(sealX + 5.4, sealY - 3.6);
      ctx.stroke();

      // "DONE" + green check square
      ctx.direction = 'ltr';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#0D6E55';
      ctx.font = '800 14.5px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
      const textStartX = sealX + 24;
      ctx.fillText('DONE', textStartX, badgeCenterY - 8);

      const boxX = textStartX + 49;
      const boxY = badgeCenterY - 15;
      ctx.fillStyle = '#22C55E';
      roundRectPath(boxX, boxY, 14, 14, 3.2);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(boxX + 3.2, boxY + 7.2);
      ctx.lineTo(boxX + 5.8, boxY + 9.8);
      ctx.lineTo(boxX + 10.8, boxY + 4.4);
      ctx.stroke();

      // Arabic "تمت بنجاح"
      ctx.direction = 'rtl';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#0B5C47';
      ctx.font = '800 13.5px "Cairo", "Segoe UI", Tahoma, Arial, sans-serif';
      ctx.fillText('تمت بنجاح', textStartX + 32, badgeCenterY + 9);

      // Subtle room reference below
      ctx.fillStyle = '#5D6A74';
      ctx.font = '600 10.5px "Cairo", "Segoe UI", Tahoma, Arial, sans-serif';
      ctx.fillText(roomText, centerX, cellY + cellH - 9);
      ctx.restore();
    }

    function drawCanvasRowConfetti(rx, ry, rw, rh, seed) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(rx, ry, rw, rh);
      ctx.clip();

      const pieces = [
        { x: 0.05, y: 0.25, a: -0.5, c: '#0F7B61', t: 'ribbon' },
        { x: 0.14, y: 0.78, a: 0.6, c: '#F59E0B', t: 'strip' },
        { x: 0.27, y: 0.22, a: 0.4, c: '#F43F5E', t: 'ribbon' },
        { x: 0.40, y: 0.80, a: -0.7, c: '#10B981', t: 'strip' },
        { x: 0.56, y: 0.20, a: 0.5, c: '#06B6D4', t: 'ribbon' },
        { x: 0.66, y: 0.76, a: -0.4, c: '#FBBF24', t: 'sparkle' },
        { x: 0.94, y: 0.22, a: 0.7, c: '#8B5CF6', t: 'strip' },
        { x: 0.96, y: 0.78, a: -0.6, c: '#10B981', t: 'ribbon' }
      ];
      pieces.forEach((p, i) => {
        const px = rx + ((p.x + ((seed * 0.07 + i * 0.03) % 0.06)) % 0.96) * rw;
        const py = ry + p.y * rh;
        if (p.t === 'sparkle') {
          drawFourPointStar(ctx, px, py, 4.5, p.c, 0.7);
        } else if (p.t === 'ribbon') {
          ctx.save();
          ctx.globalAlpha = 0.58;
          ctx.translate(px, py);
          ctx.rotate(p.a);
          ctx.strokeStyle = p.c;
          ctx.lineWidth = 2.2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-8, 0);
          ctx.bezierCurveTo(-3, -4, 3, 4, 8, 0);
          ctx.stroke();
          ctx.restore();
        } else {
          ctx.save();
          ctx.globalAlpha = 0.58;
          ctx.translate(px, py);
          ctx.rotate(p.a);
          ctx.fillStyle = p.c;
          ctx.fillRect(-4, -2, 8, 4);
          ctx.restore();
        }
      });
      ctx.restore();
    }

    currentRows.forEach(({ course, exam }, idx) => {
      const done = isCourseCompleted(course, nowForExport);
      if (done) {
        const grad = ctx.createLinearGradient(x0, curY, x0 + cardW, curY);
        grad.addColorStop(0, '#EAF8F3');
        grad.addColorStop(0.6, '#E2F5EE');
        grad.addColorStop(1, '#F5F7E8');
        ctx.fillStyle = grad;
        ctx.fillRect(x0, curY, cardW, rowH);
        ctx.fillStyle = '#0F7B61';
        ctx.fillRect(x0, curY, 4, rowH);
        drawCanvasRowConfetti(x0, curY, cardW, rowH, idx + 1);
      } else {
        ctx.fillStyle = idx % 2 === 0 ? theme.rowAlt : '#FFFFFF';
        ctx.fillRect(x0, curY, cardW, rowH);
      }

      let cx = x0;
      const midY = curY + rowH / 2;

      // DATE
      ctx.direction = 'ltr';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#1B2026';
      ctx.font = '700 15px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
      ctx.fillText(course.date, cx + cols[0].w / 2, midY);
      cx += cols[0].w;

      // DAY
      ctx.fillStyle = '#4B5563';
      ctx.font = '700 15px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
      ctx.fillText(course.day, cx + cols[1].w / 2, midY);
      cx += cols[1].w;

      // TIME
      ctx.fillStyle = '#1B2026';
      ctx.font = '600 15px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
      ctx.fillText(course.time, cx + cols[2].w / 2, midY);
      cx += cols[2].w;

      // SUBJECT (department colored)
      ctx.textAlign = 'left';
      ctx.fillStyle = theme.subject;
      ctx.font = '700 15.5px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
      ctx.fillText(course.subject, cx + 20, midY);
      cx += cols[3].w;

      // EXAM ROOM (or DONE badge if completed)
      if (done) {
        drawCanvasDoneBadge(cx, curY, cols[4].w, rowH, exam.room);
      } else {
        ctx.direction = 'rtl';
        ctx.textAlign = 'center';
        ctx.fillStyle = theme.room;
        ctx.font = '800 16.5px "Cairo", "Segoe UI", Tahoma, Arial, sans-serif';
        if (showSeat && exam.seat) {
          ctx.fillText(exam.room, cx + cols[4].w / 2, midY - 10);
          ctx.fillStyle = '#5D6672';
          ctx.font = '700 12.5px "Cairo", "Segoe UI", Tahoma, Arial, sans-serif';
          ctx.fillText(`رقم الكشف: ${exam.seat}`, cx + cols[4].w / 2, midY + 14);
        } else {
          ctx.fillText(exam.room, cx + cols[4].w / 2, midY);
        }
      }

      // Grid lines
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x0, curY + rowH);
      ctx.lineTo(x0 + cardW, curY + rowH);
      ctx.stroke();

      let vx = x0;
      for (let i = 0; i < cols.length - 1; i++) {
        vx += cols[i].w;
        ctx.beginPath();
        ctx.moveTo(vx, curY);
        ctx.lineTo(vx, curY + rowH);
        ctx.stroke();
      }

      curY += rowH;
    });

    // 5. Footer + Disclaimer Line
    ctx.fillStyle = theme.tint;
    ctx.fillRect(x0, curY, cardW, footerH);

    ctx.direction = 'ltr';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#586270';
    ctx.font = '700 15px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
    ctx.fillText(DATA.meta.footer, x0 + cardW / 2, curY + 23);

    ctx.direction = 'rtl';
    ctx.fillStyle = '#7A6340';
    ctx.font = '600 12.5px "Cairo", "Segoe UI", Tahoma, Arial, sans-serif';
    ctx.fillText(DATA.meta.disclaimerShort, x0 + cardW / 2, curY + 47);

    ctx.restore();

    // Outer card border
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.5;
    roundRectPath(x0, y0, cardW, cardH, radius);
    ctx.stroke();

    return canvas;
  }

  // Pure Vanilla JS PDF 1.4 Generator
  function buildPdfFromJpeg(jpegBytes, imgWidthPx, imgHeightPx) {
    const pageW = 841.89;
    const pageH = 595.28;
    const margin = 28;
    const maxW = pageW - margin * 2;
    const maxH = pageH - margin * 2;
    const ratio = Math.min(maxW / imgWidthPx, maxH / imgHeightPx);
    const drawW = imgWidthPx * ratio;
    const drawH = imgHeightPx * ratio;
    const drawX = (pageW - drawW) / 2;
    const drawY = (pageH - drawH) / 2;

    const enc = new TextEncoder();
    const parts = [];
    const offsets = [0];
    let length = 0;

    function pushStr(str) {
      const b = enc.encode(str);
      parts.push(b);
      length += b.length;
    }
    function pushBytes(u8) {
      parts.push(u8);
      length += u8.length;
    }
    function startObj(id) {
      offsets[id] = length;
      pushStr(`${id} 0 obj\n`);
    }

    pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');
    startObj(1);
    pushStr('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
    startObj(2);
    pushStr('<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
    startObj(3);
    pushStr(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] ` +
      `/Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
    );
    startObj(4);
    pushStr(
      `<< /Type /XObject /Subtype /Image /Width ${imgWidthPx} /Height ${imgHeightPx} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
    );
    pushBytes(jpegBytes);
    pushStr('\nendstream\nendobj\n');

    const contentStream = `q\n${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${drawX.toFixed(2)} ${drawY.toFixed(2)} cm\n/Im0 Do\nQ\n`;
    const contentBytes = enc.encode(contentStream);
    startObj(5);
    pushStr(`<< /Length ${contentBytes.length} >>\nstream\n`);
    pushBytes(contentBytes);
    pushStr('endstream\nendobj\n');

    const xrefPos = length;
    pushStr(`xref\n0 6\n0000000000 65535 f \n`);
    for (let i = 1; i <= 5; i++) {
      pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
    }
    pushStr(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`);

    const pdf = new Uint8Array(length);
    let pos = 0;
    for (const p of parts) {
      pdf.set(p, pos);
      pos += p.length;
    }
    return pdf;
  }

  function dataUrlToUint8Array(dataUrl) {
    const base64 = dataUrl.split(',')[1];
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  async function handleDownloadPng() {
    const canvas = await renderScheduleCanvas();
    if (!canvas) return;
    canvas.toBlob(blob => {
      if (!blob) return;
      triggerDownload(blob, `${currentStudent.dept}_Exam_Schedule_${currentStudent.code}.png`);
      showToast('تم تحميل صورة الجدول بنجاح (PNG)');
    }, 'image/png');
  }

  async function handleDownloadPdf() {
    const canvas = await renderScheduleCanvas();
    if (!canvas) return;
    const jpegUrl = canvas.toDataURL('image/jpeg', 0.96);
    const jpegBytes = dataUrlToUint8Array(jpegUrl);
    const pdfBytes = buildPdfFromJpeg(jpegBytes, canvas.width, canvas.height);
    const blob = new Blob([pdfBytes], { type: 'application/pdf' });
    triggerDownload(blob, `${currentStudent.dept}_Exam_Schedule_${currentStudent.code}.pdf`);
    showToast('تم تحميل ملف الجدول بنجاح (PDF)');
  }

  // Wire up both search inputs (Portal Home & Quick Topbar)
  bindSearchInput(portalInput, portalSearchForm, portalSuggestions, portalError, portalInfo, portalClearBtn);
  bindSearchInput(quickInput, quickSearchForm, quickSuggestions, resultError, resultInfo, null);

  portalClearBtn.addEventListener('click', () => {
    portalInput.value = '';
    portalClearBtn.classList.add('hidden');
    clearNotice(portalError);
    clearNotice(portalInfo);
    hideSuggestions(portalSuggestions);
    portalInput.focus();
  });

  backBtn.addEventListener('click', showPortalView);

  document.querySelectorAll('.chip-btn').forEach(btn => {
    btn.addEventListener('click', () => selectStudentByCode(btn.dataset.id));
  });

  document.addEventListener('click', e => {
    if (!e.target.closest('.input-wrap')) {
      hideSuggestions(portalSuggestions);
      hideSuggestions(quickSuggestions);
    }
  });

  showSeatToggle.addEventListener('change', () => {
    if (currentStudent) renderScheduleRows(false);
  });

  scheduleBody.addEventListener('click', e => {
    const badge = e.target.closest('.done-badge');
    if (!badge) return;
    triggerRowBurstByKey(badge.dataset.burstCourse);
  });

  window.addEventListener('resize', repositionRowConfetti);
  if (typeof ResizeObserver === 'function' && excelTable) {
    const ro = new ResizeObserver(() => repositionRowConfetti());
    ro.observe(excelTable);
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && rowConfettiLayers.length > 0 && !confettiRafId && !(reducedMotionQuery && reducedMotionQuery.matches)) {
      confettiLastTs = 0;
      confettiRafId = requestAnimationFrame(stepRowConfetti);
    }
  });

  // Live clock check every 60s so newly finished exams celebrate automatically
  setInterval(() => {
    if (!currentStudent || resultView.classList.contains('hidden')) return;
    const now = getEffectiveNow();
    const sig = currentRows.map(({ course }) => (isCourseCompleted(course, now) ? '1' : '0')).join('');
    if (sig !== lastCompletionSignature) {
      renderScheduleRows(true);
    }
  }, 60000);

  downloadPngBtn.addEventListener('click', handleDownloadPng);
  downloadPdfBtn.addEventListener('click', handleDownloadPdf);
  printBtn.addEventListener('click', () => window.print());

  // Meme Popup Audio & Close Listeners
  if (notFoundAudio) {
    notFoundAudio.addEventListener('ended', () => {
      closeNotFoundPopup();
    });
    notFoundAudio.addEventListener('error', () => {
      memeFallbackTimer = setTimeout(closeNotFoundPopup, 4500);
    });
  }

  memePlayFallbackBtn.addEventListener('click', () => {
    if (!notFoundAudio) return;
    memePlayFallbackBtn.classList.add('hidden');
    notFoundAudio.currentTime = 0;
    notFoundAudio.play().catch(() => {});
  });

  memeCloseBtn.addEventListener('click', closeNotFoundPopup);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !notFoundModal.classList.contains('hidden')) {
      closeNotFoundPopup();
    }
  });

  // Initialize from URL ?id=... if present, else stay on Navy Portal Home
  const params = new URLSearchParams(window.location.search);
  const initialId = toEnglishDigits(params.get('id') || '').trim();
  if (initialId && DATA.students[initialId]) {
    selectStudentByCode(initialId);
  } else {
    applyTheme('portal');
  }
})();

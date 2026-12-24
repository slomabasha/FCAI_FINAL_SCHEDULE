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
  const scheduleBody = document.getElementById('scheduleBody');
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
    currentStudent = null;
    currentRows = [];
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

    renderScheduleRows();

    portalView.classList.add('hidden');
    resultView.classList.remove('hidden');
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

  function renderScheduleRows() {
    const showSeat = showSeatToggle.checked;
    scheduleBody.innerHTML = currentRows
      .map(({ course, exam }) => {
        const seatHtml = showSeat && exam.seat
          ? `<span class="room-seat">رقم الكشف: ${exam.seat}</span>`
          : '';
        return `
          <tr>
            <td class="cell-date">${course.date}</td>
            <td class="cell-day">${course.day}</td>
            <td class="cell-time">${course.time}</td>
            <td class="cell-subject"><span>${course.subject}</span></td>
            <td class="cell-room" dir="rtl">
              <span class="room-main">${exam.room}</span>
              ${seatHtml}
            </td>
          </tr>
        `;
      })
      .join('');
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

    // 4. Table Rows (alternating department rowAlt & white)
    curY += theadH;
    currentRows.forEach(({ course, exam }, idx) => {
      ctx.fillStyle = idx % 2 === 0 ? theme.rowAlt : '#FFFFFF';
      ctx.fillRect(x0, curY, cardW, rowH);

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

      // EXAM ROOM (Arabic RTL)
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
    if (currentStudent) renderScheduleRows();
  });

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

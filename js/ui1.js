const App = {
  currentSection: 'personal',
  currentEditingId: null,
  _appStarted: false,
  _undoDraft: null,
  _undoId: null,
  _undoTimer: null,

  initLock() {
    const lockScreen = document.getElementById('lockScreen');
    const setupFields = document.getElementById('lockSetupFields');
    const loginInput = document.getElementById('loginPassword');
    const recoveryInput = document.getElementById('recoveryKeyInput');
    const btn = document.getElementById('btnUnlock');
    const resetBtn = document.getElementById('btnResetLock');
    const useRecoveryBtn = document.getElementById('btnUseRecovery');
    const err = document.getElementById('lockError');
    const sub = document.getElementById('lockSubtitle');
    const hasAuth = CryptoAuth.hasAuth();
    let recoveryMode = false;

    if (hasAuth) {
      setupFields.style.display = 'none';
      loginInput.style.display = '';
      recoveryInput.style.display = 'none';
      resetBtn.style.display = '';
      if (useRecoveryBtn) useRecoveryBtn.style.display = '';
      sub.textContent = 'أدخل كلمة المرور للدخول إلى ملفاتك';
      btn.textContent = 'فتح التطبيق';
    } else {
      setupFields.style.display = '';
      loginInput.style.display = 'none';
      recoveryInput.style.display = 'none';
      resetBtn.style.display = 'none';
      if (useRecoveryBtn) useRecoveryBtn.style.display = 'none';
      sub.textContent = 'أنشئ كلمة مرور لحماية ملفاتك (لا تنساها)';
      btn.textContent = 'إنشاء وحماية التطبيق';
    }

    lockScreen.classList.add('open');

    const showRecovery = (rk) => {
      try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(rk); } catch (e) {}
      prompt('⚠️ مفتاح الاسترداد (يظهر مرة واحدة فقط). احفظه في مكان آمن ولا تشاركه:\n(إن أمكن تم نسخه إلى الحافظة)', rk);
    };

    resetBtn.onclick = async () => {
      if (!confirm('سيتم مسح كلمة المرور وجميع البيانات نهائياً. هل أنت متأكد؟')) return;
      if (!confirm('تأكيد أخير: لا يمكن التراجع عن مسح البيانات. متابعة؟')) return;
      await CryptoAuth.reset();
      await Storage.wipeAll();
      location.reload();
    };

    if (useRecoveryBtn) {
      useRecoveryBtn.onclick = () => {
        if (!CryptoAuth.hasAuth()) return;
        recoveryMode = !recoveryMode;
        err.textContent = '';
        if (recoveryMode) {
          setupFields.style.display = 'none';
          loginInput.style.display = 'none';
          recoveryInput.style.display = '';
          useRecoveryBtn.textContent = '↩️ العودة إلى كلمة المرور';
          sub.textContent = 'أدخل مفتاح الاسترداد لفتح التطبيق';
          btn.textContent = 'فتح باستخدام مفتاح الاسترداد';
        } else {
          loginInput.style.display = '';
          recoveryInput.style.display = 'none';
          useRecoveryBtn.textContent = '🔑 استخدام مفتاح الاسترداد';
          sub.textContent = 'أدخل كلمة المرور للدخول إلى ملفاتك';
          btn.textContent = 'فتح التطبيق';
        }
      };
    }

    btn.onclick = async () => {
      err.textContent = '';
      if (!CryptoAuth.isSupported()) {
        err.textContent = 'التشفير غير متاح هنا. افتح الرابط في تطبيق Chrome مباشرة.';
        return;
      }
      try {
        btn.disabled = true;
        let res = null;

        if (!CryptoAuth.hasAuth()) {
          const p1 = document.getElementById('newPassword').value.trim();
          const p2 = document.getElementById('confirmPassword').value.trim();
          if (p1.length < 4) throw new Error('كلمة المرور يجب أن تكون 4 أحرف على الأقل');
          if (p1 !== p2) throw new Error('كلمتا المرور غير متطابقتين');
          btn.textContent = 'جاري الإعداد...';
          res = await CryptoAuth.setup(p1);
        } else if (recoveryMode) {
          const rk = recoveryInput.value.trim();
          if (!rk) throw new Error('أدخل مفتاح الاسترداد');
          btn.textContent = 'جاري التحقق...';
          res = await CryptoAuth.loginWithRecovery(rk);
        } else {
          const pwd = loginInput.value.trim();
          if (!pwd) throw new Error('أدخل كلمة المرور');
          btn.textContent = 'جاري التحقق...';
          res = await CryptoAuth.login(pwd);
        }

        if (res && res.recoveryKey) showRecovery(res.recoveryKey);

        btn.textContent = 'جاري تحميل البيانات...';
        await Storage.init();

        lockScreen.classList.remove('open');
        btn.disabled = false;
        if (!this._appStarted) { this._appStarted = true; this.startApp(); }
      } catch (e) {
        btn.disabled = false;
        if (!CryptoAuth.hasAuth()) btn.textContent = 'إنشاء وحماية التطبيق';
        else if (recoveryMode) btn.textContent = 'فتح باستخدام مفتاح الاسترداد';
        else btn.textContent = 'فتح التطبيق';
        err.textContent = e.message || 'حدث خطأ';
      }
    };
  },

  startApp() {
    this.renderSidebar();
    this.showSection('personal');
    this.bindEvents();
  },

  renderSidebar() {
    const nav = document.getElementById('sectionsNav');
    nav.innerHTML = Object.values(SCHEMAS).map(s => `
      <button class="nav-item" data-section="${s.id}">
        <span class="nav-icon">${s.icon}</span>
        <span class="nav-label">${s.title}</span>
        <span class="nav-count" id="count_${s.id}">0</span>
      </button>
    `).join('');
    nav.querySelectorAll('.nav-item').forEach(btn => {
      btn.addEventListener('click', () => this.showSection(btn.dataset.section));
    });
  },

  bindEvents() {
    document.getElementById('btnAdd').addEventListener('click', () => this.openForm());
    document.getElementById('btnSaveForm').addEventListener('click', () => this.saveForm());
    document.getElementById('btnCancelForm').addEventListener('click', () => this.cancelForm());
    document.getElementById('btnCloseModal').addEventListener('click', () => this.cancelForm());
    document.getElementById('btnPrintAll').addEventListener('click', () => this.exportPDF());
    document.getElementById('formModal').addEventListener('click', (e) => {
      if (e.target.id === 'formModal') this.cancelForm();
    });
    document.getElementById('searchInput').addEventListener('input', () => this.renderSection());
    document.getElementById('btnBackup').addEventListener('click', () => this.backup());
    document.getElementById('btnRestore').addEventListener('click', () => this.restore());
    document.getElementById('btnLock').addEventListener('click', () => {
      if (confirm('سيتم قفل التطبيق. متابعة؟')) location.reload();
    });
    document.getElementById('btnUndoCancel').addEventListener('click', () => {
      if (!this._undoDraft) return;
      const draft = this._undoDraft;
      const id = this._undoId;
      this._undoDraft = null;
      this._undoId = null;
      document.getElementById('undoToast').classList.remove('show');
      clearTimeout(this._undoTimer);
      this.renderFormWithData(draft, id);
    });
    const form = document.getElementById('dynamicForm');
    form.addEventListener('click', (e) => {
      const listAdd = e.target.closest('[data-list-add]');
      if (listAdd) { this.addListRow(listAdd.dataset.listAdd); this.renumberAll(); this.updateReport(); return; }
      if (e.target.closest('.dyn-remove')) {
        const row = e.target.closest('.dyn-row');
        if (row) row.remove();
        this.renumberAll(); this.updateReport(); return;
      }
      const grpAdd = e.target.closest('[data-group-add]');
      if (grpAdd) { this.addGroupRow(grpAdd.dataset.groupAdd); this.renumberAll(); this.updateReport(); return; }
      if (e.target.closest('.group-remove')) {
        const row = e.target.closest('.group-row');
        if (row) row.remove();
        this.renumberAll(); this.updateReport(); return;
      }
      const locTop = e.target.closest('[data-coords-locate]');
      if (locTop) {
        const input = form.querySelector(`[data-field="${locTop.dataset.coordsLocate}"]`);
        this.locateCoordInput(input); return;
      }
      const openTop = e.target.closest('[data-coords-open]');
      if (openTop) {
        const input = form.querySelector(`[data-field="${openTop.dataset.coordsOpen}"]`);
        this.openMapForInput(input); return;
      }
      const locSub = e.target.closest('[data-coords-locate-sub]');
      if (locSub) {
        const input = locSub.closest('.group-row')?.querySelector(`[data-sub="${locSub.dataset.coordsLocateSub}"]`);
        this.locateCoordInput(input); return;
      }
      const openSub = e.target.closest('[data-coords-open-sub]');
      if (openSub) {
        const input = openSub.closest('.group-row')?.querySelector(`[data-sub="${openSub.dataset.coordsOpenSub}"]`);
        this.openMapForInput(input); return;
      }
      if (e.target.id === 'btnCopyReport') { this.copyReport(); return; }
    });
    form.addEventListener('input', () => { this.updateConditional(); this.updateReport(); });
    form.addEventListener('change', () => { this.updateConditional(); this.updateReport(); });
  },

  showSection(id) {
    this.currentSection = id;
    document.getElementById('searchInput').value = '';
    document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.section === id));
    this.renderSection();
  },

  esc(str) {
    return String(str).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  },

  highlight(text, query) {
    const escaped = this.esc(text);
    const qEsc = this.esc(query).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return escaped.replace(new RegExp(`(${qEsc})`, 'gi'), '<mark>$1</mark>');
  },

  isFieldFilled(field, record) {
    if (field.type === 'report') return false;
    const v = record.data ? record.data[field.key] : undefined;
    if (field.type === 'list') return Array.isArray(v) && v.some(x => String(x || '').trim() !== '');
    if (field.type === 'group') return Array.isArray(v) && v.some(o => Object.values(o || {}).some(x => String(x || '').trim() !== ''));
    return v !== undefined && v !== null && String(v).trim() !== '';
  },

  getDisplayValue(field, record) {
    const v = record.data ? record.data[field.key] : undefined;
    if (field.type === 'list') {
      if (!Array.isArray(v)) return '';
      return v.filter(x => String(x || '').trim() !== '').map(x => String(x)).join('، ');
    }
    if (field.type === 'group') {
      if (!Array.isArray(v)) return '';
      return v.map(item => {
        const parts = [];
        field.template.forEach(sf => {
          const val = item ? item[sf.key] : '';
          if (val && String(val).trim() !== '') parts.push(`${sf.label}: ${val}`);
        });
        return parts.join('، ');
      }).filter(Boolean).join(' | ');
    }
    if (field.type === 'report') return record.data.autoReport || '';
    if (v === undefined || v === null) return '';
    return String(v).trim();
  },

  computePercent(schema, record) {
    const fieldsForCompletion = schema.fields.filter(f => f.type !== 'report');
    const total = fieldsForCompletion.length;
    const filled = fieldsForCompletion.filter(f => this.isFieldFilled(f, record)).length;
    return total ? Math.round((filled / total) * 100) : 100;
  },

  renderStats(schema, records) {
    const bar = document.getElementById('statsBar');
    if (!records.length) { bar.innerHTML = ''; return; }
    const total = records.length;
    const percents = records.map(r => this.computePercent(schema, r));
    const avg = Math.round(percents.reduce((a, b) => a + b, 0) / total);
    const complete = percents.filter(p => p === 100).length;
    const incomplete = total - complete;
    const fieldsForCompletion = schema.fields.filter(f => f.type !== 'report');
    const totalFieldsAll = fieldsForCompletion.length * total;
    const filledAll = records.reduce((sum, r) => sum + fieldsForCompletion.filter(f => this.isFieldFilled(f, r)).length, 0);
    const overallPercent = totalFieldsAll ? Math.round((filledAll / totalFieldsAll) * 100) : 0;
    bar.innerHTML = `
      <div class="stat-card blue"><span class="stat-value">${total}</span><span class="stat-label">إجمالي السجلات</span></div>
      <div class="stat-card"><span class="stat-value">${avg}%</span><span class="stat-label">متوسط اكتمال السجل</span></div>
      <div class="stat-card green"><span class="stat-value">${complete}</span><span class="stat-label">سجلات مكتملة 100%</span></div>
      <div class="stat-card red"><span class="stat-value">${incomplete}</span><span class="stat-label">سجلات ناقصة</span></div>
      <div class="stat-card blue"><span class="stat-value">${overallPercent}%</span><span class="stat-label">نسبة اكتمال البيانات الكلية</span></div>
    `;
  },

  renderSection() {
    const query = document.getElementById('searchInput').value.trim();
    const btnAdd = document.getElementById('btnAdd');
    const btnPrintAll = document.getElementById('btnPrintAll');
    btnAdd.style.display = query ? 'none' : '';
    btnPrintAll.style.display = query ? 'none' : '';
    if (query) { document.getElementById('statsBar').innerHTML = ''; this.renderSearchResults(query); return; }
    const schema = SCHEMAS[this.currentSection];
    const records = Storage.getAll(this.currentSection);
    document.getElementById('sectionTitle').textContent = schema.title;
    document.getElementById('sectionIcon').textContent = schema.icon;
    this.updateCounts();
    this.renderStats(schema, records);
    const container = document.getElementById('recordsList');
    if (records.length === 0) {
      container.innerHTML = `<div class="empty-state"><div class="empty-icon">📭</div><p>لا توجد سجلات في هذا القسم بعد</p><button class="btn btn-primary" id="emptyAddBtn">➕ إضافة أول سجل</button></div>`;
      document.getElementById('emptyAddBtn').addEventListener('click', () => this.openForm());
      return;
    }
    container.innerHTML = records.map(rec => this.renderRecordCard(schema, rec)).join('');
    container.querySelectorAll('.record-card').forEach(card => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('.card-action')) return;
        this.openForm(card.dataset.id);
      });
    });
    container.querySelectorAll('.btn-edit').forEach(b => b.addEventListener('click', (e) => { e.stopPropagation(); this.openForm(b.dataset.id); }));
    container.querySelectorAll('.btn-print').forEach(b => b.addEventListener('click', (e) => { e.stopPropagation(); this.exportPDF(b.dataset.id); }));
    container.querySelectorAll('.btn-delete').forEach(b => b.addEventListener('click', (e) => { e.stopPropagation(); this.confirmDelete(b.dataset.id); }));
  },

  renderRecordCard(schema, record) {
    const primary = schema.fields.find(f => f.required) || schema.fields[0];
    const title = record.data[primary.key] || 'سجل بدون عنوان';
    const percent = this.computePercent(schema, record);
    const isComplete = percent === 100;
    const previewFields = schema.fields
      .filter(f => !f.sensitive && f.type !== 'report' && f.key !== primary.key && this.isFieldFilled(f, record))
      .slice(0, 3);
    return `
      <div class="record-card ${isComplete ? 'complete' : ''}" data-id="${record.id}">
        <div class="card-header">
          <h3 class="card-title">${this.esc(title)}</h3>
          <div class="card-actions">
            <button class="card-action btn-print" data-id="${record.id}" title="طباعة / PDF">🖨️</button>
            <button class="card-action btn-edit" data-id="${record.id}" title="تعديل">✏️</button>
            <button class="card-action btn-delete" data-id="${record.id}" title="حذف">🗑️</button>
          </div>
        </div>
        <div class="card-body">
          ${previewFields.map(f => `<div class="preview-row"><span class="preview-label">${f.label}:</span> ${this.esc(this.getDisplayValue(f, record))}</div>`).join('')}
        </div>
        <div class="card-footer">
          <div class="completion-bar"><div class="completion-fill" style="width:${percent}%"></div></div>
          <span class="completion-text">${percent}%</span>
        </div>
      </div>`;
  },

  renderSearchResults(query) {
    document.getElementById('sectionTitle').textContent = `نتائج البحث: "${query}"`;
    document.getElementById('sectionIcon').textContent = '🔍';
    const q = query.toLowerCase();
    const results = [];
    Object.values(SCHEMAS).forEach(schema => {
      Storage.getAll(schema.id).forEach(rec => {
        const matches = schema.fields.filter(f => {
          if (f.sensitive || f.type === 'report') return false;
          const text = this.getDisplayValue(f, rec);
          return text && text.toLowerCase().includes(q);
        });
        if (matches.length > 0) results.push({ schema, record: rec, matches });
      });
    });
    const container = document.getElementById('recordsList');
    if (results.length === 0) {
      container.innerHTML = `<div class="empty-state"><div class="empty-icon">🔍</div><p>لا توجد نتائج مطابقة لـ "${this.esc(query)}"</p></div>`;
      return;
    }
    container.innerHTML = results.map(r => {
      const { schema, record, matches } = r;
      const primary = schema.fields.find(f => f.required) || schema.fields[0];
      const title = record.data[primary.key] || 'سجل';
      return `<div class="record-card" data-section="${schema.id}" data-id="${record.id}"><div class="card-section-badge">${schema.icon} ${schema.title}</div><h3 class="card-title">${this.esc(title)}</h3><div class="card-body">${matches.slice(0, 3).map(f => `<div class="preview-row"><span class="preview-label">${f.label}:</span> ${this.highlight(this.getDisplayValue(f, record), query)}</div>`).join('')}</div></div>`;
    }).join('');
    container.querySelectorAll('.record-card').forEach(card => {
      card.addEventListener('click', () => {
        const sec = card.dataset.section;
        const id = card.dataset.id;
        document.getElementById('searchInput').value = '';
        this.showSection(sec);
        this.openForm(id);
      });
    });
  }
};

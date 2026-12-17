const App = {
  currentSection: 'personal',
  currentEditingId: null,
  _appStarted: false,

  async initLock() {
    await Storage.init();

    const lockScreen = document.getElementById('lockScreen');
    const setupFields = document.getElementById('lockSetupFields');
    const loginInput = document.getElementById('loginPassword');
    const btn = document.getElementById('btnUnlock');
    const resetBtn = document.getElementById('btnResetLock');
    const err = document.getElementById('lockError');
    const sub = document.getElementById('lockSubtitle');

    const hasAuth = CryptoAuth.hasAuth();

    if (hasAuth) {
      setupFields.style.display = 'none';
      loginInput.style.display = '';
      resetBtn.style.display = '';
      sub.textContent = 'أدخل كلمة المرور للدخول إلى ملفاتك';
      btn.textContent = 'فتح التطبيق';
    } else {
      setupFields.style.display = '';
      loginInput.style.display = 'none';
      resetBtn.style.display = 'none';
      sub.textContent = 'أنشئ كلمة مرور لحماية ملفاتك (لا تنساها)';
      btn.textContent = 'إنشاء وحماية التطبيق';
    }

    lockScreen.classList.add('open');

    resetBtn.onclick = async () => {
      if (!confirm('سيتم مسح كلمة المرور الحالية. الحقول المشفّرة سابقاً لن تُقرأ إلا إذا كانت فارغة. متابعة؟')) return;
      await CryptoAuth.reset();
      location.reload();
    };

    btn.onclick = async () => {
      err.textContent = '';
      try {
        btn.disabled = true;
        if (CryptoAuth.hasAuth()) {
          const pwd = loginInput.value.trim();
          if (!pwd) throw new Error('أدخل كلمة المرور');
          btn.textContent = 'جاري التحقق...';
          await CryptoAuth.login(pwd);
        } else {
          const p1 = document.getElementById('newPassword').value.trim();
          const p2 = document.getElementById('confirmPassword').value.trim();
          if (p1.length < 4) throw new Error('كلمة المرور يجب أن تكون 4 أحرف على الأقل');
          if (p1 !== p2) throw new Error('كلمتا المرور غير متطابقتين');
          btn.textContent = 'جاري الإعداد...';
          await CryptoAuth.setup(p1);
        }

        lockScreen.classList.remove('open');
        btn.disabled = false;
        if (!this._appStarted) {
          this._appStarted = true;
          this.startApp();
        }
      } catch (e) {
        btn.disabled = false;
        btn.textContent = CryptoAuth.hasAuth() ? 'فتح التطبيق' : 'إنشاء وحماية التطبيق';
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
    document.getElementById('btnCancelForm').addEventListener('click', () => this.closeForm());
    document.getElementById('btnCloseModal').addEventListener('click', () => this.closeForm());
    document.getElementById('btnPrintAll').addEventListener('click', () => this.exportPDF());

    document.getElementById('formModal').addEventListener('click', (e) => {
      if (e.target.id === 'formModal') this.closeForm();
    });

    document.getElementById('searchInput').addEventListener('input', () => this.renderSection());
    document.getElementById('btnBackup').addEventListener('click', () => this.backup());
    document.getElementById('btnRestore').addEventListener('click', () => this.restore());

    document.getElementById('btnLock').addEventListener('click', () => {
      if (confirm('سيتم قفل التطبيق. متابعة؟')) location.reload();
    });
  },

  showSection(id) {
    this.currentSection = id;
    document.getElementById('searchInput').value = '';
    document.querySelectorAll('.nav-item').forEach(b =>
      b.classList.toggle('active', b.dataset.section === id));
    this.renderSection();
  },

  computePercent(schema, record) {
    const total = schema.fields.length;
    const filled = schema.fields.filter(f => {
      const v = record.data[f.key];
      return v !== undefined && v !== null && String(v).trim() !== '';
    }).length;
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

    const totalFieldsAll = schema.fields.length * total;
    const filledAll = records.reduce((sum, r) =>
      sum + schema.fields.filter(f => {
        const v = r.data[f.key];
        return v !== undefined && v !== null && String(v).trim() !== '';
      }).length, 0);
    const overallPercent = totalFieldsAll
      ? Math.round((filledAll / totalFieldsAll) * 100)
      : 0;

    bar.innerHTML = `
      <div class="stat-card blue">
        <span class="stat-value">${total}</span>
        <span class="stat-label">إجمالي السجلات</span>
      </div>
      <div class="stat-card">
        <span class="stat-value">${avg}%</span>
        <span class="stat-label">متوسط اكتمال السجل</span>
      </div>
      <div class="stat-card green">
        <span class="stat-value">${complete}</span>
        <span class="stat-label">سجلات مكتملة 100%</span>
      </div>
      <div class="stat-card red">
        <span class="stat-value">${incomplete}</span>
        <span class="stat-label">سجلات ناقصة</span>
      </div>
      <div class="stat-card blue">
        <span class="stat-value">${overallPercent}%</span>
        <span class="stat-label">نسبة اكتمال البيانات الكلية</span>
      </div>
    `;
  },

  renderSection() {
    const query = document.getElementById('searchInput').value.trim();
    const btnAdd = document.getElementById('btnAdd');
    const btnPrintAll = document.getElementById('btnPrintAll');
    btnAdd.style.display = query ? 'none' : '';
    btnPrintAll.style.display = query ? 'none' : '';

    if (query) {
      document.getElementById('statsBar').innerHTML = '';
      this.renderSearchResults(query);
      return;
    }

    const schema = SCHEMAS[this.currentSection];
    const records = Storage.getAll(this.currentSection);

    document.getElementById('sectionTitle').textContent = schema.title;
    document.getElementById('sectionIcon').textContent = schema.icon;
    this.updateCounts();
    this.renderStats(schema, records);

    const container = document.getElementById('recordsList');

    if (records.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">📭</div>
          <p>لا توجد سجلات في هذا القسم بعد</p>
          <button class="btn btn-primary" id="emptyAddBtn">➕ إضافة أول سجل</button>
        </div>`;
      document.getElementById('emptyAddBtn')
        .addEventListener('click', () => this.openForm());
      return;
    }

    container.innerHTML = records.map(rec => this.renderRecordCard(schema, rec)).join('');

    container.querySelectorAll('.record-card').forEach(card => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('.card-action')) return;
        this.openForm(card.dataset.id);
      });
    });
    container.querySelectorAll('.btn-edit').forEach(b => {
      b.addEventListener('click', (e) => { e.stopPropagation(); this.openForm(b.dataset.id); });
    });
    container.querySelectorAll('.btn-print').forEach(b => {
      b.addEventListener('click', (e) => { e.stopPropagation(); this.exportPDF(b.dataset.id); });
    });
    container.querySelectorAll('.btn-delete').forEach(b => {
      b.addEventListener('click', (e) => { e.stopPropagation(); this.confirmDelete(b.dataset.id); });
    });
  },

  renderRecordCard(schema, record) {
    const primary = schema.fields.find(f => f.required) || schema.fields[0];
    const title = record.data[primary.key] || 'سجل بدون عنوان';
    const percent = this.computePercent(schema, record);
    const isComplete = percent === 100;

    const previewFields = schema.fields
      .filter(f => !f.sensitive && f.key !== primary.key &&
        record.data[f.key] !== undefined && record.data[f.key] !== null &&
        String(record.data[f.key]).trim() !== '')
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
          ${previewFields.map(f => `
            <div class="preview-row">
              <span class="preview-label">${f.label}:</span>
              ${this.esc(String(record.data[f.key]))}
            </div>`).join('')}
        </div>
        <div class="card-footer">
          <div class="completion-bar">
            <div class="completion-fill" style="width:${percent}%"></div>
          </div>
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
        const matches = schema.fields.filter(f =>
          !f.sensitive && rec.data[f.key] &&
          String(rec.data[f.key]).toLowerCase().includes(q)
        );
        if (matches.length > 0) results.push({ schema, record: rec, matches });
      });
    });

    const container = document.getElementById('recordsList');

    if (results.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">🔍</div>
          <p>لا توجد نتائج مطابقة لـ "${this.esc(query)}"</p>
        </div>`;
      return;
    }

    container.innerHTML = results.map(r => {
      const { schema, record, matches } = r;
      const primary = schema.fields.find(f => f.required) || schema.fields[0];
      const title = record.data[primary.key] || 'سجل';

      return `
        <div class="record-card" data-section="${schema.id}" data-id="${record.id}">
          <div class="card-section-badge">${schema.icon} ${schema.title}</div>
          <h3 class="card-title">${this.esc(title)}</h3>
          <div class="card-body">
            ${matches.slice(0, 3).map(f => `
              <div class="preview-row">
                <span class="preview-label">${f.label}:</span>
                ${this.highlight(String(record.data[f.key]), query)}
              </div>`).join('')}
          </div>
        </div>`;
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
  },

  async openForm(id = null) {
    const schema = SCHEMAS[this.currentSection];
    this.currentEditingId = id;
    const record = id ? Storage.get(this.currentSection, id) : null;

    const data = {};
    if (record) {
      for (const f of schema.fields) {
        let val = record.data[f.key] ?? '';
        if (f.sensitive && typeof val === 'string' && val.startsWith('ENC:')) {
          try {
            val = await CryptoAuth.decryptText(val);
          } catch (e) {
            val = '';
            console.error('تعذر فك تشفير الحقل:', f.key, e);
          }
        }
        data[f.key] = val;
      }
    }

    document.getElementById('modalTitle').textContent = id ? 'تعديل السجل' : 'إضافة سجل جديد';
    document.getElementById('modalSection').textContent = schema.title;

    const form = document.getElementById('dynamicForm');
    form.innerHTML = schema.fields.map(f => this.renderField(f, data[f.key])).join('');
    document.getElementById('formModal').classList.add('open');

    setTimeout(() => {
      const first = form.querySelector('input, select, textarea');
      if (first) first.focus();
    }, 100);
  },

  renderField(field, value = '') {
    const req = field.required ? '<span class="required">*</span>' : '';
    const val = value ?? '';
    const label = `<label class="form-label">${field.label}${req}</label>`;

    if (field.type === 'textarea') {
      return `<div class="form-group">${label}
        <textarea class="form-control" name="${field.key}" rows="3"
          placeholder="${field.placeholder || ''}">${this.esc(String(val))}</textarea>
      </div>`;
    }

    if (field.type === 'select') {
      return `<div class="form-group">${label}
        <select class="form-control" name="${field.key}">
          <option value="">— اختر —</option>
          ${field.options.map(o =>
            `<option value="${this.esc(o)}" ${o === val ? 'selected' : ''}>${this.esc(o)}</option>`
          ).join('')}
        </select>
      </div>`;
    }

    return `<div class="form-group">${label}
      <input class="form-control" type="${field.type}" name="${field.key}"
        value="${this.esc(String(val))}" placeholder="${field.placeholder || ''}">
    </div>`;
  },

  async saveForm() {
    const schema = SCHEMAS[this.currentSection];
    const form = document.getElementById('dynamicForm');
    const data = {};
    let valid = true;

    schema.fields.forEach(f => {
      const input = form.querySelector(`[name="${f.key}"]`);
      const value = input.value.trim();

      if (f.required && !value) { valid = false; input.classList.add('error'); }
      else input.classList.remove('error');
      data[f.key] = value;
    });

    if (!valid) { alert('يرجى ملء الحقول المطلوبة (المُعلّمة بـ *)'); return; }

    const btnSave = document.getElementById('btnSaveForm');
    btnSave.disabled = true;
    const oldText = btnSave.textContent;
    btnSave.textContent = 'جاري الحفظ...';

    try {
      for (const f of schema.fields) {
        if (f.sensitive && data[f.key] !== '') {
          data[f.key] = await CryptoAuth.encryptText(data[f.key]);
        }
      }

      if (this.currentEditingId) {
        await Storage.update(this.currentSection, this.currentEditingId, data);
      } else {
        await Storage.add(this.currentSection, data);
      }

      this.closeForm();
      this.renderSection();
    } catch (e) {
      alert('حدث خطأ أثناء التشفير: ' + (e.message || e));
    } finally {
      btnSave.disabled = false;
      btnSave.textContent = oldText;
    }
  },

  closeForm() {
    document.getElementById('formModal').classList.remove('open');
    this.currentEditingId = null;
  },

  async confirmDelete(id) {
    if (!confirm('هل أنت متأكد من حذف هذا السجل؟ لا يمكن التراجع.')) return;
    await Storage.remove(this.currentSection, id);
    this.renderSection();
  },

  updateCounts() {
    Object.keys(SCHEMAS).forEach(id => {
      const el = document.getElementById(`count_${id}`);
      if (el) el.textContent = Storage.getAll(id).length;
    });
  },

  backup() {
    const json = Storage.export();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const date = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `pfm_backup_${date}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  },

  restore() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = (e) => {
      const file = e.target.files[0];
      if (!file) return;
      if (!confirm('سيتم استبدال جميع البيانات الحالية. هل تريد المتابعة؟')) return;

      const reader = new FileReader();
      reader.onload = async (ev) => {
        try {
          await Storage.import(ev.target.result);
          alert('✅ تمت الاستعادة بنجاح');
          this.showSection(this.currentSection);
        } catch (err) {
          alert('❌ خطأ: ' + err.message);
        }
      };
      reader.readAsText(file);
    };
    input.click();
  },

  exportPDF(recordId = null) {
    const schema = SCHEMAS[this.currentSection];
    let records;

    if (recordId) {
      const one = Storage.get(this.currentSection, recordId);
      records = one ? [one] : [];
    } else {
      records = Storage.getAll(this.currentSection);
    }

    if (records.length === 0) { alert('لا توجد سجلات للتصدير.'); return; }

    const now = new Date();
    const dateStr = now.toLocaleDateString('ar-EG') + ' - ' + now.toLocaleTimeString('ar-EG');

    const html = records.map(rec => {
      const primary = schema.fields.find(f => f.required) || schema.fields[0];
      const title = rec.data[primary.key] || 'سجل بدون عنوان';
      const rows = schema.fields.map(f => {
        const v = rec.data[f.key];
        let display = (v !== undefined && v !== null && String(v).trim() !== '')
          ? this.esc(String(v)) : '—';
        if (f.sensitive && typeof v === 'string' && v.startsWith('ENC:')) {
          display = '(مشفر)';
        }
        return `<tr><td>${this.esc(f.label)}</td><td>${display}</td></tr>`;
      }).join('');

      return `
        <div class="print-record">
          <div class="print-header">
            <h1>PersonalFilesManager</h1>
            <p>${this.esc(schema.title)} — ${this.esc(title)}</p>
            <p>تاريخ التصدير: ${this.esc(dateStr)}</p>
          </div>
          <table class="print-table">${rows}</table>
          <div class="print-footer">نظام إدارة الملفات الشخصية والتوثيق الإلكتروني</div>
        </div>`;
    }).join('');

    document.getElementById('printArea').innerHTML = html;
    setTimeout(() => window.print(), 200);
  },

  esc(str) {
    return String(str).replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  },

  highlight(text, query) {
    const escaped = this.esc(text);
    const qEsc = this.esc(query).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return escaped.replace(new RegExp(`(${qEsc})`, 'gi'), '<mark>$1</mark>');
  }
};

document.addEventListener('DOMContentLoaded', () => App.initLock());

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js')
      .then(() => console.log('✅ Service Worker جاهز'))
      .catch((e) => console.warn('⚠️ Service Worker لم يُسجَّل:', e));
  });
  }

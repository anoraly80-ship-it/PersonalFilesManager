(function(){
  const SCHEMA = SCHEMAS.personal;
  const fields = SCHEMA.fields;

  // الأيقونات
  SCHEMA.icon = '🗃️';
  const style = document.createElement('style');
  style.textContent = `
    .brand-icon, .section-icon, .nav-icon { filter: grayscale(1) brightness(0); }
    .folder-bar { display: flex; gap: 8px; align-items: center; margin-bottom: 12px; flex-wrap: wrap; }
  `;
  document.head.appendChild(style);

  // إلغاء إجبارية كل الحقول
  fields.forEach(f => { delete f.required; if (f.template) f.template.forEach(sf => delete sf.required); });

  function insertAfter(key, arr) {
    let idx = fields.findIndex(f => f.key === key);
    if (idx === -1) idx = fields.length - 1;
    fields.splice(idx + 1, 0, ...arr);
  }
  function insertBefore(key, arr) {
    let idx = fields.findIndex(f => f.key === key);
    if (idx === -1) idx = fields.length;
    fields.splice(idx, 0, ...arr);
  }

  // العسكرية والصحية
  insertAfter('currentPartyOrientation', [
    { key: 'militaryNumber', label: 'الرقم العسكري', type: 'text', box: 'المعلومات العسكرية' },
    { key: 'militaryRank', label: 'الرتبة العسكرية', type: 'text', half: true, box: 'المعلومات العسكرية' },
    { key: 'militaryWork', label: 'العمل العسكري', type: 'text', half: true, box: 'المعلومات العسكرية' },
    { key: 'healthStatus', label: 'الحالة الصحية', type: 'textarea', box: 'الحالة الصحية' },
    { key: 'bloodType', label: 'فصيلة الدم', type: 'select', options: ['A+','A-','B+','B-','AB+','AB-','O+','O-'], box: 'الحالة الصحية' }
  ]);

  // الرقم التعريفي
  insertAfter('phones', [
    { key: 'identificationNumber', label: 'الرقم التعريفي', type: 'text', box: 'الجنسية والتواصل' }
  ]);

  // المجلد
  insertBefore('notes', [
    { key: 'folder', label: 'المجلد', type: 'text', box: 'التنظيم' }
  ]);

  // المستوى الدراسي داخل المؤهلات
  const q = fields.find(f => f.key === 'qualifications');
  if (q && q.template && !q.template.some(sf => sf.key === 'studyLevel')) {
    const lvlIdx = q.template.findIndex(sf => sf.key === 'level');
    const sf = { key: 'studyLevel', label: 'المستوى الدراسي', type: 'text', half: true };
    if (lvlIdx >= 0) q.template.splice(lvlIdx, 0, sf); else q.template.push(sf);
  }

  // نسخة أصلية من Storage.getAll قبل الفلترة
  const rawGetAll = Storage.getAll.bind(Storage);

  App.currentFolder = App.currentFolder || '';

  App.getStoredFolders = function() {
    try { return JSON.parse(localStorage.getItem('pfm_folders_v1') || '[]'); } catch(e) { return []; }
  };
  App.saveStoredFolders = function(list) { localStorage.setItem('pfm_folders_v1', JSON.stringify(list)); };
  App.getFolders = function() {
    const set = {};
    this.getStoredFolders().forEach(f => { const n = String(f||'').trim(); if (n) set[n] = true; });
    Object.keys(SCHEMAS).forEach(sec => {
      rawGetAll(sec).forEach(r => { const f = r.data ? r.data.folder : ''; const n = String(f||'').trim(); if (n) set[n] = true; });
    });
    return Object.keys(set).sort();
  };
  App.createFolder = function(name) {
    name = String(name || '').trim();
    if (!name) return '';
    const list = this.getStoredFolders();
    if (list.indexOf(name) === -1) { list.push(name); this.saveStoredFolders(list); }
    return name;
  };

  // حقل المجلد كقائمة منسدلة
  const origRenderField = App.renderField;
  App.renderField = function(field, value, opts) {
    if (field.key === 'folder') {
      const folders = this.getFolders();
      const cur = String(value || '');
      let optsHtml = `<option value="">— بدون مجلد —</option>`;
      folders.forEach(f => { optsHtml += `<option value="${this.esc(f)}" ${f === cur ? 'selected' : ''}>${this.esc(f)}</option>`; });
      optsHtml += `<option value="__new__">➕ إنشاء مجلد جديد...</option>`;
      const label = `<label class="form-label">${this.esc(field.label)}</label>`;
      return this.fieldWrap(field, `${label}<select class="form-control" data-field="folder">${optsHtml}</select>`);
    }
    return origRenderField.call(this, field, value, opts);
  };

  // تجاهل القيمة المؤقتة عند الحفظ
  const origCollect = App.collectFormData;
  App.collectFormData = function() {
    const data = origCollect.call(this);
    if (data.folder === '__new__') data.folder = '';
    return data;
  };

  // إضافة الحقول الجديدة للتقرير التلقائي
  const origReport = App.buildReport;
  App.buildReport = function(data) {
    let txt = origReport.call(this, data);
    const extra = [];
    if (data.identificationNumber) extra.push('الرقم التعريفي: ' + data.identificationNumber);
    if (data.militaryNumber) extra.push('الرقم العسكري: ' + data.militaryNumber);
    if (data.militaryRank) extra.push('الرتبة العسكرية: ' + data.militaryRank);
    if (data.militaryWork) extra.push('العمل العسكري: ' + data.militaryWork);
    if (data.healthStatus) extra.push('الحالة الصحية: ' + data.healthStatus);
    if (data.bloodType) extra.push('فصيلة الدم: ' + data.bloodType);
    if (Array.isArray(data.qualifications)) {
      data.qualifications.forEach((item, i) => {
        if (item && item.studyLevel) extra.push(`المستوى الدراسي (مؤهل ${i + 1}): ${item.studyLevel}`);
      });
    }
    if (extra.length) txt += '\n' + extra.join('\n');
    return txt;
  };

  // فلترة السجلات حسب المجلد
  Storage.getAll = function(sec) {
    let arr = rawGetAll(sec);
    if (sec === App.currentSection && App.currentFolder) {
      arr = arr.filter(r => String((r.data && r.data.folder) || '').trim() === App.currentFolder);
    }
    return arr;
  };

  // شريط المجلدات
  App.renderFolderBar = function() {
    let bar = document.getElementById('folderBar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'folderBar';
      bar.className = 'folder-bar';
      const stats = document.getElementById('statsBar');
      if (stats && stats.parentNode) stats.parentNode.insertBefore(bar, stats); else return;
    }
    const folders = this.getFolders();
    const cur = this.currentFolder || '';
    let html = `<label class="form-label" style="margin:0">المجلد:</label><select id="folderFilter" class="form-control" style="max-width:260px">`;
    html += `<option value="">📁 كل المجلدات</option>`;
    folders.forEach(f => { html += `<option value="${this.esc(f)}" ${f === cur ? 'selected' : ''}>📁 ${this.esc(f)}</option>`; });
    html += `</select>`;
    bar.innerHTML = html;
    const sel = document.getElementById('folderFilter');
    if (sel) sel.onchange = () => { this.currentFolder = sel.value; this.renderSection(); };
  };

  const origRenderSection = App.renderSection;
  App.renderSection = function() {
    const searchEl = document.getElementById('searchInput');
    const query = searchEl ? searchEl.value.trim() : '';
    if (query) this.currentFolder = '';
    origRenderSection.call(this);
    if (!query) this.renderFolderBar();
    else { const bar = document.getElementById('folderBar'); if (bar) bar.innerHTML = ''; }
    if (!query && this.currentFolder) {
      const emptyP = document.querySelector('#recordsList .empty-state p');
      if (emptyP) emptyP.textContent = 'لا توجد سجلات في هذا المجلد';
    }
  };

  const origShowSection = App.showSection;
  App.showSection = function(id) {
    this.currentFolder = '';
    return origShowSection.call(this, id);
  };

  const origRenderForm = App.renderFormWithData;
  App.renderFormWithData = function(data, id) {
    if (!id && this.currentFolder && !data.folder) data.folder = this.currentFolder;
    return origRenderForm.call(this, data, id);
  };

  // إنشاء مجلد جديد من داخل النموذج
  document.addEventListener('change', function(e) {
    const t = e.target;
    if (t && t.matches && t.matches('#dynamicForm [data-field="folder"]') && t.value === '__new__') {
      const name = prompt('اسم المجلد الجديد:');
      if (name && name.trim()) {
        const f = App.createFolder(name);
        const opt = document.createElement('option');
        opt.value = f; opt.textContent = f;
        const newOpt = t.querySelector('option[value="__new__"]');
        if (newOpt) t.insertBefore(opt, newOpt); else t.appendChild(opt);
        t.value = f;
        App.updateReport();
      } else t.value = '';
    }
  });

  // الاستيراد الجماعي
  App.openBulkImport = function() {
    const m = document.getElementById('bulkModal');
    if (!m) return;
    document.getElementById('bulkText').value = '';
    document.getElementById('bulkResult').textContent = '';
    m.classList.add('open');
  };
  App.closeBulkImport = function() {
    const m = document.getElementById('bulkModal');
    if (m) m.classList.remove('open');
  };
  App.doBulkImport = async function() {
    const raw = document.getElementById('bulkText').value.trim();
    if (!raw) { alert('الصق بيانات أولاً'); return; }
    const schema = SCHEMAS[this.currentSection];
    const lines = raw.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    const split = (line) => {
      if (line.indexOf('\t') >= 0) return line.split('\t');
      if (line.indexOf(';') >= 0) return line.split(';');
      if (line.indexOf('|') >= 0) return line.split('|');
      if (line.indexOf('،') >= 0) return line.split('،');
      if (line.indexOf(',') >= 0) return line.split(',');
      return [line];
    };
    const allFields = schema.fields.filter(f => f.type !== 'report');
    const map = {};
    allFields.forEach(f => {
      map[f.key.toLowerCase()] = f;
      if (f.label) map[f.label.trim().toLowerCase()] = f;
    });
    const findField = (txt) => {
      const c = String(txt || '').trim().toLowerCase();
      if (!c) return null;
      if (map[c]) return map[c];
      for (const f of allFields) if ((f.label || '').trim().toLowerCase() === c) return f;
      return null;
    };
    let headers = split(lines[0]).map(s => s.trim());
    let colFields = headers.map(findField);
    let dataLines;
    if (colFields.some(Boolean)) {
      dataLines = lines.slice(1);
    } else {
      const defaultKeys = ['fullName','phones','nationalIds','identificationNumber','militaryNumber','militaryRank','militaryWork','healthStatus','bloodType','birthDate','folder'];
      colFields = defaultKeys.map(k => allFields.find(f => f.key === k)).filter(Boolean);
      const firstCols = split(lines[0]).length;
      if (firstCols > colFields.length) {
        const used = {}; colFields.forEach(f => used[f.key] = true);
        const extra = allFields.filter(f => !used[f.key] && f.type !== 'group' && f.type !== 'list');
        for (let i = colFields.length; i < firstCols; i++) colFields.push(extra[i - colFields.length] || null);
      }
      dataLines = lines;
    }
    let count = 0;
    for (const line of dataLines) {
      const cells = split(line).map(s => s.trim());
      if (!cells.some(Boolean)) continue;
      const data = {};
      cells.forEach((cell, i) => {
        const f = colFields[i];
        if (!f || !cell) return;
        if (f.type === 'list') data[f.key] = cell.split(/[،,;|]/).map(x => x.trim()).filter(Boolean);
        else if (f.type !== 'group') data[f.key] = cell;
      });
      if (!Object.keys(data).length) continue;
      for (const f of schema.fields) {
        if (!f.sensitive) continue;
        if (f.type === 'list' && Array.isArray(data[f.key])) {
          data[f.key] = await Promise.all(data[f.key].map(v => v ? CryptoAuth.encryptText(v) : v));
        } else if (typeof data[f.key] === 'string' && data[f.key] !== '') {
          data[f.key] = await CryptoAuth.encryptText(data[f.key]);
        }
      }
      data.autoReport = this.buildReport(data);
      await Storage.add(this.currentSection, data);
      count++;
    }
    document.getElementById('bulkResult').textContent = '✅ تم استيراد ' + count + ' سجل';
    this.renderSection();
    this.updateCounts();
  };

  // إضافة الأزرار والنافذة تلقائياً
  function ensureUI() {
    const brand = document.querySelector('.brand-icon');
    if (brand) brand.textContent = '🗂️';

    const actions = document.querySelector('.header-actions');
    if (actions && !document.getElementById('btnBulkImport')) {
      const b = document.createElement('button');
      b.className = 'btn btn-outline';
      b.id = 'btnBulkImport';
      b.textContent = '📥 استيراد جماعي';
      actions.insertBefore(b, actions.firstChild);
      b.addEventListener('click', () => App.openBulkImport());
    }

    const footer = document.querySelector('.sidebar-footer');
    if (footer && !document.getElementById('btnFolders')) {
      const b = document.createElement('button');
      b.className = 'btn btn-outline btn-block';
      b.id = 'btnFolders';
      b.textContent = '📁 إنشاء مجلد';
      footer.appendChild(b);
      b.addEventListener('click', () => {
        const name = prompt('اسم المجلد الجديد:');
        if (name && name.trim()) { App.createFolder(name); App.renderSection(); }
      });
    }

    if (!document.getElementById('bulkModal')) {
      const div = document.createElement('div');
      div.className = 'modal';
      div.id = 'bulkModal';
      div.innerHTML = `
        <div class="modal-content">
          <div class="modal-header">
            <div>
              <h3>استيراد جماعي</h3>
              <p class="modal-section">الصق جدولاً من Excel/Word/نص. كل سطر = شخص. إن كان أول سطر عناوين الحقول (مثل: الاسم الكامل، رقم الهاتف، الرقم التعريفي...) سيتم التوزيع تلقائياً؛ وإلا سيتم اتباع الترتيب الافتراضي.</p>
            </div>
            <button class="modal-close" id="btnCloseBulk">✕</button>
          </div>
          <div class="modal-body">
            <textarea id="bulkText" class="form-control" rows="10" placeholder="مثال (مفصول بـ Tab أو ; أو ,):&#10;الاسم الكامل; رقم الهاتف; الرقم التعريفي; الرقم العسكري&#10;أحمد علي; 777123456; 12345; 98765"></textarea>
            <div id="bulkResult" style="margin-top:8px;font-weight:700"></div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-outline" id="btnCancelBulk">إلغاء</button>
            <button class="btn btn-primary" id="btnDoBulkImport">استيراد</button>
          </div>
        </div>`;
      document.body.appendChild(div);
      document.getElementById('btnCloseBulk').addEventListener('click', () => App.closeBulkImport());
      document.getElementById('btnCancelBulk').addEventListener('click', () => App.closeBulkImport());
      document.getElementById('btnDoBulkImport').addEventListener('click', () => App.doBulkImport());
      div.addEventListener('click', (e) => { if (e.target.id === 'bulkModal') App.closeBulkImport(); });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ensureUI);
  else ensureUI();
})();

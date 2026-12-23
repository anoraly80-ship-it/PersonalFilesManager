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
(function(){
  function ensureCache() {
    if (!Storage._cache) Storage._cache = {};
    if (!Storage._cache['__folders']) Storage._cache['__folders'] = [];
    return Storage._cache;
  }
  function newId() { return 'r_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8); }
  function norm(s) { return String(s == null ? '' : s).trim(); }

  App.getFolders = function() {
    if (!Storage._loaded) return [];
    const cache = ensureCache();
    if (!this._foldersMigrated) {
      this._foldersMigrated = true;
      try {
        const old = JSON.parse(localStorage.getItem('pfm_folders_v1') || '[]');
        if (Array.isArray(old) && old.length) {
          const meta = cache['__folders'];
          const existing = {};
          meta.forEach(r => { const n = r && r.data && r.data.name; if (n) existing[norm(n)] = true; });
          let changed = false;
          old.forEach(name => {
            const n = norm(name);
            if (n && !existing[n]) {
              meta.push({ id: newId(), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), data: { name: n } });
              existing[n] = true;
              changed = true;
            }
          });
          localStorage.removeItem('pfm_folders_v1');
          if (changed) Storage.save(cache);
        }
      } catch (e) { try { localStorage.removeItem('pfm_folders_v1'); } catch (e2) {} }
    }
    const set = {};
    (cache['__folders'] || []).forEach(r => { const n = r && r.data && r.data.name; if (n) set[norm(n)] = true; });
    Object.keys(cache).forEach(sec => {
      if (sec === '__folders') return;
      (cache[sec] || []).forEach(r => {
        const n = r && r.data && r.data.folder;
        if (n) set[norm(n)] = true;
      });
    });
    return Object.keys(set).sort();
  };

  App.createFolder = function(name) {
    name = norm(name);
    if (!name) return '';
    const cache = ensureCache();
    const folders = this.getFolders();
    if (folders.indexOf(name) === -1) {
      cache['__folders'].push({ id: newId(), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), data: { name: name } });
      Storage.save(cache);
    }
    return name;
  };

  App.countFolderRecords = function(name) {
    name = norm(name);
    if (!name) return 0;
    const cache = ensureCache();
    let n = 0;
    Object.keys(cache).forEach(sec => {
      if (sec === '__folders') return;
      (cache[sec] || []).forEach(r => { if (r && r.data && norm(r.data.folder) === name) n++; });
    });
    return n;
  };

  App.deleteFolder = function(name) {
    name = norm(name);
    if (!name) return;
    const cache = ensureCache();
    const count = this.countFolderRecords(name);
    let deleteRecords = false;
    if (count > 0) {
      deleteRecords = confirm('المجلد "' + name + '" يحتوي على ' + count + ' سجل.\nاضغط "موافق" لحذف السجلات التي بداخله أيضاً، أو "إلغاء" لنقلها إلى "بدون مجلد".');
    } else {
      if (!confirm('حذف المجلد "' + name + '"؟')) return;
    }
    cache['__folders'] = (cache['__folders'] || []).filter(r => !(r && r.data && norm(r.data.name) === name));
    Object.keys(cache).forEach(sec => {
      if (sec === '__folders') return;
      const list = cache[sec] || [];
      if (deleteRecords) {
        cache[sec] = list.filter(r => !(r && r.data && norm(r.data.folder) === name));
      } else {
        list.forEach(r => { if (r && r.data && norm(r.data.folder) === name) { r.data.folder = ''; r.updatedAt = new Date().toISOString(); } });
      }
    });
    if (norm(this.currentFolder) === name) this.currentFolder = '';
    Storage.save(cache);
    this.renderFolderManager();
    this.renderSection();
  };

  App.copyFolder = function(name) {
    name = norm(name);
    if (!name) return;
    const newNameRaw = prompt('اسم المجلد الجديد:', name + ' - نسخة');
    if (newNameRaw === null) return;
    const newName = norm(newNameRaw);
    if (!newName) { alert('أدخل اسماً'); return; }
    if (this.getFolders().indexOf(newName) !== -1) { alert('يوجد مجلد بهذا الاسم بالفعل'); return; }
    const cache = ensureCache();
    cache['__folders'].push({ id: newId(), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), data: { name: newName } });
    let copied = 0;
    Object.keys(cache).forEach(sec => {
      if (sec === '__folders') return;
      const list = cache[sec] || [];
      const add = [];
      list.forEach(r => {
        if (r && r.data && norm(r.data.folder) === name) {
          const data = JSON.parse(JSON.stringify(r.data || {}));
          data.folder = newName;
          add.push({ id: newId(), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), data: data });
          copied++;
        }
      });
      if (add.length) cache[sec] = list.concat(add);
    });
    Storage.save(cache);
    this.renderFolderManager();
    this.renderSection();
    alert('✅ تم نسخ المجلد (' + copied + ' سجل)');
  };

  App.exportFolder = async function(name) {
    name = norm(name);
    if (!name) return;
    const cache = ensureCache();
    const payload = { app: 'PersonalFilesManager', type: 'folder', version: '4.2', folder: name, exportedAt: new Date().toISOString(), sections: {} };
    let total = 0;
    Object.keys(cache).forEach(sec => {
      if (sec === '__folders') return;
      const recs = (cache[sec] || []).filter(r => r && r.data && norm(r.data.folder) === name);
      if (recs.length) {
        payload.sections[sec] = recs.map(r => ({ id: r.id, createdAt: r.createdAt, updatedAt: r.updatedAt, data: r.data }));
        total += recs.length;
      }
    });
    if (total === 0) { if (!confirm('المجلد فارغ. هل تريد تصدير ملف فارغ؟')) return; }
    const pwdRaw = prompt('كلمة مرور لتشفير ملف المجلد (اتركها فارغة لحفظه كملف JSON غير مشفر):');
    if (pwdRaw === null) return;
    const pwd = norm(pwdRaw);
    let outText;
    try {
      if (pwd.length >= 4) {
        if (!CryptoAuth.isSupported()) throw new Error('التشفير غير مدعوم');
        const saltB64 = CryptoAuth.bufToB64(CryptoAuth.randBytes(16));
        const key = await CryptoAuth.deriveWrapKey(pwd, saltB64);
        const iv = CryptoAuth.randBytes(12);
        const ctBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(payload)));
        outText = JSON.stringify({ app: 'PersonalFilesManager', type: 'folder', version: '4.2', encrypted: true, kdf: 'PBKDF2-SHA256-100000', salt: saltB64, iv: CryptoAuth.bufToB64(iv), ciphertext: CryptoAuth.bufToB64(ctBuf) }, null, 2);
      } else {
        outText = JSON.stringify(payload, null, 2);
      }
    } catch (e) { alert('خطأ أثناء التصدير: ' + (e.message || e)); return; }
    const safe = name.replace(/[^a-zA-Z0-9\u0600-\u06FF_-]+/g, '_');
    const date = new Date().toISOString().slice(0, 10);
    const blob = new Blob([outText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'folder_' + safe + '_' + date + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    alert('✅ تم تصدير المجلد إلى ملف (' + total + ' سجل)');
  };

  App.openFolderManager = function() {
    const m = document.getElementById('folderManagerModal');
    if (!m) return;
    this.renderFolderManager();
    m.classList.add('open');
  };
  App.closeFolderManager = function() {
    const m = document.getElementById('folderManagerModal');
    if (m) m.classList.remove('open');
  };
  App.renderFolderManager = function() {
    const box = document.getElementById('folderManagerList');
    if (!box) return;
    const folders = this.getFolders();
    if (!folders.length) {
      box.innerHTML = '<p style="color:#7f8c8d">لا توجد مجلدات بعد. اضغط «📁 إنشاء مجلد» في القائمة الجانبية.</p>';
      return;
    }
    box.innerHTML = folders.map(name => {
      const count = this.countFolderRecords(name);
      const esc = this.esc(name);
      return '<div class="group-row" style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px">' +
        '<div style="flex:1"><strong>📁 ' + esc + '</strong><div style="font-size:12px;color:#7f8c8d">' + count + ' سجل</div></div>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
        '<button type="button" class="btn btn-outline btn-sm" data-folder-action="copy" data-folder="' + esc + '">📋 نسخ</button>' +
        '<button type="button" class="btn btn-outline btn-sm" data-folder-action="export" data-folder="' + esc + '">⬇️ تصدير</button>' +
        '<button type="button" class="btn btn-outline btn-sm" data-folder-action="delete" data-folder="' + esc + '">🗑️ حذف</button>' +
        '</div></div>';
    }).join('');
    box.querySelectorAll('[data-folder-action]').forEach(btn => {
      btn.addEventListener('click', () => {
        const action = btn.getAttribute('data-folder-action');
        const name = btn.getAttribute('data-folder');
        if (action === 'copy') this.copyFolder(name);
        else if (action === 'export') this.exportFolder(name);
        else if (action === 'delete') this.deleteFolder(name);
      });
    });
  };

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
    let html = '<label class="form-label" style="margin:0">المجلد:</label><select id="folderFilter" class="form-control" style="max-width:260px">';
    html += '<option value="">📁 كل المجلدات</option>';
    folders.forEach(f => { html += '<option value="' + this.esc(f) + '" ' + (f === cur ? 'selected' : '') + '>📁 ' + this.esc(f) + '</option>'; });
    html += '</select><button type="button" class="btn btn-outline btn-sm" id="btnManageFoldersBar">🗂️ إدارة المجلدات</button>';
    bar.innerHTML = html;
    const sel = document.getElementById('folderFilter');
    if (sel) sel.onchange = () => { this.currentFolder = sel.value; this.renderSection(); };
    const btn = document.getElementById('btnManageFoldersBar');
    if (btn) btn.onclick = () => this.openFolderManager();
  };

  function ensureUI2() {
    const footer = document.querySelector('.sidebar-footer');
    if (footer && !document.getElementById('btnManageFolders')) {
      const b = document.createElement('button');
      b.className = 'btn btn-outline btn-block';
      b.id = 'btnManageFolders';
      b.textContent = '🗂️ إدارة المجلدات';
      footer.appendChild(b);
      b.addEventListener('click', () => App.openFolderManager());
    }
    if (!document.getElementById('folderManagerModal')) {
      const div = document.createElement('div');
      div.className = 'modal';
      div.id = 'folderManagerModal';
      div.innerHTML = '<div class="modal-content">' +
        '<div class="modal-header"><div><h3>إدارة المجلدات</h3><p class="modal-section">يمكنك نسخ المجلد أو حذفه أو تصديره إلى ملف على الجهاز</p></div><button class="modal-close" id="btnCloseFolderManager">✕</button></div>' +
        '<div class="modal-body"><div id="folderManagerList"></div></div>' +
        '<div class="modal-footer"><button class="btn btn-outline" id="btnCreateFolderFromManager">📁 إنشاء مجلد جديد</button><button class="btn btn-primary" id="btnCloseFolderManager2">إغلاق</button></div>' +
        '</div>';
      document.body.appendChild(div);
      document.getElementById('btnCloseFolderManager').addEventListener('click', () => App.closeFolderManager());
      document.getElementById('btnCloseFolderManager2').addEventListener('click', () => App.closeFolderManager());
      document.getElementById('btnCreateFolderFromManager').addEventListener('click', () => {
        const n = prompt('اسم المجلد الجديد:');
        if (n && n.trim()) { App.createFolder(n); App.renderFolderManager(); App.renderSection(); }
      });
      div.addEventListener('click', (e) => { if (e.target.id === 'folderManagerModal') App.closeFolderManager(); });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ensureUI2);
  else ensureUI2();
})();
(function(){
  function norm(s){ return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
  function listToStr(arr){ return Array.isArray(arr) ? arr.filter(function(x){ return String(x||'').trim() !== ''; }).join('، ') : ''; }

  var st = document.createElement('style');
  st.textContent = '.rec-number{background:#162d47;color:#fff;font-weight:700;padding:1px 8px;border-radius:8px;font-size:12px;margin-inline-end:6px;display:inline-block}' +
    '.dup-item{background:rgba(255,255,255,0.78);border:1.5px solid #9cc0e6;border-radius:10px;padding:10px;margin-bottom:8px;cursor:pointer}' +
    '.dup-item:hover{background:#eef6ff}' +
    '.dup-badge{background:#f39c12;color:#fff;font-size:12px;font-weight:700;padding:2px 8px;border-radius:8px;margin-inline-start:6px}' +
    '.dup-occ{border:1px solid #cbdbe9;border-radius:8px;padding:8px;margin-bottom:8px;background:#f9fbfd}' +
    '.info-row{display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px dashed #cbdbe9}' +
    '.info-row:last-child{border-bottom:none}';
  document.head.appendChild(st);

  function getRawList(sec){
    return (Storage._cache && Storage._cache[sec]) ? Storage._cache[sec] : [];
  }
  function numberMapFor(sec){
    var list = getRawList(sec);
    var map = {};
    for (var i = 0; i < list.length; i++) map[list[i].id] = i + 1;
    return map;
  }
  function fmtDateTime(iso){
    if (!iso) return '—';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    try {
      var datePart = d.toLocaleDateString('ar-EG', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });
      var timePart = d.toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit', hour12: true });
      return datePart + ' — ' + timePart;
    } catch(e) {
      return d.toLocaleString();
    }
  }

  function applyNumbers(){
    var input = document.getElementById('searchInput');
    var query = input ? input.value.trim() : '';
    if (query) return;
    var cards = document.querySelectorAll('#recordsList .record-card');
    if (!cards.length) return;
    var sec = App.currentSection;
    var map = numberMapFor(sec);
    for (var i = 0; i < cards.length; i++) {
      var card = cards[i];
      var id = card.getAttribute('data-id');
      if (!id) continue;
      var num = map[id];
      if (num) {
        var title = card.querySelector('.card-title');
        if (title && !title.querySelector('.rec-number')) {
          title.innerHTML = '<span class="rec-number">#' + num + '</span>' + title.innerHTML;
        }
      }
      var actions = card.querySelector('.card-actions');
      if (actions && !actions.querySelector('.btn-info')) {
        var b = document.createElement('button');
        b.className = 'card-action btn-info';
        b.setAttribute('data-id', id);
        b.title = 'بيانات السجل ووقت الإنشاء';
        b.textContent = 'ℹ️';
        actions.appendChild(b);
      }
    }
  }

  var origRenderSection = App.renderSection;
  App.renderSection = function(){
    origRenderSection.call(this);
    try { applyNumbers(); } catch(e) { console.warn(e); }
  };

  App.ensureInfoModal = function(){
    if (document.getElementById('recInfoModal')) return;
    var div = document.createElement('div');
    div.className = 'modal';
    div.id = 'recInfoModal';
    div.innerHTML = '<div class="modal-content">' +
      '<div class="modal-header"><div><h3>بيانات السجل</h3><p class="modal-section" id="recInfoSub"></p></div><button class="modal-close" id="btnCloseInfo">✕</button></div>' +
      '<div class="modal-body" id="recInfoBody"></div>' +
      '<div class="modal-footer"><button class="btn btn-primary" id="btnCloseInfo2">إغلاق</button></div>' +
      '</div>';
    document.body.appendChild(div);
    document.getElementById('btnCloseInfo').addEventListener('click', function(){ document.getElementById('recInfoModal').classList.remove('open'); });
    document.getElementById('btnCloseInfo2').addEventListener('click', function(){ document.getElementById('recInfoModal').classList.remove('open'); });
    div.addEventListener('click', function(e){ if (e.target.id === 'recInfoModal') div.classList.remove('open'); });
  };

  App.showRecordInfo = function(id){
    this.ensureInfoModal();
    var sec = this.currentSection;
    var list = getRawList(sec);
    var rec = list.find(function(r){ return r.id === id; });
    if (!rec) {
      var secs = Object.keys(Storage._cache || {});
      for (var i = 0; i < secs.length; i++) {
        if (secs[i] === '__folders') continue;
        var l = getRawList(secs[i]);
        var found = l.find(function(r){ return r.id === id; });
        if (found) { rec = found; sec = secs[i]; break; }
      }
    }
    if (!rec) { alert('لم يتم العثور على السجل'); return; }
    var num = 0;
    var arr = getRawList(sec);
    for (var j = 0; j < arr.length; j++) if (arr[j].id === rec.id) { num = j + 1; break; }
    var schema = (typeof SCHEMAS !== 'undefined' && SCHEMAS[sec]) ? SCHEMAS[sec] : null;
    var primary = schema ? (schema.fields.find(function(f){ return f.type === 'text'; }) || schema.fields[0]) : null;
    var title = (primary && rec.data && rec.data[primary.key]) ? String(rec.data[primary.key]) : 'سجل';
    var folder = rec.data && rec.data.folder ? rec.data.folder : 'بدون مجلد';
    var rows = [
      ['رقم السجل', '#' + num],
      ['العنوان', title],
      ['القسم', schema ? schema.title : sec],
      ['المجلد', folder],
      ['تاريخ الإنشاء', fmtDateTime(rec.createdAt)],
      ['آخر تعديل', fmtDateTime(rec.updatedAt)]
    ];
    var html = rows.map(function(r){
      return '<div class="info-row"><strong>' + App.esc(r[0]) + '</strong><span>' + App.esc(r[1]) + '</span></div>';
    }).join('');
    document.getElementById('recInfoSub').textContent = title;
    document.getElementById('recInfoBody').innerHTML = html;
    document.getElementById('recInfoModal').classList.add('open');
  };

  var lpTimer = null, lpFired = false, lpStartX = 0, lpStartY = 0;
  function initListEvents(){
    var list = document.getElementById('recordsList');
    if (!list || list._pfmInfoBound) return;
    list._pfmInfoBound = true;
    list.addEventListener('pointerdown', function(e){
      if (e.target.closest('.card-action')) return;
      var card = e.target.closest('.record-card');
      if (!card || !card.getAttribute('data-id')) return;
      lpFired = false;
      lpStartX = e.clientX; lpStartY = e.clientY;
      clearTimeout(lpTimer);
      lpTimer = setTimeout(function(){
        lpFired = true;
        App.showRecordInfo(card.getAttribute('data-id'));
      }, 650);
    }, true);
    function cancel(){ clearTimeout(lpTimer); lpTimer = null; }
    list.addEventListener('pointerup', cancel, true);
    list.addEventListener('pointercancel', cancel, true);
    list.addEventListener('pointerleave', cancel, true);
    list.addEventListener('pointermove', function(e){
      if (lpTimer && (Math.abs(e.clientX - lpStartX) > 12 || Math.abs(e.clientY - lpStartY) > 12)) cancel();
    }, true);
    list.addEventListener('click', function(e){
      if (lpFired) { lpFired = false; e.stopPropagation(); e.preventDefault(); return; }
      var infoBtn = e.target.closest('.btn-info');
      if (infoBtn) {
        e.stopPropagation(); e.preventDefault();
        App.showRecordInfo(infoBtn.getAttribute('data-id'));
      }
    }, true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initListEvents);
  else initListEvents();

  function collectOccurrences(){
    var res = {};
    var cache = Storage._cache || {};
    var secIds = Object.keys(cache).filter(function(k){ return k !== '__folders'; });
    secIds.forEach(function(sec){
      var list = cache[sec] || [];
      var map = numberMapFor(sec);
      list.forEach(function(rec){
        var d = rec.data || {};
        var add = function(name, role, extra){
          var n = norm(name);
          if (!n) return;
          if (!res[n]) res[n] = [];
          res[n].push({
            section: sec,
            recordId: rec.id,
            recNum: map[rec.id] || 0,
            role: role,
            extra: extra || {},
            title: d.fullName || ''
          });
        };
        if (d.fullName) {
          add(d.fullName, 'صاحب السجل', {
            'الاسم الكامل': d.fullName,
            'تاريخ الميلاد': d.birthDate,
            'رقم الهاتف': listToStr(d.phones),
            'الرقم الوطني': (Array.isArray(d.nationalIds) && d.nationalIds.length) ? '(مشفر)' : '',
            'الرقم التعريفي': d.identificationNumber,
            'الرقم العسكري': d.militaryNumber,
            'الرتبة العسكرية': d.militaryRank,
            'العمل العسكري': d.militaryWork,
            'فصيلة الدم': d.bloodType,
            'الحالة الصحية': d.healthStatus,
            'الجنس': d.gender,
            'مكان الميلاد': [d.birthGovernorate, d.birthDirectorate, d.birthSubdistrict, d.birthVillage].filter(Boolean).join(' / ')
          });
        }
        (d.firstRelatives || []).forEach(function(r){
          if (!r || !r.name) return;
          add(r.name, 'قريب من الدرجة الأولى', { 'صلة القرابة': r.relation, 'العمل': r.work });
        });
        (d.secondRelatives || []).forEach(function(r){
          if (!r || !r.name) return;
          add(r.name, 'قريب من الدرجة الثانية', { 'صلة القرابة': r.relation, 'العمل': r.work });
        });
        (d.acquaintances || []).forEach(function(a){
          if (!a || !a.name) return;
          add(a.name, 'من المعارف', { 'العمل': a.work });
        });
      });
    });
    return res;
  }

  App.openDuplicates = function(){
    this.ensureDupModal();
    var occ = collectOccurrences();
    var dupNames = Object.keys(occ).filter(function(n){ return occ[n].length >= 2; });
    dupNames.sort(function(a,b){ return occ[b].length - occ[a].length; });
    var body = document.getElementById('dupBody');
    var sub = document.getElementById('dupSub');
    sub.textContent = 'عدد الأسماء المكررة: ' + dupNames.length;
    if (!dupNames.length) {
      body.innerHTML = '<p style="color:#7f8c8d">لا توجد أسماء مكررة.</p>';
    } else {
      body.innerHTML = dupNames.map(function(n){
        var arr = occ[n];
        var recSet = {}; arr.forEach(function(o){ recSet[o.recordId] = true; });
        var roles = {}; arr.forEach(function(o){ roles[o.role] = (roles[o.role] || 0) + 1; });
        var rolesTxt = Object.keys(roles).map(function(r){ return r + ' (' + roles[r] + ')'; }).join('، ');
        return '<div class="dup-item" data-dup-name="' + App.esc(n) + '">' +
          '<div style="display:flex;justify-content:space-between;gap:8px;align-items:center">' +
          '<strong>' + App.esc(n) + '</strong>' +
          '<span class="dup-badge">' + arr.length + ' تكرار</span>' +
          '</div>' +
          '<div style="font-size:12px;color:#7f8c8d;margin-top:4px">السجلات: ' + Object.keys(recSet).length + ' | ' + App.esc(rolesTxt) + '</div>' +
          '</div>';
      }).join('');
      body.querySelectorAll('.dup-item').forEach(function(el){
        el.addEventListener('click', function(){
          App.showDuplicateDetail(el.getAttribute('data-dup-name'), occ);
        });
      });
    }
    document.getElementById('dupModal').classList.add('open');
  };

  App.ensureDupModal = function(){
    if (document.getElementById('dupModal')) return;
    var div = document.createElement('div');
    div.className = 'modal';
    div.id = 'dupModal';
    div.innerHTML = '<div class="modal-content">' +
      '<div class="modal-header"><div><h3>كشف الأسماء المكررة</h3><p class="modal-section" id="dupSub"></p></div><button class="modal-close" id="btnCloseDup">✕</button></div>' +
      '<div class="modal-body" id="dupBody"></div>' +
      '<div class="modal-footer"><button class="btn btn-outline" id="btnDupBack" style="display:none">↩️ رجوع</button><button class="btn btn-primary" id="btnCloseDup2">إغلاق</button></div>' +
      '</div>';
    document.body.appendChild(div);
    document.getElementById('btnCloseDup').addEventListener('click', function(){ document.getElementById('dupModal').classList.remove('open'); });
    document.getElementById('btnCloseDup2').addEventListener('click', function(){ document.getElementById('dupModal').classList.remove('open'); });
    document.getElementById('btnDupBack').addEventListener('click', function(){ App.openDuplicates(); });
    div.addEventListener('click', function(e){ if (e.target.id === 'dupModal') div.classList.remove('open'); });
  };

  App.buildDuplicateReport = function(name, arr){
    var lines = [];
    lines.push('تقرير تكرار الاسم: ' + name);
    lines.push('══════════════════════');
    lines.push('عدد مرات الظهور: ' + arr.length);
    var recSet = {}; arr.forEach(function(o){ recSet[o.recordId] = true; });
    lines.push('عدد السجلات: ' + Object.keys(recSet).length);
    lines.push('');
    arr.forEach(function(o, i){
      lines.push((i + 1) + ') السجل #' + o.recNum + ' — ' + o.role + (o.title && o.role !== 'صاحب السجل' ? ' (صاحب السجل: ' + o.title + ')' : ''));
      Object.keys(o.extra).forEach(function(k){
        var v = o.extra[k];
        if (v !== undefined && v !== null && String(v).trim() !== '') lines.push('   • ' + k + ': ' + String(v).trim());
      });
      lines.push('');
    });
    var keys = {};
    arr.forEach(function(o){ Object.keys(o.extra).forEach(function(k){ keys[k] = true; }); });
    var contradictions = [];
    Object.keys(keys).forEach(function(k){
      var groups = {};
      arr.forEach(function(o){
        var v = o.extra[k];
        var s = (v === undefined || v === null) ? '' : String(v).trim();
        if (!s) return;
        if (!groups[s]) groups[s] = [];
        groups[s].push('#' + o.recNum + ' (' + o.role + ')');
      });
      var vals = Object.keys(groups);
      if (vals.length > 1) contradictions.push({ field: k, groups: groups, vals: vals });
    });
    if (contradictions.length) {
      lines.push('⚠️ التناقضات:');
      contradictions.forEach(function(c){
        lines.push('- ' + c.field + ':');
        c.vals.forEach(function(v){
          lines.push('   • ' + v + ' — في السجلات: ' + c.groups[v].join('، '));
        });
      });
    } else {
      lines.push('✅ لا توجد تناقضات في الحقول المشتركة.');
    }
    return lines.join('\n');
  };

  App.showDuplicateDetail = function(name, occ){
    var arr = occ[name] || [];
    var body = document.getElementById('dupBody');
    var sub = document.getElementById('dupSub');
    var backBtn = document.getElementById('btnDupBack');
    if (backBtn) backBtn.style.display = '';
    sub.textContent = name + ' — ' + arr.length + ' تكرار';
    var html = '';
    arr.forEach(function(o){
      var rows = '';
      Object.keys(o.extra).forEach(function(k){
        var v = o.extra[k];
        if (v !== undefined && v !== null && String(v).trim() !== '') {
          rows += '<div class="info-row"><strong>' + App.esc(k) + '</strong><span>' + App.esc(String(v)) + '</span></div>';
        }
      });
      html += '<div class="dup-occ">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px">' +
        '<strong>السجل #' + o.recNum + ' — ' + App.esc(o.role) + '</strong>' +
        '<button type="button" class="btn btn-outline btn-sm" data-open-rec="' + App.esc(o.recordId) + '" data-open-sec="' + App.esc(o.section) + '">فتح السجل</button>' +
        '</div>' + rows + '</div>';
    });
    html += '<div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">' +
      '<button type="button" class="btn btn-primary btn-sm" id="btnGenDupReport">📄 تقرير مفصل</button>' +
      '</div>' +
      '<textarea id="dupReportBox" class="form-control" rows="10" readonly style="margin-top:8px;display:none"></textarea>' +
      '<button type="button" class="btn btn-outline btn-block btn-sm" id="btnCopyDupReport" style="margin-top:6px;display:none">📋 نسخ التقرير</button>';
    body.innerHTML = html;
    body.querySelectorAll('[data-open-rec]').forEach(function(btn){
      btn.addEventListener('click', function(){
        var id = btn.getAttribute('data-open-rec');
        var sec = btn.getAttribute('data-open-sec');
        document.getElementById('dupModal').classList.remove('open');
        if (sec && sec !== App.currentSection) App.showSection(sec);
        App.openForm(id);
      });
    });
    var genBtn = document.getElementById('btnGenDupReport');
    if (genBtn) genBtn.addEventListener('click', function(){
      var box = document.getElementById('dupReportBox');
      var copyBtn = document.getElementById('btnCopyDupReport');
      box.value = App.buildDuplicateReport(name, arr);
      box.style.display = '';
      if (copyBtn) copyBtn.style.display = '';
      try { box.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch(e) {}
    });
    var copyBtn2 = document.getElementById('btnCopyDupReport');
    if (copyBtn2) copyBtn2.addEventListener('click', function(){
      var box = document.getElementById('dupReportBox');
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(box.value).then(function(){ alert('✅ تم نسخ التقرير'); }).catch(function(){ box.select(); document.execCommand('copy'); alert('✅ تم نسخ التقرير'); });
      } else { box.select(); document.execCommand('copy'); alert('✅ تم نسخ التقرير'); }
    });
  };

  function ensureUI3(){
    var actions = document.querySelector('.header-actions');
    if (actions && !document.getElementById('btnDuplicates')) {
      var b = document.createElement('button');
      b.className = 'btn btn-outline';
      b.id = 'btnDuplicates';
      b.textContent = '🔎 كشف التكرار';
      actions.insertBefore(b, actions.firstChild);
      b.addEventListener('click', function(){ App.openDuplicates(); });
    }
    try { applyNumbers(); } catch(e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ensureUI3);
  else ensureUI3();

  var origStartApp = App.startApp;
  App.startApp = function(){
    origStartApp.call(this);
    try { ensureUI3(); } catch(e) {}
  };
})();
(function(){
  function norm(s){ return String(s == null ? '' : s).trim(); }
  function cleanCell(s){ return String(s == null ? '' : s).replace(/^"+|"+$/g, '').trim(); }
  function newId(){ return 'r_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8); }
  function splitLine(line){
    if (line.indexOf('\t') >= 0) return line.split('\t');
    if (line.indexOf(';') >= 0) return line.split(';');
    if (line.indexOf('|') >= 0) return line.split('|');
    if (line.indexOf('،') >= 0) return line.split('،');
    if (line.indexOf(',') >= 0) return line.split(',');
    return [line];
  }
  function cellsOf(line){ return splitLine(line).map(cleanCell); }

  var ALIASES = {
    'الاسم': 'fullName', 'الاسم الرباعي': 'fullName', 'الاسم الكامل': 'fullName',
    'الهاتف': 'phones', 'الجوال': 'phones', 'رقم الجوال': 'phones', 'رقم الهاتف': 'phones',
    'الرقم الوطني': 'nationalIds', 'الرقم التعريفي': 'identificationNumber',
    'الرقم العسكري': 'militaryNumber', 'الرتبة': 'militaryRank', 'الرتبة العسكرية': 'militaryRank',
    'العمل العسكري': 'militaryWork', 'الحالة الصحية': 'healthStatus', 'فصيلة الدم': 'bloodType',
    'المجلد': 'folder', 'تاريخ الميلاد': 'birthDate', 'المحافظة': 'birthGovernorate',
    'المديرية': 'birthDirectorate', 'العزلة': 'birthSubdistrict', 'القرية': 'birthVillage',
    'الجنس': 'gender', 'الحالة الاجتماعية': 'maritalStatus'
  };

  App.ensureBulkModal2 = function(){
    if (document.getElementById('bulkModal2')) return;
    var div = document.createElement('div');
    div.className = 'modal';
    div.id = 'bulkModal2';
    div.innerHTML =
      '<div class="modal-content">' +
        '<div class="modal-header">' +
          '<div>' +
            '<h3>استيراد جماعي</h3>' +
            '<p class="modal-section">الصق جدول Excel/Word/نص. كل سطر = شخص. إن كان أول سطر عناوين الحقول (مثل: الاسم الكامل، رقم الهاتف، الرقم التعريفي...) يُوزّع تلقائياً؛ وإلا يُتبع الترتيب الافتراضي.</p>' +
          '</div>' +
          '<button class="modal-close" id="btnCloseBulk2">✕</button>' +
        '</div>' +
        '<div class="modal-body">' +
          '<div class="form-group">' +
            '<label class="form-label">المجلد الذي ستستورد البيانات بداخله:</label>' +
            '<select id="bulkFolderSelect" class="form-control"></select>' +
          '</div>' +
          '<div class="form-group">' +
            '<label style="display:flex;align-items:center;gap:8px;font-weight:600"><input type="checkbox" id="bulkUpdateExisting"> تحديث السجل الموجود بدلاً من التكرار عند تطابق الاسم الكامل</label>' +
          '</div>' +
          '<textarea id="bulkText2" class="form-control" rows="10" placeholder="مثال (مفصول بـ Tab أو ; أو ,):&#10;الاسم الكامل; رقم الهاتف; الرقم التعريفي; الرقم العسكري; المجلد&#10;أحمد علي; 777123456; 12345; 98765; مجلد القادة"></textarea>' +
          '<div id="bulkResult2" style="margin-top:8px;font-weight:700"></div>' +
        '</div>' +
        '<div class="modal-footer">' +
          '<button class="btn btn-outline" id="btnCancelBulk2">إلغاء</button>' +
          '<button class="btn btn-primary" id="btnDoBulkImport2">استيراد</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(div);
    document.getElementById('btnCloseBulk2').addEventListener('click', function(){ App.closeBulkImport(); });
    document.getElementById('btnCancelBulk2').addEventListener('click', function(){ App.closeBulkImport(); });
    document.getElementById('btnDoBulkImport2').addEventListener('click', function(){ App.doBulkImport(); });
    var sel = document.getElementById('bulkFolderSelect');
    sel.addEventListener('change', function(){
      if (sel.value === '__new__') {
        var name = prompt('اسم المجلد الجديد الذي ستستورد البيانات بداخله:');
        if (name && name.trim()) {
          var f = App.createFolder(name);
          App.refreshBulkFolderSelect();
          var s2 = document.getElementById('bulkFolderSelect');
          if (s2) s2.value = f;
        } else { sel.value = '__column__'; }
      }
    });
    div.addEventListener('click', function(e){ if (e.target.id === 'bulkModal2') App.closeBulkImport(); });
  };

  App.refreshBulkFolderSelect = function(){
    var sel = document.getElementById('bulkFolderSelect');
    if (!sel) return;
    var folders = this.getFolders();
    var cur = sel.value;
    var html = '<option value="__column__">📄 حسب عمود «المجلد» في الجدول (إن وجد)</option>';
    html += '<option value="">📁 بدون مجلد</option>';
    folders.forEach(function(f){
      html += '<option value="' + App.esc(f) + '">📁 ' + App.esc(f) + '</option>';
    });
    html += '<option value="__new__">➕ إنشاء مجلد جديد واستيراد البيانات بداخله...</option>';
    sel.innerHTML = html;
    if (cur && (cur === '__column__' || cur === '' || folders.indexOf(cur) !== -1)) sel.value = cur;
    else if (this.currentFolder && folders.indexOf(this.currentFolder) !== -1) sel.value = this.currentFolder;
    else sel.value = '__column__';
  };

  App.openBulkImport = function(){
    this.ensureBulkModal2();
    var m = document.getElementById('bulkModal2');
    var txt = document.getElementById('bulkText2'); if (txt) txt.value = '';
    var res = document.getElementById('bulkResult2'); if (res) res.textContent = '';
    var cb = document.getElementById('bulkUpdateExisting'); if (cb) cb.checked = false;
    this.refreshBulkFolderSelect();
    if (m) m.classList.add('open');
  };

  App.closeBulkImport = function(){
    var m = document.getElementById('bulkModal2'); if (m) m.classList.remove('open');
    var old = document.getElementById('bulkModal'); if (old) old.classList.remove('open');
  };

  App.doBulkImport = async function(){
    var textEl = document.getElementById('bulkText2');
    var raw = textEl ? textEl.value.trim() : '';
    if (!raw) { alert('الصق بيانات أولاً'); return; }
    var schema = SCHEMAS[this.currentSection];
    var lines = raw.split(/\r?\n/).map(function(s){ return s.trim(); }).filter(Boolean);
    if (!lines.length) { alert('لا توجد أسطر'); return; }

    var allFields = schema.fields.filter(function(f){ return f.type !== 'report'; });
    var map = {};
    allFields.forEach(function(f){
      map[f.key.toLowerCase()] = f;
      if (f.label) map[f.label.trim().toLowerCase()] = f;
    });
    Object.keys(ALIASES).forEach(function(k){
      var fk = ALIASES[k];
      var f = allFields.find(function(x){ return x.key === fk; });
      if (f) map[k.trim().toLowerCase()] = f;
    });
    function findField(txt){
      var c = String(txt || '').trim().toLowerCase();
      if (!c) return null;
      if (map[c]) return map[c];
      for (var i = 0; i < allFields.length; i++) {
        if ((allFields[i].label || '').trim().toLowerCase() === c) return allFields[i];
      }
      return null;
    }

    var firstCells = cellsOf(lines[0]);
    var colFields = firstCells.map(findField);
    var dataLines;
    if (colFields.some(Boolean)) {
      dataLines = lines.slice(1);
    } else {
      var defaultKeys = ['fullName','phones','nationalIds','identificationNumber','militaryNumber','militaryRank','militaryWork','healthStatus','bloodType','birthDate','birthGovernorate','birthDirectorate','birthSubdistrict','birthVillage','gender','maritalStatus','folder'];
      colFields = defaultKeys.map(function(k){ return allFields.find(function(f){ return f.key === k; }); }).filter(Boolean);
      var firstCols = firstCells.length;
      if (firstCols > colFields.length) {
        var used = {}; colFields.forEach(function(f){ used[f.key] = true; });
        var extra = allFields.filter(function(f){ return !used[f.key] && f.type !== 'group' && f.type !== 'list'; });
        for (var i = colFields.length; i < firstCols; i++) colFields.push(extra[i - colFields.length] || null);
      }
      dataLines = lines;
    }

    var sel = document.getElementById('bulkFolderSelect');
    var mode = sel ? sel.value : '__column__';
    if (mode === '__new__') {
      var nm = prompt('اسم المجلد الجديد الذي ستستورد البيانات بداخله:');
      if (nm && nm.trim()) { mode = this.createFolder(nm); this.refreshBulkFolderSelect(); if (sel) sel.value = mode; }
      else mode = '__column__';
    }
    var updateExisting = !!(document.getElementById('bulkUpdateExisting') && document.getElementById('bulkUpdateExisting').checked);
    var btn = document.getElementById('btnDoBulkImport2');
    if (btn) { btn.disabled = true; btn.textContent = 'جاري الاستيراد...'; }
    var resultEl = document.getElementById('bulkResult2');
    if (resultEl) resultEl.textContent = 'جاري التحضير...';

    try {
      var cache = Storage._cache || (Storage._cache = {});
      if (!cache[this.currentSection]) cache[this.currentSection] = [];
      var existingByName = {};
      if (updateExisting) {
        (cache[this.currentSection] || []).forEach(function(r){
          if (r && r.data) { var n = norm(r.data.fullName).toLowerCase(); if (n) existingByName[n] = r; }
        });
      }
      var added = 0, updated = 0, skipped = 0;
      var total = dataLines.length;
      for (var idx = 0; idx < total; idx++) {
        var cells = cellsOf(dataLines[idx]);
        if (!cells.some(Boolean)) { skipped++; continue; }
        var data = {};
        for (var ci = 0; ci < cells.length; ci++) {
          var f = colFields[ci];
          var cell = cells[ci];
          if (!f || !cell) continue;
          if (f.type === 'list') data[f.key] = cell.split(/[،,;|]/).map(function(x){ return x.trim(); }).filter(Boolean);
          else if (f.type !== 'group') data[f.key] = cell;
        }
        if (!Object.keys(data).length) { skipped++; continue; }
        if (mode === '__column__') { data.folder = norm(data.folder); }
        else if (mode === '') { data.folder = ''; }
        else { data.folder = mode; }
        for (var fi = 0; fi < schema.fields.length; fi++) {
          var sf = schema.fields[fi];
          if (!sf.sensitive) continue;
          if (sf.type === 'list' && Array.isArray(data[sf.key])) {
            var arr = data[sf.key]; var out = [];
            for (var ai = 0; ai < arr.length; ai++) { out.push(arr[ai] ? await CryptoAuth.encryptText(arr[ai]) : arr[ai]); }
            data[sf.key] = out;
          } else if (typeof data[sf.key] === 'string' && data[sf.key] !== '') {
            data[sf.key] = await CryptoAuth.encryptText(data[sf.key]);
          }
        }
        data.autoReport = this.buildReport(data);
        var existing = null;
        if (updateExisting) {
          var key = norm(data.fullName).toLowerCase();
          if (key) existing = existingByName[key] || null;
        }
        if (existing) {
          existing.data = data;
          existing.updatedAt = new Date().toISOString();
          updated++;
        } else {
          var rec = { id: newId(), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), data: data };
          cache[this.currentSection].push(rec);
          added++;
          if (updateExisting && norm(data.fullName)) existingByName[norm(data.fullName).toLowerCase()] = rec;
        }
        if (resultEl && (idx % 25 === 0 || idx === total - 1)) {
          resultEl.textContent = 'جاري الاستيراد... ' + (idx + 1) + ' / ' + total;
          await new Promise(function(r){ setTimeout(r, 0); });
        }
      }
      if (resultEl) resultEl.textContent = 'جاري الحفظ...';
      await Storage.save(cache);
      var msg = '✅ تم الاستيراد: إضافة ' + added + ' سجل' + (updated ? ' | تحديث ' + updated + ' سجل' : '') + (skipped ? ' | تخطي ' + skipped + ' سطر' : '');
      if (resultEl) resultEl.textContent = msg;
      this.renderSection();
      if (typeof this.updateCounts === 'function') this.updateCounts();
      var fm = document.getElementById('folderManagerModal');
      if (fm && fm.classList.contains('open')) this.renderFolderManager();
      this.refreshBulkFolderSelect();
      if (sel) { if (mode && mode !== '__column__') sel.value = mode; else if (sel.value === '__new__') sel.value = '__column__'; }
    } catch (e) {
      if (resultEl) resultEl.textContent = '❌ خطأ: ' + (e.message || e);
      alert('خطأ أثناء الاستيراد: ' + (e.message || e));
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = 'استيراد'; }
    }
  };
})();

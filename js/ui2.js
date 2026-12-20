Object.assign(App, {
  renderFormWithData(data, id) {
    const schema = SCHEMAS[this.currentSection];
    this.currentEditingId = id;
    document.getElementById('modalTitle').textContent = id ? 'تعديل السجل' : 'إضافة سجل جديد';
    document.getElementById('modalSection').textContent = schema.title;
    const form = document.getElementById('dynamicForm');

    const boxes = [];
    schema.fields.forEach(f => {
      const bTitle = f.box || 'معلومات';
      if (!boxes.length || boxes[boxes.length - 1].title !== bTitle) boxes.push({ title: bTitle, fields: [] });
      boxes[boxes.length - 1].fields.push(f);
    });

    form.innerHTML = boxes.map(box => {
      const singleGroup = box.fields.length === 1 && box.fields[0].type === 'group';
      let addBtn = '';
      if (singleGroup) {
        const f = box.fields[0];
        addBtn = `<button type="button" class="mini-add-btn" data-group-add="${f.key}" title="${f.addLabel || 'إضافة'}">+</button>`;
      }
      const bodyHtml = this.renderFieldsRow(box.fields, data, { singleGroup });
      return `<div class="section-box">
        <div class="section-box-header">
          <span class="section-box-title">${this.esc(box.title)}</span>
          ${addBtn}
        </div>
        <div class="section-box-body">${bodyHtml}</div>
      </div>`;
    }).join('');

    document.getElementById('formModal').classList.add('open');
    this.updateConditional();
    this.renumberAll();
    this.updateReport();
    setTimeout(() => {
      const first = form.querySelector('input:not([readonly]):not([type=hidden]), select, textarea:not([readonly])');
      if (first) first.focus();
    }, 100);
  },

  renderFieldsRow(fields, data, opts = {}) {
    let html = '';
    let i = 0;
    while (i < fields.length) {
      const f = fields[i];
      if (f.gridLabel) {
        const groupFields = [f];
        let j = i + 1;
        while (j < fields.length && fields[j].hideLabel && fields[j].half) {
          groupFields.push(fields[j]);
          j++;
        }
        const inputs = groupFields.map(gf => this.renderBareInput(gf, data[gf.key])).join('');
        html += `<div class="form-group"><label class="form-label">${this.esc(f.gridLabel)}</label><div class="field-grid2">${inputs}</div></div>`;
        i = j;
        continue;
      }
      const canPair = f.half && fields[i + 1] && fields[i + 1].half && !fields[i + 1].gridLabel && !f.showIf && !fields[i + 1].showIf;
      if (canPair) {
        html += `<div class="field-grid2">${this.renderField(f, data[f.key], opts)}${this.renderField(fields[i + 1], data[fields[i + 1].key], opts)}</div>`;
        i += 2;
      } else {
        html += this.renderField(f, data[f.key], opts);
        i += 1;
      }
    }
    return html;
  },

  renderBareInput(field, value) {
    const v = value ?? '';
    const ph = this.esc(field.placeholder || '');
    if (field.type === 'textarea') {
      return `<textarea class="form-control" data-field="${field.key}" rows="2" placeholder="${ph}">${this.esc(String(v))}</textarea>`;
    }
    if (field.type === 'select') {
      return `<select class="form-control" data-field="${field.key}"><option value="">— اختر —</option>${(field.options || []).map(o => `<option value="${this.esc(o)}" ${o === v ? 'selected' : ''}>${this.esc(o)}</option>`).join('')}</select>`;
    }
    return `<input class="form-control" type="${field.type || 'text'}" data-field="${field.key}" value="${this.esc(String(v))}" placeholder="${ph}">`;
  },

  fieldWrap(field, inner) {
    const wrapAttr = field.showIf ? ` data-showif-key="${field.showIf.key}" data-showif-equals="${this.esc(field.showIf.equals)}"` : '';
    return `<div class="form-group"${wrapAttr}>${inner}</div>`;
  },

  renderField(field, value, opts = {}) {
    const req = field.required ? '<span class="required">*</span>' : '';
    const label = `<label class="form-label">${this.esc(field.label)}${req}</label>`;

    if (field.type === 'list') {
      const arr = Array.isArray(value) && value.length ? value : [''];
      const rows = arr.map((v, idx) => this.renderListRow(field, v, idx > 0)).join('');
      return this.fieldWrap(field, `<div class="label-row"><span class="form-label">${this.esc(field.label)}${req}</span><button type="button" class="mini-add-btn" data-list-add="${field.key}" title="${field.addLabel || 'إضافة'}">+</button></div><div class="dyn-list" data-list="${field.key}">${rows}</div>`);
    }

    if (field.type === 'group') {
      const arr = Array.isArray(value) && value.length ? value : [{}];
      const rows = arr.map((v, idx) => this.renderGroupRow(field, v, idx > 0)).join('');
      const inner = `<div class="dyn-group" data-group="${field.key}">${rows}</div>`;
      if (opts.singleGroup) return this.fieldWrap(field, inner);
      return this.fieldWrap(field, `<div class="label-row"><span class="form-label">${this.esc(field.label)}${req}</span><button type="button" class="mini-add-btn" data-group-add="${field.key}" title="${field.addLabel || 'إضافة'}">+</button></div>${inner}`);
    }

    if (field.type === 'coords') {
      return this.fieldWrap(field, `${label}<div class="coords-wrap"><input class="form-control" data-field="${field.key}" value="${this.esc(String(value ?? ''))}" placeholder="مثال: 15.3694, 44.1910"><div class="coords-btns"><button type="button" class="btn btn-outline btn-sm" data-coords-locate="${field.key}">📡 موقعي الحالي</button><button type="button" class="btn btn-outline btn-sm" data-coords-open="${field.key}">🗺️ فتح الخريطة</button></div></div>`);
    }

    if (field.type === 'report') {
      return this.fieldWrap(field, `${label}<textarea class="form-control report-box" id="autoReportBox" rows="10" readonly></textarea><button type="button" class="btn btn-outline btn-block btn-sm" id="btnCopyReport" style="margin-top:6px">📋 نسخ التقرير</button>`);
    }

    if (field.type === 'textarea') {
      return this.fieldWrap(field, `${label}<textarea class="form-control" data-field="${field.key}" rows="3" placeholder="${field.placeholder || ''}">${this.esc(String(value ?? ''))}</textarea>`);
    }

    if (field.type === 'select') {
      return this.fieldWrap(field, `${label}<select class="form-control" data-field="${field.key}"><option value="">— اختر —</option>${field.options.map(o => `<option value="${this.esc(o)}" ${o === value ? 'selected' : ''}>${this.esc(o)}</option>`).join('')}</select>`);
    }

    return this.fieldWrap(field, `${label}<input class="form-control" type="${field.type}" data-field="${field.key}" value="${this.esc(String(value ?? ''))}" placeholder="${field.placeholder || ''}">`);
  },

  renderListRow(field, val, showRemove = false) {
    const v = String(val ?? '');
    const control = field.itemType === 'textarea'
      ? `<textarea class="form-control list-item" rows="2" placeholder="${this.esc(field.placeholder || '')}">${this.esc(v)}</textarea>`
      : `<input class="form-control list-item" type="${field.itemType || 'text'}" value="${this.esc(v)}" placeholder="${this.esc(field.placeholder || '')}">`;
    const rm = showRemove ? `<button type="button" class="dyn-remove" title="حذف">✕</button>` : '';
    return `<div class="dyn-row"><span class="dyn-num"></span>${control}${rm}</div>`;
  },

  renderGroupRow(field, item, showRemove = false) {
    let subs = '';
    const tpl = field.template;
    let i = 0;
    while (i < tpl.length) {
      const sf = tpl[i];
      if (sf.half && tpl[i + 1] && tpl[i + 1].half) {
        subs += `<div class="sub-grid2">${this.renderSubField(sf, item ? item[sf.key] : '')}${this.renderSubField(tpl[i + 1], item ? item[tpl[i + 1].key] : '')}</div>`;
        i += 2;
      } else {
        subs += this.renderSubField(sf, item ? item[sf.key] : '');
        i += 1;
      }
    }
    const rm = showRemove ? `<button type="button" class="group-remove" title="حذف">✕</button>` : '';
    return `<div class="group-row">
      <div class="group-row-header">
        <span class="item-badge">العنصر <span class="grp-num"></span></span>
        ${rm}
      </div>
      ${subs}
    </div>`;
  },

  renderSubField(sf, val) {
    const v = String(val ?? '');
    if (sf.type === 'coords') {
      return `<div class="form-group sub-group"><label class="form-label">${sf.label}</label><div class="coords-wrap"><input class="form-control" data-sub="${sf.key}" value="${this.esc(v)}" placeholder="مثال: 15.3694, 44.1910"><div class="coords-btns"><button type="button" class="btn btn-outline btn-sm" data-coords-locate-sub="${sf.key}">📡 موقعي</button><button type="button" class="btn btn-outline btn-sm" data-coords-open-sub="${sf.key}">🗺️ فتح الخريطة</button></div></div></div>`;
    }
    if (sf.type === 'textarea') {
      return `<div class="form-group sub-group"><label class="form-label">${sf.label}</label><textarea class="form-control" data-sub="${sf.key}" rows="2">${this.esc(v)}</textarea></div>`;
    }
    return `<div class="form-group sub-group"><label class="form-label">${sf.label}</label><input class="form-control" type="${sf.type || 'text'}" data-sub="${sf.key}" value="${this.esc(v)}"></div>`;
  },

  addListRow(key) {
    const field = SCHEMAS[this.currentSection].fields.find(f => f.key === key);
    if (!field) return;
    const container = document.querySelector(`#dynamicForm [data-list="${key}"]`);
    if (container) {
      container.insertAdjacentHTML('beforeend', this.renderListRow(field, '', true));
      this.renumberAll();
      this.updateReport();
    }
  },

  addGroupRow(key) {
    const field = SCHEMAS[this.currentSection].fields.find(f => f.key === key);
    if (!field) return;
    const container = document.querySelector(`#dynamicForm [data-group="${key}"]`);
    if (container) {
      container.insertAdjacentHTML('beforeend', this.renderGroupRow(field, {}, true));
      this.renumberAll();
      this.updateReport();
    }
  },

  renumberAll() {
    document.querySelectorAll('#dynamicForm [data-list]').forEach(list => {
      list.querySelectorAll('.dyn-row').forEach((row, i) => {
        const n = row.querySelector('.dyn-num');
        if (n) n.textContent = (i + 1);
      });
    });
    document.querySelectorAll('#dynamicForm [data-group]').forEach(group => {
      group.querySelectorAll('.group-row').forEach((row, i) => {
        const n = row.querySelector('.grp-num');
        if (n) n.textContent = (i + 1);
      });
    });
  },

  updateConditional() {
    document.querySelectorAll('#dynamicForm [data-showif-key]').forEach(el => {
      const ctrl = document.querySelector(`#dynamicForm [data-field="${el.dataset.showifKey}"]`);
      el.style.display = (ctrl && ctrl.value === el.dataset.showifEquals) ? '' : 'none';
    });
  },

  collectFormData() {
    const schema = SCHEMAS[this.currentSection];
    const form = document.getElementById('dynamicForm');
    const data = {};
    schema.fields.forEach(f => {
      if (f.type === 'report') return;
      if (f.type === 'list') {
        const container = form.querySelector(`[data-list="${f.key}"]`);
        data[f.key] = container ? [...container.querySelectorAll('.list-item')].map(i => i.value.trim()).filter(v => v !== '') : [];
      } else if (f.type === 'group') {
        const rows = [...form.querySelectorAll(`[data-group="${f.key}"] .group-row`)];
        const arr = [];
        rows.forEach(row => {
          const obj = {};
          f.template.forEach(sf => {
            const el = row.querySelector(`[data-sub="${sf.key}"]`);
            obj[sf.key] = el ? el.value.trim() : '';
          });
          if (Object.values(obj).some(v => v !== '')) arr.push(obj);
        });
        data[f.key] = arr;
      } else {
        const el = form.querySelector(`[data-field="${f.key}"]`);
        data[f.key] = el ? el.value.trim() : '';
      }
    });
    return data;
  },

  buildReport(data) {
    const lines = [];
    const push = (label, val) => { if (val !== undefined && val !== null && String(val).trim() !== '') lines.push(`${label}: ${String(val).trim()}`); };
    const bullets = (title, arr) => {
      const v = (arr || []).map(x => String(x || '').trim()).filter(Boolean);
      if (v.length) { lines.push(title + ':'); v.forEach(x => lines.push('• ' + x)); }
    };
    lines.push('تقرير السجل الشامل');
    lines.push('══════════════════════');
    push('الاسم الكامل', data.fullName);
    bullets('الكنى', data.nicknames);
    push('الأصل القبلي', data.tribalOrigin);
    push('التوجه الحزبي السابق', data.previousPartyOrientation);
    push('التوجه الحزبي الحالي', data.currentPartyOrientation);
    push('تاريخ الميلاد', data.birthDate);
    const bp = [];
    if (data.birthGovernorate) bp.push('المحافظة/المدينة: ' + data.birthGovernorate);
    if (data.birthDirectorate) bp.push('المديرية: ' + data.birthDirectorate);
    if (data.birthSubdistrict) bp.push('العزلة: ' + data.birthSubdistrict);
    if (data.birthVillage) bp.push('القرية: ' + data.birthVillage);
    if (bp.length) lines.push('مكان الميلاد: ' + bp.join(' | '));
    push('الجنس', data.gender);
    bullets('الجنسيات', data.nationalities);
    if (Array.isArray(data.nationalIds) && data.nationalIds.length) lines.push('الأرقام الوطنية: (مشفرة ولا تظهر في التقرير)');
    bullets('أرقام الهاتف', data.phones);
    bullets('البريد الإلكتروني', data.emails);
    const resLine = (label, name, coords) => { if (name || coords) lines.push(`${label}: ${name || '—'}${coords ? ` (الإحداثية: ${coords})` : ''}`); };
    resLine('مكان الإقامة الحالية', data.currentResidenceName, data.currentResidenceCoords);
    resLine('مكان الإقامة الأصلية', data.originResidenceName, data.originResidenceCoords);
    if ((data.visitedWorkplaces || []).length) {
      lines.push('أماكن العمل التي يزورها:');
      data.visitedWorkplaces.forEach(w => { const p = []; if (w.info) p.push(w.info); if (w.coords) p.push('الإحداثية: ' + w.coords); lines.push('• ' + p.join(' | ')); });
    }
    if ((data.qualifications || []).length) {
      lines.push('المؤهلات الدراسية:');
      data.qualifications.forEach(q => { const p = []; if (q.institution) p.push('الجهة: ' + q.institution); if (q.specialization) p.push('التخصص: ' + q.specialization); if (q.graduationYear) p.push('سنة التخرج: ' + q.graduationYear); if (q.level) p.push('التقييم: ' + q.level); lines.push('• ' + p.join(' | ')); });
    }
    if ((data.travels || []).length) {
      lines.push('الدول التي سافرت إليها:');
      data.travels.forEach(t => { const p = []; if (t.country) p.push('الدولة: ' + t.country); if (t.visitDate) p.push('تاريخ السفر: ' + t.visitDate); if (t.returnDate) p.push('تاريخ العودة: ' + t.returnDate); if (t.reason) p.push('سبب السفر: ' + t.reason); lines.push('• ' + p.join(' | ')); });
    }
    if ((data.jobs || []).length) {
      lines.push('جهات العمل:');
      data.jobs.forEach(j => { const p = []; if (j.company) p.push(j.company); if (j.position) p.push(j.position); lines.push('• ' + p.join(' — ')); });
    }
    if (data.orgJoinDate || data.orgLeaveDate || data.orgLeaveReason) {
      lines.push('العمل مع جهة العمل/المؤسسة:');
      if (data.orgJoinDate) lines.push('• تاريخ الانضمام: ' + data.orgJoinDate);
      if (data.orgLeaveDate) lines.push('• تاريخ الانفصال: ' + data.orgLeaveDate);
      if (data.orgLeaveReason) lines.push('• سبب الانفصال: ' + data.orgLeaveReason);
    }
    bullets('العمل الحالي', data.currentRoles);
    bullets('الأعمال والمهام مع الجهة/المؤسسة', data.orgTasks);
    bullets('أبرز الإنجازات', data.achievements);
    push('الحالة الاجتماعية', data.maritalStatus);
    if ((data.wives || []).length) {
      lines.push('الزوجات:');
      data.wives.forEach(w => { const p = []; if (w.name) p.push(w.name); if (w.work) p.push('أعمالها خارج المنزل: ' + w.work); lines.push('• ' + p.join(' | ')); });
    }
    if ((data.children || []).length) {
      lines.push(`الأولاد (العدد: ${data.children.length}):`);
      data.children.forEach(c => { const p = []; if (c.name) p.push(c.name); if (c.age) p.push('العمر: ' + c.age); if (c.work) p.push('العمل: ' + c.work); lines.push('• ' + p.join(' | ')); });
    }
    if ((data.firstRelatives || []).length) {
      lines.push('الأقارب من الدرجة الأولى:');
      data.firstRelatives.forEach(r => { const p = []; if (r.name) p.push(r.name); if (r.relation) p.push('صلة القرابة: ' + r.relation); if (r.work) p.push('العمل: ' + r.work); lines.push('• ' + p.join(' | ')); });
    }
    if ((data.secondRelatives || []).length) {
      lines.push('المقربون من الدرجة الثانية:');
      data.secondRelatives.forEach(r => { const p = []; if (r.name) p.push(r.name); if (r.relation) p.push('صلة القرابة: ' + r.relation); if (r.work) p.push('العمل: ' + r.work); lines.push('• ' + p.join(' | ')); });
    }
    if ((data.acquaintances || []).length) {
      lines.push('المعارف:');
      data.acquaintances.forEach(a => { const p = []; if (a.name) p.push(a.name); if (a.work) p.push('عمله: ' + a.work); lines.push('• ' + p.join(' | ')); });
    }
    push('أبرز البيانات والملاحظات', data.notes);
    return lines.join('\n');
  },

  updateReport() {
    const box = document.getElementById('autoReportBox');
    if (!box) return;
    box.value = this.buildReport(this.collectFormData());
  },

  copyReport() {
    const box = document.getElementById('autoReportBox');
    if (!box) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(box.value).then(() => alert('✅ تم نسخ التقرير')).catch(() => this.fallbackCopy(box));
    } else this.fallbackCopy(box);
  },

  fallbackCopy(box) {
    box.select();
    try { document.execCommand('copy'); alert('✅ تم نسخ التقرير'); }
    catch (e) { alert('انسخ النص يدوياً من الحقل'); }
  },

  locateCoordInput(input) {
    if (!input) return;
    if (!navigator.geolocation) { alert('تحديد الموقع غير مدعوم في هذا المتصفح'); return; }
    input.value = 'جاري تحديد الموقع...';
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        input.value = pos.coords.latitude.toFixed(6) + ',' + pos.coords.longitude.toFixed(6);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      },
      (err) => { input.value = ''; alert('تعذر تحديد الموقع: ' + (err.message || 'الرجاء السماح بالوصول للموقع')); },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  },

  openMapForInput(input) {
    if (!input) return;
    const v = (input.value || '').trim();
    if (!v) { alert('أدخل الإحداثيات أولاً (مثال: 15.3694, 44.1910) أو اضغط 📡 موقعي'); return; }
    window.open('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(v), '_blank');
  },

  async openForm(id = null) {
    const schema = SCHEMAS[this.currentSection];
    const rec = id ? Storage.get(this.currentSection, id) : null;
    const data = {};
    if (rec) {
      for (const f of schema.fields) {
        let v = rec.data ? rec.data[f.key] : undefined;
        if (f.sensitive && Array.isArray(v)) {
          v = await Promise.all(v.map(async x => (typeof x === 'string' && x.startsWith('ENC:')) ? await CryptoAuth.decryptText(x) : x));
        } else if (f.sensitive && typeof v === 'string' && v.startsWith('ENC:')) {
          try { v = await CryptoAuth.decryptText(v); } catch (e) { v = ''; }
        }
        if (v === undefined || v === null) v = (f.type === 'list' || f.type === 'group') ? [] : '';
        data[f.key] = v;
      }
    }
    this.renderFormWithData(data, id);
  },

  cancelForm() {
    const draft = this.collectFormData();
    const id = this.currentEditingId;
    this._undoDraft = draft;
    this._undoId = id;
    document.getElementById('formModal').classList.remove('open');
    this.currentEditingId = null;
    const toast = document.getElementById('undoToast');
    toast.classList.add('show');
    clearTimeout(this._undoTimer);
    this._undoTimer = setTimeout(() => {
      toast.classList.remove('show');
      this._undoDraft = null;
      this._undoId = null;
    }, 12000);
  },

  async saveForm() {
    const schema = SCHEMAS[this.currentSection];
    const form = document.getElementById('dynamicForm');
    const data = this.collectFormData();
    let valid = true;
    schema.fields.forEach(f => {
      if (f.type === 'report' || !f.required) return;
      let ok;
      if (f.type === 'list' || f.type === 'group') ok = Array.isArray(data[f.key]) && data[f.key].length > 0;
      else ok = String(data[f.key] || '').trim() !== '';
      if (!ok) {
        valid = false;
        const ctrl = form.querySelector(`[data-field="${f.key}"]`);
        if (ctrl) ctrl.classList.add('error');
      }
    });
    if (!valid) { alert('يرجى ملء الحقول المطلوبة (المُعلّمة بـ *)'); return; }
    data.autoReport = this.buildReport(data);
    const btnSave = document.getElementById('btnSaveForm');
    btnSave.disabled = true;
    const oldText = btnSave.textContent;
    btnSave.textContent = 'جاري الحفظ...';
    try {
      for (const f of schema.fields) {
        if (!f.sensitive) continue;
        if (f.type === 'list') {
          const arr = Array.isArray(data[f.key]) ? data[f.key] : [];
          data[f.key] = await Promise.all(arr.map(v => v ? CryptoAuth.encryptText(v) : v));
        } else if (typeof data[f.key] === 'string' && data[f.key] !== '') {
          data[f.key] = await CryptoAuth.encryptText(data[f.key]);
        }
      }
      if (this.currentEditingId) await Storage.update(this.currentSection, this.currentEditingId, data);
      else await Storage.add(this.currentSection, data);
      this.closeForm();
      this.renderSection();
    } catch (e) {
      alert('حدث خطأ أثناء الحفظ: ' + (e.message || e));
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

  async backup() {
    try {
      const p1 = prompt('أدخل كلمة مرور لتشفير النسخة الاحتياطية (مستقلة عن كلمة مرور التطبيق):');
      if (p1 === null) return;
      const pwd = p1.trim();
      if (pwd.length < 4) { alert('كلمة مرور النسخة يجب أن تكون 4 أحرف على الأقل'); return; }
      const p2 = prompt('أعد إدخال كلمة مرور النسخة الاحتياطية للتأكيد:');
      if (p2 === null) return;
      if (p2.trim() !== pwd) { alert('كلمتا المرور غير متطابقتين'); return; }
      const json = await Storage.exportEncrypted(pwd);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const date = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `pfm_backup_encrypted_${date}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      alert('✅ تم إنشاء نسخة احتياطية مشفرة. احفظ كلمة مرورها في مكان آمن.');
    } catch (e) {
      alert('❌ خطأ أثناء إنشاء النسخة: ' + (e.message || e));
    }
  },

  restore() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async (ev) => {
        const text = ev.target.result;
        let parsed;
        try { parsed = JSON.parse(text); }
        catch (err) { alert('❌ الملف ليس بصيغة JSON صالحة'); return; }
        let pwd = null;
        if (parsed.encrypted) {
          pwd = prompt('هذه النسخة الاحتياطية مشفرة. أدخل كلمة مرور النسخة الاحتياطية:');
          if (pwd === null) return;
          if (!pwd.trim()) { alert('كلمة المرور مطلوبة'); return; }
        }
        if (!confirm('سيتم استبدال جميع البيانات الحالية. هل تريد المتابعة؟')) return;
        try {
          await Storage.import(text, pwd);
          alert('✅ تمت الاستعادة بنجاح');
          this.showSection(this.currentSection);
        } catch (err) { alert('❌ خطأ: ' + err.message); }
      };
      reader.readAsText(file);
    };
    input.click();
  },

  pdfCell(field, rec) {
    if (field.sensitive) return '(مشفرة)';
    if (field.type === 'report') return this.esc(rec.data.autoReport || '').replace(/\n/g, '<br>');
    if (field.type === 'list') {
      const arr = rec.data[field.key];
      if (!Array.isArray(arr)) return '—';
      const v = arr.filter(x => String(x || '').trim() !== '');
      return v.length ? v.map(x => '• ' + this.esc(String(x))).join('<br>') : '—';
    }
    if (field.type === 'group') {
      const arr = rec.data[field.key];
      if (!Array.isArray(arr)) return '—';
      const rows = arr.map(item => {
        const parts = [];
        field.template.forEach(sf => {
          const val = item ? item[sf.key] : '';
          if (val && String(val).trim() !== '') parts.push(`${this.esc(sf.label)}: ${this.esc(String(val))}`);
        });
        return parts.join('، ');
      }).filter(Boolean);
      return rows.length ? rows.map((r, i) => `${i + 1}) ${r}`).join('<br>') : '—';
    }
    const v = rec.data[field.key];
    return (v !== undefined && v !== null && String(v).trim() !== '') ? this.esc(String(v)) : '—';
  },

  exportPDF(recordId = null) {
    const schema = SCHEMAS[this.currentSection];
    let records;
    if (recordId) { const one = Storage.get(this.currentSection, recordId); records = one ? [one] : []; }
    else records = Storage.getAll(this.currentSection);
    if (records.length === 0) { alert('لا توجد سجلات للتصدير.'); return; }
    const now = new Date();
    const dateStr = now.toLocaleDateString('ar-EG') + ' - ' + now.toLocaleTimeString('ar-EG');
    const html = records.map(rec => {
      const primary = schema.fields.find(f => f.required) || schema.fields[0];
      const title = rec.data[primary.key] || 'سجل بدون عنوان';
      const rows = schema.fields.map(f => `<tr><td>${this.esc(f.label)}</td><td>${this.pdfCell(f, rec)}</td></tr>`).join('');
      return `<div class="print-record"><div class="print-header"><h1>PersonalFilesManager</h1><p>${this.esc(schema.title)} — ${this.esc(title)}</p><p>تاريخ التصدير: ${this.esc(dateStr)}</p></div><table class="print-table">${rows}</table><div class="print-footer">نظام إدارة الملفات الشخصية والتوثيق الإلكتروني</div></div>`;
    }).join('');
    document.getElementById('printArea').innerHTML = html;
    setTimeout(() => window.print(), 200);
  }
});

function bootPFM() {
  if (typeof App !== 'undefined' && typeof App.initLock === 'function' && !App._booted) {
    App._booted = true;
    App.initLock();
  }
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootPFM);
else bootPFM();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(e => console.warn(e));
  });
}

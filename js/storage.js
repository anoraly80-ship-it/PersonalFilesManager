const STORAGE_KEY = 'pfm_data_v1';
const AUTH_KEY = 'pfm_auth_v1';
const DB_NAME = 'pfm_db';
const DB_VERSION = 1;
const STORE_RECORDS = 'records';

const CryptoAuth = {
  key: null,

  isSupported() {
    return !!(window.crypto && window.crypto.subtle);
  },

  bufToB64(buf) {
    const bytes = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  },

  b64ToBuf(b64) {
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr.buffer;
  },

  randBytes(n) {
    const a = new Uint8Array(n);
    crypto.getRandomValues(a);
    return a;
  },

  makeRecoveryKey() {
    const bytes = this.randBytes(24);
    return this.bufToB64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  },

  async deriveWrapKey(secret, saltB64) {
    const enc = new TextEncoder();
    const salt = new Uint8Array(this.b64ToBuf(saltB64));
    const base = await crypto.subtle.importKey(
      'raw', enc.encode(String(secret)), 'PBKDF2', false, ['deriveKey']
    );
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
      base,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  },

  async wrapDek(rawDek, wrapKey) {
    const iv = this.randBytes(12);
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, wrapKey, rawDek);
    return { iv: this.bufToB64(iv), ct: this.bufToB64(ct) };
  },

  async unwrapDek(wrapped, wrapKey) {
    const iv = new Uint8Array(this.b64ToBuf(wrapped.iv));
    const ct = this.b64ToBuf(wrapped.ct);
    const raw = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, wrapKey, ct);
    return new Uint8Array(raw);
  },

  async importDek(raw) {
    return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
  },

  hasAuth() {
    return !!localStorage.getItem(AUTH_KEY);
  },

  getAuthObj() {
    try { return JSON.parse(localStorage.getItem(AUTH_KEY) || 'null'); } catch (e) { return null; }
  },

  isLegacyAuth(auth) {
    return !!(auth && !auth.v);
  },

  async setup(password) {
    password = String(password || '').trim();
    if (!this.isSupported()) throw new Error('التشفير غير مدعوم هنا');
    if (password.length < 4) throw new Error('كلمة المرور يجب أن تكون 4 أحرف على الأقل');

    const saltPw = this.bufToB64(this.randBytes(16));
    const saltRk = this.bufToB64(this.randBytes(16));
    const recoveryKey = this.makeRecoveryKey();
    const rawDek = this.randBytes(32);

    const kWp = await this.deriveWrapKey(password, saltPw);
    const kRk = await this.deriveWrapKey(recoveryKey, saltRk);
    const wrappedPw = await this.wrapDek(rawDek, kWp);
    const wrappedRk = await this.wrapDek(rawDek, kRk);

    const auth = {
      v: 2,
      saltPw, wrappedPw,
      saltRk, wrappedRk,
      createdAt: new Date().toISOString()
    };
    localStorage.setItem(AUTH_KEY, JSON.stringify(auth));
    this.key = await this.importDek(rawDek);
    return { recoveryKey };
  },

  async login(password) {
    password = String(password || '').trim();
    if (!this.isSupported()) throw new Error('التشفير غير مدعوم هنا');
    const auth = this.getAuthObj();
    if (!auth) throw new Error('لم يتم إعداد كلمة المرور بعد');

    if (this.isLegacyAuth(auth)) {
      let oldKey;
      try {
        oldKey = await this.deriveWrapKey(password, auth.salt);
        const iv = new Uint8Array(this.b64ToBuf(auth.iv));
        const ct = this.b64ToBuf(auth.verify);
        const dec = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, oldKey, ct);
        if (new TextDecoder().decode(dec) !== 'PFM_VERIFY_OK') throw new Error('bad');
      } catch (e) {
        throw new Error('كلمة المرور غير صحيحة');
      }
      const recoveryKey = await this.migrateLegacy(password, oldKey);
      return { recoveryKey };
    }

    try {
      const kWp = await this.deriveWrapKey(password, auth.saltPw);
      const raw = await this.unwrapDek(auth.wrappedPw, kWp);
      this.key = await this.importDek(raw);
      return { recoveryKey: null };
    } catch (e) {
      throw new Error('كلمة المرور غير صحيحة');
    }
  },

  async loginWithRecovery(recoveryKey) {
    recoveryKey = String(recoveryKey || '').trim();
    if (!this.isSupported()) throw new Error('التشفير غير مدعوم هنا');
    const auth = this.getAuthObj();
    if (!auth || this.isLegacyAuth(auth)) throw new Error('مفتاح الاسترداد غير متاح لهذا الإعداد');
    try {
      const kRk = await this.deriveWrapKey(recoveryKey, auth.saltRk);
      const raw = await this.unwrapDek(auth.wrappedRk, kRk);
      this.key = await this.importDek(raw);
      return { recoveryKey: null };
    } catch (e) {
      throw new Error('مفتاح الاسترداد غير صحيح');
    }
  },

  async decryptSensitiveFields(section, data) {
    const schema = (typeof SCHEMAS !== 'undefined') ? SCHEMAS[section] : null;
    if (!schema) return data;
    for (const f of schema.fields) {
      if (!f.sensitive) continue;
      const v = data[f.key];
      if (f.type === 'list' && Array.isArray(v)) {
        const out = [];
        for (const x of v) {
          if (typeof x === 'string' && x.startsWith('ENC:')) {
            try { out.push(await this.decryptText(x)); } catch (e) { out.push(''); }
          } else out.push(x);
        }
        data[f.key] = out;
      } else if (typeof v === 'string' && v.startsWith('ENC:')) {
        try { data[f.key] = await this.decryptText(v); } catch (e) { data[f.key] = ''; }
      }
    }
    return data;
  },

  async migrateLegacy(password, oldKey) {
    this.key = oldKey;

    let rows = [];
    try { rows = await idbGetAll(STORE_RECORDS); } catch (e) { rows = []; }

    const cache = {};
    for (const r of rows) {
      let data;
      if (r.enc) {
        try { data = JSON.parse(await this.decryptText(r.enc)); } catch (e) { data = {}; }
      } else {
        data = r.data || {};
      }
      data = await this.decryptSensitiveFields(r.section, data);
      cache[r.section] = cache[r.section] || [];
      cache[r.section].push({
        id: r.id, createdAt: r.createdAt, updatedAt: r.updatedAt, data
      });
    }

    if (rows.length === 0) {
      try {
        const local = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
        for (const sec of Object.keys(local)) {
          for (const rec of (local[sec] || [])) {
            let data = rec.data || {};
            data = await this.decryptSensitiveFields(sec, data);
            cache[sec] = cache[sec] || [];
            cache[sec].push({
              id: rec.id || ('r_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8)),
              createdAt: rec.createdAt, updatedAt: rec.updatedAt, data
            });
          }
        }
        if (Object.keys(cache).length) localStorage.removeItem(STORAGE_KEY);
      } catch (e) {}
    }

    const saltPw = this.bufToB64(this.randBytes(16));
    const saltRk = this.bufToB64(this.randBytes(16));
    const recoveryKey = this.makeRecoveryKey();
    const rawDek = this.randBytes(32);

    const kWp = await this.deriveWrapKey(password, saltPw);
    const kRk = await this.deriveWrapKey(recoveryKey, saltRk);
    const wrappedPw = await this.wrapDek(rawDek, kWp);
    const wrappedRk = await this.wrapDek(rawDek, kRk);

    const auth = {
      v: 2,
      saltPw, wrappedPw,
      saltRk, wrappedRk,
      createdAt: new Date().toISOString()
    };
    localStorage.setItem(AUTH_KEY, JSON.stringify(auth));
    this.key = await this.importDek(rawDek);

    Storage._cache = cache;
    Storage._loaded = true;
    await Storage._saveToIDB();
    return recoveryKey;
  },

  async reset() {
    localStorage.removeItem(AUTH_KEY);
    this.key = null;
  },

  async encryptText(plain) {
    if (!this.key) throw new Error('التطبيق مقفل');
    const iv = this.randBytes(12);
    const ct = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      this.key,
      new TextEncoder().encode(String(plain))
    );
    return 'ENC:' + this.bufToB64(iv) + ':' + this.bufToB64(ct);
  },

  async decryptText(payload) {
    const str = String(payload || '');
    if (!str.startsWith('ENC:')) return payload;
    if (!this.key) throw new Error('التطبيق مقفل');
    const parts = str.split(':');
    if (parts.length !== 3) return payload;
    const iv = new Uint8Array(this.b64ToBuf(parts[1]));
    const ct = this.b64ToBuf(parts[2]);
    const dec = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, this.key, ct);
    return new TextDecoder().decode(dec);
  }
};

let idb = null;

function openIDB() {
  return new Promise((resolve, reject) => {
    if (idb) { resolve(idb); return; }
    if (!('indexedDB' in window)) { reject(new Error('IndexedDB غير مدعوم')); return; }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const d = e.target.result;
      if (!d.objectStoreNames.contains(STORE_RECORDS)) {
        const store = d.createObjectStore(STORE_RECORDS, { keyPath: 'id' });
        store.createIndex('section', 'section', { unique: false });
      }
    };
    req.onsuccess = () => { idb = req.result; resolve(idb); };
    req.onerror = () => reject(req.error);
  });
}

function idbGetAll(storeName) {
  return new Promise((resolve, reject) => {
    openIDB().then((d) => {
      const tx = d.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    }).catch(reject);
  });
}

function idbClear(storeName) {
  return new Promise((resolve, reject) => {
    openIDB().then((d) => {
      const tx = d.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    }).catch(reject);
  });
}

function idbPutAll(storeName, items) {
  return new Promise((resolve, reject) => {
    openIDB().then((d) => {
      const tx = d.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      items.forEach((item) => store.put(item));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    }).catch(reject);
  });
}

const Storage = {
  _cache: {},
  _loaded: false,

  async init() {
    await openIDB();
    const rows = await idbGetAll(STORE_RECORDS);

    if (rows.length > 0) {
      const data = {};
      let needRewrite = false;
      for (const r of rows) {
        let recData;
        if (r.enc) {
          recData = JSON.parse(await CryptoAuth.decryptText(r.enc));
        } else {
          recData = r.data || {};
          needRewrite = true;
        }
        data[r.section] = data[r.section] || [];
        data[r.section].push({
          id: r.id, createdAt: r.createdAt, updatedAt: r.updatedAt, data: recData
        });
      }
      this._cache = data;
      this._loaded = true;
      if (needRewrite) await this._saveToIDB();
      return true;
    }

    try {
      const local = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      if (Object.keys(local).length > 0) {
        this._cache = local;
        this._loaded = true;
        localStorage.removeItem(STORAGE_KEY);
        await this._saveToIDB();
        return true;
      }
    } catch (e) {}

    this._cache = {};
    this._loaded = true;
    return true;
  },

  async _saveToIDB() {
    const rows = [];
    const sections = Object.keys(this._cache || {});
    for (const section of sections) {
      const list = this._cache[section] || [];
      for (const rec of list) {
        const enc = await CryptoAuth.encryptText(JSON.stringify(rec.data || {}));
        rows.push({
          id: rec.id,
          section: section,
          createdAt: rec.createdAt,
          updatedAt: rec.updatedAt,
          v: 2,
          enc: enc
        });
      }
    }
    await idbClear(STORE_RECORDS);
    await idbPutAll(STORE_RECORDS, rows);
  },

  load() {
    return this._cache;
  },

  async save(data) {
    this._cache = data;
    await this._saveToIDB();
    return true;
  },

  getAll(sectionId) {
    return this.load()[sectionId] || [];
  },

  get(sectionId, id) {
    return this.getAll(sectionId).find(r => r.id === id) || null;
  },

  async add(sectionId, data) {
    const all = this.load();
    const record = {
      id: 'r_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      data: data
    };
    all[sectionId] = [...(all[sectionId] || []), record];
    await this.save(all);
    return record;
  },

  async update(sectionId, id, data) {
    const all = this.load();
    const list = all[sectionId] || [];
    const idx = list.findIndex(r => r.id === id);
    if (idx === -1) return null;
    list[idx] = { ...list[idx], data: data, updatedAt: new Date().toISOString() };
    all[sectionId] = list;
    await this.save(all);
    return list[idx];
  },

  async remove(sectionId, id) {
    const all = this.load();
    all[sectionId] = (all[sectionId] || []).filter(r => r.id !== id);
    await this.save(all);
  },

  export() {
    return JSON.stringify({
      app: 'PersonalFilesManager',
      version: '4.0',
      exportedAt: new Date().toISOString(),
      data: this.load()
    }, null, 2);
  },

  async exportEncrypted(password) {
    password = String(password || '').trim();
    if (password.length < 4) throw new Error('كلمة مرور النسخة الاحتياطية يجب أن تكون 4 أحرف على الأقل');
    if (!CryptoAuth.isSupported()) throw new Error('التشفير غير مدعوم هنا');
    const payload = {
      app: 'PersonalFilesManager',
      version: '4.1',
      exportedAt: new Date().toISOString(),
      data: this.load()
    };
    const saltB64 = CryptoAuth.bufToB64(CryptoAuth.randBytes(16));
    const key = await CryptoAuth.deriveWrapKey(password, saltB64);
    const iv = CryptoAuth.randBytes(12);
    const plainBytes = new TextEncoder().encode(JSON.stringify(payload));
    const ctBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plainBytes);
    return JSON.stringify({
      app: 'PersonalFilesManager',
      version: '4.1',
      encrypted: true,
      kdf: 'PBKDF2-SHA256-100000',
      salt: saltB64,
      iv: CryptoAuth.bufToB64(iv),
      ciphertext: CryptoAuth.bufToB64(ctBuf)
    }, null, 2);
  },

  async import(json, backupPassword = null) {
    let parsed;
    try { parsed = JSON.parse(json); }
    catch (e) { throw new Error('الملف ليس بصيغة JSON صالحة'); }

    if (parsed.encrypted) {
      if (!backupPassword) throw new Error('هذه النسخة مشفرة، أدخل كلمة المرور');
      if (!CryptoAuth.isSupported()) throw new Error('فك التشفير غير مدعوم هنا');
      try {
        const key = await CryptoAuth.deriveWrapKey(String(backupPassword).trim(), parsed.salt);
        const iv = new Uint8Array(CryptoAuth.b64ToBuf(parsed.iv));
        const ct = CryptoAuth.b64ToBuf(parsed.ciphertext);
        const dec = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct);
        parsed = JSON.parse(new TextDecoder().decode(dec));
      } catch (e) {
        throw new Error('كلمة مرور النسخة الاحتياطية غير صحيحة');
      }
    }

    if (parsed.app !== 'PersonalFilesManager')
      throw new Error('هذا الملف لا يخص PersonalFilesManager');

    await this.save(parsed.data || {});
    return true;
  },

  async wipeAll() {
    try { await idbClear(STORE_RECORDS); } catch (e) {}
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
    this._cache = {};
    this._loaded = false;
  }
};

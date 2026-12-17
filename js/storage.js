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

  async deriveKey(password, saltB64) {
    const enc = new TextEncoder();
    const salt = new Uint8Array(this.b64ToBuf(saltB64));
    const baseKey = await crypto.subtle.importKey(
      'raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']
    );
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  },

  hasAuth() {
    return !!localStorage.getItem(AUTH_KEY);
  },

  async setup(password) {
    password = String(password || '').trim();
    if (!this.isSupported()) throw new Error('التشفير غير مدعوم هنا');
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const saltB64 = this.bufToB64(salt);
    const key = await this.deriveKey(password, saltB64);

    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      new TextEncoder().encode('PFM_VERIFY_OK')
    );

    const auth = {
      salt: saltB64,
      iv: this.bufToB64(iv),
      verify: this.bufToB64(ct),
      createdAt: new Date().toISOString()
    };
    localStorage.setItem(AUTH_KEY, JSON.stringify(auth));
    this.key = key;
    return true;
  },

  async login(password) {
    password = String(password || '').trim();
    if (!this.isSupported()) throw new Error('التشفير غير مدعوم هنا');
    const raw = localStorage.getItem(AUTH_KEY);
    if (!raw) throw new Error('لم يتم إعداد كلمة المرور بعد');
    const auth = JSON.parse(raw);
    const key = await this.deriveKey(password, auth.salt);

    try {
      const iv = new Uint8Array(this.b64ToBuf(auth.iv));
      const ct = this.b64ToBuf(auth.verify);
      const dec = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct);
      const text = new TextDecoder().decode(dec);
      if (text !== 'PFM_VERIFY_OK') throw new Error('bad');
      this.key = key;
      return true;
    } catch (e) {
      console.error('Login decrypt error:', e);
      throw new Error('كلمة المرور غير صحيحة');
    }
  },

  async reset() {
    localStorage.removeItem(AUTH_KEY);
    this.key = null;
  },

  async encryptText(plain) {
    if (!this.key) throw new Error('التطبيق مقفل');
    const iv = crypto.getRandomValues(new Uint8Array(12));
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
      this._cache = this._organize(rows);
      this._loaded = true;
      return true;
    }

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1500);
      const res = await fetch('/api/load', { cache: 'no-store', signal: controller.signal });
      clearTimeout(timer);

      if (res.ok) {
        const json = await res.json();
        if (json.ok && json.data && Object.keys(json.data).length > 0) {
          this._cache = json.data;
          this._loaded = true;
          await this._saveToIDB();
          if (json.auth) localStorage.setItem(AUTH_KEY, json.auth);
          return true;
        }
      }
    } catch (e) {}

    try {
      const localData = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      if (Object.keys(localData).length > 0) {
        this._cache = localData;
        this._loaded = true;
        await this._saveToIDB();
        return true;
      }
    } catch (e) {}

    this._cache = {};
    this._loaded = true;
    return true;
  },

  _organize(rows) {
    const data = {};
    rows.forEach((r) => {
      data[r.section] = data[r.section] || [];
      data[r.section].push({
        id: r.id,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
        data: r.data
      });
    });
    return data;
  },

  _flatten() {
    const records = [];
    Object.keys(this._cache).forEach((section) => {
      (this._cache[section] || []).forEach((rec) => {
        records.push({
          id: rec.id,
          section: section,
          data: rec.data || {},
          createdAt: rec.createdAt,
          updatedAt: rec.updatedAt
        });
      });
    });
    return records;
  },

  async _saveToIDB() {
    const records = this._flatten();
    await idbClear(STORE_RECORDS);
    await idbPutAll(STORE_RECORDS, records);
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
      version: '3.0',
      exportedAt: new Date().toISOString(),
      data: this.load()
    }, null, 2);
  },

  async import(json) {
    let parsed;
    try { parsed = JSON.parse(json); }
    catch { throw new Error('الملف ليس بصيغة JSON صالحة'); }

    if (parsed.app !== 'PersonalFilesManager')
      throw new Error('هذا الملف لا يخص PersonalFilesManager');

    await this.save(parsed.data || {});
    return true;
  }
};

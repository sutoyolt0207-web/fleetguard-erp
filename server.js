const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname)));

const PORT = process.env.PORT || 3000;
const DB_PATH = path.join(__dirname, 'database.json');

// ============ JSON DATABASE ENGINE ============
function loadDB() {
  try {
    if (fs.existsSync(DB_PATH)) {
      const raw = fs.readFileSync(DB_PATH, 'utf8');
      return JSON.parse(raw);
    }
  } catch (e) { console.error('[DB] Load error:', e.message); }
  return getDefaultDB();
}

function getDefaultDB() {
  return {
    users: [
      { id: 1, username: 'admin', password: 'admin', nama: 'Master Admin', role: 'admin', depo: null },
      { id: 2, username: 'bjm', password: 'bjm', nama: 'Admin BJM', role: 'user', depo: 'Banjarmasin' },
      { id: 3, username: 'brb', password: 'brb', nama: 'Admin BRB', role: 'user', depo: 'Barabai' },
      { id: 4, username: 'btl', password: 'btl', nama: 'Admin BTL', role: 'user', depo: 'Batulicin' },
      { id: 5, username: 'tjg', password: 'tjg', nama: 'Admin TJG', role: 'user', depo: 'Tanjung' }
    ],
    armada: [],
    bbm: [],
    administratif: [],
    mutasi: [],
    audit_log: [],
    sequences: { armada: 0, bbm: 0, administratif: 0, mutasi: 0, audit_log: 0 }
  };
}

function saveDB(db) {
  try {
    const dir = path.dirname(DB_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
  } catch (e) { console.error('[DB] Save error:', e.message); }
}

function nextId(db, entity) {
  db.sequences[entity] = (db.sequences[entity] || 0) + 1;
  return db.sequences[entity];
}

function audit(db, username, action, entity, entityId, detail) {
  db.audit_log.push({
    id: nextId(db, 'audit_log'),
    username: username || 'system',
    action,
    entity: entity || '',
    entity_id: entityId || null,
    detail: detail || '',
    created_at: new Date().toISOString()
  });
  if (db.audit_log.length > 500) db.audit_log = db.audit_log.slice(-500);
}

// ============ AUTH ============
app.post('/api/auth/login', (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) return res.status(400).json({ error: 'Username dan password wajib diisi' });
    const db = loadDB();
    const user = db.users.find(u => u.username === username && u.password === password);
    if (!user) return res.status(401).json({ error: 'Username atau password salah' });
    audit(db, username, 'login', 'user', user.id, 'Login sukses');
    saveDB(db);
    res.json({ id: user.id, username: user.username, nama: user.nama, role: user.role, depo: user.depo });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ============ DASHBOARD ============
app.get('/api/dashboard/master', (req, res) => {
  try {
    const db = loadDB();
    const depoList = ['Banjarmasin', 'Barabai', 'Batulicin', 'Tanjung'];
    const stats = {};
    depoList.forEach(d => {
      stats[d] = {
        armada: db.armada.filter(a => a.depo === d).length,
        bbm: db.bbm.filter(b => b.depo === d).length,
        bbmPending: db.bbm.filter(b => b.depo === d && b.status === 'pending').length,
        adm: db.administratif.filter(a => a.depo === d).length,
        mutasi: db.mutasi.filter(m => m.depo_asal === d).length
      };
    });
    res.json({ stats });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/dashboard/depo', (req, res) => {
  try {
    const depo = req.query.depo || '';
    if (!depo) return res.status(400).json({ error: 'Parameter depo required' });
    const db = loadDB();
    const stats = {};
    stats[depo] = {
      armada: db.armada.filter(a => a.depo === depo).length,
      bbm: db.bbm.filter(b => b.depo === depo).length,
      bbmPending: db.bbm.filter(b => b.depo === depo && b.status === 'pending').length,
      adm: db.administratif.filter(a => a.depo === depo).length,
      mutasi: db.mutasi.filter(m => m.depo_asal === depo || m.depo_tujuan === depo).length
    };
    res.json({ stats });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ============ ARMADA CRUD ============
app.get('/api/armada', (req, res) => {
  try {
    const db = loadDB();
    let list = [...db.armada];
    if (req.query.depo) list = list.filter(a => a.depo === req.query.depo);
    list = list.map(a => {
      const bbmEntries = db.bbm.filter(b => b.armada_id === a.id && b.status === 'approved');
      const odoTerakhir = bbmEntries.length ? Math.max(...bbmEntries.map(b => b.odo || 0)) : 0;
      return { ...a, odo_terakhir: odoTerakhir };
    });
    list.sort((a, b) => a.depo.localeCompare(b.depo) || a.no_lambung.localeCompare(b.no_lambung));
    res.json(list);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/armada', (req, res) => {
  try {
    const { no_lambung, plat_no, merk, tipe, armada_type, jenis_kendaraan, status_unit, tahun, sopir, telpon, depo } = req.body;
    if (!no_lambung || !plat_no) return res.status(400).json({ error: 'No Lambung dan Plat No wajib' });
    const db = loadDB();
    const arm = {
      id: nextId(db, 'armada'),
      no_lambung, plat_no, merk: merk || '', tipe: tipe || '',
      armada_type: armada_type || '', jenis_kendaraan: jenis_kendaraan || '', status_unit: status_unit || '',
      tahun: tahun || 0, sopir: sopir || '', telpon: telpon || '',
      depo: depo || 'Banjarmasin', status: 'aktif',
      created_at: new Date().toISOString(), updated_at: new Date().toISOString()
    };
    db.armada.push(arm);
    audit(db, req.body._user || 'system', 'create', 'armada', arm.id, no_lambung);
    saveDB(db);
    res.json({ id: arm.id, message: 'Armada ditambahkan' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/armada/:id', (req, res) => {
  try {
    const db = loadDB();
    const idx = db.armada.findIndex(a => a.id == req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Armada tidak ditemukan' });
    const { no_lambung, plat_no, merk, tipe, armada_type, jenis_kendaraan, status_unit, tahun, sopir, telpon, depo } = req.body;
    db.armada[idx] = { ...db.armada[idx], no_lambung, plat_no, merk, tipe, armada_type, jenis_kendaraan, status_unit, tahun, sopir, telpon, depo, updated_at: new Date().toISOString() };
    audit(db, req.body._user || 'system', 'update', 'armada', parseInt(req.params.id), no_lambung);
    saveDB(db);
    res.json({ message: 'Armada diperbarui' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/armada/:id', (req, res) => {
  try {
    const db = loadDB();
    const idx = db.armada.findIndex(a => a.id == req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Armada tidak ditemukan' });
    db.armada.splice(idx, 1);
    audit(db, req.query._user || 'system', 'delete', 'armada', parseInt(req.params.id), '');
    saveDB(db);
    res.json({ message: 'Armada dihapus' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ============ BBM CRUD ============
app.get('/api/bbm', (req, res) => {
  try {
    const db = loadDB();
    let list = db.bbm.map(b => {
      const arm = db.armada.find(a => a.id === b.armada_id);
      return { ...b, armada_no_lambung: arm ? arm.no_lambung : null, armada_plat_no: arm ? arm.plat_no : null, armada_depo: arm ? arm.depo : null };
    });
    if (req.query.depo) list = list.filter(b => b.depo === req.query.depo);
    if (req.query.status) list = list.filter(b => b.status === req.query.status);
    if (req.query.armada_id) list = list.filter(b => b.armada_id == req.query.armada_id);
    if (req.query.from) list = list.filter(b => b.tanggal >= req.query.from);
    if (req.query.to) list = list.filter(b => b.tanggal <= req.query.to);
    list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    res.json(list);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/bbm', (req, res) => {
  try {
    let { armada_id, tanggal, jenis_bbm, odo, liter, harga_per_liter, total_harga, tujuan, keterangan, depo, created_by } = req.body;
    const db = loadDB();
    const arm = db.armada.find(a => a.id == armada_id);
    if (!arm) return res.status(400).json({ error: 'Armada tidak ditemukan' });
    depo = depo || arm.depo || 'Banjarmasin';
    const entry = {
      id: nextId(db, 'bbm'),
      armada_id: parseInt(armada_id),
      tanggal: tanggal || new Date().toISOString().slice(0, 10),
      jenis_bbm: jenis_bbm || '',
      odo: odo || 0, liter: liter || 0, harga_per_liter: harga_per_liter || 0,
      total_harga: total_harga || 0, tujuan: tujuan || '', keterangan: keterangan || '',
      depo, status: 'pending', created_by: created_by || '',
      approved_by: '', approved_at: null, rejected_by: '', rejected_reason: '',
      created_at: new Date().toISOString(), updated_at: new Date().toISOString()
    };
    db.bbm.push(entry);
    audit(db, created_by || 'system', 'create', 'bbm', entry.id, `${arm.no_lambung} - ${liter}L`);
    saveDB(db);
    res.json({ id: entry.id, message: 'BBM dicatat' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/bbm/:id', (req, res) => {
  try {
    const db = loadDB();
    const idx = db.bbm.findIndex(b => b.id == req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Data tidak ditemukan' });
    if (db.bbm[idx].status === 'approved') return res.status(403).json({ error: 'Data sudah di-approve, tidak bisa diubah' });
    const { armada_id, tanggal, jenis_bbm, odo, liter, harga_per_liter, total_harga, tujuan, keterangan, depo } = req.body;
    db.bbm[idx] = { ...db.bbm[idx], armada_id: parseInt(armada_id), tanggal, jenis_bbm, odo, liter, harga_per_liter, total_harga, tujuan, keterangan, depo, updated_at: new Date().toISOString() };
    audit(db, req.body._user || 'system', 'update', 'bbm', parseInt(req.params.id), '');
    saveDB(db);
    res.json({ message: 'BBM diperbarui' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/bbm/:id', (req, res) => {
  try {
    const db = loadDB();
    const idx = db.bbm.findIndex(b => b.id == req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Data tidak ditemukan' });
    if (db.bbm[idx].status === 'approved') return res.status(403).json({ error: 'Data sudah di-approve, tidak bisa dihapus' });
    db.bbm.splice(idx, 1);
    audit(db, req.query._user || 'system', 'delete', 'bbm', parseInt(req.params.id), '');
    saveDB(db);
    res.json({ message: 'BBM dihapus' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/bbm/:id/approve', (req, res) => {
  try {
    const db = loadDB();
    const idx = db.bbm.findIndex(b => b.id == req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Data tidak ditemukan' });
    const { approved_by, notes } = req.body;
    db.bbm[idx].status = 'approved';
    db.bbm[idx].approved_by = approved_by || '';
    db.bbm[idx].approved_at = new Date().toISOString();
    if (notes) db.bbm[idx].keterangan = (db.bbm[idx].keterangan || '') + ' | Notes: ' + notes;
    db.bbm[idx].updated_at = new Date().toISOString();
    audit(db, approved_by || 'system', 'approve', 'bbm', parseInt(req.params.id), notes || '');
    saveDB(db);
    res.json({ message: 'BBM disetujui' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/bbm/:id/reject', (req, res) => {
  try {
    const db = loadDB();
    const idx = db.bbm.findIndex(b => b.id == req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Data tidak ditemukan' });
    const { rejected_by, reason } = req.body;
    db.bbm[idx].status = 'rejected';
    db.bbm[idx].rejected_by = rejected_by || '';
    db.bbm[idx].rejected_reason = reason || '';
    db.bbm[idx].updated_at = new Date().toISOString();
    audit(db, rejected_by || 'system', 'reject', 'bbm', parseInt(req.params.id), reason || '');
    saveDB(db);
    res.json({ message: 'BBM ditolak' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ============ ADMINISTRATIF CRUD ============
app.get('/api/administratif', (req, res) => {
  try {
    const db = loadDB();
    let list = db.administratif.map(a => {
      const arm = db.armada.find(x => x.id === a.armada_id);
      return { ...a, armada_no_lambung: arm ? arm.no_lambung : null, armada_plat_no: arm ? arm.plat_no : null };
    });
    if (req.query.depo) list = list.filter(a => a.depo === req.query.depo);
    list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    res.json(list);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/administratif', (req, res) => {
  try {
    let { armada_id, jenis, nomor, berlaku_mulai, berlaku_sampai, biaya, depo } = req.body;
    const db = loadDB();
    const arm = db.armada.find(a => a.id == armada_id);
    if (!arm) return res.status(400).json({ error: 'Armada tidak ditemukan' });
    depo = depo || arm.depo || 'Banjarmasin';
    const entry = {
      id: nextId(db, 'administratif'),
      armada_id: parseInt(armada_id), jenis, nomor: nomor || '',
      berlaku_mulai: berlaku_mulai || null, berlaku_sampai: berlaku_sampai || null,
      biaya: biaya || 0, depo,
      created_at: new Date().toISOString(), updated_at: new Date().toISOString()
    };
    db.administratif.push(entry);
    audit(db, req.body._user || 'system', 'create', 'administratif', entry.id, jenis);
    saveDB(db);
    res.json({ id: entry.id, message: 'Data administratif ditambahkan' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/administratif/:id', (req, res) => {
  try {
    const db = loadDB();
    const idx = db.administratif.findIndex(a => a.id == req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Data tidak ditemukan' });
    const { armada_id, jenis, nomor, berlaku_mulai, berlaku_sampai, biaya, depo } = req.body;
    db.administratif[idx] = { ...db.administratif[idx], armada_id: parseInt(armada_id), jenis, nomor, berlaku_mulai, berlaku_sampai, biaya, depo, updated_at: new Date().toISOString() };
    audit(db, req.body._user || 'system', 'update', 'administratif', parseInt(req.params.id), '');
    saveDB(db);
    res.json({ message: 'Data administratif diperbarui' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/administratif/:id', (req, res) => {
  try {
    const db = loadDB();
    const idx = db.administratif.findIndex(a => a.id == req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Data tidak ditemukan' });
    db.administratif.splice(idx, 1);
    audit(db, req.query._user || 'system', 'delete', 'administratif', parseInt(req.params.id), '');
    saveDB(db);
    res.json({ message: 'Data administratif dihapus' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ============ MUTASI CRUD ============
app.get('/api/mutasi', (req, res) => {
  try {
    const db = loadDB();
    let list = db.mutasi.map(m => {
      const arm = db.armada.find(a => a.id === m.armada_id);
      return { ...m, armada_no_lambung: arm ? arm.no_lambung : null, armada_plat_no: arm ? arm.plat_no : null };
    });
    if (req.query.depo) list = list.filter(m => m.depo_asal === req.query.depo || m.depo_tujuan === req.query.depo);
    if (req.query.status) list = list.filter(m => m.status === req.query.status);
    list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    res.json(list);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/mutasi', (req, res) => {
  try {
    const { armada_id, tanggal, depo_asal, depo_tujuan, alasan } = req.body;
    if (!armada_id) return res.status(400).json({ error: 'Pilih armada' });
    if (depo_asal === depo_tujuan) return res.status(400).json({ error: 'Depo tujuan harus berbeda' });
    const db = loadDB();
    const entry = {
      id: nextId(db, 'mutasi'),
      armada_id: parseInt(armada_id),
      tanggal: tanggal || new Date().toISOString().slice(0, 10),
      depo_asal, depo_tujuan, alasan: alasan || '',
      status: 'pending', approved_by: '', approved_at: null, rejected_by: '', rejected_reason: '',
      created_at: new Date().toISOString(), updated_at: new Date().toISOString()
    };
    db.mutasi.push(entry);
    audit(db, req.body._user || 'system', 'create', 'mutasi', entry.id, `${depo_asal} -> ${depo_tujuan}`);
    saveDB(db);
    res.json({ id: entry.id, message: 'Mutasi diajukan' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/mutasi/:id', (req, res) => {
  try {
    const db = loadDB();
    const idx = db.mutasi.findIndex(m => m.id == req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Data tidak ditemukan' });
    if (db.mutasi[idx].status === 'approved') return res.status(403).json({ error: 'Mutasi sudah di-approve' });
    const { armada_id, tanggal, depo_asal, depo_tujuan, alasan } = req.body;
    db.mutasi[idx] = { ...db.mutasi[idx], armada_id: parseInt(armada_id), tanggal, depo_asal, depo_tujuan, alasan, updated_at: new Date().toISOString() };
    audit(db, req.body._user || 'system', 'update', 'mutasi', parseInt(req.params.id), '');
    saveDB(db);
    res.json({ message: 'Mutasi diperbarui' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/mutasi/:id', (req, res) => {
  try {
    const db = loadDB();
    const idx = db.mutasi.findIndex(m => m.id == req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Data tidak ditemukan' });
    if (db.mutasi[idx].status === 'approved') return res.status(403).json({ error: 'Mutasi sudah di-approve' });
    db.mutasi.splice(idx, 1);
    audit(db, req.query._user || 'system', 'delete', 'mutasi', parseInt(req.params.id), '');
    saveDB(db);
    res.json({ message: 'Mutasi dihapus' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/mutasi/:id/approve', (req, res) => {
  try {
    const db = loadDB();
    const idx = db.mutasi.findIndex(m => m.id == req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Data tidak ditemukan' });
    const { approved_by, notes } = req.body;
    db.mutasi[idx].status = 'approved';
    db.mutasi[idx].approved_by = approved_by || '';
    db.mutasi[idx].approved_at = new Date().toISOString();
    db.mutasi[idx].updated_at = new Date().toISOString();
    const armIdx = db.armada.findIndex(a => a.id === db.mutasi[idx].armada_id);
    if (armIdx !== -1) db.armada[armIdx].depo = db.mutasi[idx].depo_tujuan;
    audit(db, approved_by || 'system', 'approve', 'mutasi', parseInt(req.params.id), notes || '');
    saveDB(db);
    res.json({ message: 'Mutasi disetujui, armada dipindahkan' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/mutasi/:id/reject', (req, res) => {
  try {
    const db = loadDB();
    const idx = db.mutasi.findIndex(m => m.id == req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Data tidak ditemukan' });
    const { rejected_by, reason } = req.body;
    db.mutasi[idx].status = 'rejected';
    db.mutasi[idx].rejected_by = rejected_by || '';
    db.mutasi[idx].rejected_reason = reason || '';
    db.mutasi[idx].updated_at = new Date().toISOString();
    audit(db, rejected_by || 'system', 'reject', 'mutasi', parseInt(req.params.id), reason || '');
    saveDB(db);
    res.json({ message: 'Mutasi ditolak' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ============ EXPORT ============
app.get('/api/export/armada', (req, res) => {
  try {
    const db = loadDB();
    let list = [...db.armada];
    if (req.query.depo) list = list.filter(a => a.depo === req.query.depo);
    list.sort((a, b) => a.depo.localeCompare(b.depo) || a.no_lambung.localeCompare(b.no_lambung));
    res.json(list);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/export/bbm', (req, res) => {
  try {
    const db = loadDB();
    let list = db.bbm.map(b => {
      const arm = db.armada.find(a => a.id === b.armada_id);
      return { ...b, armada_no_lambung: arm ? arm.no_lambung : null, armada_plat_no: arm ? arm.plat_no : null };
    });
    if (req.query.depo) list = list.filter(b => b.depo === req.query.depo);
    if (req.query.from) list = list.filter(b => b.tanggal >= req.query.from);
    if (req.query.to) list = list.filter(b => b.tanggal <= req.query.to);
    list.sort((a, b) => new Date(b.tanggal) - new Date(a.tanggal));
    res.json(list);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/export/administratif', (req, res) => {
  try {
    const db = loadDB();
    let list = db.administratif.map(a => {
      const arm = db.armada.find(x => x.id === a.armada_id);
      return { ...a, armada_no_lambung: arm ? arm.no_lambung : null, armada_plat_no: arm ? arm.plat_no : null };
    });
    if (req.query.depo) list = list.filter(a => a.depo === req.query.depo);
    list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    res.json(list);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ============ AUDIT LOG ============
app.get('/api/audit', (req, res) => {
  try {
    const db = loadDB();
    res.json(db.audit_log.slice(-100).reverse());
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ============ FUEL CONSUMPTION API ============
app.get('/api/bbm/konsumsi/:armada_id', (req, res) => {
  try {
    const db = loadDB();
    const entries = db.bbm.filter(b => b.armada_id == req.params.armada_id && b.status === 'approved')
      .sort((a, b) => new Date(a.tanggal) - new Date(b.tanggal));
    const results = [];
    for (let i = 1; i < entries.length; i++) {
      const prev = entries[i - 1], curr = entries[i];
      const selisihKm = curr.odo - prev.odo;
      const konsumsi = curr.liter > 0 ? (selisihKm / curr.liter) : 0;
      results.push({
        id: curr.id, tanggal: curr.tanggal,
        odo_sekarang: curr.odo, odo_sebelum: prev.odo,
        selisih_km: selisihKm, liter: curr.liter,
        km_per_liter: Math.round(konsumsi * 100) / 100
      });
    }
    res.json(results);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ============ SERVE FRONTEND ============
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'index-standalone.html'));
});

// ============ START SERVER ============
const server = app.listen(PORT, '0.0.0.0', () => {
  const os = require('os');
  const ifaces = os.networkInterfaces();
  let ip = 'localhost';
  Object.keys(ifaces).forEach(ifname => {
    ifaces[ifname].forEach(iface => {
      if (iface.family === 'IPv4' && !iface.internal) ip = iface.address;
    });
  });
  console.log(`\n========================================`);
  console.log(`  FleetGuard ERP Server v2.0`);
  console.log(`  Running on http://0.0.0.0:${PORT}`);
  console.log(`========================================`);
  console.log(`  AKSES DARI KOMPUTER LAIN:`);
  console.log(`  http://${ip}:${PORT}`);
  console.log(`  AKSES DARI LUAR (cloud):`);
  console.log(`  https://fleetguard.onrender.com  (via Render)`);
  console.log(`  atau pakai ngrok: npx ngrok http ${PORT}`);
  console.log(`========================================`);
  console.log(`LOGIN:`);
  console.log(`  Admin : admin / admin`);
  console.log(`  BJM   : bjm / bjm`);
  console.log(`  BRB   : brb / brb`);
  console.log(`  BTL   : btl / btl`);
  console.log(`  TJG   : tjg / tjg`);
  console.log(`----------------------------------------\n`);
});

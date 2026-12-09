const express = require('express');
const cors = require('cors');
const XLSX = require('xlsx');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

const EXCEL_FILE = 'C:/Users/Douglas/OneDrive/AgendaFornecedores/Agenda_Fornecedores_Central.xlsx';
const HTML_FILE = path.join(__dirname, 'Agenda de Fornecedores (3) - rede.html');
let writeQueue = Promise.resolve();

function makeId(prefix, value) {
  return prefix + '-' + crypto.createHash('sha1').update(String(value)).digest('hex').slice(0, 12);
}
function workbookOrNew() {
  if (fs.existsSync(EXCEL_FILE)) return XLSX.readFile(EXCEL_FILE);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([]), 'Agendamentos');
  return wb;
}
function rows(wb, name) {
  const ws = wb.Sheets[name];
  return ws ? XLSX.utils.sheet_to_json(ws, { defval: '' }) : [];
}
function currentVersion() {
  if (!fs.existsSync(EXCEL_FILE)) return 'missing';
  return crypto.createHash('sha256').update(fs.readFileSync(EXCEL_FILE)).digest('hex');
}
function readData() {
  const wb = workbookOrNew();
  const rawBookings = rows(wb, 'Agendamentos');
  let suppliers = rows(wb, 'Fornecedores').map(x => ({
    id: String(x.ID || makeId('for', x.Codigo || x.Codigo_Fornecedor || x.Nome)),
    code: String(x.Codigo || x.Codigo_Fornecedor || ''),
    name: String(x.Nome || x.Fornecedor || '')
  })).filter(x => x.code || x.name);
  let deposits = rows(wb, 'Depositos').map(x => ({
    id: String(x.ID || makeId('dep', x.Nome || x.Deposito)),
    name: String(x.Nome || x.Deposito || '')
  })).filter(x => x.name);

  // Migra os nomes/códigos já existentes na planilha antiga, sem descartar registros.
  for (const x of rawBookings) {
    const code = String(x.Codigo_Fornecedor || '');
    const name = String(x.Fornecedor || '');
    const dep = String(x.Deposito || '');
    if ((code || name) && !suppliers.some(s => s.code === code && s.name === name)) {
      suppliers.push({ id: makeId('for', code + '|' + name), code, name });
    }
    if (dep && !deposits.some(d => d.name === dep)) deposits.push({ id: makeId('dep', dep), name: dep });
  }

  const bookings = rawBookings.map(x => {
    const code = String(x.Codigo_Fornecedor || '');
    const name = String(x.Fornecedor || '');
    const dep = String(x.Deposito || '');
    const supplier = suppliers.find(s => s.code === code && s.name === name) || suppliers.find(s => s.code === code) || suppliers.find(s => s.name === name);
    const deposit = deposits.find(d => d.name === dep);
    return {
      id: String(x.ID || makeId('ag', JSON.stringify(x))),
      supplierId: supplier ? supplier.id : '', depositId: deposit ? deposit.id : '',
      date: String(x.Data || ''), start: String(x.Horario_Inicial || x.HoraInicio || ''),
      end: String(x.Horario_Final || x.HoraFim || ''), requester: String(x.Solicitante || ''),
      pallets: String(x.Quantidade_Pallets || x.Pallets || ''), delayReason: String(x.Motivo_Atraso || ''),
      notes: String(x.Observacoes || ''), received: String(x.Situacao || '') === 'Recebido',
      receiver: String(x.Recebedor || ''), createdAt: String(x.Data_Criacao || ''),
      receivedAt: String(x.Data_Recebimento || ''), supplierCode: code, supplierName: name, depositName: dep
    };
  });
  return { suppliers, deposits, bookings, version: currentVersion() };
}
function saveData(data) {
  const wb = workbookOrNew();
  const suppliers = Array.isArray(data.suppliers) ? data.suppliers : [];
  const deposits = Array.isArray(data.deposits) ? data.deposits : [];
  const bookings = Array.isArray(data.bookings) ? data.bookings : [];
  const supplierById = new Map(suppliers.map(s => [s.id, s]));
  const depositById = new Map(deposits.map(d => [d.id, d]));

  const bookingRows = bookings.map(b => {
    const s = supplierById.get(b.supplierId) || {};
    const d = depositById.get(b.depositId) || {};
    return {
      Data: b.date || '', Horario_Inicial: b.start || '', Horario_Final: b.end || '',
      Codigo_Fornecedor: s.code || b.supplierCode || '', Fornecedor: s.name || b.supplierName || '',
      Deposito: d.name || b.depositName || '', Solicitante: b.requester || '',
      Quantidade_Pallets: b.pallets || '', Motivo_Atraso: b.delayReason || '',
      Observacoes: b.notes || '', Situacao: b.received ? 'Recebido' : 'Agendado',
      Recebedor: b.receiver || '', Data_Criacao: b.createdAt || '',
      Data_Recebimento: b.receivedAt || '', ID: b.id || ''
    };
  });
  const supplierRows = suppliers.map(s => ({ ID: s.id || '', Codigo: s.code || '', Nome: s.name || '' }));
  const depositRows = deposits.map(d => ({ ID: d.id || '', Nome: d.name || '' }));

  wb.Sheets['Agendamentos'] = XLSX.utils.json_to_sheet(bookingRows);
  if (!wb.SheetNames.includes('Agendamentos')) wb.SheetNames.push('Agendamentos');
  wb.Sheets['Fornecedores'] = XLSX.utils.json_to_sheet(supplierRows);
  if (!wb.SheetNames.includes('Fornecedores')) wb.SheetNames.push('Fornecedores');
  wb.Sheets['Depositos'] = XLSX.utils.json_to_sheet(depositRows);
  if (!wb.SheetNames.includes('Depositos')) wb.SheetNames.push('Depositos');

  fs.mkdirSync(path.dirname(EXCEL_FILE), { recursive: true });
  const backupFile = EXCEL_FILE + '.backup.xlsx';
  if (fs.existsSync(EXCEL_FILE) && !fs.existsSync(backupFile)) {
    fs.copyFileSync(EXCEL_FILE, backupFile);
    console.log('Backup inicial criado:', backupFile);
  }
  const tempFile = EXCEL_FILE.replace(/\.xlsx$/i, '.tmp.xlsx');
  XLSX.writeFile(wb, tempFile);
  fs.renameSync(tempFile, EXCEL_FILE);
}

app.get('/', (req, res) => {
  if (fs.existsSync(HTML_FILE)) return res.sendFile(HTML_FILE);
  res.send('API Agenda Fornecedores Online. Coloque o HTML corrigido na mesma pasta do server.js.');
});
app.get('/api/dados', (req, res) => {
  try { res.json(readData()); }
  catch (e) { console.error('Erro ao ler Excel:', e); res.status(500).json({ erro: 'Não foi possível ler o Excel.', detalhe: e.message }); }
});
app.put('/api/dados', (req, res) => {
	console.log('SALVANDO NO EXCEL');
	console.log(req.body);
	console.log('PUT /api/dados RECEBIDO');
	console.log('Fornecedores:', req.body.suppliers?.length);
console.log('Depositos:', req.body.deposits?.length);
console.log('Agendamentos:', req.body.bookings?.length);
console.log('Arquivo:', EXCEL_FILE);
  const operation = async () => {
    const expected = req.headers['if-match'];
    const actual = currentVersion();
    if (expected && expected !== actual) {
      return res.status(409).json({ erro: 'A planilha foi alterada por outro usuário. Atualize a Agenda antes de salvar.', version: actual });
    }
    saveData(req.body || {});
	console.log('SALVOU COM SUCESSO');
	console.log('Versão:', currentVersion());
    res.json({ sucesso: true, 
	version: currentVersion() 
	});
  };
  writeQueue = writeQueue.then(operation).catch(e => {
    console.error('Erro ao gravar Excel:', e);
    if (!res.headersSent) res.status(500).json({ erro: 'Falha ao gravar no Excel.', detalhe: e.message });
  });
});
// Mantém o endereço antigo para compatibilidade com consultas existentes.
app.get('/agendamentos', (req, res) => {
  try {
    const wb = workbookOrNew();
    res.json(rows(wb, 'Agendamentos'));
  } catch (e) { res.status(500).json({ erro: e.message }); }
});
app.get('/health', (req, res) => res.json({ ok: true, excelExiste: fs.existsSync(EXCEL_FILE), arquivo: EXCEL_FILE }));

const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => {
  console.log('Servidor iniciado na porta ' + PORT);
  console.log('Excel:', EXCEL_FILE);
  console.log('EXISTE:', fs.existsSync(EXCEL_FILE));
  console.log('Acesso local: http://localhost:' + PORT);
  console.log('Para outros computadores, use o IP deste computador na rede.');
});
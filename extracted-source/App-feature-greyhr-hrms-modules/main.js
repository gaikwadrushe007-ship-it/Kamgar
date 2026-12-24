const { app, BrowserWindow, ipcMain, dialog, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');
const ExcelJS = require('exceljs');
const { createWorker } = require('tesseract.js');
const HRMSCore = require('./src/hrms-core');
const smokeTest = process.argv.includes('--smoke-test');
const smokeUserDataPath = path.join(app.getPath('temp'), 'kamgar-hajeri-smoke-' + process.pid);
if (smokeTest) { app.disableHardwareAcceleration(); app.setPath('userData', smokeUserDataPath); fs.mkdirSync(smokeUserDataPath,{recursive:true}); }

let database;
const SUPERVISOR_DEFS = [
  {id:'sup-jagdish-pagare',name:'Jagdish Pagare',department:'Lonavala'},
  {id:'sup-shivkumar-chandaliya',name:'Shivkumar Chandaliya',department:'C Zone'},
  {id:'sup-dipak-godse',name:'Dipak Godse',department:'C Zone'},
  {id:'sup-dipak-shendge',name:'Dipak Shendge',department:'D Zone'},
  {id:'sup-akash-sajjan',name:'Akash Sajjan',aliases:['Aakash Sajjan'],department:'D Zone'},
  {id:'sup-swapnil-bhandare',name:'Swapnil Bhandare',department:'D Zone'},
  {id:'sup-namdev-waghmare',name:'Namdev Waghmare',department:'F Zone'},
  {id:'sup-prashant-jagtap',name:'Prashant Jagtap',department:'G Zone'},
  {id:'sup-dinesh-waghmare',name:'Dinesh Waghmare',department:'G Zone'},
  {id:'sup-karan-choure',name:'Karan Choure',department:'G Zone'},
  {id:'sup-atul-shinde',name:'Atul Shinde',department:'G Zone'},
  {id:'sup-ravi-adagale',name:'Ravi Adagale',department:'H Zone'},
  {id:'sup-rohidas-pawar',name:'Rohidas Pawar',department:'H Zone'},
  {id:'sup-aadesh-chitnis',name:'Aadesh Chitnis',department:'H Zone'},
  {id:'sup-dayanand-kamble',name:'Dayanand Kamble',department:'H Zone'},
  {id:'sup-sandip-bhosale',name:'Sandip Bhosale',department:'H Zone'}
];
const legacyJsonPath = () => path.join(app.getPath('userData'), 'attendance-data.json');
const emptyDb = () => ({ employees: [], attendance: [], lastSync: null, supervisors: [], hrms: { leaves: [], shifts: [], payroll: [], approvals: [], company: {} } });

function normalizeDb(value) {
  if (!value || typeof value !== 'object') throw new Error('अवैध बॅकअप फाईल');
  return {
    ...value,
    employees: Array.isArray(value.employees) ? value.employees : [],
    attendance: Array.isArray(value.attendance) ? value.attendance : [],
    lastSync: value.lastSync || null,
    supervisors: Array.isArray(value.supervisors) ? value.supervisors : [],
    hrms: { leaves: [], shifts: [], payroll: [], approvals: [], overtime: [], holidays: [], users: [], company: {}, ...(value.hrms && typeof value.hrms === 'object' ? value.hrms : {}) }
  };
}
function readDb() {
  const row = database.prepare('SELECT payload FROM app_state WHERE id = 1').get();
  if (!row) return emptyDb();
  return normalizeDb(JSON.parse(row.payload));
}
function writeDb(data) {
  const safe = normalizeDb(data);
  database.prepare(`
    INSERT INTO app_state (id, payload, updated_at) VALUES (1, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = CURRENT_TIMESTAMP
  `).run(JSON.stringify(safe));
  return true;
}
function normalizePersonName(value) {
  return String(value || '').normalize('NFKC').trim().toLocaleLowerCase('mr-IN').replace(/[\p{P}\p{S}\s]+/gu, '');
}
function canonicalDepartmentKey(value){return HRMSCore.canonicalDepartmentKey(value);}
function sameEmployeeName(left,right){return normalizePersonName(left)===normalizePersonName(right)||HRMSCore.employeeNameKey(left)===HRMSCore.employeeNameKey(right);}
function dateValue(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return value || '';
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, m - 1, d);
}
async function buildExcel(data, filePath) {
  const safe = normalizeDb(data);
  const now = new Date();
  const requestedMonth = /^\d{4}-\d{2}$/.test(data.reportMonth || '') ? data.reportMonth : now.getFullYear() + '-' + String(now.getMonth()+1).padStart(2,'0');
  const [year, month] = requestedMonth.split('-').map(Number);
  const daysInMonth = new Date(year, month, 0).getDate();
  const defaultDepartments = ['Office Staff','Lonavala Staff','C Vibhag','G Vibhag','F Vibhag','D Vibhag','H Vibhag','विभाग नेमलेला नाही'];
  const canonicalDepartment = value => {
    const key = String(value || '').normalize('NFKC').trim().toLocaleLowerCase('mr-IN').replace(/[\p{P}\p{S}\s]+/gu, '');
    const aliases = {
      officestaff:'Office Staff', office:'Office Staff', ऑफिस:'Office Staff', ऑफिसस्टाफ:'Office Staff',
      lonavalastaff:'Lonavala Staff', lonavala:'Lonavala Staff', लोणावळा:'Lonavala Staff', लोणावळास्टाफ:'Lonavala Staff',
      c:'C Vibhag',cvibhag:'C Vibhag', czone:'C Vibhag', सीविभाग:'C Vibhag', कप्रभाग:'C Vibhag', कविभाग:'C Vibhag',
      g:'G Vibhag',gvibhag:'G Vibhag', gzone:'G Vibhag', जीविभाग:'G Vibhag', गप्रभाग:'G Vibhag', गविभाग:'G Vibhag',
      f:'F Vibhag',fvibhag:'F Vibhag', fzone:'F Vibhag', एफविभाग:'F Vibhag', एफप्रभाग:'F Vibhag', फप्रभाग:'F Vibhag', फविभाग:'F Vibhag',
      d:'D Vibhag',dvibhag:'D Vibhag', dzone:'D Vibhag', डीविभाग:'D Vibhag', डप्रभाग:'D Vibhag', डविभाग:'D Vibhag',
      h:'H Vibhag',hvibhag:'H Vibhag', hzone:'H Vibhag', एचविभाग:'H Vibhag', हप्रभाग:'H Vibhag', हविभाग:'H Vibhag',
      विभागनेमलेलानाही:'विभाग नेमलेला नाही', unassigned:'विभाग नेमलेला नाही'
    };
    return aliases[key] || String(value || '').trim() || 'विभाग नेमलेला नाही';
  };
  const departments = [...new Set([...defaultDepartments, ...safe.employees.map(e=>canonicalDepartment(e.department)), ...safe.attendance.map(a=>canonicalDepartment(a.department))])];
  const selectedDepartment = data.departmentFilter ? canonicalDepartment(data.departmentFilter) : '';
  const targets = selectedDepartment ? [selectedDepartment] : departments;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'V R Enterprises';
  workbook.created = new Date();
  const monthLabel = String(month).padStart(2,'0') + '-' + year;
  const safeDept = value => String(value).replace(/[\\/?*:\[\]]/g,' ').slice(0,31);
  for (const department of targets) {
    const sheet = workbook.addWorksheet(safeDept(department));
    const employees = safe.employees.filter(e => canonicalDepartment(e.department) === department).sort((a,b)=>(a.sortOrder??999999)-(b.sortOrder??999999));
    const monthlyRecords = safe.attendance.filter(a => String(a.date || '').startsWith(requestedMonth) && canonicalDepartment(a.department) === department);
    const supervisorList = (safe.supervisors.length ? safe.supervisors : SUPERVISOR_DEFS).filter(x=>canonicalDepartment(x.department)===department).sort((a,b)=>(a.sortOrder??0)-(b.sortOrder??0));
    const monthSupervisorId = employee => {
      const records=monthlyRecords.filter(a=>normalizePersonName(a.name)===normalizePersonName(employee.name)).sort((a,b)=>String(a.date||'').localeCompare(String(b.date||'')));
      const latest=records[records.length-1];
      return latest && latest.supervisorId!==undefined ? latest.supervisorId : employee.supervisorId;
    };
    const teamGroups = supervisorList.map(supervisor=>({supervisor,employees:employees.filter(e=>monthSupervisorId(e)===supervisor.id)})).filter(group=>group.employees.length);
    const assignedIds = new Set(teamGroups.flatMap(group=>group.employees.map(e=>e.id)));
    const unassigned = employees.filter(e=>!assignedIds.has(e.id));
    const currentKeys=new Set(employees.flatMap(e=>[normalizePersonName(e.name),HRMSCore.employeeNameKey(e.name)]));
    const legacyNames=[...new Set(monthlyRecords.map(a=>String(a.name||'').trim()).filter(name=>name&&!currentKeys.has(normalizePersonName(name))&&!currentKeys.has(HRMSCore.employeeNameKey(name))))];
    const headers = ['कर्मचारी नाव', ...Array.from({length:daysInMonth},(_,i)=>String(i+1)), 'एकूण दिवस'];
    sheet.addRow(['कामगार हजेरी अहवाल']);
    sheet.addRow(['विभाग', department, 'महिना', monthLabel]);
    sheet.addRow([]);
    sheet.addRow(headers);
    const headerRow = sheet.getRow(4);
    headerRow.font = {bold:true,color:{argb:'FFFFFFFF'}};
    headerRow.fill = {type:'pattern',pattern:'solid',fgColor:{argb:'FF263449'}};
    headerRow.alignment = {horizontal:'center',vertical:'middle'};
    for(let day=1;day<=daysInMonth;day++){
      if(new Date(year,month-1,day).getDay()===0){
        const sundayCell=headerRow.getCell(day+1);
        sundayCell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFFFC7CE'}};
        sundayCell.font={bold:true,color:{argb:'FF9C0006'}};
      }
    }
    sheet.getColumn(1).width = 28;
    for (let day=1; day<=daysInMonth; day++) sheet.getColumn(day+1).width = 9;
    sheet.getColumn(daysInMonth+2).width = 14;
    const employeeRowNumbers=[];
    const writeEmployeeRow = employee => {
      const name=employee.name, byDay=new Map();
      for(const record of monthlyRecords){
        if(!sameEmployeeName(record.name,name)) continue;
        const day=Number(String(record.date).slice(8,10));
        if(day>=1&&day<=daysInMonth) byDay.set(day,record.status);
      }
      let total=0; const values=[name];
      for(let day=1;day<=daysInMonth;day++){
        const status=employee.allDays===true?'Present':byDay.get(day); let cell='';
        if(status==='Present'){cell='P';total+=1;}
        else if(status==='Absent')cell='A';
        else if(status==='Half Day'){cell='HD';total+=0.5;}
        else if(status==='Leave')cell='A';
        values.push(cell);
      }
      values.push(total);
      const row=sheet.addRow(values); employeeRowNumbers.push(row.number); row.alignment={vertical:'middle',horizontal:'center'};
      row.getCell(1).alignment={vertical:'middle',horizontal:'left'};
      for(let day=1;day<=daysInMonth;day++){
        const cell=row.getCell(day+1);
        if(cell.value==='P')cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFD9EAD3'}};
        else if(cell.value==='A')cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFF4CCCC'}};
        else if(cell.value==='HD')cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFFFE599'}};
      }
      row.getCell(daysInMonth+2).numFmt='0.##';
    };
    for(const group of teamGroups){
      const heading=sheet.addRow(['सुपरवायझर: '+group.supervisor.name]);
      heading.font={bold:true,color:{argb:'FFFFFFFF'}};
      heading.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF40516B'}};
      sheet.mergeCells(heading.number,1,heading.number,headers.length);
      group.employees.forEach(writeEmployeeRow);
    }
    if(unassigned.length){
      const heading=sheet.addRow(['सुपरवायझर नेमलेला नाही']);
      heading.font={bold:true,color:{argb:'FFFFFFFF'}};
      heading.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF6B7280'}};
      sheet.mergeCells(heading.number,1,heading.number,headers.length);
      unassigned.forEach(writeEmployeeRow);
    }
    if(legacyNames.length){
      const heading=sheet.addRow(['विभाग बदललेल्या कर्मचाऱ्यांच्या जुन्या हजेरी नोंदी']);
      heading.font={bold:true,color:{argb:'FFFFFFFF'}};
      heading.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF6B7280'}};
      sheet.mergeCells(heading.number,1,heading.number,headers.length);
      legacyNames.forEach(name=>{const master=safe.employees.find(e=>sameEmployeeName(e.name,name));writeEmployeeRow({name,salary:master?.salaryByDepartment?.[department]??0});});
    }
    for(let day=1;day<=daysInMonth;day++){
      if(new Date(year,month-1,day).getDay()===0){
        for(const rowNumber of employeeRowNumbers){
          const cell=sheet.getRow(rowNumber).getCell(day+1);
          cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFFFE4E6'}};
        }
      }
    }
    sheet.views = [{state:'frozen',ySplit:4,xSplit:1}];
    sheet.autoFilter = {from:{row:4,column:1},to:{row:Math.max(4,sheet.rowCount),column:daysInMonth+2}};
    sheet.mergeCells(1,1,1,Math.min(headers.length,6));
    sheet.getCell(1,1).font = {bold:true,size:16,color:{argb:'FFFFFFFF'}};
    sheet.getCell(1,1).fill = {type:'pattern',pattern:'solid',fgColor:{argb:'FF172033'}};
    sheet.getRow(1).height = 26;
  }
  // Keep the attendance sheets unchanged and add a separate employee-data sheet.
  const dataSheet = workbook.addWorksheet('कर्मचारी डेटा');
  const dataHeaders = [
    'कर्मचारी नाव','पद / Designation','मोबाईल नंबर','जन्मतारीख','आधार क्रमांक',
    'UAN (PF)','ESIC No.','PF No.','पूर्ण पत्ता','विभाग','Supervisor',
    'मासिक पगार','All Days','Present Days','Absent Days','Half Days','Leave Days','Paid Days'
  ];
  dataSheet.addRow(dataHeaders);
  dataSheet.getRow(1).font = {bold:true,color:{argb:'FFFFFFFF'}};
  dataSheet.getRow(1).fill = {type:'pattern',pattern:'solid',fgColor:{argb:'FF263449'}};
  dataSheet.views = [{state:'frozen',ySplit:1}];
  dataSheet.autoFilter = {from:{row:1,column:1},to:{row:1,column:dataHeaders.length}};
  dataSheet.columns = dataHeaders.map((header,index)=>({header,width:[28,22,18,16,18,18,18,18,42,22,24,16,12,14,14,12,12,12][index]}));
  const dataEmployees = safe.employees
    .filter(employee => !selectedDepartment || canonicalDepartment(employee.department) === selectedDepartment)
    .sort((a,b)=>(a.sortOrder??999999)-(b.sortOrder??999999));
  const employeeNameKeyCounts = new Map();
  for (const employee of dataEmployees) {
    const key=canonicalDepartmentKey(employee.department)+'|'+HRMSCore.employeeNameKey(employee.name);
    employeeNameKeyCounts.set(key,(employeeNameKeyCounts.get(key)||0)+1);
  }
  for (const employee of dataEmployees) {
    const employeeKey=canonicalDepartmentKey(employee.department)+'|'+HRMSCore.employeeNameKey(employee.name);
    const personRecords = safe.attendance.filter(record =>
      String(record.date || '').startsWith(requestedMonth) &&
      canonicalDepartment(record.department) === canonicalDepartment(employee.department) &&
      (normalizePersonName(record.name)===normalizePersonName(employee.name) ||
       (employeeNameKeyCounts.get(employeeKey)===1 && sameEmployeeName(record.name, employee.name)))
    );
    const statusesByDay = new Map();
    for (const record of personRecords) {
      const day = Number(String(record.date || '').slice(8,10));
      if (day >= 1 && day <= daysInMonth) statusesByDay.set(day, record.status);
    }
    let presentDays=0, absentDays=0, halfDays=0, leaveDays=0;
    for (const status of statusesByDay.values()) {
      if (status === 'Present') presentDays++;
      else if (status === 'Absent') absentDays++;
      else if (status === 'Half Day') halfDays++;
      else if (status === 'Leave') leaveDays++;
    }
    dataSheet.addRow([
      employee.name || '', employee.designation || '', employee.phone || '', employee.dob || '',
      employee.aadhaar || '', employee.uan || '', employee.esic || employee.esicNo || '',
      employee.pfNo || employee.pfNumber || '', employee.address || '', canonicalDepartment(employee.department),
      employee.supervisorName || employee.supervisor || '', Number(employee.salary || 0),
      employee.allDays === true ? 'Yes' : 'No', presentDays, absentDays, halfDays, leaveDays,
      presentDays + (halfDays * 0.5)
    ]);
  }
  await workbook.xlsx.writeFile(filePath);
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1220, height: 850, minWidth: 900, minHeight: 650,
    backgroundColor: '#080d1b', show: !smokeTest,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false }
  });
  win.loadFile(path.join(__dirname, 'index.html'));
  return win;
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  const sqlitePath = path.join(app.getPath('userData'), 'attendance.sqlite');
  database = new Database(sqlitePath);
  database.pragma('journal_mode = WAL');
  database.exec(`
    CREATE TABLE IF NOT EXISTS app_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      payload TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // First launch after upgrade: migrate the existing JSON database without losing records.
  const existing = database.prepare('SELECT id FROM app_state WHERE id = 1').get();
  if (!existing) {
    let initial = emptyDb();
    try {
      if (fs.existsSync(legacyJsonPath())) {
        initial = normalizeDb(JSON.parse(fs.readFileSync(legacyJsonPath(), 'utf8')));
      }
    } catch (error) {
      console.error('Legacy data migration failed:', error);
    }
    writeDb(initial);
  }

  // One-time safety snapshot after any legacy JSON migration and before UI data backfill.
  const safetyBackupPath = path.join(app.getPath('userData'), 'attendance-pre-department-migration.json');
  if (!fs.existsSync(safetyBackupPath)) {
    try { fs.writeFileSync(safetyBackupPath, JSON.stringify(readDb(), null, 2), 'utf8'); }
    catch (error) { console.error('Pre-migration safety backup failed:', error); }
  }

  ipcMain.handle('db:read', () => readDb());
  ipcMain.handle('db:save', (_event, data) => writeDb(data));
  ipcMain.handle('db:backupSnapshot', (_event, data) => {
    const snapshotPath = path.join(app.getPath('userData'), 'attendance-pre-name-migration.json');
    if (!fs.existsSync(snapshotPath)) fs.writeFileSync(snapshotPath, JSON.stringify(normalizeDb(data), null, 2), 'utf8');
    return { saved: true };
  });
  ipcMain.handle('db:backup', async () => {
    const result = await dialog.showSaveDialog({ title: 'डेटाचा बॅकअप जतन करा', defaultPath: 'attendance-backup.json', filters: [{ name: 'JSON Backup', extensions: ['json'] }] });
    if (result.canceled || !result.filePath) return { canceled: true };
    fs.writeFileSync(result.filePath, JSON.stringify(readDb(), null, 2), 'utf8');
    return { canceled: false, filePath: result.filePath };
  });
  ipcMain.handle('db:restore', async () => {
    const result = await dialog.showOpenDialog({ title: 'बॅकअप फाईल निवडा', properties: ['openFile'], filters: [{ name: 'JSON Backup', extensions: ['json'] }] });
    if (result.canceled || !result.filePaths[0]) return { canceled: true };
    const parsed = normalizeDb(JSON.parse(fs.readFileSync(result.filePaths[0], 'utf8')));
    writeDb(parsed);
    return { canceled: false, data: parsed };
  });
  ipcMain.handle('aadhaar:ocr', async () => {
    const result=await dialog.showOpenDialog({title:'आधार कार्डचा फोटो निवडा',properties:['openFile'],filters:[{name:'Images',extensions:['png','jpg','jpeg','bmp','webp']}]});
    if(result.canceled||!result.filePaths[0])return {canceled:true};
    let worker;
    try {
      worker=await createWorker('eng+mar',1,{langPath:path.join(__dirname,'ocr-data'),gzip:false,logger:()=>{}});
      const recognized=await worker.recognize(result.filePaths[0]);
      return {canceled:false,text:recognized.data.text||''};
    } finally { if(worker)await worker.terminate(); }
  });
  ipcMain.handle('employees:exportExcel', async (_event, payload) => {
    const department = String(payload?.department || '').trim();
    if (!department) throw new Error('विभाग निवडलेला नाही.');
    const employees = Array.isArray(payload?.employees) ? payload.employees : [];
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'KAMGAR HAJERI';
    const sheet = workbook.addWorksheet('कामगार नोंदणी');
    sheet.columns = [
      {header:'अ.क्र.',key:'sr',width:9},
      {header:'कामगाराचे पूर्ण नाव',key:'name',width:30},
      {header:'पद / Designation',key:'designation',width:22},
      {header:'मोबाईल नंबर',key:'phone',width:18},
      {header:'जन्मतारीख',key:'dob',width:16},
      {header:'आधार नंबर',key:'aadhaar',width:20},
      {header:'UAN (PF)',key:'uan',width:18},
      {header:'पूर्ण पत्ता',key:'address',width:48},
      {header:'विभाग',key:'department',width:22},
      {header:'Monthly Salary',key:'salary',width:18},
      {header:'All Days',key:'allDays',width:12}
    ];
    sheet.addRows(employees.map((e,i)=>({sr:i+1,name:e.name||'',designation:e.designation||'',phone:e.phone||'',dob:e.dob||'',aadhaar:e.aadhaar||'',uan:e.uan||'',address:e.address||'',department:e.department||department,salary:Number(e.salary||0),allDays:e.allDays===true?'Yes':'No'})));
    sheet.getRow(1).font={bold:true,color:{argb:'FFFFFFFF'}};
    sheet.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF263449'}};
    sheet.views=[{state:'frozen',ySplit:1}];
    sheet.autoFilter={from:{row:1,column:1},to:{row:1,column:11}};
    const result=await dialog.showSaveDialog({title:'विभागनिहाय कामगार Excel जतन करा',defaultPath:'Kamgar-Register-'+department.replace(/[^a-z0-9\u0900-\u097f-]/gi,'_')+'.xlsx',filters:[{name:'Excel Workbook',extensions:['xlsx']}]});
    if(result.canceled||!result.filePath)return {canceled:true};
    await workbook.xlsx.writeFile(result.filePath);
    return {canceled:false,filePath:result.filePath};
  });
  ipcMain.handle('employees:importExcel', async () => {
    const result = await dialog.showOpenDialog({ title: 'कर्मचारी Excel फाईल निवडा', properties: ['openFile'], filters: [{ name: 'Excel Workbook', extensions: ['xlsx'] }] });
    if (result.canceled || !result.filePaths[0]) return [];
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(result.filePaths[0]);
    const sheet = workbook.getWorksheet('November') || workbook.worksheets.find(x => /november/i.test(x.name)) || workbook.worksheets[0];
    if (!sheet) return [];
    const norm = value => String(value || '').normalize('NFKC').trim().toLocaleLowerCase('en-IN').replace(/[\p{P}\p{S}\s]+/gu,'');
    const supervisors = SUPERVISOR_DEFS.map((x,i)=>({...x,sortOrder:i}));
    const byKey = new Map();
    for (const sup of supervisors) for (const alias of [sup.name,...(sup.aliases||[])]) byKey.set(norm(alias)+'|'+canonicalDepartmentKey(sup.department),sup);
    let nameCol=5, deptCol=1, salaryCol=7, uanCol=-1, designationCol=-1, phoneCol=-1, dobCol=-1, aadhaarCol=-1, addressCol=-1, allDaysCol=-1, firstDataRow=2;
    for(let r=1;r<=Math.min(sheet.rowCount,10);r++){
      const vals=sheet.getRow(r).values.map(norm);
      const n=vals.findIndex(x=>['name','employeename','कर्मचारिनाव','नाव','कामगाराचेपूर्णनाव','कामगाराचेनाव'].includes(x));
      const d=vals.findIndex(x=>['zone','department','dept','विभाग','झोन'].includes(x));
      const p=vals.findIndex(x=>['salary','sallary','monthlysalary','पगार','वेतन'].includes(x));
      const u=vals.findIndex(x=>['uan','pfuan','uanumber','uanpf','यूएएन','पीएफयूएएन'].includes(x));
      const designation=vals.findIndex(x=>['designation','position','jobtitle','पद','हुद्दा','पदdesignation'].includes(x));
      const phone=vals.findIndex(x=>['phone','mobile','mobilenumber','मोबाईल','मोबाईलनंबर','मोबाइल','फोन'].includes(x));
      const dob=vals.findIndex(x=>['dob','dateofbirth','जन्मतारीख','जन्मतारीख'].includes(x));
      const aadhaar=vals.findIndex(x=>['aadhaar','aadharnumber','uid','आधार','आधारनंबर','आधारक्रमांक'].includes(x));
      const address=vals.findIndex(x=>['address','fulladdress','पत्ता','पूर्णपत्ता'].includes(x));
      const allDays=vals.findIndex(x=>['alldays','allattendance','सर्वदिवस','संपूर्णमहिना'].includes(x));
      if(n>=0&&d>=0&&p>=0){nameCol=n;deptCol=d;salaryCol=p;uanCol=u;designationCol=designation;phoneCol=phone;dobCol=dob;aadhaarCol=aadhaar;addressCol=address;allDaysCol=allDays;firstDataRow=r+1;break;}
    }
    const rows=[];
    const hasDarkRowFill = row => {
      let dark=false;
      row.eachCell({includeEmpty:true},cell=>{
        const color=cell.fill?.fgColor?.argb||cell.fill?.fgColor?.rgb||'';
        const hex=String(color).replace(/^#|^FF/i,'');
        if(/^[0-9a-f]{6}$/i.test(hex)){
          const red=parseInt(hex.slice(0,2),16),green=parseInt(hex.slice(2,4),16),blue=parseInt(hex.slice(4,6),16);
          if((red*299+green*587+blue*114)/1000<105)dark=true;
        }
      });
      return dark;
    };
    let activeSupervisor=null, activeDepartment='', lastDepartment='';
    for(let r=firstDataRow;r<=sheet.rowCount;r++){
      const row=sheet.getRow(r);
      const rawDepartment=String(row.getCell(deptCol).text||'').trim();
      const name=String(row.getCell(nameCol).text||'').trim().replace(/\s+/g,' ');
      if(rawDepartment && rawDepartment!=='.') lastDepartment=rawDepartment;
      const department=rawDepartment==='.' ? lastDepartment : (rawDepartment||lastDepartment);
      if(name==='.' || !name || !department) continue;
      const supervisor=byKey.get(norm(name)+'|'+canonicalDepartmentKey(department));
      if(supervisor){activeSupervisor=supervisor.id;activeDepartment=canonicalDepartmentKey(department);}
      else if(activeDepartment&&canonicalDepartmentKey(department)!==activeDepartment){activeSupervisor=null;activeDepartment='';}
      const rawSalary=row.getCell(salaryCol).value;
      const salary=typeof rawSalary==='number'?rawSalary:Number(String(row.getCell(salaryCol).text||'').replace(/[^0-9.]/g,''));
      rows.push({name:supervisor?supervisor.name:name,designation:designationCol>=0?String(row.getCell(designationCol).text||'').trim():'',phone:phoneCol>=0?String(row.getCell(phoneCol).text||'').trim():'',dob:dobCol>=0?(row.getCell(dobCol).value instanceof Date?[row.getCell(dobCol).value.getFullYear(),String(row.getCell(dobCol).value.getMonth()+1).padStart(2,'0'),String(row.getCell(dobCol).value.getDate()).padStart(2,'0')].join('-'):String(row.getCell(dobCol).text||'').trim()):'',aadhaar:aadhaarCol>=0?String(row.getCell(aadhaarCol).text||'').replace(/\D/g,'').slice(0,12):'',address:addressCol>=0?String(row.getCell(addressCol).text||'').trim():'',department,salary:Number.isFinite(salary)?salary:0,uan:uanCol>=0?String(row.getCell(uanCol).text||'').replace(/\D/g,'').slice(0,12):'',sortOrder:r,supervisorId:supervisor?supervisor.id:(activeDepartment===department?activeSupervisor:null),isSupervisor:!!supervisor,allDays:!supervisor&&(allDaysCol>=0?['yes','true','1','होय'].includes(norm(row.getCell(allDaysCol).text)):hasDarkRowFill(row))});
    }
    const latest=new Map();
    for(const row of rows){
      const key=HRMSCore.employeeNameKey(row.name)+'|'+canonicalDepartmentKey(row.department), prior=latest.get(key);
      if(!prior) latest.set(key,{...row,salaryByDepartment:{[canonicalDepartmentKey(row.department)]:row.salary},firstOrder:row.sortOrder});
      else if(canonicalDepartmentKey(prior.department)===canonicalDepartmentKey(row.department)) {
        prior.uan=prior.uan||row.uan;
        prior.designation=prior.designation||row.designation;
        prior.salary+=row.salary;
        prior.allDays=prior.allDays||row.allDays;
        prior.salaryByDepartment[canonicalDepartmentKey(row.department)]=prior.salary;
        if(Number(row.sortOrder??-1)>Number(prior.sortOrder??-1)){prior.sortOrder=row.sortOrder;prior.supervisorId=row.supervisorId;prior.isSupervisor=row.isSupervisor;}
      } else {
        prior.salaryByDepartment[canonicalDepartmentKey(row.department)]=row.salary;
        Object.assign(prior,{department:row.department,supervisorId:row.supervisorId,isSupervisor:row.isSupervisor,sortOrder:row.sortOrder,salary:row.salary});
      }
    }
    return {employees:[...latest.values()].sort((a,b)=>a.firstOrder-b.firstOrder),supervisors};
  });
  ipcMain.handle('hrms:exportExcel', async (_event, data) => {
    const safe = normalizeDb(data);
    const result = await dialog.showSaveDialog({title:'HRMS Excel अहवाल जतन करा',defaultPath:'HRMS-Report.xlsx',filters:[{name:'Excel Workbook',extensions:['xlsx']}]});
    if(result.canceled||!result.filePath)return {canceled:true};
    const workbook=new ExcelJS.Workbook();workbook.creator='V R Enterprises';
    const employees=new Map(safe.employees.map(e=>[e.id,e]));
    const employeeSheet=workbook.addWorksheet('Employees');employeeSheet.addRow(['Employee','Designation','Department','Phone','Date of Birth','Aadhaar','UAN','Monthly Salary','All Days']);for(const e of safe.employees)employeeSheet.addRow([e.name||'',e.designation||'',e.department||'',e.phone||'',e.dob||'',e.aadhaar||'',e.uan||'',e.salary||0,e.allDays?'Yes':'No']);
    const payroll=workbook.addWorksheet('Payroll');
    payroll.addRow(['Employee','Department','Month','Gross','OT Hours','OT Pay','PF Wage','PF','ESI','PT','Old Advance','New Advance','Advance Cut','Remaining Advance','Other','Net Pay']);
    for(const x of (safe.hrms?.payroll||[])){const e=employees.get(x.employeeId)||{};payroll.addRow([e.name||'',e.department||'',x.month,x.gross,x.overtimeHours,x.overtimePay,x.pfWage??x.gross,x.pf,x.esi,x.pt,x.oldAdvance,x.advance,x.advanceCut,x.remainingAdvance,x.other,x.net]);}
    const leaves=workbook.addWorksheet('Leave');leaves.addRow(['Employee','Department','Type','From','To','Days','Reason','Status']);for(const x of (safe.hrms?.leaves||[])){const e=employees.get(x.employeeId)||{};leaves.addRow([e.name||'',e.department||'',x.type,x.from,x.to,x.days,x.reason,x.status]);}
    const shifts=workbook.addWorksheet('Shifts');shifts.addRow(['Employee','Department','Shift','Date','Start','End']);for(const x of (safe.hrms?.shifts||[])){const e=employees.get(x.employeeId)||{};shifts.addRow([e.name||'',e.department||'',x.name,x.date,x.start,x.end]);}
    const overtime=workbook.addWorksheet('Overtime');overtime.addRow(['Employee','Department','Date','Hours','Status']);for(const x of (safe.hrms?.overtime||[])){const e=employees.get(x.employeeId)||{};overtime.addRow([e.name||'',e.department||'',x.date,x.hours,x.status]);}
    const approvals=workbook.addWorksheet('Approvals');approvals.addRow(['Type','Employee','Reference ID','Status','Created At','Updated At']);for(const x of (safe.hrms?.approvals||[])){const e=employees.get(x.employeeId)||{};approvals.addRow([x.kind||'',e.name||x.employeeName||'',x.refId||'',x.status||'',x.createdAt||'',x.updatedAt||'']);}
    const holidays=workbook.addWorksheet('Holidays');holidays.addRow(['Holiday','Date','Type']);for(const x of (safe.hrms?.holidays||[]))holidays.addRow([x.name||'',x.date||'',x.type||'']);
    const company=workbook.addWorksheet('Company Setup');company.addRows([['Setting','Value'],['Company Name',safe.hrms?.company?.name||''],['Address',safe.hrms?.company?.address||''],['Email',safe.hrms?.company?.email||''],['Phone',safe.hrms?.company?.phone||''],['GSTIN',safe.hrms?.company?.gstin||''],['Financial Year',safe.hrms?.company?.financialYear||''],['PF Rate',safe.hrms?.company?.pfRate??12],['ESI Rate',safe.hrms?.company?.esiRate??0],['PT',safe.hrms?.company?.pt??0]]);
    const attendance=workbook.addWorksheet('Attendance');attendance.addRow(['Date','Employee','Department','Status','Source']);for(const x of safe.attendance)attendance.addRow([x.date,x.name,x.department,x.status,x.source||'Manual']);
    for(const sheet of workbook.worksheets){sheet.getRow(1).font={bold:true,color:{argb:'FFFFFFFF'}};sheet.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF263449'}};sheet.views=[{state:'frozen',ySplit:1}];sheet.autoFilter={from:{row:1,column:1},to:{row:1,column:sheet.columnCount}};sheet.columns.forEach(col=>{col.width=Math.min(28,Math.max(14,String(col.header||'').length+4));});}
    await workbook.xlsx.writeFile(result.filePath);return {canceled:false,filePath:result.filePath};
  });
  ipcMain.handle('db:exportExcel', async (_event, data) => {
    const result = await dialog.showSaveDialog({
      title: 'Excel अहवाल जतन करा',
      defaultPath: 'attendance-report.xlsx',
      filters: [{ name: 'Excel Workbook', extensions: ['xlsx'] }]
    });
    if (result.canceled || !result.filePath) return { canceled: true };
    await buildExcel(data, result.filePath);
    return { canceled: false, filePath: result.filePath };
  });
  const mainWindow=createWindow();
  if(smokeTest){
    let attempts=0,smokeFinished=false,hardTimeout;
    const finish=(code)=>{if(smokeFinished)return;smokeFinished=true;if(hardTimeout)clearTimeout(hardTimeout);try{if(database){database.close();database=null;}}catch{}try{fs.rmSync(smokeUserDataPath,{recursive:true,force:true});}catch{}app.exit(code);};
    hardTimeout=setTimeout(()=>{console.error('HRMS smoke test timed out');finish(1);},30000);
    const checkSmoke=async()=>{
      attempts++;
      try{
        const ready=await mainWindow.webContents.executeJavaScript(`({ready:window.__APP_READY===true,core:!!window.HRMSCore,hrms:typeof window.hrmsRender==='function',dashboard:!!document.getElementById('dashboardSearch'),employeeDocs:!!document.getElementById('empDocs')})`);
        if(!ready.ready){if(attempts%10===0)console.log('Waiting for renderer readiness:',attempts);if(attempts>=60)finish(1);else setTimeout(checkSmoke,250);return;}
        const result=await mainWindow.webContents.executeJavaScript(`(()=>{
          const failures=[];
          if(!window.HRMSCore)failures.push('HRMS core missing');
          if(!document.getElementById('dashboardSearch'))failures.push('dashboard search missing');
          if(!document.getElementById('empDocs'))failures.push('employee document upload missing');
          const checks=[['payroll',['hrForm','payEmployee','hrExcel','hrCsv']],['leave',['hrForm','leavePolicyForm']],['shift',['hrForm']],['approval',['hrContent']],['reports',['hrReportCsv','hrReportPrint']],['time',['otForm','holidayForm']],['settings',['hrForm','deptForm','userForm']],['self',['pinForm','portalLogin']]];
          for(const [tab,ids] of checks){window.hrmsRender(tab);for(const id of ids)if(!document.getElementById(id))failures.push(tab+': '+id+' missing');}
          const parsed=window.HRMSCore.parseAttendanceLine('Rohidas Pawar Present');
          if(parsed.error||parsed.name!=='Rohidas Pawar'||parsed.status!=='Present')failures.push('WhatsApp attendance parser failed');
          const headerDates=window.HRMSCore.groupAttendanceLinesByDate(['Date: 20/12/2026','Rohidas Pawar Present','Date: 21/12/2026','Sunil Kuchekar P'],'2026-12-01');
          const footerDates=window.HRMSCore.groupAttendanceLinesByDate(['Rohidas Pawar Present','Date: 20/12/2026','Sunil Kuchekar P','Date: 21/12/2026'],'2026-12-01');
          if(headerDates.map(x=>x.date).join(',')!=='2026-12-20,2026-12-21'||footerDates.map(x=>x.date).join(',')!=='2026-12-20,2026-12-21')failures.push('WhatsApp date placement failed');
          const ocr=window.HRMSCore.parseAadhaarOcrText('नाव: रमेश पवार\\nMobile: 9876543210\\nDOB: 12/05/1995\\nAddress: S/O गणेश पवार\\nघर नं १२, पुणे\\nमहाराष्ट्र 411001\\nAadhaar: 2345 6789 0123');
          if(ocr.name!=='रमेश पवार'||ocr.aadhaar!=='234567890123'||ocr.mobile!=='9876543210'||ocr.dob!=='1995-05-12'||!ocr.address.includes('पुणे'))failures.push('Aadhaar OCR field parsing failed');
          const payroll=window.HRMSCore.calculatePayroll({employeeId:'smoke',month:'2026-12',monthDays:31,paidDays:15,gross:31000,pfWage:15000,pfRate:12,esiRate:0,pt:200,oldAdvance:100,advance:0,advanceCut:50,other:0,overtimeHours:0,overtimePay:0});
          if(payroll.error||payroll.value.pf!==870.97)failures.push('Payroll calculation failed');
          if(window.HRMSCore.previousAdvanceBalance([{employeeId:'smoke',month:'2026-11',remainingAdvance:900},{employeeId:'smoke',month:'2026-12',remainingAdvance:300}],'smoke','2027-01')!==300)failures.push('December payroll start-date rule failed');
          if(!window.HRMSCore.hasLeaveOverlap([{employeeId:'smoke',from:'2026-12-10',to:'2026-12-12',status:'Pending'}],{employeeId:'smoke',from:'2026-12-12',to:'2026-12-13'}))failures.push('Leave overlap validation failed');
          return {failures};
        })()`);
        if(result.failures.length){console.error('HRMS smoke test failed:',result.failures.join('; '));finish(1);}else{console.log('HRMS smoke test passed');finish(0);}
      }catch(error){console.error('HRMS smoke test error:',error);finish(1);}
    };
    let smokeStarted=false;
    const startSmoke=()=>{if(smokeStarted)return;smokeStarted=true;checkSmoke();};
    mainWindow.webContents.once('did-finish-load',()=>{console.log('Smoke page finished loading');startSmoke();});
    mainWindow.webContents.once('did-fail-load',(_event,code,description)=>{console.error('Smoke page load failed:',code,description);finish(1);});
    mainWindow.webContents.once('render-process-gone',(_event,details)=>{console.error('Smoke renderer exited:',details.reason);finish(1);});
    if(!mainWindow.webContents.isLoading())setTimeout(startSmoke,100);
  }
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('before-quit', () => { if (database) database.close(); });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

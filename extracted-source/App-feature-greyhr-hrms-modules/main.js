const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');
const ExcelJS = require('exceljs');
const HRMSCore = require('./src/hrms-core');
const smokeTest = process.argv.includes('--smoke-test');
const smokeUserDataPath = path.join(app.getPath('temp'), 'kamgar-hajeri-smoke-' + process.pid);
const smokeBackupPath = path.join(smokeUserDataPath, 'smoke-backup.json');
const smokeExcelPath = path.join(smokeUserDataPath, 'smoke-roster.xlsx');
const smokeExcelUpdatePath = path.join(smokeUserDataPath, 'smoke-roster-updated.xlsx');
const smokeMonthlyExcelPath = path.join(smokeUserDataPath, 'smoke-monthly-export.xlsx');
const smokeHrmsExcelPath = path.join(smokeUserDataPath, 'smoke-hrms-export.xlsx');
let smokeOpenDialogCount = 0;
if (smokeTest) {
  app.disableHardwareAcceleration(); app.setPath('userData', smokeUserDataPath); fs.mkdirSync(smokeUserDataPath,{recursive:true});
  dialog.showSaveDialog = async options => ({canceled:false,filePath:String(options?.title||'').includes('HRMS Excel')?smokeHrmsExcelPath:String(options?.title||'').includes('Excel अहवाल')?smokeMonthlyExcelPath:smokeBackupPath});
  dialog.showOpenDialog = async () => {
    const call=smokeOpenDialogCount++;
    return {canceled:false,filePaths:[call===0?smokeBackupPath:call===1?smokeExcelPath:smokeExcelUpdatePath]};
  };
}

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
const CLEAN_START_VERSION = 'kamgar-clean-start-2026-12-28';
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
  const canonicalDepartment = value => {
    const key = String(value || '').normalize('NFKC').trim().toLocaleLowerCase('mr-IN').replace(/[\p{P}\p{S}\s]+/gu, '');
    const aliases = {
      office:'Office',officestaff:'Office',ऑफिस:'Office',ऑफिसस्टाफ:'Office',
      lonavala:'Lonavala',lonavalastaff:'Lonavala',लोणावळा:'Lonavala',लोणावळास्टाफ:'Lonavala',
      c:'C',cvibhag:'C',czone:'C',सी:'C',सीविभाग:'C',क:'C',कविभाग:'C',कप्रभाग:'C',cविभाग:'C',
      d:'D',dvibhag:'D',dzone:'D',डी:'D',डीविभाग:'D',ड:'D',डविभाग:'D',डप्रभाग:'D',dविभाग:'D',
      f:'F',fvibhag:'F',fzone:'F',एफ:'F',एफविभाग:'F',फ:'F',फविभाग:'F',फप्रभाग:'F',fविभाग:'F',
      g:'G',gvibhag:'G',gzone:'G',जी:'G',जीविभाग:'G',ग:'G',गविभाग:'G',गप्रभाग:'G',gविभाग:'G',
      h:'H',hvibhag:'H',hzone:'H',एच:'H',एचविभाग:'H',ह:'H',हविभाग:'H',हप्रभाग:'H',hविभाग:'H',
      विभागनेमलेलानाही:'विभाग नेमलेला नाही',unassigned:'विभाग नेमलेला नाही'
    };
    return aliases[key] || String(value || '').trim() || 'विभाग नेमलेला नाही';
  };
  const selectedDepartment = data.departmentFilter ? canonicalDepartment(data.departmentFilter) : '';
  const preferredDepartments = ['Office','Lonavala','C','D','F','G','H','विभाग नेमलेला नाही'];
  const allDepartments = [...new Set([
    ...safe.employees.map(e => canonicalDepartment(e.department)),
    ...safe.attendance.filter(a => String(a.date || '').startsWith(requestedMonth)).map(a => canonicalDepartment(a.department))
  ])];
  let departments = [
    ...preferredDepartments.filter(d => allDepartments.includes(d)),
    ...allDepartments.filter(d => !preferredDepartments.includes(d)).sort((a,b)=>a.localeCompare(b,'mr'))
  ];
  if (selectedDepartment) departments = departments.filter(d => d === selectedDepartment);

  const employees = [];
  for (const department of departments) {
    const departmentEmployees = safe.employees
      .filter(e => canonicalDepartment(e.department) === department)
      .sort((a,b)=>(a.sortOrder??999999)-(b.sortOrder??999999));
    const monthRecords = safe.attendance.filter(a =>
      String(a.date || '').startsWith(requestedMonth) && canonicalDepartment(a.department) === department
    );
    employees.push(...departmentEmployees.map(e => ({...e, department})));
    const legacyNames = [...new Set(monthRecords.map(a => String(a.name || '').trim()).filter(Boolean))]
      .filter(name => !departmentEmployees.some(e => sameEmployeeName(e.name, name)));
    legacyNames.forEach(name => employees.push({name, department, salary:0, sortOrder:999999, allDays:false, legacyAttendance:true}));
  }

  const monthLabel = String(month).padStart(2,'0') + '-' + year;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'V R Enterprises';
  workbook.created = new Date();
  const dayHeaders = Array.from({length:daysInMonth},(_,i)=>String(i+1));
  const firstHeaders = ['विभाग','नाव',...dayHeaders,'एकूण दिवस'];
  const secondHeaders = ['विभाग','नाव','मासिक पगार',...dayHeaders,'एकूण दिवस','पेमेंट'];
  const attendanceSheet = workbook.addWorksheet('विभागनिहाय हजेरी');
  const fullSheet = workbook.addWorksheet('संपूर्ण हजेरी');

  const getAttendance = employee => {
    const records = safe.attendance.filter(a =>
      String(a.date || '').startsWith(requestedMonth) &&
      canonicalDepartment(a.department) === canonicalDepartment(employee.department) &&
      sameEmployeeName(a.name, employee.name)
    );
    const byDay = new Map();
    records.forEach(record => {
      const day = Number(String(record.date || '').slice(8,10));
      if (day >= 1 && day <= daysInMonth) byDay.set(day, record.status);
    });
    let total = 0;
    const cells = [];
    for (let day=1; day<=daysInMonth; day++) {
      const status = employee.allDays === true ? 'Present' : byDay.get(day);
      let value = '';
      if (status === 'Present') { value = 'P'; total += 1; }
      else if (status === 'Absent') value = 'A';
      else if (status === 'Half Day') { value = 'HD'; total += 0.5; }
      else if (status === 'Leave') value = 'A';
      cells.push(value);
    }
    return {cells,total};
  };

  const applySheetStyle = (sheet, headers, firstDayColumn, totalColumn, frozenColumns) => {
    const header = sheet.addRow(headers);
    header.height = 28;
    header.font = {bold:true,color:{argb:'FFFFFFFF'}};
    header.fill = {type:'pattern',pattern:'solid',fgColor:{argb:'FF263449'}};
    header.alignment = {horizontal:'center',vertical:'middle',wrapText:true};
    sheet.getColumn(1).width = 19;
    sheet.getColumn(2).width = 28;
    if (firstDayColumn === 4) sheet.getColumn(3).width = 16;
    for (let day=1; day<=daysInMonth; day++) {
      const column = firstDayColumn + day - 1;
      sheet.getColumn(column).width = 7;
      if (new Date(year,month-1,day).getDay() === 0) {
        const cell = header.getCell(column);
        cell.fill = {type:'pattern',pattern:'solid',fgColor:{argb:'FFFFC7CE'}};
        cell.font = {bold:true,color:{argb:'FF9C0006'}};
      }
    }
    sheet.getColumn(totalColumn).width = 13;
    if (sheet === fullSheet) sheet.getColumn(totalColumn+1).width = 15;
    sheet.views = [{state:'frozen',ySplit:1,xSplit:frozenColumns}];
    sheet.autoFilter = {from:{row:1,column:1},to:{row:Math.max(1,sheet.rowCount),column:headers.length}};
    sheet.pageSetup = {orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0};
  };

  applySheetStyle(attendanceSheet,firstHeaders,3,daysInMonth+3,2);
  applySheetStyle(fullSheet,secondHeaders,4,daysInMonth+4,3);
  for (const employee of employees) {
    const {cells,total} = getAttendance(employee);
    const department = canonicalDepartment(employee.department);
    const salaryKey = canonicalDepartmentKey(department);
    const salary = Number(employee.salaryByDepartment?.[salaryKey] ?? employee.salary ?? 0) || 0;
    const firstRow = attendanceSheet.addRow([department,employee.name,...cells,total]);
    const secondRow = fullSheet.addRow([department,employee.name,salary,...cells,total,'']);
    for (const [sheet,row,dayColumn] of [[attendanceSheet,firstRow,3],[fullSheet,secondRow,4]]) {
      row.alignment = {vertical:'middle',horizontal:'center'};
      row.getCell(1).alignment = {vertical:'middle',horizontal:'left'};
      row.getCell(2).alignment = {vertical:'middle',horizontal:'left'};
      row.getCell(row.cellCount - (sheet === fullSheet ? 1 : 0)).numFmt = '0.##';
      for (let day=1; day<=daysInMonth; day++) {
        const cell = row.getCell(dayColumn+day-1);
        if (cell.value === 'P') cell.fill = {type:'pattern',pattern:'solid',fgColor:{argb:'FFD9EAD3'}};
        else if (cell.value === 'A') cell.fill = {type:'pattern',pattern:'solid',fgColor:{argb:'FFF4CCCC'}};
        else if (cell.value === 'HD') cell.fill = {type:'pattern',pattern:'solid',fgColor:{argb:'FFFFE599'}};
        if (new Date(year,month-1,day).getDay() === 0) {
          cell.fill = {type:'pattern',pattern:'solid',fgColor:{argb:'FFFFE4E6'}};
        }
      }
    }
  }
  for (const sheet of [attendanceSheet,fullSheet]) {
    sheet.autoFilter = {from:{row:1,column:1},to:{row:Math.max(1,sheet.rowCount),column:sheet.columnCount}};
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

  // One-time clean-start migration: never import employee or attendance records from an older installation.
  // The marker prevents later app updates from clearing data entered after this clean release.
  database.exec('CREATE TABLE IF NOT EXISTS app_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
  const cleanStart = database.prepare('SELECT value FROM app_meta WHERE key = ?').get('clean-start-version');
  if (smokeTest && !cleanStart) {
    writeDb({employees:[{id:'legacy-smoke-employee',name:'Legacy Employee'}],attendance:[{id:'legacy-smoke-attendance',name:'Legacy Employee',date:'2026-12-01',status:'Present'}]});
  }
  if (cleanStart?.value !== CLEAN_START_VERSION) {
    database.prepare('DELETE FROM app_state').run();
    database.prepare('INSERT INTO app_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run('clean-start-version', CLEAN_START_VERSION);
    writeDb(emptyDb());
  } else if (!database.prepare('SELECT id FROM app_state WHERE id = 1').get()) {
    writeDb(emptyDb());
  }
  if (smokeTest) {
    const cleanState = readDb();
    if (cleanState.employees.length || cleanState.attendance.length) throw new Error('Clean-start migration retained legacy employee or attendance data.');
  }

  // One-time safety snapshot after any legacy JSON migration and before UI data backfill.
  const safetyBackupPath = path.join(app.getPath('userData'), 'attendance-pre-department-migration.json');
  if (!fs.existsSync(safetyBackupPath)) {
    try { fs.writeFileSync(safetyBackupPath, JSON.stringify(readDb(), null, 2), 'utf8'); }
    catch (error) { console.error('Pre-migration safety backup failed:', error); }
  }

  ipcMain.handle('window:setZoom', (event, requestedFactor) => {
    const factor = Math.min(1.5, Math.max(0.75, Number(requestedFactor) || 1));
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win && !win.isDestroyed()) win.webContents.setZoomFactor(factor);
    return factor;
  });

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
  ipcMain.handle('employees:templateExcel', async () => {
    const result = await dialog.showSaveDialog({
      title: 'नमुना कर्मचारी Excel जतन करा',
      defaultPath: 'Kamgar-Employee-Template.xlsx',
      filters: [{name:'Excel Workbook',extensions:['xlsx']}]
    });
    if (result.canceled || !result.filePath) return {canceled:true};
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'V R Enterprises';
    const sheet = workbook.addWorksheet('कामगार नोंदणी');
    // Exact 37 source headings from the user's December 2025 workbook.
    const sourceColumns = [
      ['Sr No','sr',9],['Name of theEmployees','name',30],['Designation/Type of work done','designation',26],
      ['Monthly Basic','monthlyBasic',16],['Monthly Special Allowance','monthlySpecialAllowance',23],['Monthly HRA','monthlyHra',16],
      ['Week_Off','weekOff',12],['Monthly Gross A','monthlyGross',17],['present days','presentDays',14],
      ['Prabhag','department',14],['OT Days','otDays',12],['Payable Basic','payableBasic',16],
      ['Payable Special Allowance','payableSpecialAllowance',24],['PF Basic Salary','pfBasicSalary',17],
      ['Payable HRA','payableHra',16],['Bonus 8.33%','bonus833',14],['Leave with wages 5.77%','leaveWithWages577',22],
      ['Paid Leave 1%','paidLeave1',15],['Total Earning witout deduction','totalEarning',25],['PF Deduction','pfDeduction',16],
      ['ESIC Deduction','esicDeduction',17],['PT','pt',10],['LWF','lwf',10],['Advance','advance',13],
      ['TOTAL DEDUCTION','totalDeduction',19],['NET','net',13],['UAN','uan',18],[31,'monthDays',10],
      ['PF Adjustment Days','pfAdjustmentDays',20],['ESIC Working Days','esicWorkingDays',19],['PF Eligible Salary','pfEligibleSalary',19],
      ['ESIC Number','esicNumber',18],['ESIC Payable Days','esicPayableDays',19],['ESIC Gross Wages','esicGrossWages',19],
      ['Original','original',14],['Salary Given','salaryGiven',16],['Difference (+/-)','difference',17]
    ];
    sheet.columns=sourceColumns.map(([header,key,width])=>({header,key,width}));
    sheet.addRow(Object.fromEntries(sourceColumns.map(([,key])=>[key,''])));
    sheet.getRow(1).height=42;
    sheet.getRow(1).font={bold:true,color:{argb:'FFFFFFFF'}};
    sheet.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF263449'}};
    sheet.getRow(1).alignment={horizontal:'center',vertical:'middle',wrapText:true};
    sheet.getRow(2).alignment={vertical:'middle',wrapText:true};
    sheet.views=[{state:'frozen',ySplit:1,xSplit:2}];
    sheet.autoFilter={from:{row:1,column:1},to:{row:2,column:37}};
    sheet.dataValidations.add('J2:J501',{type:'list',allowBlank:true,formulae:['"Office,Lonavala,C,D,F,G,H"']});
    sheet.dataValidations.add('G2:G501',{type:'whole',operator:'between',allowBlank:true,formulae:[0,31]});
    await workbook.xlsx.writeFile(result.filePath);
    return {canceled:false,filePath:result.filePath};
  });

  ipcMain.handle('employees:exportExcel', async (_event, payload) => {
    const department = String(payload?.department || '').trim();
    if (!department) throw new Error('विभाग निवडलेला नाही.');
    const employees = Array.isArray(payload?.employees) ? payload.employees : [];
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'KAMGAR HAJERI';
    const sheet=workbook.addWorksheet('कामगार नोंदणी');
    const fields=[
      ['Sr No','srNo'],['Name of theEmployees','sourceName'],['Designation/Type of work done','sourceDesignation'],
      ['Monthly Basic','monthlyBasic'],['Monthly Special Allowance','monthlySpecialAllowance'],['Monthly HRA','monthlyHra'],
      ['Week_Off','weekOff'],['Monthly Gross A','monthlyGross'],['present days','presentDays'],['Prabhag','sourcePrabhag'],
      ['OT Days','otDays'],['Payable Basic','payableBasic'],['Payable Special Allowance','payableSpecialAllowance'],
      ['PF Basic Salary','pfBasicSalary'],['Payable HRA','payableHra'],['Bonus 8.33%','bonus833'],
      ['Leave with wages 5.77%','leaveWithWages577'],['Paid Leave 1%','paidLeave1'],
      ['Total Earning witout deduction','totalEarning'],['PF Deduction','pfDeduction'],['ESIC Deduction','esicDeduction'],
      ['PT','pt'],['LWF','lwf'],['Advance','advance'],['TOTAL DEDUCTION','totalDeduction'],['NET','net'],
      ['UAN','sourceUan'],['31','monthDays'],['PF Adjustment Days','pfAdjustmentDays'],
      ['ESIC Working Days','esicWorkingDays'],['PF Eligible Salary','pfEligibleSalary'],['ESIC Number','esicNumber'],
      ['ESIC Payable Days','esicPayableDays'],['ESIC Gross Wages','esicGrossWages'],['Original','original'],
      ['Salary Given','salaryGiven'],['Difference (+/-)','difference']
    ];
    sheet.columns=fields.map(([header,key])=>({header,key,width:Math.max(14,Math.min(28,header.length+3))}));
    sheet.addRows(employees.map((e,i)=>{
      const d={...(e.sourceData||{})};d.srNo=i+1;d.sourceName=e.name||d.sourceName||'';
      d.sourceDesignation=e.designation||d.sourceDesignation||'';d.sourcePrabhag=e.department||d.sourcePrabhag||'';
      d.sourceUan=e.uan||d.sourceUan||'';if(e.salary!==undefined&&e.salary!==null)d.monthlyGross=Number(e.salary||0);return d;
    }));
    sheet.getRow(1).height=42;sheet.getRow(1).font={bold:true,color:{argb:'FFFFFFFF'}};
    sheet.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF263449'}};
    sheet.getRow(1).alignment={horizontal:'center',vertical:'middle',wrapText:true};
    sheet.views=[{state:'frozen',ySplit:1,xSplit:2}];sheet.autoFilter={from:{row:1,column:1},to:{row:1,column:37}};
    sheet.columns.forEach(col=>{col.alignment={vertical:'middle',wrapText:true};});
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
    const norm = value => String(value || '').normalize('NFKC').trim().toLocaleLowerCase('en-IN').replace(/[\p{P}\p{S}\s]+/gu,'');
    const supervisors=SUPERVISOR_DEFS.map(supervisor=>({...supervisor}));
    const byKey=new Map();
    for(const supervisor of supervisors){
      const departmentKey=canonicalDepartmentKey(supervisor.department);
      for(const alias of [supervisor.name,...(supervisor.aliases||[])]){
        byKey.set(norm(alias)+'|'+departmentKey,supervisor);
      }
    }
    const aliases={
      name:['name','employeename','nameoftheemployees','कामगाराचेनाव','कामगाराचेपूर्णनाव','नाव'],
      department:['zone','department','dept','विभाग','झोन','prabhag'],
      salary:['salary','sallary','monthlysalary','monthlygrossa','monthlybasic','पगार','वेतन'],
      uan:['uan','pfuan','uanumber','uanpf','यूएएन','पीएफयूएएन'],
      designation:['designation','position','jobtitle','designationtypeofworkdone','पद','हुद्दा'],
      phone:['phone','mobile','mobilenumber','मोबाईलनंबर','फोन'],
      dob:['dob','dateofbirth','जन्मतारीख'],aadhaar:['aadhaar','aadharnumber','uid','आधारनंबर','आधारक्रमांक'],
      address:['address','fulladdress','पत्ता','पूर्णपत्ता'],allDays:['alldays','allattendance','सर्वदिवस','संपूर्णमहिना']
    };
    let sheet=null,headerRow=0,headers=[];
    for(const candidate of workbook.worksheets){
      for(let r=1;r<=Math.min(candidate.rowCount,15);r++){
        const values=candidate.getRow(r).values.map(norm);
        if(values.some(x=>aliases.name.includes(x)) && values.some(x=>aliases.department.includes(x)) && values.some(x=>aliases.salary.includes(x))){
          sheet=candidate;headerRow=r;headers=values;break;
        }
      }
      if(sheet)break;
    }
    if(!sheet)return {employees:[],supervisors:[],error:'नाव, Prabhag/विभाग आणि पगार ही शीर्षके असलेली शीट सापडली नाही.'};
    const findCol=key=>headers.findIndex(x=>aliases[key].includes(x));
    const nameCol=findCol('name'),deptCol=findCol('department'),salaryCol=findCol('salary');
    const uanCol=findCol('uan'),designationCol=findCol('designation'),phoneCol=findCol('phone');
    const dobCol=findCol('dob'),aadhaarCol=findCol('aadhaar'),addressCol=findCol('address'),allDaysCol=findCol('allDays');
    const firstDataRow=headerRow+1;
    const sourceFieldMap=[
      ['Sr No','srNo'],['Name of theEmployees','sourceName'],['Designation/Type of work done','sourceDesignation'],
      ['Monthly Basic','monthlyBasic'],['Monthly Special Allowance','monthlySpecialAllowance'],['Monthly HRA','monthlyHra'],
      ['Week_Off','weekOff'],['Monthly Gross A','monthlyGross'],['present days','presentDays'],['Prabhag','sourcePrabhag'],
      ['OT Days','otDays'],['Payable Basic','payableBasic'],['Payable Special Allowance','payableSpecialAllowance'],
      ['PF Basic Salary','pfBasicSalary'],['Payable HRA','payableHra'],['Bonus 8.33%','bonus833'],
      ['Leave with wages 5.77%','leaveWithWages577'],['Paid Leave 1%','paidLeave1'],
      ['Total Earning witout deduction','totalEarning'],['PF Deduction','pfDeduction'],['ESIC Deduction','esicDeduction'],
      ['PT','pt'],['LWF','lwf'],['Advance','advance'],['TOTAL DEDUCTION','totalDeduction'],['NET','net'],
      ['UAN','sourceUan'],['31','monthDays'],['PF Adjustment Days','pfAdjustmentDays'],
      ['ESIC Working Days','esicWorkingDays'],['PF Eligible Salary','pfEligibleSalary'],['ESIC Number','esicNumber'],
      ['ESIC Payable Days','esicPayableDays'],['ESIC Gross Wages','esicGrossWages'],['Original','original'],
      ['Salary Given','salaryGiven'],['Difference (+/-)','difference']
    ];
    const sourceColumns=sourceFieldMap.map(([label,key])=>({key,column:headers.findIndex(x=>x===norm(label))}));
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
      const sourceData=Object.fromEntries(sourceColumns.filter(x=>x.column>0).map(x=>[x.key,row.getCell(x.column).value instanceof Date?row.getCell(x.column).value.toISOString().slice(0,10):row.getCell(x.column).value??'']));
      rows.push({name:supervisor?supervisor.name:name,designation:designationCol>=0?String(row.getCell(designationCol).text||'').trim():(sourceData.sourceDesignation||''),phone:phoneCol>=0?String(row.getCell(phoneCol).text||'').trim():'',dob:dobCol>=0?(row.getCell(dobCol).value instanceof Date?[row.getCell(dobCol).value.getFullYear(),String(row.getCell(dobCol).value.getMonth()+1).padStart(2,'0'),String(row.getCell(dobCol).value.getDate()).padStart(2,'0')].join('-'):String(row.getCell(dobCol).text||'').trim()):'',aadhaar:aadhaarCol>=0?String(row.getCell(aadhaarCol).text||'').replace(/\D/g,'').slice(0,12):'',address:addressCol>=0?String(row.getCell(addressCol).text||'').trim():'',department,salary:Number.isFinite(salary)?salary:0,uan:uanCol>=0?String(row.getCell(uanCol).text||'').replace(/\D/g,'').slice(0,12):String(sourceData.sourceUan||'').replace(/\D/g,'').slice(0,12),sourceData,sortOrder:r,supervisorId:supervisor?supervisor.id:(activeDepartment===canonicalDepartmentKey(department)?activeSupervisor:null),isSupervisor:!!supervisor,allDays:!supervisor&&(allDaysCol>=0?['yes','true','1','होय'].includes(norm(row.getCell(allDaysCol).text)):hasDarkRowFill(row))});
    }
    const latest=new Map();
    for(const row of rows){
      const key=HRMSCore.employeeNameKey(row.name)+'|'+canonicalDepartmentKey(row.department), prior=latest.get(key);
      if(!prior) latest.set(key,{...row,salaryByDepartment:{[canonicalDepartmentKey(row.department)]:row.salary},firstOrder:row.sortOrder});
      else if(canonicalDepartmentKey(prior.department)===canonicalDepartmentKey(row.department)) {
        prior.uan=prior.uan||row.uan;
        prior.designation=prior.designation||row.designation;
        prior.sourceData={...(prior.sourceData||{}),...(row.sourceData||{})};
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
    payroll.addRow(['Employee','Department','Month','Month Days','Paid Days','Days Cut','Gross','OT Hours','OT Pay','PF Wage','PF','ESI','PT','Old Advance','New Advance','Advance Cut','Remaining Advance','Other','Net Pay']);
    for(const x of (safe.hrms?.payroll||[])){const e=employees.get(x.employeeId)||{};payroll.addRow([e.name||'',e.department||'',x.month,x.monthDays,x.paidDays,Math.max(0,Number(x.monthDays||0)-Number(x.paidDays||0)),x.gross,x.overtimeHours,x.overtimePay,x.pfWage??x.gross,x.pf,x.esi,x.pt,x.oldAdvance,x.advance,x.advanceCut,x.remainingAdvance,x.other,x.net]);}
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
    mainWindow.webContents.on('console-message',(...args)=>{
      const details=args.length>1?args[1]:args[0];
      const payload=details&&typeof details==='object'
        ? {level:details.level,message:details.message,lineNumber:details.lineNumber,sourceId:details.sourceId}
        : {legacyLevel:args[1],message:args[2],lineNumber:args[3],sourceId:args[4]};
      console.error('Renderer console event:',JSON.stringify(payload));
    });
    mainWindow.webContents.on('preload-error',(_event,preloadPath,error)=>console.error('Electron preload error:',preloadPath,error?.stack||error));
    mainWindow.webContents.on('did-fail-load',(_event,errorCode,errorDescription,validatedURL)=>console.error('Renderer load error:',errorCode,errorDescription,validatedURL));
    mainWindow.webContents.on('render-process-gone',(_event,details)=>console.error('Renderer process gone:',JSON.stringify(details)));
    mainWindow.webContents.on('unresponsive',()=>console.error('Renderer became unresponsive during smoke test'));
    let attempts=0,smokeFinished=false,hardTimeout,smokeWorkbookCreated=false;
    const finish=(code)=>{if(smokeFinished)return;smokeFinished=true;if(hardTimeout)clearTimeout(hardTimeout);try{if(database){database.close();database=null;}}catch{}try{fs.rmSync(smokeUserDataPath,{recursive:true,force:true});}catch{}app.exit(code);};
    hardTimeout=setTimeout(()=>{console.error('HRMS smoke test timed out');finish(1);},30000);
    const checkSmoke=async()=>{
      attempts++;
      try{
        if(!smokeWorkbookCreated){
          const workbook=new ExcelJS.Workbook();const sheet=workbook.addWorksheet('Roster');
          sheet.addRow(['Name','Department','Salary']);
          sheet.addRow(['Dipak Godse','C',0]);
          sheet.addRow(['Excel Import Worker','C',15000]);
          sheet.addRow(['Excel Import Worker','C',1000]);
          sheet.addRow(['Bhagvan Deahmukh','Farn H',12000]);
          sheet.addRow(['Sunil Kuchekar','Office',15000]);
          sheet.addRow(['Rushikesh Gaikwad','Farn H',13000]);
          sheet.addRow(['Ankush Shinde','Farn H',14000]);
          sheet.addRow(['Mavshi','Farn H',10000]);
          sheet.addRow(['Laxmi Mavshi','Cleaning',10000]);
          sheet.addRow(['Vaibhav Ambhore','C',10000]);
          sheet.addRow(['Ajay More','F',11000]);
          sheet.addRow(['Rohan Gevande','G',12000]);
          sheet.addRow(['Aadesh Chitnis','H',0]);
          sheet.addRow(['Aadesh Chitnis','H',0]);
          sheet.addRow(['Namdev Waghmare','F',0]);
          sheet.addRow(['Raju Jadhav','F',10000]);
          await workbook.xlsx.writeFile(smokeExcelPath);
          const updatedWorkbook=new ExcelJS.Workbook();const updatedSheet=updatedWorkbook.addWorksheet('Roster');
          updatedSheet.addRow(['Name','Department','Salary']);
          updatedSheet.addRow(['Dipak Godse','C',0]);
          updatedSheet.addRow(['Excel Import Worker','C',17000]);
          updatedSheet.addRow(['Excel Import Worker','C',1000]);
          updatedSheet.addRow(['Bhagvan Deahmukh','Farn H',12000]);
          updatedSheet.addRow(['Sunil Kuchekar','Office',15000]);
          updatedSheet.addRow(['Rushikesh Gaikwad','Farn H',13000]);
          updatedSheet.addRow(['Ankush Shinde','Farn H',14000]);
          updatedSheet.addRow(['Mavshi','Farn H',10000]);
          updatedSheet.addRow(['Laxmi Mavshi','Cleaning',10000]);
          updatedSheet.addRow(['Vaibhav Ambhore','C',10000]);
          updatedSheet.addRow(['Ajay More','F',11000]);
          updatedSheet.addRow(['Rohan Gevande','G',12000]);
          updatedSheet.addRow(['Aadesh Chitnis','H',0]);
          updatedSheet.addRow(['Aadesh Chitnis','H',0]);
          updatedSheet.addRow(['Namdev Waghmare','F',0]);
          updatedSheet.addRow(['Raju Jadhav','F',10000]);
          await updatedWorkbook.xlsx.writeFile(smokeExcelUpdatePath);smokeWorkbookCreated=true;
        }
        const ready=await mainWindow.webContents.executeJavaScript(`({ready:window.__APP_READY===true,core:!!window.HRMSCore,hrms:typeof window.hrmsRender==='function',dashboard:!!document.getElementById('dashboardSearch'),employeeDocs:!!document.getElementById('empDocs'),employeeDocumentsList:!!document.getElementById('employeeDocumentsList')})`);
        if(!ready.ready){if(attempts%10===0)console.log('Waiting for renderer readiness:',attempts);if(attempts>=60)finish(1);else setTimeout(checkSmoke,250);return;}
        const result=await mainWindow.webContents.executeJavaScript(`(async()=>{
          const failures=[];window.alert=()=>{};try{
          if(!window.HRMSCore)failures.push('HRMS core missing');
          if(!document.getElementById('dashboardSearch'))failures.push('dashboard search missing');
          const payrollEntry=document.querySelector('.sidebar .nav[data-view="hrms"][data-hr-tab="payroll"]');
          if(!payrollEntry)failures.push('HRMS payroll entry missing');
          else payrollEntry.click();
          const loginGate=document.getElementById('hrmsLoginGate'),loginForm=document.getElementById('hrmsLoginForm');
          if(!loginGate||!loginForm)failures.push('HRMS login gate did not open from payroll navigation');
          else{
            loginForm.elements.namedItem('username').value='Admin';
            loginForm.elements.namedItem('password').value='Admin@123';
            await loginForm.onsubmit({preventDefault(){},target:loginForm});
            if(document.getElementById('hrmsLoginGate'))failures.push('first-run admin login failed');
          }
          if(!document.getElementById('empDocs'))failures.push('employee document upload missing');
          if(!document.getElementById('employeeDocumentsList'))failures.push('employee documents management section missing');
          const navChecks=[['dashboard',''],['employees',''],['attendance',''],['import',''],['hrms','payroll'],['hrms','settings']];
          for(const [view,tab] of navChecks){
            const selector='.sidebar .nav[data-view="'+view+'"]'+(tab?'[data-hr-tab="'+tab+'"]':'');
            const button=document.querySelector(selector);
            if(!button){failures.push('navigation button missing: '+view+(tab?'/'+tab:''));continue;}
            button.click();
            const target=document.getElementById(view);
            if(!target||target.classList.contains('hidden'))failures.push('navigation click failed: '+view+(tab?'/'+tab:''));
            if(!button.classList.contains('active'))failures.push('navigation active state failed: '+view+(tab?'/'+tab:''));
          }
          const checks=[['payroll',['hrForm','payEmployee','hrExcel','hrCsv','hrEcrPrint']],['leave',['hrForm','leavePolicyForm']],['shift',['hrForm']],['approval',['hrContent']],['reports',['hrReportCsv','hrReportPrint']],['time',['otForm','holidayForm']],['settings',['hrForm','deptForm','userForm']],['self',['pinForm','portalLogin']]];
          for(const [tab,ids] of checks){window.hrmsRender(tab);for(const id of ids)if(!document.getElementById(id))failures.push(tab+': '+id+' missing');}
          const parsed=window.HRMSCore.parseAttendanceLine('Rohidas Pawar Present');
          if(parsed.error||parsed.name!=='Rohidas Pawar'||parsed.status!=='Present')failures.push('WhatsApp attendance parser failed');
          const headerDates=window.HRMSCore.groupAttendanceLinesByDate(['Date: 20/12/2026','Rohidas Pawar Present','Date: 21/12/2026','Sunil Kuchekar P'],'2026-12-01');
          const footerDates=window.HRMSCore.groupAttendanceLinesByDate(['Rohidas Pawar Present','Date: 20/12/2026','Sunil Kuchekar P','Date: 21/12/2026'],'2026-12-01');
          if(headerDates.map(x=>x.date).join(',')!=='2026-12-20,2026-12-21'||footerDates.map(x=>x.date).join(',')!=='2026-12-20,2026-12-21')failures.push('WhatsApp date placement failed');
          const payroll=window.HRMSCore.calculatePayroll({employeeId:'smoke',month:'2026-12',monthDays:31,paidDays:15,gross:31000,pfWage:15000,pfRate:12,esiRate:0,pt:200,oldAdvance:100,advance:0,advanceCut:50,other:0,overtimeHours:0,overtimePay:0});
          if(payroll.error||payroll.value.pf!==870.97)failures.push('Payroll calculation failed');
          if(window.HRMSCore.previousAdvanceBalance([{employeeId:'smoke',month:'2026-11',remainingAdvance:900},{employeeId:'smoke',month:'2026-12',remainingAdvance:300}],'smoke','2027-01')!==300)failures.push('December payroll start-date rule failed');
          if(!window.HRMSCore.hasLeaveOverlap([{employeeId:'smoke',from:'2026-12-10',to:'2026-12-12',status:'Pending'}],{employeeId:'smoke',from:'2026-12-12',to:'2026-12-13'}))failures.push('Leave overlap validation failed');
          const smokeName='Smoke Test Employee';
          const employeeForm=document.getElementById('employeeForm');
          if(!employeeForm||typeof employeeForm.onsubmit!=='function')failures.push('employee registration submit handler missing');
          else{
            document.getElementById('empName').value=smokeName;
            document.getElementById('empSalary').value='18000';
            document.getElementById('empDepartment').value='Office';
            const smokeDocs=new DataTransfer();
            smokeDocs.items.add(new File(['%PDF-1.4 smoke document'],'smoke-document.pdf',{type:'application/pdf'}));
            document.getElementById('empDocs').files=smokeDocs.files;
            await employeeForm.onsubmit({preventDefault(){},target:employeeForm});
            if(![...document.getElementById('employeeNames').options].some(x=>x.value===smokeName))failures.push('employee registration save failed');
            if(!document.querySelector('#employeeDocumentsList a[download="smoke-document.pdf"]'))failures.push('Employee document upload or view failed');
            const docDelete=document.querySelector('#employeeDocumentsList [data-docdel]');
            if(!docDelete)failures.push('Employee document remove action missing');
            else{window.confirm=()=>true;await docDelete.onclick();if(document.querySelector('#employeeDocumentsList a[download="smoke-document.pdf"]'))failures.push('Employee document delete failed');}
          }
          const attendanceForm=document.getElementById('attendanceForm');
          if(!attendanceForm||typeof attendanceForm.onsubmit!=='function')failures.push('manual attendance submit handler missing');
          else{
            document.getElementById('attName').value=smokeName;
            document.getElementById('attDate').value='2026-12-28';
            document.getElementById('attDepartment').value='Office';
            document.getElementById('attStatus').value='Present';
            await attendanceForm.onsubmit({preventDefault(){},target:attendanceForm});
            if(!document.getElementById('attendanceList').textContent.includes(smokeName))failures.push('manual attendance save failed');
          }
          const importText=document.getElementById('waText'),importDate=document.getElementById('importDate'),importButton=document.getElementById('parseWhatsApp');
          const stressWorkers=Array.from({length:9},(_,index)=>({name:'Stress Worker '+(index+1),department:['C','D','F','G','H','Lonavala','Office','C','D'][index]}));
          for(const worker of stressWorkers){
            document.getElementById('empName').value=worker.name;
            document.getElementById('empSalary').value='10000';
            document.getElementById('empDepartment').value=worker.department;
            await employeeForm.onsubmit({preventDefault(){},target:employeeForm});
          }
          if(importText&&importDate&&importButton?.onclick){
            importText.value=[smokeName+' Absent',...stressWorkers.map(worker=>worker.name+' Present')].join('\\n');importDate.value='2026-12-29';
            await importButton.onclick();
            if(!document.getElementById('importResult').textContent.includes('10 नवीन'))failures.push('WhatsApp import failed for 10 employees across departments');
            importText.value=smokeName+' Present';await importButton.onclick();
            const attendanceAfterUpdate=await window.attendanceAPI.read();
            const updatedAttendance=attendanceAfterUpdate.attendance.filter(record=>record.name===smokeName&&record.date==='2026-12-29');
            if(!document.getElementById('importResult').textContent.includes('1 आधीच्या नोंदी अद्ययावत')||updatedAttendance.length!==1||updatedAttendance[0].status!=='Present')failures.push('WhatsApp re-import did not update existing attendance without duplication');
            document.getElementById('filterDate').value='';
            document.getElementById('dashboardMonth').value='2026-12';
            document.getElementById('filterDate').dispatchEvent(new Event('change'));
            const editAttendanceRow=[...document.querySelectorAll('#attendanceList tbody tr')].find(tr=>tr.cells[1]?.textContent.trim()==='Stress Worker 2');
            const editAttendanceButton=editAttendanceRow?.querySelector('[data-edit]');
            if(!editAttendanceButton)failures.push('Attendance edit action missing');
            else{
              const promptAnswers=['Stress Worker 2','2026-12-29','HD'];window.prompt=()=>promptAnswers.shift();
              await editAttendanceButton.onclick();
              const editedAttendance=(await window.attendanceAPI.read()).attendance.find(record=>record.name==='Stress Worker 2'&&record.date==='2026-12-29');
              if(editedAttendance?.status!=='Half Day')failures.push('Attendance edit action failed');
            }
            const deleteAttendanceRow=[...document.querySelectorAll('#attendanceList tbody tr')].find(tr=>tr.cells[1]?.textContent.trim()==='Stress Worker 1');
            const deleteAttendanceButton=deleteAttendanceRow?.querySelector('[data-attdel]');
            if(!deleteAttendanceButton)failures.push('Attendance delete action missing');
            else{await deleteAttendanceButton.onclick();if((await window.attendanceAPI.read()).attendance.some(record=>record.name==='Stress Worker 1'&&record.date==='2026-12-29'))failures.push('Attendance delete action failed');}
            document.getElementById('employeeListDepartment').value='C';
            document.getElementById('employeeListDepartment').dispatchEvent(new Event('change'));
            const deleteEmployeeRow=[...document.querySelectorAll('#employeeList tbody tr')].find(tr=>tr.cells[0]?.textContent.trim()==='Stress Worker 1');
            const deleteEmployeeButton=deleteEmployeeRow?.querySelector('[data-del]');
            if(!deleteEmployeeButton)failures.push('Employee delete action missing');
            else{await deleteEmployeeButton.onclick();if((await window.attendanceAPI.read()).employees.some(employee=>employee.name==='Stress Worker 1'))failures.push('Employee delete action failed');}
          }else failures.push('WhatsApp import controls missing');
          // Exercise a real Supervisor account, cross-department team assignment and dashboard isolation.
          const employeeListDepartment=document.getElementById('employeeListDepartment');
          const assignEmployee=async(name,department,supervisorId)=>{
            employeeListDepartment.value=department;employeeListDepartment.dispatchEvent(new Event('change'));
            const row=[...document.querySelectorAll('#employeeList tbody tr')].find(tr=>tr.cells[0]?.textContent.trim()===name);
            const selector=row?.querySelector('[data-empsup]');
            if(!selector){failures.push('Supervisor assignment control missing for '+name);return;}
            selector.value=supervisorId;await selector.onchange();
          };
          await assignEmployee(smokeName,'Office','sup-jagdish-pagare');
          const smokeEmployeeRow=[...document.querySelectorAll('#employeeList tbody tr')].find(tr=>tr.cells[0]?.textContent.trim()===smokeName);
          const editEmployeeButton=smokeEmployeeRow?.querySelector('[data-empedit]');
          if(!editEmployeeButton)failures.push('Employee edit action missing');
          else{
            editEmployeeButton.click();
            const editForm=document.getElementById('employeeEditForm');
            document.getElementById('editEmployeeSalary').value='19000';
            document.getElementById('editEmployeePhone').value='9876543210';
            document.getElementById('editEmployeeAddress').value='Pune';
            await editForm.onsubmit({preventDefault(){},target:editForm});
            const edited=(await window.attendanceAPI.read()).employees.filter(employee=>employee.name===smokeName);
            if(edited.length!==1||Number(edited[0]?.salary)!==19000||edited[0]?.phone!=='9876543210')failures.push('Employee edit did not update the existing record');
          }
          document.getElementById('empName').value='Other Team Employee';
          document.getElementById('empSalary').value='17000';
          document.getElementById('empDepartment').value='C';
          await employeeForm.onsubmit({preventDefault(){},target:employeeForm});
          await assignEmployee('Other Team Employee','C','sup-dipak-godse');
          const addAttendance=async(name,department,date)=>{
            document.getElementById('attName').value=name;
            document.getElementById('attDate').value=date;
            document.getElementById('attDepartment').value=department;
            document.getElementById('attStatus').value='Present';
            await attendanceForm.onsubmit({preventDefault(){},target:attendanceForm});
          };
          await addAttendance(smokeName,'Office','2026-12-30');
          await addAttendance('Other Team Employee','C','2026-12-31');
          document.getElementById('attName').value=smokeName;
          document.getElementById('attDate').value='2026-12-30';
          document.getElementById('attDepartment').value='Office';
          document.getElementById('attStatus').value='Absent';
          await document.getElementById('attendanceForm').onsubmit({preventDefault(){},target:document.getElementById('attendanceForm')});
          const manualUpdate=(await window.attendanceAPI.read()).attendance.filter(record=>record.name===smokeName&&record.date==='2026-12-30');
          if(manualUpdate.length!==1||manualUpdate[0].status!=='Absent')failures.push('Manual attendance update created a duplicate or failed to update status');
          window.hrmsRender('settings');
          const supervisorForm=document.getElementById('userForm');
          if(!supervisorForm||typeof supervisorForm.onsubmit!=='function')failures.push('Supervisor account form missing');
          else{
            supervisorForm.elements.namedItem('name').value='Supervisor Smoke';
            supervisorForm.elements.namedItem('username').value='supervisor-smoke';
            supervisorForm.elements.namedItem('role').value='Supervisor';
            supervisorForm.elements.namedItem('supervisorId').value='sup-jagdish-pagare';
            supervisorForm.elements.namedItem('password').value='smoke-only-password-123';
            await supervisorForm.onsubmit({preventDefault(){},target:supervisorForm});
          }
          const exportEmployees=[
            {id:'export-all-days',name:'All Days Smoke',department:'C',salary:12000,allDays:true,sortOrder:1},
            {id:'export-normal',name:'Normal Smoke',department:'C',salary:10000,allDays:false,sortOrder:2}
          ];
          const exportAttendance=[{id:'export-att',name:'Normal Smoke',department:'C',date:'2026-12-01',status:'Present'}];
          const monthlyExport=await window.attendanceAPI.exportExcel({employees:exportEmployees,attendance:exportAttendance,reportMonth:'2026-12'});
          if(monthlyExport.canceled)failures.push('Monthly Excel export was cancelled unexpectedly');
          else{
            const filtered=await window.attendanceAPI.exportExcel({employees:exportEmployees,attendance:exportAttendance,reportMonth:'2026-12',departmentFilter:'C'});
            if(filtered.canceled)failures.push('Department-filtered monthly Excel export failed');
          }
          const hrmsExport=await window.attendanceAPI.exportHrmsExcel({
            employees:[{id:'hrms-export-e',name:'HRMS Export Smoke',department:'C',salary:18000}],
            attendance:[{date:'2026-12-28',name:'HRMS Export Smoke',department:'C',status:'Present'}],
            hrms:{payroll:[{employeeId:'hrms-export-e',month:'2026-12',monthDays:31,paidDays:26,gross:15000,pfWage:13000,pf:1560,pt:200,advanceCut:500,remainingAdvance:1000,net:12740}],company:{name:'Export Smoke Co'},leaves:[],shifts:[],overtime:[],approvals:[],holidays:[]}
          });
          if(hrmsExport.canceled)failures.push('HRMS Excel export was cancelled unexpectedly');
          else{}
          const beforeRestore=await window.attendanceAPI.read();
          const backupResult=await window.attendanceAPI.backup();
          if(backupResult.canceled)failures.push('Database backup failed');
          else{
            await window.attendanceAPI.save({...beforeRestore,employees:[],attendance:[]});
            const restoreResult=await window.attendanceAPI.restore();
            if(restoreResult.canceled||restoreResult.data.employees.length!==beforeRestore.employees.length||!restoreResult.data.hrms.users.some(user=>user.username==='supervisor-smoke'))failures.push('Database restore failed to recover employee or user data');
          }
          const importEmployeeButton=document.getElementById('importEmployeeExcel');
          if(!importEmployeeButton?.onclick)failures.push('Employee Excel import action missing');
          else{
            await importEmployeeButton.onclick();
            await importEmployeeButton.onclick();
            const importedState=await window.attendanceAPI.read();
            const importedWorkers=importedState.employees.filter(employee=>employee.name==='Excel Import Worker'&&employee.department==='C');
            if(importedWorkers.length!==1||Number(importedWorkers[0]?.salary)!==18000||importedWorkers[0]?.supervisorId!=='sup-dipak-godse')failures.push('Excel import mismatch: '+JSON.stringify({workers:importedWorkers,matchingName:importedState.employees.filter(employee=>employee.name==='Excel Import Worker'),supervisors:importedState.supervisors?.map(x=>({id:x.id,name:x.name,department:x.department}))}));
            const officeCorrections=['Bhagwan Deshmukh','Sunil Kuchekar','Rishikesh Gaikwad','Ankush Shinde','Mavshi','Laxmi Mavshi'];
            if(officeCorrections.some(name=>!importedState.employees.some(employee=>employee.name===name&&employee.department==='Office')))failures.push('Fixed Office team department corrections failed during Excel import');
            const dipakSecondTeam=['Vaibhav Ambhore','Ajay More','Rohan Gevande'];
            if(dipakSecondTeam.some(name=>!importedState.employees.some(employee=>employee.name===name&&employee.supervisorId==='sup-dipak-shendge')))failures.push('Dipak Shendge second team mapping failed');
            if(importedState.employees.filter(employee=>employee.name==='Aadesh Chitnis').length!==1)failures.push('Duplicate Aadesh Chitnis employee rows were not merged');
            if(importedState.employees.some(employee=>employee.name==='Raju Jadhav'&&employee.supervisorId==='sup-namdev-waghmare'))failures.push('Raju Jadhav remained assigned to Namdev Waghmare');
          }
          window.hrmsRender('payroll');
          const payrollForm=document.getElementById('hrForm'),payrollState=await window.attendanceAPI.read();
          const payrollEmployee=payrollState.employees.find(employee=>employee.name===smokeName);
          if(!payrollForm||!payrollEmployee)failures.push('Payroll form or smoke employee missing');
          else{
            payrollForm.elements.namedItem('employeeId').value=payrollEmployee.id;
            payrollForm.elements.namedItem('month').value='2026-12';
            payrollForm.elements.namedItem('monthDays').value='31';
            payrollForm.elements.namedItem('paidDays').value='15';
            payrollForm.elements.namedItem('gross').value='31000';
            payrollForm.elements.namedItem('basicDa').value='0';
            payrollForm.elements.namedItem('pfAllowances').value='0';
            payrollForm.elements.namedItem('pfWage').value='15000';
            payrollForm.elements.namedItem('pfRate').value='12';
            payrollForm.elements.namedItem('esiRate').value='0';
            payrollForm.elements.namedItem('pt').value='200';
            payrollForm.elements.namedItem('oldAdvance').value='100';
            payrollForm.elements.namedItem('advance').value='0';
            payrollForm.elements.namedItem('advanceCut').value='50';
            payrollForm.elements.namedItem('other').value='0';
            await payrollForm.onsubmit({preventDefault(){},target:payrollForm});
            const savedPayroll=(await window.attendanceAPI.read()).hrms.payroll.find(item=>item.employeeId===payrollEmployee.id&&item.month==='2026-12');
            if(!savedPayroll||savedPayroll.pf!==870.97||savedPayroll.remainingAdvance!==50||savedPayroll.paidDays!==15)failures.push('Payroll save, PF, days cut or advance balance calculation failed');
          }
          window.hrmsRender('leave');
          const leaveForm=document.getElementById('hrForm');
          if(!leaveForm)failures.push('Leave form missing');
          else{
            leaveForm.elements.namedItem('employeeId').value=payrollEmployee.id;
            leaveForm.elements.namedItem('type').value='Casual Leave';
            leaveForm.elements.namedItem('from').value='2026-12-30';
            leaveForm.elements.namedItem('to').value='2026-12-30';
            leaveForm.elements.namedItem('reason').value='Smoke leave test';
            await leaveForm.onsubmit({preventDefault(){},target:leaveForm});
            const leavePolicyForm=document.getElementById('leavePolicyForm');
            if(leavePolicyForm){leavePolicyForm.elements.namedItem('Casual Leave').value='15';await leavePolicyForm.onsubmit({preventDefault(){},target:leavePolicyForm});}
            const leaveState=(await window.attendanceAPI.read()).hrms;
            if(leaveState.leaves.length!==1||leaveState.company.leavePolicy['Casual Leave']!==15)failures.push('Leave request or leave policy save failed');
            leaveForm.elements.namedItem('from').value='2026-12-30';
            leaveForm.elements.namedItem('to').value='2026-12-30';
            await leaveForm.onsubmit({preventDefault(){},target:leaveForm});
            if((await window.attendanceAPI.read()).hrms.leaves.length!==1)failures.push('Overlapping leave request was not blocked');
          }
          window.hrmsRender('shift');
          const shiftForm=document.getElementById('hrForm');
          if(!shiftForm)failures.push('Shift form missing');
          else{
            shiftForm.elements.namedItem('employeeId').value=payrollEmployee.id;
            shiftForm.elements.namedItem('name').value='Day';
            shiftForm.elements.namedItem('date').value='2026-12-31';
            shiftForm.elements.namedItem('start').value='09:00';
            shiftForm.elements.namedItem('end').value='17:00';
            await shiftForm.onsubmit({preventDefault(){},target:shiftForm});
            shiftForm.elements.namedItem('start').value='16:00';
            shiftForm.elements.namedItem('end').value='20:00';
            await shiftForm.onsubmit({preventDefault(){},target:shiftForm});
            if((await window.attendanceAPI.read()).hrms.shifts.length!==1)failures.push('Overlapping shift was not blocked');
            const editShiftButton=document.querySelector('[data-edit-shift]');
            if(!editShiftButton)failures.push('Shift edit action missing');
            else{
              editShiftButton.click();
              const currentShiftForm=document.getElementById('hrForm');
              currentShiftForm.elements.namedItem('name').value='Night';
              currentShiftForm.elements.namedItem('start').value='10:00';
              currentShiftForm.elements.namedItem('end').value='18:00';
              await currentShiftForm.onsubmit({preventDefault(){},target:currentShiftForm});
              const deleteShiftButton=document.querySelector('[data-delete-shift]');
              if(!deleteShiftButton)failures.push('Shift delete action missing');
              else{await deleteShiftButton.onclick();if((await window.attendanceAPI.read()).hrms.shifts.length!==0)failures.push('Shift edit or delete failed');}
            }
          }
          window.hrmsRender('time');
          const overtimeForm=document.getElementById('otForm'),holidayForm=document.getElementById('holidayForm');
          if(!overtimeForm||!holidayForm)failures.push('Overtime or holiday form missing');
          else{
            overtimeForm.elements.namedItem('employeeId').value=payrollEmployee.id;
            overtimeForm.elements.namedItem('date').value='2026-12-31';
            overtimeForm.elements.namedItem('hours').value='2';
            await overtimeForm.onsubmit({preventDefault(){},target:overtimeForm});
            await overtimeForm.onsubmit({preventDefault(){},target:overtimeForm});
            holidayForm.elements.namedItem('name').value='Smoke Holiday';
            holidayForm.elements.namedItem('date').value='2027-01-01';
            holidayForm.elements.namedItem('type').value='Company Holiday';
            await holidayForm.onsubmit({preventDefault(){},target:holidayForm});
            await holidayForm.onsubmit({preventDefault(){},target:holidayForm});
            const timeState=(await window.attendanceAPI.read()).hrms;
            if(timeState.overtime.length!==1||timeState.holidays.length!==1)failures.push('Overtime or holiday duplicate validation failed');
          }
          window.hrmsRender('approval');
          const approvalControls=[...document.querySelectorAll('[data-astatus]')];
          if(approvalControls.length<2)failures.push('Leave and overtime approval controls missing');
          else{
            for(const control of approvalControls){control.value='Approved';if(typeof control.onchange==='function')await control.onchange();}
            const approvalState=(await window.attendanceAPI.read()).hrms;
            if(approvalState.leaves[0]?.status!=='Approved'||approvalState.overtime[0]?.status!=='Approved')failures.push('Leave or overtime approval did not update its source record');
          }
          window.hrmsRender('self');
          const pinForm=document.getElementById('pinForm');
          if(!pinForm)failures.push('Employee self-service PIN form missing');
          else{
            pinForm.elements.namedItem('employeeId').value=payrollEmployee.id;
            pinForm.elements.namedItem('pin').value='1234';
            await pinForm.onsubmit({preventDefault(){},target:pinForm});
            const portalLogin=document.getElementById('portalLogin');
            portalLogin.elements.namedItem('employeeId').value=payrollEmployee.id;
            portalLogin.elements.namedItem('pin').value='1234';
            await portalLogin.onsubmit({preventDefault(){},target:portalLogin});
            if(!document.getElementById('portalResult').textContent.includes(smokeName))failures.push('Employee self-service PIN login failed');
          }
          window.hrmsRender('settings');
          const companyForm=document.getElementById('hrForm');
          if(!companyForm)failures.push('Company profile form missing');
          else{
            companyForm.elements.namedItem('name').value='Smoke Test Company';
            companyForm.elements.namedItem('address').value='Pune';
            companyForm.elements.namedItem('email').value='smoke@example.invalid';
            companyForm.elements.namedItem('phone').value='9000000000';
            companyForm.elements.namedItem('gstin').value='TESTGST';
            companyForm.elements.namedItem('financialYear').value='2026-27';
            companyForm.elements.namedItem('pfRate').value='12';
            companyForm.elements.namedItem('esiRate').value='0';
            companyForm.elements.namedItem('pt').value='200';
            companyForm.elements.namedItem('monthlyHours').value='208';
            companyForm.elements.namedItem('overtimeMultiplier').value='1.5';
            await companyForm.onsubmit({preventDefault(){},target:companyForm});
            if((await window.attendanceAPI.read()).hrms.company.name!=='Smoke Test Company')failures.push('Company profile save failed');
          }
          const loginForm=document.getElementById('hrmsLoginForm');
          if(!loginForm||typeof loginForm.onsubmit!=='function')failures.push('Supervisor login form missing');
          else{
            loginForm.elements.namedItem('username').value='supervisor-smoke';
            loginForm.elements.namedItem('password').value='smoke-only-password-123';
            await loginForm.onsubmit({preventDefault(){},target:loginForm});
            if(document.getElementById('hrmsLoginGate'))failures.push('Supervisor login did not authenticate');
            if(document.getElementById('totalEmployees').textContent.trim()!=='1')failures.push('Supervisor dashboard exposed another team employee');
            if(document.querySelector('.sidebar .nav[data-view="employees"]').style.display!=='none')failures.push('Supervisor can access the employee management screen');
            const search=document.getElementById('dashboardSearch');
            search.value='Other Team Employee';search.dispatchEvent(new Event('input'));
            if(document.getElementById('dashboardSearchResults').textContent.includes('Other Team Employee'))failures.push('Supervisor search exposed another team employee');
          }
          }catch(error){failures.push('uncaught smoke exception: '+(error?.stack||error));}
          return {failures};
        })()`);
        try{
          if(!fs.existsSync(smokeMonthlyExcelPath))result.failures.push('Monthly Excel export file missing');
          else{
            const monthlyBook=new ExcelJS.Workbook();await monthlyBook.xlsx.readFile(smokeMonthlyExcelPath);
            const departmentSheet=monthlyBook.getWorksheet('विभागनिहाय हजेरी'),completeSheet=monthlyBook.getWorksheet('संपूर्ण हजेरी');
            if(monthlyBook.worksheets.length!==2||!departmentSheet||!completeSheet)result.failures.push('Monthly Excel export sheet structure failed');
            if(departmentSheet&&departmentSheet.getRow(1).cellCount!==34)result.failures.push('Monthly Excel export did not create 31 day columns plus department, name and total');
            const allDaysRow=departmentSheet&&departmentSheet.getRows(2,departmentSheet.rowCount-1).find(row=>row.getCell(2).value==='All Days Smoke');
            if(!allDaysRow||Array.from({length:31},(_,i)=>allDaysRow.getCell(i+3).value).some(value=>value!=='P')||allDaysRow.getCell(34).value!==31)result.failures.push('All-days employee was not counted for all 31 days');
            if(!allDaysRow?.getCell(8).fill||allDaysRow.getCell(8).fill.type!=='pattern')result.failures.push('Sunday highlighting missing from monthly Excel export');
          }
          if(!fs.existsSync(smokeHrmsExcelPath))result.failures.push('HRMS Excel export file missing');
          else{
            const hrmsBook=new ExcelJS.Workbook();await hrmsBook.xlsx.readFile(smokeHrmsExcelPath);
            const expectedSheets=['Employees','Payroll','Leave','Shifts','Overtime','Approvals','Holidays','Company Setup','Attendance'];
            if(expectedSheets.some(name=>!hrmsBook.getWorksheet(name)))result.failures.push('HRMS Excel export is missing one or more module sheets');
            const exportedPayroll=hrmsBook.getWorksheet('Payroll');
            if(exportedPayroll?.getRow(2).getCell(6).value!==5||exportedPayroll?.getRow(2).getCell(10).value!==13000)result.failures.push('HRMS Excel export lost days-cut or PF wage values');
            if(hrmsBook.getWorksheet('Company Setup')?.getRow(2).getCell(2).value!=='Export Smoke Co')result.failures.push('HRMS Excel export lost company profile');
          }
        }catch(exportError){result.failures.push('Excel export verification exception: '+(exportError?.stack||exportError));}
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

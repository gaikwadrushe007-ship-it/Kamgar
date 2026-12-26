const fs = require('fs');
const path = require('path');
const root = process.argv[2];
if (!root || !fs.existsSync(path.join(root,'main.js'))) throw new Error('Project root not found: '+root);
const read = p => fs.readFileSync(path.join(root,p),'utf8');
const write = (p,s) => fs.writeFileSync(path.join(root,p),s,'utf8');
const buildExcel = "async function buildExcel(data, filePath) {\n  const safe = normalizeDb(data);\n  const now = new Date();\n  const requestedMonth = /^\\d{4}-\\d{2}$/.test(data.reportMonth || '') ? data.reportMonth : now.getFullYear() + '-' + String(now.getMonth()+1).padStart(2,'0');\n  const [year, month] = requestedMonth.split('-').map(Number);\n  const daysInMonth = new Date(year, month, 0).getDate();\n  const monthNames = ['January','February','March','April','May','June','July','August','September','October','November','December'];\n  const departmentOrder = ['Office','Farn H','Cleaning','Lonavala','C Vibhag','D Vibhag','F Vibhag','G Vibhag','H Vibhag','विभाग नेमलेला नाही'];\n  const canonicalDepartment = value => {\n    const key = String(value || '').normalize('NFKC').trim().toLocaleLowerCase('mr-IN').replace(/[\\p{P}\\p{S}\\s]+/gu, '');\n    const aliases = {\n      office:'Office',officestaff:'Office',ऑफिस:'Office',ऑफिसस्टाफ:'Office',\n      farnh:'Farn H',फार्नएच:'Farn H',\n      cleaning:'Cleaning',क्लीनिंग:'Cleaning',स्वच्छता:'Cleaning',\n      lonavala:'Lonavala',lonavalastaff:'Lonavala',लोणावळा:'Lonavala',लोणावळास्टाफ:'Lonavala',\n      c:'C Vibhag',cvibhag:'C Vibhag',czone:'C Vibhag',सीविभाग:'C Vibhag',कप्रभाग:'C Vibhag',कविभाग:'C Vibhag',\n      d:'D Vibhag',dvibhag:'D Vibhag',dzone:'D Vibhag',डीविभाग:'D Vibhag',डप्रभाग:'D Vibhag',डविभाग:'D Vibhag',\n      f:'F Vibhag',fvibhag:'F Vibhag',fzone:'F Vibhag',एफविभाग:'F Vibhag',फप्रभाग:'F Vibhag',फविभाग:'F Vibhag',\n      g:'G Vibhag',gvibhag:'G Vibhag',gzone:'G Vibhag',जीविभाग:'G Vibhag',गप्रभाग:'G Vibhag',गविभाग:'G Vibhag',\n      h:'H Vibhag',hvibhag:'H Vibhag',hzone:'H Vibhag',एचविभाग:'H Vibhag',हप्रभाग:'H Vibhag',हविभाग:'H Vibhag',\n      विभागनेमलेलानाही:'विभाग नेमलेला नाही',unassigned:'विभाग नेमलेला नाही'\n    };\n    return aliases[key] || String(value || '').trim() || 'विभाग नेमलेला नाही';\n  };\n  const selectedDepartment = data.departmentFilter ? canonicalDepartment(data.departmentFilter) : '';\n  const departments = [...new Set([...departmentOrder,...safe.employees.map(e=>canonicalDepartment(e.department)),...safe.attendance.filter(a=>String(a.date||'').startsWith(requestedMonth)).map(a=>canonicalDepartment(a.department))])]\n    .filter(d=>!selectedDepartment||d===selectedDepartment)\n    .sort((a,b)=>{const ai=departmentOrder.indexOf(a),bi=departmentOrder.indexOf(b);if(ai>=0||bi>=0)return(ai<0?999:ai)-(bi<0?999:bi);return a.localeCompare(b,'mr');});\n  const workbook = new ExcelJS.Workbook();\n  workbook.creator = 'V R Enterprises';\n  workbook.created = new Date();\n  const sheet = workbook.addWorksheet(monthNames[month-1]+' '+year);\n  sheet.addRow([]);\n  const groupRow=sheet.addRow([]);\n  groupRow.getCell(1).value='Attendence '+monthNames[month-1]+' '+year;\n  groupRow.getCell(38).value='Deduction';\n  groupRow.getCell(41).value='Advance';\n  groupRow.getCell(43).value='Net';\n  const headers=['विभाग','','Name','Salary',...Array.from({length:31},(_,i)=>String(i+1)),'Total Days','Total Salary','P.T','P.F','Dr. Adv.','Total Adv.','Balance Adv.','Salary'];\n  sheet.addRow(headers);\n  const header=sheet.getRow(3);\n  header.height=28;\n  header.font={bold:true,color:{argb:'FFFFFFFF'}};\n  header.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF263449'}};\n  header.alignment={horizontal:'center',vertical:'middle',wrapText:true};\n  sheet.getColumn(1).width=17;sheet.getColumn(2).width=3;sheet.getColumn(3).width=30;sheet.getColumn(4).width=14;\n  for(let d=1;d<=31;d++)sheet.getColumn(d+4).width=7;\n  for(let c=36;c<=43;c++)sheet.getColumn(c).width=15;\n  sheet.mergeCells(2,1,2,6);\n  sheet.getCell(2,1).font={bold:true,size:16,color:{argb:'FFFFFFFF'}};\n  sheet.getCell(2,1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF172033'}};\n  sheet.getRow(2).height=28;\n  for(const [col,color] of [[38,'FF8A4B20'],[41,'FF6B5A20'],[43,'FF287A63']]){\n    sheet.getCell(2,col).font={bold:true,color:{argb:'FFFFFFFF'}};\n    sheet.getCell(2,col).fill={type:'pattern',pattern:'solid',fgColor:{argb:color}};\n  }\n  const payrollByEmployee=new Map(safe.hrms.payroll.filter(p=>p.month===requestedMonth).map(p=>[p.employeeId,p]));\n  for(const department of departments){\n    const employees=safe.employees.filter(e=>canonicalDepartment(e.department)===department).sort((a,b)=>(a.sortOrder??999999)-(b.sortOrder??999999));\n    for(const employee of employees){\n      const payroll=payrollByEmployee.get(employee.id)||{};\n      const byDay=new Map();\n      for(const record of safe.attendance){\n        if(!String(record.date||'').startsWith(requestedMonth)||canonicalDepartment(record.department)!==department||!sameEmployeeName(record.name,employee.name))continue;\n        const day=Number(String(record.date).slice(8,10));\n        if(day>=1&&day<=daysInMonth)byDay.set(day,record.status);\n      }\n      const salaryKey=canonicalDepartmentKey(department);\n      const salary=Number(employee.salaryByDepartment?.[salaryKey]??employee.salary??payroll.grossMonthly??payroll.gross??0);\n      const totalDays=employee.allDays===true?daysInMonth:Array.from({length:daysInMonth},(_,i)=>{const s=byDay.get(i+1);return s==='Present'?1:s==='Half Day'?0.5:0;}).reduce((a,b)=>a+b,0);\n      const totalSalary=Number((salary/daysInMonth*totalDays).toFixed(2));\n      const pt=Number(payroll.pt||0),pf=Number(payroll.pf||0),advanceCut=Number(payroll.advanceCut||0);\n      const totalAdvance=Number(payroll.oldAdvance||0)+Number(payroll.advance||0);\n      const balanceAdvance=Number(payroll.remainingAdvance??(totalAdvance-advanceCut));\n      const netSalary=Number((totalSalary-pt-pf-advanceCut).toFixed(2));\n      const values=[department,'',employee.name,salary];\n      for(let day=1;day<=31;day++){\n        if(day>daysInMonth)values.push('');\n        else if(employee.allDays===true)values.push(1);\n        else{const s=byDay.get(day);values.push(s==='Present'?1:s==='Half Day'?0.5:s==='Absent'||s==='Leave'?0:'');}\n      }\n      values.push(totalDays,totalSalary,pt,pf,advanceCut,totalAdvance,balanceAdvance,netSalary);\n      const row=sheet.addRow(values);row.height=21;row.alignment={vertical:'middle',horizontal:'center'};\n      row.getCell(1).alignment={vertical:'middle',horizontal:'left'};row.getCell(3).alignment={vertical:'middle',horizontal:'left'};\n      row.getCell(4).numFmt='₹#,##0.00';row.getCell(36).numFmt='0.##';\n      for(let c=37;c<=43;c++)row.getCell(c).numFmt='₹#,##0.00';\n      for(let day=1;day<=daysInMonth;day++){\n        const cell=row.getCell(day+4);\n        if(cell.value===1)cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFD9EAD3'}};\n        else if(cell.value===0)cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFF4CCCC'}};\n        else if(cell.value===0.5)cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFFFE599'}};\n        if(new Date(year,month-1,day).getDay()===0)cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFFFE4E6'}};\n      }\n    }\n  }\n  sheet.autoFilter={from:{row:3,column:1},to:{row:Math.max(3,sheet.rowCount),column:43}};\n  sheet.views=[{state:'frozen',ySplit:3,xSplit:3}];\n  sheet.pageSetup={orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0,paperSize:9};\n  await workbook.xlsx.writeFile(filePath);\n}";
let main = read('main.js');
if (!main.includes("async function buildExcel(data, filePath)")) throw new Error('buildExcel function not found');
main = main.replace(/async function buildExcel\(data, filePath\) \{[\s\S]*?\n\}\n\nfunction createWindow\(\)/, buildExcel+'\n\nfunction createWindow()');
if (!main.includes('const EMPLOYEE_EXCEL_HEADERS')) {
  const headers = ["Sr No","Name of theEmployees","Designation/Type of work done","Monthly Basic","Monthly Special Allowance","Monthly HRA","Week_Off","Monthly Gross A","present days","Prabhag","OT Days","Payable Basic","Payable Special Allowance","PF Basic Salary","Payable HRA","Bonus 8.33%","Leave with wages 5.77%","Paid Leave 1%","Total Earning witout deduction","PF Deduction","ESIC Deduction","PT","LWF","Advance","TOTAL DEDUCTION","NET","UAN","31","PF Adjustment Days","ESIC Working Days","PF Eligible Salary","UAN No.","ESIC Number","ESIC Payable Days","ESIC Gross Wages","ESIC No.",""];
  main = main.replace("const HRMSCore = require('./src/hrms-core');", "const HRMSCore = require('./src/hrms-core');\nconst EMPLOYEE_EXCEL_HEADERS = "+JSON.stringify(headers)+";");
}
if (!main.includes("ipcMain.handle('employees:sampleExcel'")) {
  const sampleHandler = String.raw`  ipcMain.handle('employees:sampleExcel', async () => {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'KAMGAR HAJERI';
    const sheet = workbook.addWorksheet('Employee Register');
    sheet.addRow(EMPLOYEE_EXCEL_HEADERS);
    sheet.columns = EMPLOYEE_EXCEL_HEADERS.map((header,index)=>({header,width:index===1?30:(index===2?34:18)}));
    sheet.getRow(1).font={bold:true,color:{argb:'FFFFFFFF'}};
    sheet.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF263449'}};
    sheet.views=[{state:'frozen',ySplit:1}];
    sheet.autoFilter={from:{row:1,column:1},to:{row:1,column:37}};
    const result=await dialog.showSaveDialog({title:'३७ कॉलम Sample Excel जतन करा',defaultPath:'Kamgar-Hajeri-37-Column-Sample.xlsx',filters:[{name:'Excel Workbook',extensions:['xlsx']}]});
    if(result.canceled||!result.filePath)return {canceled:true};
    await workbook.xlsx.writeFile(result.filePath);
    return {canceled:false,filePath:result.filePath};
  });

`;
  const marker = "  ipcMain.handle('employees:templateExcel'";
  const fallback = "  ipcMain.handle('employees:exportExcel'";
  if(main.includes(marker)) main=main.replace(marker,sampleHandler+marker);
  else if(main.includes(fallback)) main=main.replace(fallback,sampleHandler+fallback);
  else throw new Error('Employee Excel IPC insertion point not found');
}
write('main.js',main);

let renderer=read('renderer.js');
renderer=renderer.replace("const DEFAULT_DEPARTMENTS = ['Office Staff','Lonavala Staff','C Vibhag','G Vibhag','F Vibhag','D Vibhag','H Vibhag','विभाग नेमलेला नाही'];","const DEFAULT_DEPARTMENTS = ['Office','Farn H','Cleaning','Lonavala','C Vibhag','D Vibhag','F Vibhag','G Vibhag','H Vibhag','विभाग नेमलेला नाही'];");
renderer=renderer.replace("[normalizePersonName('Office Staff')]:'Office Staff',[normalizePersonName('Office')]:'Office Staff',[normalizePersonName('ऑफिस')]:'Office Staff',[normalizePersonName('ऑफिस स्टाफ')]:'Office Staff',\n    [normalizePersonName('Lonavala Staff')]:'Lonavala Staff',[normalizePersonName('Lonavala')]:'Lonavala Staff',[normalizePersonName('लोणावळा')]:'Lonavala Staff',[normalizePersonName('लोणावळा स्टाफ')]:'Lonavala Staff',","[normalizePersonName('Office Staff')]:'Office',[normalizePersonName('Office')]:'Office',[normalizePersonName('ऑफिस')]:'Office',[normalizePersonName('ऑफिस स्टाफ')]:'Office',\n    [normalizePersonName('Farn H')]:'Farn H',[normalizePersonName('FarnH')]:'Farn H',[normalizePersonName('Cleaning')]:'Cleaning',[normalizePersonName('क्लीनिंग')]:'Cleaning',[normalizePersonName('स्वच्छता')]:'Cleaning',\n    [normalizePersonName('Lonavala Staff')]:'Lonavala',[normalizePersonName('Lonavala')]:'Lonavala',[normalizePersonName('लोणावळा')]:'Lonavala',[normalizePersonName('लोणावळा स्टाफ')]:'Lonavala',");
renderer=renderer.replace("DEPARTMENTS = [...new Set([...DEFAULT_DEPARTMENTS, ...((db?.hrms?.company?.departments)||[]), ...(db?.employees || []).map(e => String(e.department || '').trim()).filter(Boolean)])];","DEPARTMENTS = [...new Set([...DEFAULT_DEPARTMENTS, ...((db?.hrms?.company?.departments)||[]), ...(db?.employees || []).map(e => String(e.department || '').trim()).filter(Boolean)].map(canonicalDepartmentName).filter(Boolean))];");
renderer=renderer.replace("DEPARTMENTS=[...new Set([...DEFAULT_DEPARTMENTS,...(Array.isArray(db.hrms.company.departments)?db.hrms.company.departments:[]),...(Array.isArray(db.employees)?db.employees.map(e=>e.department||''):[])].map(x=>String(x||'').trim()).filter(Boolean))];","DEPARTMENTS=[...new Set([...DEFAULT_DEPARTMENTS,...(Array.isArray(db.hrms.company.departments)?db.hrms.company.departments:[]),...(Array.isArray(db.employees)?db.employees.map(e=>e.department||''):[])].map(canonicalDepartmentName).filter(Boolean))];");
if(!renderer.includes("$('downloadEmployeeSample').onclick")) {
 const marker="$('downloadEmployeeTemplate').onclick = async () => {";
 const start=renderer.indexOf(marker);
 if(start<0) throw new Error('Employee template button handler not found');
 const end=renderer.indexOf("\n};",start);
 if(end<0) throw new Error('Employee template handler end not found');
 const at=end+3;
 const handler="\n$('downloadEmployeeSample').onclick=async()=>{try{const result=await window.attendanceAPI.downloadEmployeeSampleExcel();$('employeeExportResult').textContent=result.canceled?'डाउनलोड रद्द केले.':'३७ कॉलमची Sample Excel फाईल जतन झाली.';}catch(error){alert('Sample Excel तयार करता आला नाही: '+(error.message||'अज्ञात त्रुटी'));}};\n";
 renderer=renderer.slice(0,at)+handler+renderer.slice(at);
}
write('renderer.js',renderer);

let html=read('index.html');
if(!html.includes('id="downloadEmployeeSample"')) {
 const marker='id="downloadEmployeeTemplate"';
 const at=html.indexOf(marker);
 if(at<0) throw new Error('Employee Excel template button not found in index.html');
 const end=html.indexOf('</button>',at)+9;
 html=html.slice(0,end)+'<button id="downloadEmployeeSample" class="secondary" type="button">३७ कॉलम Sample Excel</button>'+html.slice(end);
}
write('index.html',html);

let preload=read('preload.js');
if(!preload.includes('downloadEmployeeSampleExcel')) {
 const marker="downloadEmployeeTemplate: () => ipcRenderer.invoke('employees:templateExcel'),";
 if(preload.includes(marker)) preload=preload.replace(marker,marker+"\n  downloadEmployeeSampleExcel: () => ipcRenderer.invoke('employees:sampleExcel'),");
 else preload=preload.replace("importEmployeesExcel: () => ipcRenderer.invoke('employees:importExcel'),","downloadEmployeeSampleExcel: () => ipcRenderer.invoke('employees:sampleExcel'),\n  importEmployeesExcel: () => ipcRenderer.invoke('employees:importExcel'),");
}
write('preload.js',preload);

let core=read('src/hrms-core.js');
core=core.replace("office:'office',officestaff:'office','ऑफिस':'office','ऑफिसस्टाफ':'office',\n  lonavala:'lonavala',lonavalastaff:'lonavala','लोणावळा':'lonavala','लोणावळास्टाफ':'lonavala',","office:'office',officestaff:'office','ऑफिस':'office','ऑफिसस्टाफ':'office',\n  farnh:'farnh','फार्नएच':'farnh',cleaning:'cleaning','क्लीनिंग':'cleaning','स्वच्छता':'cleaning',\n  lonavala:'lonavala',lonavalastaff:'lonavala','लोणावळा':'lonavala','लोणावळास्टाफ':'lonavala',");
write('src/hrms-core.js',core);

let css=read('styles.css');
const cssPatch=String.raw`
/* Responsive layout completion for compact Windows displays */
.stats article{padding:clamp(14px,1.4vw,21px)}
.quick-actions{padding:clamp(14px,1.4vw,21px)}
#todayList,#attendanceList,#employeeList,#supervisorList,#dashboardSearchResults{min-width:0;max-width:100%;overflow-x:auto;overscroll-behavior-x:contain}
#todayList table,#attendanceList table,#employeeList table,#supervisorList table{min-width:520px}
.formrow{min-width:0}.formrow>*{max-width:100%}img,canvas,svg{max-width:100%}
@media(max-width:1360px){.sidebar{width:230px;flex-basis:230px;padding-inline:14px}main{width:calc(100% - 230px)}#dashboard:not(.hidden){grid-template-columns:minmax(0,1.35fr) minmax(260px,1fr)}.stats{gap:11px}}
@media(max-width:980px) and (min-width:761px){.sidebar{width:205px;flex-basis:205px;padding-inline:11px}main{width:calc(100% - 205px);padding:20px 16px}.brand-lockup{gap:8px}.brand-logo{width:44px;height:44px;flex-basis:44px}.app-brand{font-size:16px}.nav{font-size:13px;padding:11px 10px}.formrow{gap:10px}.formrow label{min-width:145px}}
@media(max-width:760px){main{width:100%;min-height:0}.sidebar{min-height:0}#dashboard:not(.hidden){grid-template-columns:minmax(0,1fr)}#todayList table,#attendanceList table,#employeeList table,#supervisorList table{min-width:560px}.formrow label{min-width:min(100%,170px)}}
@media(max-width:560px){header{align-items:flex-start;flex-direction:column;gap:8px}.today{font-size:12px}.formrow{display:grid;grid-template-columns:minmax(0,1fr);align-items:stretch}.formrow label{min-width:0;width:100%}.formrow>button{width:100%}.actions{width:100%}.actions>*{max-width:100%}.panelhead .actions{flex-wrap:wrap}th,td{padding:10px}.edit-dialog{padding:18px}}
@media(min-width:1600px){main{padding-inline:clamp(38px,3vw,64px)}#dashboard:not(.hidden){gap:20px}.panel,.stats article{border-radius:20px}}
@media(max-height:700px) and (min-width:761px){.sidebar{padding-top:15px;padding-bottom:13px}.brand-lockup{padding-bottom:12px}.app-brand{padding-bottom:15px}.sidebar nav{gap:5px}.nav{padding-block:10px}main{padding-top:16px}header{margin-bottom:15px;padding-bottom:12px}}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}
`;
if(!css.includes('Responsive layout completion for compact Windows displays')) css+='\n'+cssPatch;
write('styles.css',css);

const pkgPath=path.join(root,'package.json');
const pkg=JSON.parse(fs.readFileSync(pkgPath,'utf8'));
if(!pkg.build.files.includes('src/excel-columns.js') && fs.existsSync(path.join(root,'src/excel-columns.js'))) pkg.build.files.push('src/excel-columns.js');
fs.writeFileSync(pkgPath,JSON.stringify(pkg,null,2)+'\n');

const testPath=path.join(root,'tests','ui-contract.test.js');
if(fs.existsSync(testPath)){
 let tests=fs.readFileSync(testPath,'utf8');
 tests=tests.replace(/test\('monthly attendance export creates exactly two sheets[\s\S]*?\n\}\);\s*/, "test('monthly attendance export creates exactly two sheets with the requested columns',()=>{const start=main.indexOf('async function buildExcel'),end=main.indexOf('function createWindow',start),block=main.slice(start,end);assert.equal((block.match(/workbook\\.addWorksheet\\(/g)||[]).length,2);for(const h of ['विभाग','नाव','मासिक पगार','पेमेंट','एकूण दिवस'])assert.ok(block.includes(h),h);assert.ok(block.includes(\"status === 'Present'\"));assert.ok(block.includes(\"status === 'Half Day'\"));});\\n");
 if(!tests.includes('downloadEmployeeSample')) tests+="\ntest('37-column sample Excel download is restored',()=>{const preload=fs.readFileSync(path.join(root,'preload.js'),'utf8');assert.ok(main.includes(\"employees:sampleExcel\"));assert.ok(html.includes('downloadEmployeeSample'));assert.ok(renderer.includes('downloadEmployeeSample'));assert.ok(preload.includes('downloadEmployeeSampleExcel'));});\n";
 fs.writeFileSync(testPath,tests,'utf8');
}
console.log('Applied Kamgar CSS, Excel export, sample template, and department fixes to '+root);
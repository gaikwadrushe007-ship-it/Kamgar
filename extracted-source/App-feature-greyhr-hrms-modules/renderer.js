let db;
let activeHrmsUser=null;
function reportAppError(error,context='अॅप त्रुटी'){
 const message=String(error?.message||error||'अज्ञात त्रुटी').slice(0,500);
 console.error('[Kamgar Hajeri]',context,error);
 let panel=document.getElementById('appRuntimeError');
 if(!panel){
  panel=document.createElement('div');panel.id='appRuntimeError';
  panel.style.cssText='position:fixed;left:16px;right:16px;bottom:16px;z-index:100000;background:#5b1d26;color:#fff;border:1px solid #ff8792;border-radius:10px;padding:12px 16px;font:14px/1.5 sans-serif;box-shadow:0 8px 28px #0008';
  document.body.appendChild(panel);
 }
 panel.textContent=context+': '+message;
}
window.addEventListener('error',event=>reportAppError(event.error||event.message,'JavaScript त्रुटी'));
window.addEventListener('unhandledrejection',event=>reportAppError(event.reason,'अपूर्ण प्रक्रिया'));
const APP_ZOOM_KEY='kamgar-hajeri-zoom-factor';
let appZoomFactor=(()=>{const value=Number(localStorage.getItem(APP_ZOOM_KEY));return Number.isFinite(value)&&value>0?Math.min(1.5,Math.max(.75,value)):1;})();
async function applyAppZoom(nextFactor){
 appZoomFactor=Math.min(1.5,Math.max(.75,Number(nextFactor)||1));
 localStorage.setItem(APP_ZOOM_KEY,String(appZoomFactor));
 await window.attendanceAPI.setZoom(appZoomFactor);
 const label=document.getElementById('zoomValue');if(label)label.textContent=Math.round(appZoomFactor*100)+'%';
}
document.addEventListener('wheel',event=>{if(!event.ctrlKey)return;event.preventDefault();void applyAppZoom(appZoomFactor+(event.deltaY<0?.05:-.05));},{passive:false});
void applyAppZoom(appZoomFactor);
const HRMS_ROLE_ACCESS={Admin:{views:['dashboard','employees','attendance','import','hrms'],tabs:['payroll','leave','shift','approval','reports','time','self','settings']},HR:{views:['dashboard','employees','attendance','import','hrms'],tabs:['payroll','leave','shift','approval','reports','time','self']},Manager:{views:['dashboard','attendance','employees','hrms'],tabs:['leave','approval','reports','time','self']},Supervisor:{views:['dashboard'],tabs:[]},Employee:{views:['hrms'],tabs:['self']}};
const DEFAULT_DEPARTMENTS = ['Office','Lonavala','C','D','F','G','H','विभाग नेमलेला नाही'];
let DEPARTMENTS = [...DEFAULT_DEPARTMENTS];
const DEFAULT_SUPERVISORS = [
  {id:'sup-jagdish-pagare',name:'Jagdish Pagare',department:'Lonavala',sortOrder:0},
  {id:'sup-shivkumar-chandaliya',name:'Shivkumar Chandaliya',department:'C',sortOrder:1},
  {id:'sup-dipak-godse',name:'Dipak Godse',department:'C',sortOrder:2},
  {id:'sup-dipak-shendge',name:'Dipak Shendge',department:'D',sortOrder:3},
  {id:'sup-akash-sajjan',name:'Akash Sajjan',aliases:['Aakash Sajjan'],department:'D',sortOrder:4},
  {id:'sup-swapnil-bhandare',name:'Swapnil Bhandare',department:'D',sortOrder:5},
  {id:'sup-namdev-waghmare',name:'Namdev Waghmare',department:'F',sortOrder:6},
  {id:'sup-prashant-jagtap',name:'Prashant Jagtap',department:'G',sortOrder:7},
  {id:'sup-dinesh-waghmare',name:'Dinesh Waghmare',department:'G',sortOrder:8},
  {id:'sup-karan-choure',name:'Karan Choure',department:'G',sortOrder:9},
  {id:'sup-atul-shinde',name:'Atul Shinde',department:'G',sortOrder:10},
  {id:'sup-ravi-adagale',name:'Ravi Adagale',department:'H',sortOrder:11},
  {id:'sup-rohidas-pawar',name:'Rohidas Pawar',department:'H',sortOrder:12},
  {id:'sup-aadesh-chitnis',name:'Aadesh Chitnis',department:'H',sortOrder:13},
  {id:'sup-dayanand-kamble',name:'Dayanand Kamble',department:'H',sortOrder:14},
  {id:'sup-sandip-bhosale',name:'Sandip Bhosale',department:'H',sortOrder:15}
];
function fillDepartmentSelects() {
  const ids = ['empDepartment','attDepartment','importDepartment','dashboardDepartment','employeeListDepartment'];
  ids.forEach(id => {
    const el = $(id); if (!el) return;
    const current = el.value;
    const includeAll = id === 'dashboardDepartment';
    el.innerHTML = (includeAll ? '<option value="">सर्व विभाग</option>' : (id === 'employeeListDepartment' ? '<option value="">विभाग निवडा</option>' : '')) +
      DEPARTMENTS.map(d => '<option value="' + esc(d) + '">' + esc(d) + '</option>').join('');
    if (current && [...el.options].some(o => o.value === current)) el.value = current;
    else if (!includeAll) el.value = DEPARTMENTS[0];
  });
}
function departmentOptions(selected) {
  return DEPARTMENTS.map(d => '<option value="' + esc(d) + '"' + (d === selected ? ' selected' : '') + '>' + esc(d) + '</option>').join('');
}
function normalizePersonName(value) {
  return String(value || '').normalize('NFKC').trim().toLocaleLowerCase('en-IN').replace(/[\p{P}\p{S}\s]+/gu, '');
}
function firstLastNameKey(value) {
  const tokens=String(value||'').normalize('NFKC').trim().split(/\s+/).filter(Boolean);
  if(tokens.length<2)return normalizePersonName(value);
  return normalizePersonName(tokens[0])+'|'+normalizePersonName(tokens[tokens.length-1]);
}
function canonicalDepartmentName(value) {
  const key = normalizePersonName(value);
  const aliases = {
    office:'Office',officestaff:'Office','ऑफिस':'Office','ऑफिसस्टाफ':'Office',
    lonavala:'Lonavala',lonavalastaff:'Lonavala','लोणावळा':'Lonavala','लोणावळास्टाफ':'Lonavala',
    c:'C',cvibhag:'C',czone:'C','सी':'C','सीविभाग':'C','क':'C','कविभाग':'C','कप्रभाग':'C','cविभाग':'C',
    d:'D',dvibhag:'D',dzone:'D','डी':'D','डीविभाग':'D','ड':'D','डविभाग':'D','डप्रभाग':'D','dविभाग':'D',
    f:'F',fvibhag:'F',fzone:'F','एफ':'F','एफविभाग':'F','फ':'F','फविभाग':'F','फप्रभाग':'F','fविभाग':'F',
    g:'G',gvibhag:'G',gzone:'G','जी':'G','जीविभाग':'G','ग':'G','गविभाग':'G','गप्रभाग':'G','gविभाग':'G',
    h:'H',hvibhag:'H',hzone:'H','एच':'H','एचविभाग':'H','ह':'H','हविभाग':'H','हप्रभाग':'H','hविभाग':'H',
    unassigned:'विभाग नेमलेला नाही','विभागनेमलेलानाही':'विभाग नेमलेला नाही'
  };
  return aliases[key] || String(value || '').trim() || 'विभाग नेमलेला नाही';
}
function normalizeSalaryByDepartment(map,department,salary){
 const result=Object.fromEntries(Object.entries(map||{}).map(([key,value])=>[window.HRMSCore.canonicalDepartmentKey(key),Number(value||0)]));
 if(department){const key=window.HRMSCore.canonicalDepartmentKey(department);if(result[key]===undefined)result[key]=Number(salary||0);}
 return result;
}
function stripAttendanceSuffix(value) {
  const clean=String(value||'').normalize('NFKC').trim().replace(/[.,;:]+$/,'');
  const tokens=clean.split(/\s+/);
  while(tokens.length>=3 && /^[A-D]$/i.test(tokens[tokens.length-1])) tokens.pop();
  return tokens.join(' ').trim();
}
function canonicalEmployeeName(value) {
  const clean=stripAttendanceSuffix(value);
  const key=normalizePersonName(clean);
  const supervisor=(db.supervisors||DEFAULT_SUPERVISORS).find(s=>[s.name,...(s.aliases||[])].some(alias=>normalizePersonName(alias)===key));
  return supervisor?supervisor.name:clean;
}
function findEmployeeByName(name, department='') {
  const exact=normalizePersonName(name);
  const base=normalizePersonName(stripAttendanceSuffix(name));
  const wantedDepartment=department?canonicalDepartmentName(department):'';
  const aliasSupervisor=(db.supervisors||DEFAULT_SUPERVISORS).find(s=>(!wantedDepartment||canonicalDepartmentName(s.department||'')===wantedDepartment)&&[s.name,...(s.aliases||[])].some(alias=>normalizePersonName(alias)===exact||normalizePersonName(alias)===base));
  if(aliasSupervisor){
    const supervisorEmployee=db.employees.find(e=>e.isSupervisor&&e.supervisorId===aliasSupervisor.id&&(!wantedDepartment||canonicalDepartmentName(e.department||'')===wantedDepartment));
    if(supervisorEmployee)return supervisorEmployee;
  }
  const nameKey=window.HRMSCore.employeeNameKey(name);
  const matches=db.employees.filter(e=>normalizePersonName(e.name)===exact||normalizePersonName(e.name)===base||window.HRMSCore.employeeNameKey(e.name)===nameKey);
  const filtered=wantedDepartment?matches.filter(e=>canonicalDepartmentName(e.department||'')===wantedDepartment):matches;
  if(filtered.length===1)return filtered[0];
  if(filtered.length>1)return null;
  return null;
}
function attendanceMatchesEmployee(record, employee) {
  let match=findEmployeeByName(record.name,record.department||'');
  const recordDepartment=String(record.department||'').trim();
  const sameCanonicalDepartment=!recordDepartment||canonicalDepartmentName(recordDepartment)===canonicalDepartmentName(employee.department||'');
  if(!match&&sameCanonicalDepartment)match=findEmployeeByName(record.name);
  return !!match&&match.id===employee.id;
}
function getDepartmentAttendanceSummary(employees, records) {
  const employeeIds = new Set(employees.map(employee => employee.id));
  const statusByEmployee = new Map();
  for (const record of records) {
    const employee = findEmployeeByName(record.name, record.department || '');
    if (employee && employeeIds.has(employee.id)) statusByEmployee.set(employee.id, record.status);
  }
  const statuses = [...statusByEmployee.values()];
  return {
    marked: statusByEmployee.size,
    present: statuses.filter(status => status === 'Present').length,
    absent: statuses.filter(status => status === 'Absent').length,
    outstanding: Math.max(0, employees.length - statusByEmployee.size)
  };
}
function ensureEmployee(name, department='विभाग नेमलेला नाही') {
  const clean=canonicalEmployeeName(String(name||'').trim().replace(/\s+/g,' '));
  if(!clean) return null;
  let employee=findEmployeeByName(clean,department);
  if(!employee) {
    const nameKey=window.HRMSCore.employeeNameKey(clean);
    const sameName=db.employees.filter(e=>window.HRMSCore.employeeNameKey(e.name)===nameKey);
    if(sameName.length) return null;
    employee={id:crypto.randomUUID(),name:clean,phone:'',aadhaar:'',salary:0,department:department||'विभाग नेमलेला नाही',sortOrder:db.employees.length,supervisorId:null};
    db.employees.push(employee);
  }
  return employee;
}
function migrateAndDeduplicateEmployees() {
  // Same-name employees in different departments must never be silently merged.
  // Variants merge only within the same canonical department.
  const masters = new Map(), merged = [];
  const identityKey = e => {
    const name = window.HRMSCore.employeeNameKey(e.name);
    const dept = canonicalDepartmentName(e.department || '');
    return name + '|dept:' + dept;
  };
  for (const raw of db.employees) {
    const e = {...raw,id:raw.id||crypto.randomUUID(),name:canonicalEmployeeName(String(raw.name||'').trim().replace(/\s+/g,' ')),department:canonicalDepartmentName(raw.department||''),documents:(Array.isArray(raw.documents)?raw.documents:[]).map(doc=>({...doc,id:doc.id||crypto.randomUUID()}))};
    const key = identityKey(e);
    e.salaryByDepartment=normalizeSalaryByDepartment(e.salaryByDepartment,e.department,e.salary);
    if (!normalizePersonName(e.name)) continue;
    const master = masters.get(key);
    if (!master) { masters.set(key,e); merged.push(e); }
    else {
      if (!master.phone && e.phone) master.phone=e.phone;
      if (!master.designation && e.designation) master.designation=e.designation;
      if (!master.address && e.address) master.address=e.address;
      if (!master.dob && e.dob) master.dob=e.dob;
      if (!master.aadhaar && e.aadhaar) master.aadhaar=e.aadhaar;
      const masterSalaryMap=normalizeSalaryByDepartment(master.salaryByDepartment,master.department,master.salary);
      const incomingSalaryMap=normalizeSalaryByDepartment(e.salaryByDepartment,e.department,e.salary);
      for(const [departmentKey,amount] of Object.entries(incomingSalaryMap)){
        masterSalaryMap[departmentKey]=Number(masterSalaryMap[departmentKey]||0)+Number(amount||0);
      }
      master.salaryByDepartment=masterSalaryMap;
      master.salary=Number(master.salary||0)+Number(e.salary||0);
      master.allDays=!!(master.allDays||e.allDays);
      const documentMap=new Map();
      for(const doc of [...(master.documents||[]),...(e.documents||[])]){
        const documentKey=doc.id||[doc.name||'',doc.type||'',doc.dataUrl||''].join('|');
        if(!documentMap.has(documentKey))documentMap.set(documentKey,{...doc,id:doc.id||crypto.randomUUID()});
      }
      master.documents=[...documentMap.values()];
      if (Number(e.sortOrder??-1)>Number(master.sortOrder??-1)) { master.sortOrder=e.sortOrder; master.supervisorId=e.supervisorId||master.supervisorId||null; }
    }
  }
  db.employees=merged;
  const migratedAttendance=[],attendanceByEmployeeDate=new Map();
  for (const a of db.attendance) {
    const clean=canonicalEmployeeName(a.name);
    const dept=canonicalDepartmentName(a.department||'');
    const candidates=db.employees.filter(e=>window.HRMSCore.employeeNameKey(e.name)===window.HRMSCore.employeeNameKey(clean));
    let employee=candidates.find(e=>canonicalDepartmentName(e.department||'')===dept);
    if (!employee && candidates.length===1) employee=candidates[0];
    // Ambiguous historic records remain untouched for review; never attach them to a wrong person.
    if(employee){
      a.name=employee.name;
      a.department=employee.department||'विभाग नेमलेला नाही';
      if(a.supervisorId===undefined)a.supervisorId=employee.supervisorId||null;
      const key=employee.id+'|'+String(a.date||'');
      const existing=attendanceByEmployeeDate.get(key);
      if(existing)Object.assign(existing,a);
      else{attendanceByEmployeeDate.set(key,a);migratedAttendance.push(a);}
    }else migratedAttendance.push(a);
  }
  db.attendance=migratedAttendance;
}
const $ = id => document.getElementById(id);
const localDate = (d = new Date()) => {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), day = String(d.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + day;
};
const today = localDate();
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function persist() { await window.attendanceAPI.save(db); render(); }
function show(view, hrTab) {
  if(activeHrmsUser && !(HRMS_ROLE_ACCESS[activeHrmsUser.role]?.views||[]).includes(view)) return alert('तुमच्या भूमिकेला या विभागाची परवानगी नाही.');
  document.querySelectorAll('.view').forEach(x => x.classList.add('hidden'));
  let target=$(view);
  if(!target && view==='hrms' && db && typeof hrmsInit==='function'){
    try{hrmsInit();}catch(error){reportAppError(error,'HRMS स्क्रीन सुरू करताना त्रुटी');}
    target=$(view);
  }
  if(!target){
    if(!db) return;
    reportAppError(new Error('स्क्रीन उपलब्ध नाही: '+view),'Navigation त्रुटी');
    return;
  }
  target.classList.remove('hidden');
  document.querySelectorAll('.nav').forEach(x => {
    const active = x.dataset.view === view && (view !== 'hrms' || (hrTab ? x.dataset.hrTab === hrTab : !x.dataset.hrTab));
    x.classList.toggle('active', active);
  });
  const titles={dashboard:'डॅशबोर्ड',attendance:'हजेरी नोंद',employees:'कर्मचारी',import:'WhatsApp आयात',hrms:'HR व्यवस्थापन'};
  $('pageTitle').textContent = hrTab === 'payroll' ? 'पगार' : hrTab === 'settings' ? 'सेटिंग' : titles[view];
  try {
    render();
    if(view==='hrms' && hrTab) hrmsRender(hrTab);
  } catch(error) {
    reportAppError(error,'स्क्रीन उघडली, पण माहिती दाखवताना त्रुटी आली');
  }
}
document.querySelectorAll('.nav').forEach(b => b.onclick = () => show(b.dataset.view,b.dataset.hrTab||''));
document.querySelectorAll('[data-goto]').forEach(b => b.onclick = () => show(b.dataset.goto));
function table(headers, rows) {
  return rows.length
    ? '<table><thead><tr>' + headers.map(h => '<th>' + h + '</th>').join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table>'
    : '<div class="empty">नोंदी उपलब्ध नाहीत.</div>';
}
const statusMr = s => ({Present:'P',Absent:'A','Half Day':'HD',Leave:'L'}[s] || s);
function supervisorOptions(employee) {
  const list=(db.supervisors||DEFAULT_SUPERVISORS);
  if(employee.isSupervisor) return '<option value="'+esc(employee.id)+'" selected>स्वतः सुपरवायझर</option>';
  return '<option value="">टीम निवडा</option>'+list.map(x=>'<option value="'+esc(x.id)+'"'+(employee.supervisorId===x.id?' selected':'')+'>'+esc(x.name)+'</option>').join('');
}
function applyKnownDepartmentAssignments(){
  const overrides=[
    ['Bhagvan Deahmukh','Bhagwan Deshmukh'],['Bhagwan Deshmukh','Bhagwan Deshmukh'],
    ['Rushikesh Gaikwad','Rishikesh Gaikwad'],['Rishikesh Gaikwad','Rishikesh Gaikwad'],
    ['Sunil Kuchekar','Sunil Kuchekar'],['Ankush Shinde','Ankush Shinde'],
    ['Mavshi','Mavshi'],['Laxmi Mavshi','Laxmi Mavshi']
  ];
  const byKey=new Map(overrides.map(([source,name])=>[window.HRMSCore.employeeNameKey(source),name]));
  const moved=new Map();
  db.employees.forEach(employee=>{
    const canonical=byKey.get(window.HRMSCore.employeeNameKey(employee.name));
    if(!canonical)return;
    employee.name=canonical;
    employee.department='Office';
    employee.salaryByDepartment=normalizeSalaryByDepartment(employee.salaryByDepartment,'Office',employee.salary);
    moved.set(window.HRMSCore.employeeNameKey(canonical),canonical);
  });
  db.attendance.forEach(record=>{
    const canonical=byKey.get(window.HRMSCore.employeeNameKey(record.name));
    if(canonical){record.name=canonical;record.department='Office';}
  });
}
function applyKnownSupervisorAssignments(){
  const supervisors=db.supervisors||DEFAULT_SUPERVISORS;
  const dipakId=supervisors.find(x=>window.HRMSCore.employeeNameKey(x.name)===window.HRMSCore.employeeNameKey('Dipak Shendge'))?.id;
  if(!dipakId)return;
  const secondTeam=new Set(['Vaibhav Ambhore','Ajay More','Rohan Gevande'].map(name=>window.HRMSCore.employeeNameKey(name)));
  db.employees.forEach(employee=>{if(secondTeam.has(window.HRMSCore.employeeNameKey(employee.name)))employee.supervisorId=dipakId;});
}
function getVisibleEmployees(){
  if(activeHrmsUser?.role!=='Supervisor')return db.employees;
  return db.employees.filter(employee=>!employee.isSupervisor&&employee.supervisorId===activeHrmsUser.supervisorId);
}
function getVisibleAttendance(){
  if(activeHrmsUser?.role!=='Supervisor')return db.attendance;
  const ids=new Set(getVisibleEmployees().map(employee=>employee.id));
  return db.attendance.filter(record=>{
    const employee=findEmployeeByName(record.name,record.department||'');
    return !!employee&&ids.has(employee.id);
  });
}
function render() {
  const visibleEmployees=getVisibleEmployees(),visibleAttendance=getVisibleAttendance();
  DEPARTMENTS = [...new Set([...DEFAULT_DEPARTMENTS, ...((db?.hrms?.company?.departments)||[]), ...(db?.employees || []).map(e => String(e.department || '').trim()).filter(Boolean)].map(canonicalDepartmentName).filter(Boolean))];
  const todays = visibleAttendance.filter(a => a.date === today);
  fillDepartmentSelects();
  const selectedDepartment = $('dashboardDepartment')?.value || '';
  const employeeDepartmentFilter = $('employeeListDepartment')?.value || '';
  const departmentTodays = todays.filter(a => !selectedDepartment || canonicalDepartmentName(a.department || '') === canonicalDepartmentName(selectedDepartment));
  $('totalEmployees').textContent = visibleEmployees.filter(e => !selectedDepartment || canonicalDepartmentName(e.department || '') === canonicalDepartmentName(selectedDepartment)).length;
  const attendanceSummary = getDepartmentAttendanceSummary(
    visibleEmployees.filter(e => !selectedDepartment || canonicalDepartmentName(e.department || '') === canonicalDepartmentName(selectedDepartment)),
    departmentTodays
  );
  $('presentToday').textContent = attendanceSummary.present;
  $('absentToday').textContent = attendanceSummary.absent;
  $('totalRecords').textContent = visibleAttendance.length;
  const searchBox=$('dashboardSearch'),query=String(searchBox?.value||'').trim().toLocaleLowerCase('mr-IN');
  const searchResults=query?visibleEmployees.filter(e=>[e.name,e.department,e.phone].some(v=>String(v||'').toLocaleLowerCase('mr-IN').includes(query))).slice(0,25):[];
  $('dashboardSearchResults').innerHTML=query?table(['कर्मचारी','विभाग','मोबाईल'],searchResults.map(e=>'<tr><td>'+esc(e.name)+'</td><td>'+esc(e.department||'')+'</td><td>'+esc(e.phone||'')+'</td></tr>')):'नाव, विभाग किंवा मोबाईलने कर्मचारी शोधा.';
  if(searchBox)searchBox.oninput=render;
  const visibleIds=new Set(visibleEmployees.map(employee=>employee.id));
  const pendingLeaves=(db.hrms?.leaves||[]).filter(x=>['Pending','Processing'].includes(x.status)&&(activeHrmsUser?.role!=='Supervisor'||visibleIds.has(x.employeeId))).length;
  const pendingOT=(db.hrms?.overtime||[]).filter(x=>x.status==='Pending'&&(activeHrmsUser?.role!=='Supervisor'||visibleIds.has(x.employeeId))).length;
  const departmentEmployees=visibleEmployees.filter(e=>!selectedDepartment||canonicalDepartmentName(e.department||'')===canonicalDepartmentName(selectedDepartment));
  const outstanding=attendanceSummary.outstanding;
  const notices=[];
  if(pendingLeaves)notices.push(pendingLeaves+' रजा अर्ज मंजुरीसाठी प्रलंबित');
  if(pendingOT)notices.push(pendingOT+' ओव्हरटाइम नोंदी मंजुरीसाठी प्रलंबित');
  if(outstanding)notices.push(outstanding+' कर्मचाऱ्यांची आजची हजेरी नोंद बाकी');
  $('dashboardNotifications').innerHTML=notices.length?'<ul>'+notices.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'सध्या प्रलंबित सूचना नाहीत.';
  $('todayList').innerHTML = table(['नाव','विभाग','स्थिती'], departmentTodays.map(a => '<tr><td>' + esc(a.name) + '</td><td>' + esc(a.department || 'विभाग नेमलेला नाही') + '</td><td>' + esc(statusMr(a.status)) + '</td></tr>'));
  const summaryMonth=$('dashboardMonth')?.value||today.slice(0,7);
  const summaryEmployees=visibleEmployees.filter(e=>!selectedDepartment||canonicalDepartmentName(e.department||'')===canonicalDepartmentName(selectedDepartment));
  let sumP=0,sumA=0,sumHD=0,sumDays=0;
  const summaryRows=summaryEmployees.map(employee=>{
   const entries=visibleAttendance.filter(a=>String(a.date||'').startsWith(summaryMonth)&&attendanceMatchesEmployee(a,employee));
   const pCount=entries.filter(a=>a.status==='Present').length,aCount=entries.filter(a=>a.status==='Absent').length,hdCount=entries.filter(a=>a.status==='Half Day').length,total=pCount+hdCount/2;
   sumP+=pCount;sumA+=aCount;sumHD+=hdCount;sumDays+=total;
   return '<tr><td>'+esc(employee.name)+'</td><td>'+aCount+'</td><td>'+pCount+'</td><td>'+hdCount+'</td><td><b>'+total.toFixed(1)+'</b></td></tr>';
  });
  const summaryTotal='<tr><th>एकूण</th><th>'+sumA+'</th><th>'+sumP+'</th><th>'+sumHD+'</th><th>'+sumDays.toFixed(1)+'</th></tr>';
  $('dashboardMonthlySummary').innerHTML=table(['कर्मचारी','A','P','HD','Total Days'],summaryRows.concat(summaryTotal));
  const filter = $('filterDate')?.value;
  const monthFilter = $('dashboardMonth')?.value || '';
  const records = [...visibleAttendance].filter(a => (!filter || a.date === filter) && (!monthFilter || String(a.date).startsWith(monthFilter)) && (!selectedDepartment || canonicalDepartmentName(a.department || '') === canonicalDepartmentName(selectedDepartment))).sort((a,b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name,'mr'));
  $('attendanceList').innerHTML = table(['दिनांक','नाव','विभाग','स्थिती','कृती'], records.map(a =>
    '<tr><td>' + esc(a.date) + '</td><td>' + esc(a.name) + '</td><td>' + esc(a.department || 'विभाग नेमलेला नाही') + '</td><td>' + esc(statusMr(a.status)) + '</td><td><button class="secondary" data-edit="' + esc(a.id) + '">बदला</button> <button class="danger" data-attdel="' + esc(a.id) + '">काढा</button></td></tr>'
  ));
  document.querySelectorAll('[data-attdel]').forEach(b => b.onclick = async () => {
    if (!confirm('ही हजेरी नोंद कायमची काढायची?')) return;
    db.attendance = db.attendance.filter(a => a.id !== b.dataset.attdel);
    await persist();
  });
  document.querySelectorAll('[data-edit]').forEach(b => b.onclick = async () => {
    const a = db.attendance.find(x => x.id === b.dataset.edit);
    if (!a) return;
    const name = prompt('कर्मचारी नाव', a.name);
    if (name === null) return;
    if (!name.trim()) return alert('नाव रिकामे ठेवता येणार नाही.');
    const date = prompt('दिनांक (YYYY-MM-DD)', a.date);
    if (date === null) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return alert('दिनांक YYYY-MM-DD स्वरूपात द्या.');
    const statusLabels = {'Present':'P','Absent':'A','Half Day':'HD','Leave':'L'};
    const choice = prompt('स्थिती लिहा: P / A / HD / L', statusLabels[a.status] || 'P');
    if (choice === null) return;
    const statusMap = {P:'Present',A:'Absent',HD:'Half Day',L:'Leave'};
    if (!statusMap[choice.trim().toUpperCase()]) return alert('स्थिती P, A, HD किंवा L अशी द्या.');
    const editedEmployee=findEmployeeByName(name,a.department||'');
    const duplicate = db.attendance.some(x => x.id !== a.id && x.date === date && (editedEmployee?attendanceMatchesEmployee(x,editedEmployee):(normalizePersonName(x.name)===normalizePersonName(name)&&canonicalDepartmentName(x.department||'')===canonicalDepartmentName(a.department||''))));
    if (duplicate) return alert('या नावाची या दिनांकाची नोंद आधीच आहे.');
    a.name = editedEmployee?.name || canonicalEmployeeName(name.trim()); a.department=editedEmployee?.department||a.department; a.date = date; a.status = statusMap[choice.trim().toUpperCase()];
    await persist();
  });
  $('employeeList').innerHTML = employeeDepartmentFilter ? table(['नाव','पद','सुपरवायझरची टीम','पगार (₹/महिना)','विभाग','मोबाईल','आधार (शेवटचे ४ अंक)','कागदपत्रे','कृती'], visibleEmployees.slice().sort((a,b)=>(a.sortOrder??999999)-(b.sortOrder??999999)).filter(e => canonicalDepartmentName(e.department || '') === canonicalDepartmentName(employeeDepartmentFilter)).map(e =>
    '<tr><td>' + esc(e.name) + '</td><td>' + esc(e.designation||'') + '</td><td><select class="dept-select" data-empsup="' + esc(e.id) + '" ' + (e.isSupervisor?'disabled':'') + '>' + supervisorOptions(e) + '</select></td><td>₹' + Number(e.salary || 0).toLocaleString('en-IN') + '</td><td><select class="dept-select" data-empdept="' + esc(e.id) + '" ' + (e.isSupervisor?'disabled':'') + '>' + departmentOptions(e.department || 'विभाग नेमलेला नाही') + '</select></td><td>' + esc(e.phone || '') + '</td><td>' + esc(e.aadhaar ? '•••• •••• ' + e.aadhaar.slice(-4) : '') + '</td><td>' + (e.documents||[]).map(d=>'<a download="'+esc(d.name)+'" href="'+esc(d.dataUrl)+'">'+esc(d.name)+'</a>').join('<br>') + '</td><td><button class="secondary" data-empedit="' + esc(e.id) + '">बदला</button> <button class="danger" data-del="' + esc(e.id) + '">काढा</button></td></tr>'
  )) : '<div class="empty">कामगारांची यादी पाहण्यासाठी आधी विभाग निवडा.</div>';
  const documentRows=visibleEmployees.flatMap(employee=>(employee.documents||[]).map(doc=>'<tr><td>'+esc(employee.name)+'</td><td>'+esc(employee.department||'विभाग नेमलेला नाही')+'</td><td>'+esc(doc.name)+'</td><td><a download="'+esc(doc.name)+'" href="'+esc(doc.dataUrl)+'">उघडा / डाउनलोड</a></td><td><button type="button" class="danger" data-docdel="'+esc(employee.id)+'" data-document-id="'+esc(doc.id)+'">काढा</button></td></tr>'));
  const docsRoot=$('employeeDocumentsList');
  if(docsRoot)docsRoot.innerHTML=table(['कर्मचारी','विभाग','कागदपत्र','फाईल','कृती'],documentRows);
  document.querySelectorAll('[data-docdel]').forEach(button=>button.onclick=async()=>{
    const employee=visibleEmployees.find(x=>x.id===button.dataset.docdel);
    if(!employee)return;
    if(!confirm('हे कर्मचारी कागदपत्र कायमचे काढायचे?'))return;
    employee.documents=(employee.documents||[]).filter(doc=>doc.id!==button.dataset.documentId);
    await persist();
  });
  $('supervisorList').innerHTML = table(['सुपरवायझर','विभाग','टीममधील कर्मचारी'], (db.supervisors||DEFAULT_SUPERVISORS).slice().sort((a,b)=>(a.sortOrder??0)-(b.sortOrder??0)).map(s=>'<tr><td>'+esc(s.name)+'</td><td>'+esc(s.department)+'</td><td>'+visibleEmployees.filter(e=>e.supervisorId===s.id&&!e.isSupervisor).length+'</td></tr>'));
  document.querySelectorAll('[data-empsup]').forEach(el=>el.onchange=async()=>{
    const employee=visibleEmployees.find(e=>e.id===el.dataset.empsup);
    if(!employee||employee.isSupervisor)return;
    const supervisor=(db.supervisors||[]).find(x=>x.id===el.value);
    if(el.value&&!supervisor)return alert('निवडलेला सुपरवायझर सापडला नाही.');
    employee.supervisorId=el.value||null;
    await persist();
  });
  document.querySelectorAll('[data-empdept]').forEach(el => el.onchange = async () => {
    const employee = visibleEmployees.find(e => e.id === el.dataset.empdept);
    if (!employee) return;
    const nextDepartment=canonicalDepartmentName(el.value);
    const duplicate=visibleEmployees.some(e=>e.id!==employee.id&&window.HRMSCore.employeeNameKey(e.name)===window.HRMSCore.employeeNameKey(employee.name)&&canonicalDepartmentName(e.department||'')===nextDepartment);
    if(duplicate){alert('या विभागात या नावाचा कर्मचारी आधीच आहे.');el.value=employee.department;return;}
    employee.department = nextDepartment;
    if(employee.salaryByDepartment&&employee.salaryByDepartment[window.HRMSCore.canonicalDepartmentKey(el.value)]!==undefined) employee.salary=Number(employee.salaryByDepartment[window.HRMSCore.canonicalDepartmentKey(el.value)]||0);
    // Supervisor teams may span departments; changing a worker's department must not silently unassign their supervisor.
    // Historical attendance keeps the department recorded on that date.
    await persist();
  });
  document.querySelectorAll('[data-empedit]').forEach(b => b.onclick = () => {
    const employee = visibleEmployees.find(x => x.id === b.dataset.empedit);
    if (!employee) return;
    $('editEmployeeId').value = employee.id;
    $('editEmployeeName').value = employee.name || '';
    $('editEmployeeDesignation').value = employee.designation || '';
    $('editEmployeeName').readOnly = !!employee.isSupervisor;
    $('editEmployeePhone').value = employee.phone || '';
    $('editEmployeeAddress').value = employee.address || '';
    $('editEmployeeDob').value = employee.dob || '';
    $('editEmployeeSalary').value = Number(employee.salary || 0);
    $('editEmployeeAadhaar').value = employee.aadhaar || '';
    $('editEmployeeUan').value = employee.uan || '';
    $('employeeEditDialog').showModal();
    $('editEmployeeName').focus();
  });
  $('employeeEditForm').onsubmit = async e => {
  e.preventDefault();
  const employeeId = $('editEmployeeId').value;
  const employee = db.employees.find(x => x.id === employeeId);
  if (!employee) return alert('कर्मचारी नोंद सापडली नाही.');
  const cleanName = employee.isSupervisor ? employee.name : $('editEmployeeName').value.trim();
  const phone = $('editEmployeePhone').value.replace(/\D/g,'');
  const salary = Number($('editEmployeeSalary').value);
  if (!Number.isFinite(salary) || salary < 0) return alert('पगार योग्य रकमेचा असावा.');
  if(phone&&!/^[6-9]\d{9}$/.test(phone.replace(/\D/g,'')))return alert('मोबाईल क्रमांक १० अंकी योग्य असावा.');
  if($('editEmployeeDob').value&&!window.HRMSCore.isValidIsoDate($('editEmployeeDob').value))return alert('जन्मतारीख योग्य निवडा.');
  const cleanAadhaar = $('editEmployeeAadhaar').value.replace(/\s+/g, '');
  const cleanUan = $('editEmployeeUan').value.replace(/\s+/g, '');
  if (!cleanName) return alert('नाव रिकामे ठेवता येणार नाही.');
  if (cleanAadhaar && !/^\d{12}$/.test(cleanAadhaar)) return alert('आधार क्रमांक १२ अंकांचा असावा.');
  if (cleanUan && !/^\d{12}$/.test(cleanUan)) return alert('UAN क्रमांक १२ अंकांचा असावा.');
  if (db.employees.some(x => x.id !== employee.id && window.HRMSCore.employeeNameKey(x.name) === window.HRMSCore.employeeNameKey(cleanName) && canonicalDepartmentName(x.department||'') === canonicalDepartmentName(employee.department||''))) {
    return alert('या नावाचा कर्मचारी आधीच आहे.');
  }
  const oldName = employee.name;
  const oldNameKey=window.HRMSCore.employeeNameKey(oldName),oldDepartmentKey=window.HRMSCore.canonicalDepartmentKey(employee.department||'');
  employee.name = cleanName;
  employee.designation = $('editEmployeeDesignation').value.trim();
  employee.phone = phone;
  employee.address = $('editEmployeeAddress').value.trim();
  employee.dob = $('editEmployeeDob').value || '';
  employee.salary = salary;
  employee.salaryByDepartment={...(employee.salaryByDepartment||{}),[window.HRMSCore.canonicalDepartmentKey(employee.department||'विभाग नेमलेला नाही')]:salary};
  employee.aadhaar = cleanAadhaar;
  employee.uan = cleanUan;
  const docFiles=[...($('editEmployeeDocs')?.files||[])];
  if(docFiles.some(file=>file.size>3*1024*1024))return alert('प्रत्येक कागदपत्र ३ MB पेक्षा लहान असावे.');
  const newDocuments=[];
  try{
    for(const file of docFiles){
      const dataUrl=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file);});
      newDocuments.push({id:crypto.randomUUID(),name:file.name,type:file.type,dataUrl,addedAt:new Date().toISOString()});
    }
  }catch(error){return alert('कागदपत्र वाचता आले नाही: '+(error.message||'अज्ञात त्रुटी'));}
  if(newDocuments.length)employee.documents=[...(employee.documents||[]),...newDocuments];
  db.attendance.forEach(a => {
    if (window.HRMSCore.employeeNameKey(a.name)===oldNameKey && window.HRMSCore.canonicalDepartmentKey(a.department||'')===oldDepartmentKey) a.name = cleanName;
  });
  try {
    await persist();
    $('employeeEditDialog').close();
  } catch (error) {
    alert('बदल जतन करता आले नाहीत: ' + (error.message || 'अज्ञात त्रुटी'));
  }
};
document.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
    const target=visibleEmployees.find(e=>e.id===b.dataset.del);
    if(target?.isSupervisor) return alert('Supervisor ची कायमस्वरूपी नोंद काढता येणार नाही.');
    if (!confirm('हा कर्मचारी यादीतून काढायचा? जुन्या हजेरी नोंदी कायम राहतील.')) return;
    db.employees = db.employees.filter(e => e.id !== b.dataset.del);
    await persist();
  });
  $('employeeNames').innerHTML = visibleEmployees.map(e => '<option value="' + esc(e.name) + '"></option>').join('');
}
$('attendanceForm').onsubmit = async e => {
  e.preventDefault();
  const name = $('attName').value.trim(), date = $('attDate').value;
  if(!window.HRMSCore.isValidIsoDate(date))return alert('हजेरीची तारीख योग्य निवडा.');
  const department = $('attDepartment').value || 'विभाग नेमलेला नाही';
  const knownEmployee = findEmployeeByName(name, department);
  if (knownEmployee && knownEmployee.department && knownEmployee.department !== department) {
    $('attFormResult').textContent = 'हा कर्मचारी निवडलेल्या विभागात नाही. योग्य विभाग निवडा.';
    return;
  }
  const employee = ensureEmployee(name, department);
  if (!employee) { $('attFormResult').textContent='या नावाचे एकापेक्षा जास्त कर्मचारी आढळले. योग्य विभाग निवडा.'; return; }
  const existing = db.attendance.filter(a => a.date === date && attendanceMatchesEmployee(a,employee));
  if (existing.length) {
    const primary=existing[0];
    primary.name=employee.name; primary.status=$('attStatus').value; primary.department=employee.department||department; primary.supervisorId=employee.supervisorId||null; primary.source='manual';
    if(existing.length>1){const duplicateIds=new Set(existing.slice(1).map(x=>x.id));db.attendance=db.attendance.filter(x=>!duplicateIds.has(x.id));}
    $('attFormResult').textContent='आधीची हजेरी अद्ययावत केली.';
  } else {
    db.attendance.push({id:crypto.randomUUID(),name:employee.name,date,status:$('attStatus').value,department:employee.department||department,supervisorId:employee.supervisorId||null,source:'manual'});
    $('attFormResult').textContent='हजेरी जतन केली.';
  }
  e.target.reset(); $('attDate').value = today;
  await persist();
};

$('importEmployeeExcel').onclick = async () => {
  try {
    const imported = await window.attendanceAPI.importEmployeesExcel();
    if (!imported || !Array.isArray(imported.employees) || !imported.employees.length) return alert('Excel मध्ये कर्मचारी नोंदी सापडल्या नाहीत.');
    const importedSupervisors=Array.isArray(imported.supervisors)?imported.supervisors:[];
    db.supervisors = DEFAULT_SUPERVISORS.map(base=>{
      const match=importedSupervisors.find(x=>x.id===base.id||window.HRMSCore.employeeNameKey(x.name)===window.HRMSCore.employeeNameKey(base.name));
      return {...base,...(match||{}),id:base.id,department:canonicalDepartmentName((match||base).department||base.department)};
    });
    const importedKeys=new Set(imported.employees.map(row=>window.HRMSCore.employeeNameKey(canonicalEmployeeName(row.name))));
    const importedDepartmentsByKey=new Map();
    for(const row of imported.employees){
      const key=window.HRMSCore.employeeNameKey(canonicalEmployeeName(row.name));
      if(!key)continue;
      if(!importedDepartmentsByKey.has(key))importedDepartmentsByKey.set(key,new Set());
      importedDepartmentsByKey.get(key).add(canonicalDepartmentName(row.department||''));
    }
    let added=0,updated=0,ambiguous=0;
    for(const row of imported.employees){
      const name=canonicalEmployeeName(String(row.name||'').trim()),department=canonicalDepartmentName(row.department||'');
      if(!name||!department)continue;
      const nameKey=window.HRMSCore.employeeNameKey(name);
      const nameCandidates=db.employees.filter(e=>window.HRMSCore.employeeNameKey(e.name)===nameKey);
      const departmentCandidates=nameCandidates.filter(e=>canonicalDepartmentName(e.department||'')===department);
      let employee=null;
      if(departmentCandidates.length===1)employee=departmentCandidates[0];
      else if(departmentCandidates.length>1){ambiguous++;continue;}
      else if(nameCandidates.length===1&&(importedDepartmentsByKey.get(nameKey)?.size||0)===1)employee=nameCandidates[0];
      else if(nameCandidates.length>0){ambiguous++;continue;}
      if(employee){
        const oldDepartment=employee.department||'विभाग नेमलेला नाही',oldSalary=Number(employee.salary||0);
        const oldSalaryMap=normalizeSalaryByDepartment(employee.salaryByDepartment,oldDepartment,oldSalary);
        const departmentKey=window.HRMSCore.canonicalDepartmentKey(department);
        const importedSalaryPresent=row.salary!==''&&row.salary!=null&&Number.isFinite(Number(row.salary));
        const mappedDepartmentSalary=oldSalaryMap[departmentKey];
        const nextSalary=importedSalaryPresent?Number(row.salary):(mappedDepartmentSalary!==undefined?Number(mappedDepartmentSalary):oldSalary);
        employee.sourceData={...(employee.sourceData||{}),...(row.sourceData||{})};
        employee.name=name;
        employee.department=department;
        employee.designation=row.designation||employee.designation||'';
        employee.phone=row.phone||employee.phone||'';
        employee.address=row.address||employee.address||'';
        employee.dob=row.dob||employee.dob||'';
        employee.dob=employee.dob||window.HRMSCore.parseDateLine(row.dob)||'';
        employee.aadhaar=employee.aadhaar||(/^\d{12}$/.test(row.aadhaar||'')?row.aadhaar:'');
        employee.salary=nextSalary;
        employee.salaryByDepartment={...oldSalaryMap,...normalizeSalaryByDepartment(row.salaryByDepartment,department,nextSalary)};
        employee.sortOrder=row.sortOrder??row.firstOrder??employee.sortOrder??999999;
        employee.supervisorId=row.supervisorId||null;
        employee.isSupervisor=!!row.isSupervisor;
        employee.allDays=!!(employee.allDays||row.allDays);
        employee.uan=employee.uan||row.uan||'';
         employee.sourceData={...(employee.sourceData||{}),...(row.sourceData||{})};
        updated++;
      }else{
        const salary=Number(row.salary||0);
        db.employees.push({id:crypto.randomUUID(),name,phone:row.phone||'',designation:row.designation||'',address:row.address||'',dob:window.HRMSCore.parseDateLine(row.dob)||'',aadhaar:/^\d{12}$/.test(row.aadhaar||'')?row.aadhaar:'',uan:row.uan||'',sourceData:row.sourceData||{},department,salary,salaryByDepartment:normalizeSalaryByDepartment(row.salaryByDepartment,department,salary),sortOrder:row.sortOrder??row.firstOrder??db.employees.length,supervisorId:row.supervisorId||null,isSupervisor:!!row.isSupervisor,allDays:!!row.allDays});added++;
      }
    }
    const namdevSupervisorId=(db.supervisors||[]).find(x=>window.HRMSCore.employeeNameKey(x.name)===window.HRMSCore.employeeNameKey('Namdev Waghmare'))?.id||'sup-namdev-waghmare';
    const removedRaju=db.employees.filter(employee=>window.HRMSCore.employeeNameKey(employee.name)===window.HRMSCore.employeeNameKey('Raju Jadhav')&&employee.supervisorId===namdevSupervisorId&&!importedKeys.has(window.HRMSCore.employeeNameKey(employee.name))).length;
    db.employees=db.employees.filter(employee=>!(window.HRMSCore.employeeNameKey(employee.name)===window.HRMSCore.employeeNameKey('Raju Jadhav')&&employee.supervisorId===namdevSupervisorId&&!importedKeys.has(window.HRMSCore.employeeNameKey(employee.name))));
    db.employees.forEach((employee,index)=>{if(!importedKeys.has(window.HRMSCore.employeeNameKey(canonicalEmployeeName(employee.name)))) employee.sortOrder=100000+index;});
    applyKnownDepartmentAssignments();
    migrateAndDeduplicateEmployees();
    applyKnownSupervisorAssignments();
    db.attendance.forEach(record=>{if(!record.supervisorId){const employee=findEmployeeByName(record.name,record.department||'')||findEmployeeByName(record.name);if(employee)record.supervisorId=employee.supervisorId||null;}});
    await persist();
    alert('Excel टीम अपडेट पूर्ण. नवीन कर्मचारी: '+added+', अद्ययावत कर्मचारी: '+updated+', काढलेले कर्मचारी: '+removedRaju+', अस्पष्ट नावे: '+ambiguous+'. अस्पष्ट नावे बदललेली नाहीत. जुनी हजेरी मूळ नावांशी जुळवली आहे.');
  } catch(error){alert('Excel आयात करता आला नाही: '+(error.message||'अज्ञात त्रुटी'));}
};
$('employeeForm').onsubmit = async e => {
  e.preventDefault();
  const name=canonicalEmployeeName($('empName').value.trim());
  const department=$('empDepartment').value||'विभाग नेमलेला नाही';
  if(!name)return alert('कर्मचाऱ्याचे नाव भरा.');
  if(db.employees.some(e=>window.HRMSCore.employeeNameKey(e.name)===window.HRMSCore.employeeNameKey(name)&&canonicalDepartmentName(e.department||'')===canonicalDepartmentName(department))) return alert('या विभागात या नावाचा कर्मचारी आधीच नोंदणीत आहे.');
  const aadhaar=$('empAadhaar').value.replace(/\s+/g,'');
  const uan=$('empUan').value.replace(/\s+/g,'');
  const salary=Number($('empSalary').value);
  if(!Number.isFinite(salary)||salary<0)return alert('पगार योग्य रकमेचा असावा.');
  const phone=$('empPhone').value.replace(/\D/g,'');if(phone&&!/^[6-9]\d{9}$/.test(phone))return alert('मोबाईल क्रमांक १० अंकी योग्य असावा.');
  if($('empDob').value&&!window.HRMSCore.isValidIsoDate($('empDob').value))return alert('जन्मतारीख योग्य निवडा.');
  if(aadhaar&&!/^\d{12}$/.test(aadhaar))return alert('आधार क्रमांक १२ अंकांचा असावा.');
  if(uan&&!/^\d{12}$/.test(uan))return alert('UAN क्रमांक १२ अंकांचा असावा.');
  const docFiles=[...($('empDocs')?.files||[])];
  if(docFiles.some(file=>file.size>3*1024*1024))return alert('प्रत्येक कागदपत्र ३ MB पेक्षा लहान असावे.');
  const documents=[];
  try{
    for(const file of docFiles){
      const dataUrl=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file);});
      documents.push({id:crypto.randomUUID(),name:file.name,type:file.type,dataUrl,addedAt:new Date().toISOString()});
    }
  }catch(error){return alert('कागदपत्र वाचता आले नाही: '+(error.message||'अज्ञात त्रुटी'));}
  db.employees.push({id:crypto.randomUUID(),name,phone:phone,address:$('empAddress').value.trim(),dob:$('empDob').value||'',designation:$('empDesignation').value.trim(),aadhaar,uan,salary,department,salaryByDepartment:{[window.HRMSCore.canonicalDepartmentKey(department)]:salary},sortOrder:db.employees.length,supervisorId:null,documents});
  e.target.reset(); await persist();
};
function parseLine(line) { return window.HRMSCore.parseAttendanceLine(line); }
$('parseWhatsApp').onclick = async () => {
  const selectedDate=$('importDate').value;
  const rawLines=$('waText').value.split(/\r?\n/);
  if(!selectedDate)return $('importResult').textContent='कृपया दिनांक निवडा.';
  if(!rawLines.some(x=>x.trim()))return $('importResult').textContent='WhatsApp मजकूर पेस्ट करा.';
  const groups=window.HRMSCore.groupAttendanceLinesByDate(rawLines,selectedDate);
  let added=0,updated=0;const invalid=[];
  for(const group of groups){
   const date=group.date;
   for(const item of group.lines){
    const parsed=parseLine(item.line);
    if(parsed.error){invalid.push(item.number+'. '+item.line+' ('+parsed.error+')');continue;}
    const matchedEmployee=findEmployeeByName(parsed.name);
    if(!matchedEmployee){
      const parsedKey=window.HRMSCore.employeeNameKey(parsed.name);const candidates=db.employees.filter(e=>window.HRMSCore.employeeNameKey(e.name)===parsedKey);
      invalid.push(item.number+'. '+item.line+(candidates.length?' (एकाच नावाचे अनेक कर्मचारी आहेत; नोंद तपासा)':' (Excel कर्मचारी यादीत नाव सापडले नाही)'));
      continue;
    }
    const department=matchedEmployee.department||'विभाग नेमलेला नाही';
    const existing=db.attendance.filter(x=>x.date===date&&attendanceMatchesEmployee(x,matchedEmployee));
    if(existing.length){
      const primary=existing[0];
      Object.assign(primary,{name:matchedEmployee.name,status:parsed.status,department,supervisorId:matchedEmployee.supervisorId||null,source:'whatsapp'});
      if(existing.length>1){
        const duplicateIds=new Set(existing.slice(1).map(x=>x.id));
        db.attendance=db.attendance.filter(x=>!duplicateIds.has(x.id));
      }
      updated++;
    }else{
      db.attendance.push({id:crypto.randomUUID(),name:matchedEmployee.name,status:parsed.status,date,department,supervisorId:matchedEmployee.supervisorId||null,source:'whatsapp'});
      added++;
    }
   }
  }
  await persist();
  $('importResult').innerHTML='<p>'+added+' नवीन नोंदी. '+updated+' आधीच्या नोंदी अद्ययावत. '+invalid.length+' ओळी तपासण्याची गरज.</p>'+(invalid.length?'<div class="muted"><strong>तपासण्याच्या ओळी:</strong><br>'+invalid.map(esc).join('<br>')+'</div>':'');
};
$('filterDate').onchange = render;
$('dashboardDepartment').onchange = render;
$('employeeListDepartment').onchange = render;
$('downloadEmployeeTemplate').onclick = async () => {
  try {
    const result = await window.attendanceAPI.downloadEmployeeTemplate();
    $('employeeExportResult').textContent = result.canceled ? 'नमुना Excel डाउनलोड रद्द केले.' : 'नमुना Excel फाईल जतन झाली. त्याच कॉलममध्ये माहिती भरून Excel अपडेट आयात करा.';
  } catch (error) { alert('नमुना Excel तयार करता आला नाही: ' + (error.message || 'अज्ञात त्रुटी')); }
};
$('exportEmployeeExcel').onclick = async () => {
  const department = $('employeeListDepartment').value;
  if (!department) return alert('Excel डाउनलोड करण्यासाठी आधी विभाग निवडा.');
  try {
    const result = await window.attendanceAPI.exportEmployeesExcel({ employees: db.employees.filter(e => (e.department || 'विभाग नेमलेला नाही') === department), department });
    $('employeeExportResult').textContent = result.canceled ? 'डाउनलोड रद्द केले.' : 'निवडलेल्या विभागातील कामगारांची Excel फाईल जतन झाली.';
  } catch (error) { alert('Excel तयार करता आला नाही: ' + (error.message || 'अज्ञात त्रुटी')); }
};
$('dashboardMonth').onchange = render;
$('clearFilter').onclick = () => { $('filterDate').value = ''; render(); };
$('exportCsv').onclick = () => {
  const rows = [['दिनांक','कर्मचारी नाव','स्थिती','नोंदीचा प्रकार'], ...db.attendance.map(a => [a.date,a.name,statusMr(a.status),a.source === 'whatsapp' ? 'व्हॉट्सॲप' : 'हाताने'])];
  const csv = String.fromCharCode(65279) + rows.map(r => r.map(v => '"' + String(v).replace(/"/g,'""') + '"').join(',')).join(String.fromCharCode(10));
  const url = URL.createObjectURL(new Blob([csv], {type:'text/csv;charset=utf-8'}));
  const a = document.createElement('a'); a.href = url; a.download = 'attendance-' + today + '.csv'; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
$('exportExcel').onclick = async () => {
  try {
    const result = await window.attendanceAPI.exportExcel({...db, reportMonth: $('dashboardMonth').value || today.slice(0,7), departmentFilter: $('dashboardDepartment').value || ''});
    $('attFormResult').textContent = result.canceled ? 'Excel निर्यात रद्द केला.' : 'Excel अहवाल जतन झाला.';
  } catch (error) {
    alert('Excel अहवाल तयार करता आला नाही: ' + (error.message || 'अज्ञात त्रुटी'));
  }
};
$('backupBtn').onclick = async () => {
  const r = await window.attendanceAPI.backup();
  $('backupResult').textContent = r.canceled ? 'बॅकअप रद्द केला.' : 'बॅकअप फाईल जतन झाली.';
};
$('restoreBtn').onclick = async () => {
  if (!confirm('सध्याचा डेटा निवडलेल्या बॅकअपने बदलला जाईल. आधी सध्याचा बॅकअप घेतला आहे का?')) return;
  try {
    const r = await window.attendanceAPI.restore();
    if (!r.canceled) {
      db=r.data;
      db.supervisors=(Array.isArray(db.supervisors)&&db.supervisors.length?db.supervisors:DEFAULT_SUPERVISORS.map(x=>({...x}))).map(x=>({...x,department:canonicalDepartmentName(x.department||'')}));
      db.employees=(db.employees||[]).map((e,i)=>({...e,dob:e.dob||'',id:e.id||crypto.randomUUID(),salary:Number(e.salary||0),department:canonicalDepartmentName(e.department||'विभाग नेमलेला नाही'),sortOrder:e.sortOrder??i,supervisorId:e.supervisorId||null}));
      db.attendance=(db.attendance||[]).map(a=>({...a,id:a.id||crypto.randomUUID(),department:canonicalDepartmentName(a.department||'')}));
      migrateAndDeduplicateEmployees();
      await persist();
      $('backupResult').textContent='बॅकअप पुनर्संचयित झाला.';
    }
  } catch (err) { alert('बॅकअप वाचता आला नाही. योग्य JSON बॅकअप निवडा.'); }
};
(async () => {
  db = await window.attendanceAPI.read();
  db.supervisors = (Array.isArray(db.supervisors)&&db.supervisors.length ? db.supervisors : DEFAULT_SUPERVISORS.map(x=>({...x}))).map(x=>({...x,department:canonicalDepartmentName(x.department||'')}));
  db.employees = db.employees.map((e,i) => ({...e,dob:e.dob||'',id:e.id||crypto.randomUUID(),salary:Number(e.salary||0),department:canonicalDepartmentName(e.department||'विभाग नेमलेला नाही'),sortOrder:e.sortOrder??i,supervisorId:e.supervisorId||null}));
  db.attendance = db.attendance.map(a => ({...a,id:a.id||crypto.randomUUID(),department:canonicalDepartmentName(a.department||'')}));
  await window.attendanceAPI.backupSnapshot(db);
  migrateAndDeduplicateEmployees();
  applyKnownDepartmentAssignments();
  migrateAndDeduplicateEmployees();
  applyKnownSupervisorAssignments();
  db.hrms = {leaves:[],shifts:[],payroll:[],approvals:[],overtime:[],holidays:[],users:[],company:{pfRate:12,esiRate:0,pt:0,pfWageCeiling:25000},...(db.hrms||{})};
  $('dashboardMonth').value = today.slice(0,7);
  await window.attendanceAPI.save(db);
  $('today').textContent = new Date().toLocaleDateString('mr-IN',{dateStyle:'full'});
  hrmsInit();
  $('attDate').value = today; $('importDate').value = today; render();
  window.__APP_READY=true;
})().catch(error=>{
  window.__APP_READY=false;
  reportAppError(error,'अॅप सुरू करताना त्रुटी');
});

// GreyHR-inspired offline HRMS extension
function applyCompanyBranding(){
 const company=db?.hrms?.company||{},brand=$('companyBrand'),logo=$('companyBrandLogo'),name=$('companyBrandName'),caption=$('companyBrandCaption');
 if(!brand||!logo||!name||!caption)return;
 const hasName=!!String(company.name||'').trim(),hasLogo=!!company.logoDataUrl;
 name.textContent=company.name||'';caption.textContent=hasName?'कंपनी':'';
 if(hasLogo){logo.src=company.logoDataUrl;logo.style.display='';}else{logo.removeAttribute('src');logo.style.display='none';}
 brand.style.display=hasName||hasLogo?'flex':'none';
}
function ensureBootstrapAdmin(){
 db.hrms.users=Array.isArray(db.hrms.users)?db.hrms.users:[];
 if(!db.hrms.users.some(user=>user.role==='Admin')){
  db.hrms.users.push({id:'bootstrap-admin',name:'Administrator',username:'Admin',role:'Admin',passwordSalt:'04c66fc8dfc55f636b03c2cf3d6b08b3',passwordHash:'db4f767cfa17d1a85d1fc072f4b2f50e85aec7802cf9f38895425fcda00774a6',passwordAlgorithm:'PBKDF2-SHA256',active:true,createdAt:new Date().toISOString()});
 }
}
function hrmsInit(){
 db.hrms={leaves:[],shifts:[],payroll:[],approvals:[],overtime:[],holidays:[],users:[],company:{pfRate:12,esiRate:0,pt:0,pfWageCeiling:25000},...(db.hrms||{})};
 ensureBootstrapAdmin();
 applyCompanyBranding();
 DEPARTMENTS=[...new Set([...DEFAULT_DEPARTMENTS,...(Array.isArray(db.hrms.company.departments)?db.hrms.company.departments:[]),...(Array.isArray(db.employees)?db.employees.map(e=>e.department||''):[])].map(canonicalDepartmentName).filter(Boolean))];
 fillDepartmentSelects();
 const nav=document.querySelector('.sidebar nav');
 if(nav&&!document.querySelector('[data-view="hrms"]')){
  const b=document.createElement('button');b.className='nav';b.dataset.view='hrms';b.textContent='▣ HR व्यवस्थापन';nav.appendChild(b);b.onclick=()=>show('hrms');
 }
 if(!$('hrms')){const s=document.createElement('section');s.id='hrms';s.className='view hidden';s.innerHTML='<div class="panel"><h2>HR व्यवस्थापन</h2><div class="actions" id="hrTabs"><button class="secondary" data-hr="payroll">पगार</button><button class="secondary" data-hr="leave">रजा</button><button class="secondary" data-hr="shift">शिफ्ट</button><button class="secondary" data-hr="approval">मंजुरी</button><button class="secondary" data-hr="reports">रिपोर्ट</button><button class="secondary" data-hr="time">ओव्हरटाइम / सुट्ट्या</button><button class="secondary" data-hr="self">कर्मचारी पोर्टल</button><button class="secondary" data-hr="settings">⚙ सेटिंग</button></div></div><div id="hrContent"></div>';document.querySelector('main').insertBefore(s,document.querySelector('footer'));}
 document.querySelectorAll('[data-hr]').forEach(b=>b.onclick=()=>{if(activeHrmsUser&&!(HRMS_ROLE_ACCESS[activeHrmsUser.role]?.tabs||[]).includes(b.dataset.hr))return alert('या HRMS मॉड्यूलची परवानगी नाही.');hrmsRender(b.dataset.hr);});
 if(!document.getElementById('hrmsLoginGate')&&db.hrms.users?.length){
  const gate=document.createElement('div');gate.id='hrmsLoginGate';gate.style.cssText='position:fixed;inset:0;z-index:99999;background:#080d1b;display:flex;align-items:center;justify-content:center;padding:24px';
  gate.innerHTML='<div class="panel" style="width:min(440px,95vw)"><h2>VR Enterprises · सुरक्षित लॉगिन</h2><p>सॉफ्टवेअर वापरण्यासाठी तुमचा Login ID आणि Password भरा.</p><form id="hrmsLoginForm" class="formrow"><label>Login ID<input name="username" required autocomplete="username"></label><label>Password<input name="password" type="password" required autocomplete="current-password"></label><button class="primary">लॉगिन</button></form><div id="hrmsLoginError" class="muted"></div></div>';
  document.body.appendChild(gate);
  const legacyDigest=async(salt,pwd)=>{const v=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(salt+':'+pwd));return [...new Uint8Array(v)].map(n=>n.toString(16).padStart(2,'0')).join('');};
  $('hrmsLoginForm').onsubmit=async e=>{e.preventDefault();const v=Object.fromEntries(new FormData(e.target));const u=db.hrms.users.find(x=>x.username.toLowerCase()===v.username.toLowerCase()&&x.active!==false);if(!u||!u.passwordHash||!u.passwordSalt)return $('hrmsLoginError').textContent='Login ID किंवा Password चुकीचा आहे.';const isModern=u.passwordAlgorithm==='PBKDF2-SHA256';const valid=isModern?await window.HRMSCore.hashPassword(v.password,u.passwordSalt)===u.passwordHash:await legacyDigest(u.passwordSalt,v.password)===u.passwordHash;if(!valid)return $('hrmsLoginError').textContent='Login ID किंवा Password चुकीचा आहे.';if(!isModern){u.passwordSalt=crypto.randomUUID();u.passwordHash=await window.HRMSCore.hashPassword(v.password,u.passwordSalt);u.passwordAlgorithm='PBKDF2-SHA256';await window.attendanceAPI.save(db);}activeHrmsUser={id:u.id,name:u.name,role:u.role,employeeId:u.employeeId||null,supervisorId:u.supervisorId||null};gate.remove();applyHrmsPermissions();const allowed=HRMS_ROLE_ACCESS[u.role]||HRMS_ROLE_ACCESS.Employee;hrmsRender(allowed.tabs[0]||'self');show(allowed.views[0]||'hrms');};
 }
 applyHrmsPermissions();
 hrmsRender('leave');
}
function applyHrmsPermissions(){
 const role=activeHrmsUser?.role||'Admin', access=HRMS_ROLE_ACCESS[role]||HRMS_ROLE_ACCESS.Employee;
 document.querySelectorAll('.sidebar .nav').forEach(b=>{const viewAllowed=access.views.includes(b.dataset.view);const tabAllowed=!b.dataset.hrTab||access.tabs.includes(b.dataset.hrTab);b.style.display=viewAllowed&&tabAllowed?'':'none';});
 document.querySelectorAll('[data-hr]').forEach(b=>{b.style.display=access.tabs.includes(b.dataset.hr)?'':'none';});
}
function calculatePayroll(input){ return window.HRMSCore.calculatePayroll(input); }
function hrmsRender(tab){
 const root=$('hrContent');
 if(activeHrmsUser&&!(HRMS_ROLE_ACCESS[activeHrmsUser.role]?.tabs||[]).includes(tab)){
  if(root)root.innerHTML='<div class="panel">या HRMS मॉड्यूलसाठी तुमच्या भूमिकेला परवानगी नाही.</div>';
  return;
 }
 const h=db.hrms, emp=id=>(db.employees.find(x=>x.id===id)||{}).name||'अज्ञात कर्मचारी';
 const opts=db.employees.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+' · '+esc(x.department||'')+'</option>').join('');
 const tbl=(heads,rows)=>'<div style="overflow:auto"><table><thead><tr>'+heads.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+(rows.length?rows.join(''):'<tr><td colspan="'+heads.length+'">नोंदी उपलब्ध नाहीत</td></tr>')+'</tbody></table></div>';
 if(tab==='leave'){
 const policy=h.company.leavePolicy||{'Casual Leave':12,'Sick Leave':12,'Paid Leave':15,'Unpaid Leave':9999};
 const dayCount=(from,to)=>Math.floor((Date.parse(to+'T00:00:00Z')-Date.parse(from+'T00:00:00Z'))/86400000)+1;
 const leaveYear=new Date().getFullYear();
 const used=(id,type,year=leaveYear)=>h.leaves.filter(l=>l.employeeId===id&&l.type===type&&l.status!=='Rejected').reduce((n,l)=>n+window.HRMSCore.leaveDaysInYear(l.from,l.to,year),0);
 const leaveBalanceForRange=(id,type,from,to)=>{
  if(type==='Unpaid Leave')return {ok:true};
  const first=Number(from.slice(0,4)),last=Number(to.slice(0,4));
  for(let year=first;year<=last;year++){
   const requested=window.HRMSCore.leaveDaysInYear(from,to,year);
   const available=Number(policy[type]??0)-used(id,type,year);
   if(requested>available)return {ok:false,year,available:Math.max(0,available),requested};
  }
  return {ok:true};
 };
 const leaveTypes=Object.keys(policy);
 root.innerHTML='<div class="panel"><h2>रजा अर्ज व शिल्लक</h2><form id="hrForm" class="formrow"><label>कर्मचारी<select name="employeeId" required>'+opts+'</select></label><label>रजेचा प्रकार<select name="type">'+leaveTypes.map(t=>'<option>'+esc(t)+'</option>').join('')+'</select></label><label>पासून<input name="from" type="date" required></label><label>पर्यंत<input name="to" type="date" required></label><label>कारण<input name="reason" required></label><button class="primary">रजा अर्ज जतन</button></form></div><div class="panel"><h3>रजा धोरण</h3><form id="leavePolicyForm" class="formrow">'+leaveTypes.map(t=>'<label>'+esc(t)+' (वार्षिक दिवस)<input type="number" min="0" max="9999" name="'+esc(t)+'" value="'+Number(policy[t])+'"></label>').join('')+'<button class="secondary">रजा मर्यादा जतन</button></form></div><div class="panel"><h3>कर्मचारीनिहाय रजा शिल्लक ('+leaveYear+')</h3>'+tbl(['कर्मचारी','रजेचा प्रकार','वार्षिक मर्यादा','वापरले / प्रलंबित','शिल्लक'],db.employees.flatMap(e=>leaveTypes.map(t=>'<tr><td>'+esc(e.name)+'</td><td>'+esc(t)+'</td><td>'+Number(policy[t])+'</td><td>'+used(e.id,t)+'</td><td>'+Math.max(0,Number(policy[t])-used(e.id,t))+'</td></tr>')))+'</div><div class="panel"><h3>रजा नोंदी</h3>'+tbl(['कर्मचारी','प्रकार','कालावधी','दिवस','कारण','स्थिती','कृती'],h.leaves.map((x,i)=>'<tr><td>'+esc(emp(x.employeeId))+'</td><td>'+esc(x.type)+'</td><td>'+esc(x.from)+' ते '+esc(x.to)+'</td><td>'+dayCount(x.from,x.to)+'</td><td>'+esc(x.reason)+'</td><td>'+esc(x.status)+'</td><td><button data-l="'+i+'" data-s="Approved" class="secondary">मंजूर</button> <button data-l="'+i+'" data-s="Rejected" class="danger">नाकारा</button></td></tr>'))+'</div>';
 $('hrForm').onsubmit=async e=>{e.preventDefault();const x=Object.fromEntries(new FormData(e.target));if(!window.HRMSCore.isValidIsoDate(x.from)||!window.HRMSCore.isValidIsoDate(x.to)||x.to<x.from)return alert('रजेच्या तारखा योग्य क्रमाने भरा.');if(window.HRMSCore.hasLeaveOverlap(h.leaves,x))return alert('या कालावधीत आधीच रजेचा अर्ज आहे किंवा तारीख चुकीची आहे.');const days=dayCount(x.from,x.to),balanceCheck=leaveBalanceForRange(x.employeeId,x.type,x.from,x.to);if(!balanceCheck.ok)return alert(balanceCheck.year+' वर्षासाठी उपलब्ध रजा शिल्लक अपुरी आहे. शिल्लक: '+balanceCheck.available+' दिवस; अर्ज: '+balanceCheck.requested+' दिवस.');const item={...x,days,id:crypto.randomUUID(),status:'Pending',createdAt:new Date().toISOString()};h.leaves.push(item);h.approvals.push({id:crypto.randomUUID(),kind:'Leave',refId:item.id,employeeId:item.employeeId,status:'Pending',createdAt:item.createdAt});await persist();hrmsRender(tab);};
 $('leavePolicyForm').onsubmit=async e=>{e.preventDefault();const v=Object.fromEntries(new FormData(e.target));Object.keys(v).forEach(k=>v[k]=Number(v[k]));h.company.leavePolicy=v;await persist();hrmsRender(tab);};
 root.querySelectorAll('[data-l]').forEach(btn=>btn.onclick=async()=>{const item=h.leaves[+btn.dataset.l];const transition=window.HRMSCore.transitionApproval(item.status,btn.dataset.s);if(!transition.ok){alert(transition.error);hrmsRender(tab);return;}item.status=transition.status;item.updatedAt=new Date().toISOString();const approval=h.approvals.find(x=>x.refId===item.id);if(approval){approval.status=btn.dataset.s;approval.updatedAt=item.updatedAt;}await persist();hrmsRender(tab);});
 }else if(tab==='shift'){
 root.innerHTML='<div class="panel"><h2>शिफ्ट / रोस्टर</h2><form id="hrForm" class="formrow"><label>कर्मचारी<select name="employeeId" required>'+opts+'</select></label><label>शिफ्ट<input name="name" placeholder="Day / Night" required></label><label>दिनांक<input name="date" type="date" required></label><label>सुरू<input name="start" type="time" required></label><label>समाप्त<input name="end" type="time" required></label><button class="primary">शिफ्ट जतन</button></form></div><div class="panel"><h2>शिफ्ट वेळापत्रक</h2>'+tbl(['कर्मचारी','शिफ्ट','दिनांक','वेळ','कृती'],h.shifts.map((x,i)=>'<tr><td>'+esc(emp(x.employeeId))+'</td><td>'+esc(x.name)+'</td><td>'+esc(x.date)+'</td><td>'+esc(x.start)+' ते '+esc(x.end)+(x.overnight?' (पुढील दिवस)':'')+'</td><td><button class="secondary" data-edit-shift="'+i+'">Edit</button> <button class="danger" data-delete-shift="'+i+'">Delete</button></td></tr>'))+'</div>';
 let editingShiftId=null;
 $('hrForm').onsubmit=async e=>{e.preventDefault();const x=Object.fromEntries(new FormData(e.target));if(!window.HRMSCore.isValidIsoDate(x.date))return alert('शिफ्टची तारीख योग्य निवडा.');if(!/^\d{2}:\d{2}$/.test(x.start)||!/^\d{2}:\d{2}$/.test(x.end)||x.end===x.start)return alert('शिफ्टची सुरूवात आणि समाप्तीची वेळ वेगळी असावी. मध्यरात्रीनंतरची शिफ्टही नोंदवता येईल.');x.overnight=x.end<x.start;const conflicts=h.shifts.filter(z=>z.id!==editingShiftId);if(window.HRMSCore.hasShiftOverlap(conflicts,x))return alert('या कर्मचाऱ्याच्या आधीच्या शिफ्टशी वेळेचा overlap होतो. तारीख किंवा वेळ तपासा.');if(editingShiftId){const index=h.shifts.findIndex(z=>z.id===editingShiftId);if(index<0)return alert('शिफ्ट नोंद सापडली नाही.');h.shifts[index]={...h.shifts[index],...x,updatedAt:new Date().toISOString()};editingShiftId=null;}else h.shifts.push({...x,id:crypto.randomUUID(),createdAt:new Date().toISOString()});await persist();hrmsRender(tab);};
 root.querySelectorAll('[data-edit-shift]').forEach(btn=>btn.onclick=()=>{const x=h.shifts[+btn.dataset.editShift];if(!x)return;editingShiftId=x.id;for(const [key,value] of Object.entries(x)){const field=$('hrForm').elements.namedItem(key);if(field&&field.type!=='button')field.value=value??'';}$('hrForm').scrollIntoView({behavior:'smooth',block:'center'});});
 root.querySelectorAll('[data-delete-shift]').forEach(btn=>btn.onclick=async()=>{const x=h.shifts[+btn.dataset.deleteShift];if(!x||!confirm(emp(x.employeeId)+' '+x.date+' शिफ्ट नोंद काढायची?'))return;if(editingShiftId===x.id)editingShiftId=null;h.shifts.splice(+btn.dataset.deleteShift,1);await persist();hrmsRender(tab);});
 }else if(tab==='payroll'){
 const previousAdvance=(id,month)=>window.HRMSCore.previousAdvanceBalance(h.payroll,id,month);
 root.innerHTML='<div class="panel"><h2>मासिक पेरोल प्रक्रिया</h2><p class="muted">17 सप्टेंबर 2026 पासून PF वेतन मर्यादा ₹25,000 आहे. PF Wage हा Basic + DA + Retaining Allowance आणि 50% allowance rule नुसार ठरवा. इतर भत्ते/फायदे एकूण remuneration च्या 50% पेक्षा जास्त असल्यास जादा भाग wages मध्ये जोडला जातो. PF Wage हा संपूर्ण Gross Salary असेलच असे नाही. आधीपासून जास्त PF wage वर योगदान असल्यास Higher PF wages निवडा. PT व Advance कपात PF Wage बदलत नाहीत.</p><form id="hrForm" class="formrow"><label>कर्मचारी<select name="employeeId" id="payEmployee" required>'+opts+'</select></label><label>महिना<input name="month" type="month" value="'+today.slice(0,7)+'" required></label><label>महिन्याचे एकूण दिवस<input name="monthDays" type="number" min="1" max="31" value="'+new Date(Number(today.slice(0,4)),Number(today.slice(5,7)),0).getDate()+'" required></label><label>पगाराचे दिवस<input name="paidDays" type="number" min="0" max="31" value="'+new Date(Number(today.slice(0,4)),Number(today.slice(5,7)),0).getDate()+'" required></label><label>मासिक Gross Salary ₹<input name="gross" type="number" min="0" step=".01" required></label><label>मंजूर OT तास<input name="overtimeHours" id="payOtHours" type="number" readonly value="0"></label><label>OT रक्कम ₹<input name="overtimePay" id="payOtPay" type="number" readonly value="0"></label><label>Basic + DA + Retaining + इतर समाविष्ट वेतन ₹<input name="basicDa" type="number" min="0" step=".01" value="0"></label><label>50% test मधील वगळलेले भत्ते / फायदे ₹<input name="pfAllowances" type="number" min="0" step=".01" value="0"></label><label>PF Wage ₹<input name="pfWage" type="number" min="0" step=".01" required></label><label><input name="higherPfWage" type="checkbox"> आधीपासून ₹25,000 पेक्षा जास्त PF Wage वर योगदान</label><label>PF (%)<input name="pfRate" type="number" min="0" max="100" step=".01" value="'+Number(h.company.pfRate??12)+'"></label><label>PF ₹<input name="pf" type="number" min="0" step=".01" value="0"></label><label>ESI दर (%)<input name="esiRate" type="number" min="0" max="100" step=".01" value="'+Number(h.company.esiRate||0)+'"></label><label>ESI ₹<input name="esi" type="number" min="0" step=".01" value="0"></label><label>PT ₹<input name="pt" type="number" min="0" value="'+Number(h.company.pt||0)+'"></label><label>मागील शिल्लक Advance ₹<input name="oldAdvance" type="number" min="0" step=".01" value="0"></label><label>नवीन Advance ₹<input name="advance" type="number" min="0" step=".01" value="0"></label><label>Advance कपात ₹<input name="advanceCut" type="number" min="0" step=".01" value="0"></label><label>इतर कपात ₹<input name="other" type="number" min="0" step=".01" value="0"></label><button class="primary">पगार जतन व गणना</button></form></div><div class="panel"><h2>पगार पत्रक व Advance Ledger</h2>'+tbl(['कर्मचारी','महिना','Gross','PF Wage','PF','PT','जुना Advance','नवीन Advance','कपात','शिल्लक','Net Pay','कृती'],h.payroll.map((x,i)=>'<tr><td>'+esc(emp(x.employeeId))+'</td><td>'+esc(x.month)+'</td><td>'+Number(x.gross).toFixed(2)+'</td><td>'+Number(x.pfWage??x.gross).toFixed(2)+'</td><td>'+Number(x.pf).toFixed(2)+'</td><td>'+Number(x.pt).toFixed(2)+'</td><td>'+Number(x.oldAdvance||0).toFixed(2)+'</td><td>'+Number(x.advance||0).toFixed(2)+'</td><td>'+Number(x.advanceCut||0).toFixed(2)+'</td><td>'+Number(x.remainingAdvance||0).toFixed(2)+'</td><td><b>'+Number(x.net).toFixed(2)+'</b></td><td><button class="secondary" data-slip="'+i+'">Print</button> <button class="secondary" data-edit-pay="'+i+'">Edit</button> <button class="danger" data-delete-pay="'+i+'">Delete</button></td></tr>'))+'<button id="hrCsv" class="secondary">ECR / पेरोल CSV डाउनलोड</button><button id="hrEcrPrint" class="secondary">ECR प्रिंट</button><button id="hrExcel" class="primary">HRMS Excel डाउनलोड</button></div>';
 const updatePayrollOT=()=>{const id=$('payEmployee').value,month=$('hrForm').elements.month.value;const hours=(h.overtime||[]).filter(o=>o.employeeId===id&&String(o.date||'').startsWith(month)&&o.status==='Approved').reduce((s,o)=>s+Number(o.hours||0),0);const empRec=db.employees.find(z=>z.id===id)||{};const hourly=Number(empRec.salary||0)/Math.max(1,Number(h.company.monthlyHours||208));$('payOtHours').value=hours.toFixed(2);$('payOtPay').value=(hourly*Number(h.company.overtimeMultiplier||1.5)*hours).toFixed(2);};
 const pfWageInput=$('hrForm').elements.pfWage,higherPfWageInput=$('hrForm').elements.higherPfWage,pfCeiling=Number(h.company.pfWageCeiling||25000);pfWageInput.max=String(pfCeiling);higherPfWageInput.onchange=()=>{if(higherPfWageInput.checked)pfWageInput.removeAttribute('max');else pfWageInput.max=String(pfCeiling);};
 const basicDaInput=$('hrForm').elements.basicDa,pfAllowancesInput=$('hrForm').elements.pfAllowances,grossInput=$('hrForm').elements.gross;
 const updatePfWageFromComponents=()=>{const basicDa=Number(basicDaInput.value||0),allowances=Number(pfAllowancesInput.value||0),gross=Number(grossInput.value||0);if(basicDa>0||allowances>0)pfWageInput.value=(basicDa+Math.max(0,allowances-gross*0.5)).toFixed(2);};
 [basicDaInput,pfAllowancesInput,grossInput].forEach(field=>field.addEventListener('input',updatePfWageFromComponents));
 $('payEmployee').onchange=e=>{const old=previousAdvance(e.target.value,$('hrForm').elements.month.value),employee=db.employees.find(z=>z.id===e.target.value)||{},salary=Number(employee.salary||0);$('hrForm').elements.oldAdvance.value=old;$('hrForm').elements.advanceCut.value=0;$('hrForm').elements.gross.value=salary;$('hrForm').elements.basicDa.value=0;$('hrForm').elements.pfAllowances.value=0;$('hrForm').elements.higherPfWage.checked=false;higherPfWageInput.dispatchEvent(new Event('change'));$('hrForm').elements.pfWage.value=salary;$('hrForm').elements.pf.value=0;updatePayrollOT();};
 $('payEmployee').dispatchEvent(new Event('change'));
 $('hrForm').elements.month.onchange=()=>{const [year,month]=String($('hrForm').elements.month.value||'').split('-').map(Number);if(year&&month){const previousDays=Number($('hrForm').elements.monthDays.value),previousPaid=Number($('hrForm').elements.paidDays.value),days=new Date(year,month,0).getDate();$('hrForm').elements.monthDays.value=days;if(previousPaid===previousDays||previousPaid>days)$('hrForm').elements.paidDays.value=days;}const employeeId=$('payEmployee').value;$('hrForm').elements.oldAdvance.value=previousAdvance(employeeId,$('hrForm').elements.month.value);updatePayrollOT();};
 let editingPayrollId=null;
 $('hrForm').onsubmit=async e=>{e.preventDefault();const payrollInput=Object.fromEntries(new FormData(e.target));const basicDa=Number(payrollInput.basicDa||0),pfAllowances=Number(payrollInput.pfAllowances||0);if(basicDa>0||pfAllowances>0)payrollInput.pfWage=basicDa+Math.max(0,pfAllowances-Number(payrollInput.gross||0)*0.5);payrollInput.higherPfWage=payrollInput.higherPfWage==='on';if(!payrollInput.higherPfWage)payrollInput.pfWage=Math.min(Number(payrollInput.pfWage||0),Number(h.company.pfWageCeiling||25000));const result=calculatePayroll(payrollInput);if(result.error)return alert(result.error);const x=result.value;x.uan=db.employees.find(e=>e.id===x.employeeId)?.uan||'';if(h.payroll.some(p=>p.employeeId===x.employeeId&&p.month===x.month&&p.id!==editingPayrollId))return alert('या कर्मचाऱ्याचा या महिन्याचा पगार आधीच तयार आहे.');if(editingPayrollId){const index=h.payroll.findIndex(p=>p.id===editingPayrollId);if(index<0)return alert('पगार नोंद सापडली नाही.');h.payroll[index]={...h.payroll[index],...x,updatedAt:new Date().toISOString()};editingPayrollId=null;}else h.payroll.push({...x,id:crypto.randomUUID(),createdAt:new Date().toISOString()});await persist();hrmsRender(tab);};
 root.querySelectorAll('[data-edit-pay]').forEach(btn=>btn.onclick=()=>{const x=h.payroll[+btn.dataset.editPay];if(!x)return;editingPayrollId=x.id;for(const [key,value] of Object.entries(x)){const field=$('hrForm').elements.namedItem(key);if(field&&field.type!=='button'){const formValue=key==='gross'?(x.grossMonthly??value):key==='pfWage'?(x.pfWageMonthly??value):value;if(field.type==='checkbox')field.checked=!!formValue;else field.value=formValue??'';}}higherPfWageInput.dispatchEvent(new Event('change'));$('hrForm').scrollIntoView({behavior:'smooth',block:'center'});});
 root.querySelectorAll('[data-delete-pay]').forEach(btn=>btn.onclick=async()=>{const x=h.payroll[+btn.dataset.deletePay];if(!x||!confirm(emp(x.employeeId)+' '+x.month+' पगार नोंद कायमची काढायची?'))return;if(editingPayrollId===x.id)editingPayrollId=null;h.payroll.splice(+btn.dataset.deletePay,1);await persist();hrmsRender(tab);});
 $('hrExcel').onclick=async()=>{try{const result=await window.attendanceAPI.exportHrmsExcel(db);if(!result.canceled)alert('HRMS Excel अहवाल जतन झाला.');}catch(err){alert('Excel तयार करता आला नाही: '+(err.message||'त्रुटी'));}};
 $('hrCsv').onclick=()=>{const rows=[['UAN','Employee','Month','Month Days','Paid Days','Days Cut','Gross Wages','PF Wage','Employee PF','ESI','PT','Advance Cut','Net Pay','Advance Balance'],...h.payroll.map(x=>[x.uan||'',emp(x.employeeId),x.month,x.monthDays,x.paidDays,Math.max(0,Number(x.monthDays||0)-Number(x.paidDays||0)),x.gross,x.pfWage??x.gross,x.pf,x.esi,x.pt,x.advanceCut,x.net,x.remainingAdvance])];const csv=String.fromCharCode(65279)+rows.map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\n');const u=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=u;a.download='Payroll-ECR-'+today+'.csv';a.click();URL.revokeObjectURL(u);};
  $('hrEcrPrint').onclick=()=>{const rows=h.payroll.map(x=>'<tr><td>'+esc(x.uan||'')+'</td><td>'+esc(emp(x.employeeId))+'</td><td>'+esc(x.month)+'</td><td>'+Number(x.monthDays||0)+'</td><td>'+Number(x.paidDays||0)+'</td><td>'+Math.max(0,Number(x.monthDays||0)-Number(x.paidDays||0))+'</td><td>'+Number(x.gross||0).toFixed(2)+'</td><td>'+Number(x.pfWage??x.gross??0).toFixed(2)+'</td><td>'+Number(x.pf||0).toFixed(2)+'</td><td>'+Number(x.esi||0).toFixed(2)+'</td><td>'+Number(x.pt||0).toFixed(2)+'</td><td>'+Number(x.advanceCut||0).toFixed(2)+'</td><td>'+Number(x.net||0).toFixed(2)+'</td></tr>');const w=window.open('','_blank');if(!w)return alert('Print विंडो उघडता आली नाही.');w.document.write('<html><meta charset="utf-8"><title>Payroll ECR</title><style>body{font-family:Arial,sans-serif;padding:16px}table{border-collapse:collapse;width:100%;font-size:11px}th,td{border:1px solid #777;padding:5px;text-align:right}th{background:#e8edf4}td:nth-child(2){text-align:left}@page{size:A4 landscape;margin:10mm}</style><h2>Payroll ECR Report</h2><p>'+esc(h.company.name||'')+' · '+today+'</p><table><thead><tr><th>UAN</th><th>Employee</th><th>Month</th><th>Month Days</th><th>Paid Days</th><th>Days Cut</th><th>Gross</th><th>PF Wage</th><th>PF</th><th>ESI</th><th>PT</th><th>Advance Cut</th><th>Net Pay</th></tr></thead><tbody>'+rows.join('')+'</tbody></table><script>window.onload=()=>window.print();</script></html>');w.document.close();w.focus();};
 root.querySelectorAll('[data-slip]').forEach(btn=>btn.onclick=()=>{
  const x=h.payroll[+btn.dataset.slip];if(!x)return;
  const worker=db.employees.find(e=>e.id===x.employeeId)||{};
  const money=value=>'₹'+Number(value||0).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
  const earnings=[['मूळ वेतन / Gross',x.gross],['ओव्हरटाईम / OT',x.overtimePay],['एकूण मिळकत',Number(x.gross||0)+Number(x.overtimePay||0)]];
  const deductions=[['PF कपात',x.pf],['ESI कपात',x.esi],['व्यावसायिक कर / PT',x.pt],['जुनी Advance',x.oldAdvance],['नवीन Advance',x.advance],['Advance कपात',x.advanceCut],['इतर कपात',x.other]];
  const company=h.company||{};
  const safe=v=>esc(v==null?'':String(v));
  const w=window.open('','_blank');if(!w)return alert('Print विंडो उघडता आली नाही.');
  w.document.write(`<!doctype html><html lang="mr"><head><meta charset="utf-8"><title>Salary Slip - ${safe(worker.name||emp(x.employeeId))}</title><style>
   @page{size:A4 portrait;margin:0}
   *{box-sizing:border-box}
   html,body{margin:0;padding:0;background:#fff;color:#18263c;font-family:Arial,"Noto Sans Devanagari",sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
   .sheet{width:210mm;height:297mm;padding:9mm 10mm}
   .slip{height:143mm;width:100%;border:1.2px solid #9aa9bd;border-radius:3mm;overflow:hidden;position:relative;background:#fff}
   .top{background:#102b4e;color:#fff;padding:5mm 8mm 3mm;display:flex;justify-content:space-between;align-items:center;border-bottom:2mm solid #2e80c8}
   .company-brand{display:flex;align-items:center;gap:3mm}.company-logo{width:14mm;height:14mm;object-fit:contain;border-radius:2mm;background:#fff;padding:1mm}.company{font-size:19px;font-weight:800;letter-spacing:.2px}.sub{font-size:9px;color:#d5e6f8;margin-top:2mm}
   .sliptag{text-align:right;font-size:17px;font-weight:800}.sliptag small{display:block;font-size:9px;font-weight:500;margin-top:2mm;color:#d5e6f8}
   .meta{display:grid;grid-template-columns:1fr 1fr 1fr;gap:2mm;padding:3mm 7mm 2mm}
   .field{border:1px solid #d8e0eb;border-radius:2mm;padding:1.7mm 2.5mm;min-height:11mm}
   .field label{display:block;font-size:8px;color:#64748b;margin-bottom:1.3mm}.field strong{font-size:11px;color:#172b46}
   .section-title{margin:1mm 7mm 2mm;font-size:10px;font-weight:800;color:#174c7d}
   table{width:calc(100% - 14mm);margin:0 7mm;border-collapse:collapse;font-size:9px}
   th{background:#eaf2fa;color:#244765;text-align:left;font-size:7.5px}
   th,td{border:1px solid #d5deea;padding:1mm 1.5mm;font-size:7.2px}
   td.amount,th.amount{text-align:right;font-variant-numeric:tabular-nums}
   .paygrid{display:grid;grid-template-columns:1fr 1fr;gap:3mm;margin:0 7mm}.paygrid table{width:100%;margin:0}.paygrid td:first-child{width:68%}
   .net{margin:3mm 7mm 0;padding:2mm 4mm;border:1px solid #78a9d1;border-radius:2mm;background:#eef6fc;display:flex;justify-content:space-between;align-items:center}
   .net span{font-size:11px;font-weight:800;color:#174c7d}.net strong{font-size:19px;color:#102b4e}
   .words{margin:1.5mm 7mm 0;font-size:7.5px;color:#53657a}
   .foot{position:absolute;left:7mm;right:7mm;bottom:5mm;display:flex;justify-content:space-between;align-items:flex-end;gap:8mm}
   .note{font-size:7.5px;color:#65758a;max-width:75mm}
   .sign{width:38mm;text-align:center;border-top:1px solid #52657c;padding-top:2mm;font-size:8px;color:#3d5068}
   .stamp{width:35mm;height:22mm;border:1px dashed #8294a9;border-radius:2mm;display:flex;align-items:center;justify-content:center;text-align:center;color:#8294a9;font-size:8px}
   .creator{position:absolute;right:7mm;top:2mm;font-size:6.5px;color:#9eb5ce}
   @media print{body{background:#fff}.sheet{break-after:avoid-page}}
  </style></head><body><main class="sheet"><section class="slip">
   <div class="creator">Created by VR Enterprises</div>
   <header class="top"><div class="company-brand">${company.logoDataUrl?'<img class="company-logo" src="'+safe(company.logoDataUrl)+'">':''}<div><div class="company">${safe(company.name||'कंपनीचे नाव')}</div><div class="sub">${safe(company.address||'')}${company.phone?' | '+safe(company.phone):''}</div></div></div><div class="sliptag">पगार पावती<small>SALARY SLIP · ${safe(x.month)}</small></div></header>
   <div class="meta">
    <div class="field"><label>कर्मचारी नाव / EMPLOYEE</label><strong>${safe(worker.name||emp(x.employeeId))}</strong></div>
    <div class="field"><label>विभाग / DEPARTMENT</label><strong>${safe(canonicalDepartmentName(worker.department||''))}</strong></div>
    <div class="field"><label>पद / DESIGNATION</label><strong>${safe(worker.designation||'')}</strong></div>
    <div class="field"><label>UAN</label><strong>${safe(worker.uan||x.uan||'')}</strong></div>
    <div class="field"><label>पगाराचे दिवस / PAID DAYS</label><strong>${Number(x.paidDays||0)} / ${Number(x.monthDays||0)}</strong></div>
    <div class="field"><label>PF Wage</label><strong>${money(x.pfWage??x.gross)}</strong></div>
   </div>
   <div class="section-title">पगार तपशील / EARNINGS & DEDUCTIONS</div>
   <div class="paygrid"><table><thead><tr><th colspan="2">मिळकत / EARNINGS</th></tr></thead><tbody>
    ${earnings.map(v=>'<tr><td>'+safe(v[0])+'</td><td class="amount">'+money(v[1])+'</td></tr>').join('')}
   </tbody></table><table><thead><tr><th colspan="2">कपात / DEDUCTIONS</th></tr></thead><tbody>
    ${deductions.map(v=>'<tr><td>'+safe(v[0])+'</td><td class="amount">'+money(v[1])+'</td></tr>').join('')}
   </tbody></table></div>
   <div class="net"><span>हाती मिळणारा पगार / NET PAY</span><strong>${money(x.net)}</strong></div>
   <div class="words">टीप: ही संगणकीय पगार पावती आहे. अधिकृत वापरासाठी सही व शिक्का आवश्यक आहे.</div>
   <div class="foot"><div class="note">पगार तपशील कंपनीच्या नोंदींनुसार तयार केला आहे.</div><div class="sign">अधिकृत सही / SIGNATURE</div><div class="stamp">कंपनीचा शिक्का<br>STAMP</div></div>
  </section></main><script>window.onload=()=>{window.focus();setTimeout(()=>window.print(),250)};</script></body></html>`);
  w.document.close();
 });
 }else if(tab==='approval'){
 const statuses=['Pending','Processing','Approved','Rejected','Completed'];
 root.innerHTML='<div class="panel"><h2>मंजुरी वर्कफ्लो</h2><p class="muted">प्रत्येक अर्जाची स्थिती Pending, Processing, Approved, Rejected किंवा Completed अशी बदलता येईल. मंजूर/नाकारलेली रजा मूळ अर्जाशी जोडलेली राहते.</p>'+tbl(['प्रकार','कर्मचारी','संदर्भ','स्थिती','कृती'],h.approvals.map((x,i)=>'<tr><td>'+esc(x.kind)+'</td><td>'+esc(x.employeeName||emp((x.kind==='Leave'?h.leaves.find(l=>l.id===x.refId):x.kind==='Overtime'?h.overtime.find(o=>o.id===x.refId):null)?.employeeId))+'</td><td>'+esc(x.refId)+'</td><td>'+esc(x.status)+'</td><td><select data-astatus="'+i+'">'+statuses.map(s=>'<option '+(s===x.status?'selected':'')+'>'+s+'</option>').join('')+'</select></td></tr>'))+'</div>';
 root.querySelectorAll('[data-astatus]').forEach(el=>el.onchange=async()=>{const x=h.approvals[+el.dataset.astatus];const transition=window.HRMSCore.transitionApproval(x.status,el.value);if(!transition.ok){alert(transition.error);hrmsRender(tab);return;}x.status=transition.status;x.updatedAt=new Date().toISOString();if(x.kind==='Leave'){const l=h.leaves.find(y=>y.id===x.refId);if(l){l.status=x.status;l.updatedAt=x.updatedAt;}}else if(x.kind==='Overtime'){const ot=h.overtime.find(y=>y.id===x.refId);if(ot){ot.status=x.status;ot.updatedAt=x.updatedAt;}}await persist();hrmsRender(tab);});
 }else if(tab==='reports'){
 const month=$('hrMonth')?.value||today.slice(0,7), dept=$('hrDept')?.value||'';
 const att=db.attendance.filter(x=>String(x.date||'').startsWith(month)&&(!dept||canonicalDepartmentName(x.department||'')===canonicalDepartmentName(dept)));
 const payroll=h.payroll.filter(x=>x.month===month&&(!dept||canonicalDepartmentName(db.employees.find(e=>e.id===x.employeeId)?.department||'')===canonicalDepartmentName(dept)));
 const monthStart=month+'-01',monthEnd=month+'-'+String(new Date(Number(month.slice(0,4)),Number(month.slice(5,7)),0).getDate()).padStart(2,'0');
 const leaves=h.leaves.filter(x=>String(x.from||'')<=monthEnd&&String(x.to||x.from||'')>=monthStart&&(!dept||canonicalDepartmentName(db.employees.find(e=>e.id===x.employeeId)?.department||'')===canonicalDepartmentName(dept)));
 const present=att.filter(x=>x.status==='Present').length,absent=att.filter(x=>x.status==='Absent').length,half=att.filter(x=>x.status==='Half Day').length,leaveCount=att.filter(x=>x.status==='Leave').length;
 root.innerHTML='<div class="panel"><h2>HR व हजेरी रिपोर्ट</h2><div class="formrow"><label>महिना<input id="hrMonth" type="month" value="'+esc(month)+'"></label><label>विभाग<select id="hrDept"><option value="">सर्व विभाग</option>'+DEPARTMENTS.map(d=>'<option '+(d===dept?'selected':'')+'>'+esc(d)+'</option>').join('')+'</select></label><button id="hrApply" class="primary">फिल्टर लागू</button></div><div class="stats"><article><small>Present</small><strong>'+present+'</strong></article><article><small>Absent</small><strong>'+absent+'</strong></article><article><small>Half Day</small><strong>'+half+'</strong></article><article><small>Leave</small><strong>'+leaveCount+'</strong></article><article><small>Payroll Net ₹</small><strong>'+payroll.reduce((s,x)=>s+Number(x.net||0),0).toLocaleString('en-IN')+'</strong></article><article><small>PF Summary ₹</small><strong>'+payroll.reduce((s,x)=>s+Number(x.pf||0),0).toLocaleString('en-IN')+'</strong></article></div><p>रजा अर्ज: '+leaves.length+' · पेरोल नोंदी: '+payroll.length+'</p><div class="actions"><button id="hrReportCsv" class="primary">सर्व रिपोर्ट CSV</button><button id="hrReportPrint" class="secondary">रिपोर्ट Print / PDF</button></div></div><div class="panel"><h3>विभागनिहाय हजेरी सारांश</h3>'+tbl(['विभाग','Present','Absent','Half Day','Leave'],DEPARTMENTS.map(d=>{const z=att.filter(x=>canonicalDepartmentName(x.department||'विभाग नेमलेला नाही')===canonicalDepartmentName(d));return '<tr><td>'+esc(d)+'</td><td>'+z.filter(x=>x.status==='Present').length+'</td><td>'+z.filter(x=>x.status==='Absent').length+'</td><td>'+z.filter(x=>x.status==='Half Day').length+'</td><td>'+z.filter(x=>x.status==='Leave').length+'</td></tr>'}))+'</div><div class="panel"><h3>कर्मचारीनिहाय पेरोल</h3>'+tbl(['कर्मचारी','महिना','Gross','PF','PT','Net'],payroll.map(x=>'<tr><td>'+esc(emp(x.employeeId))+'</td><td>'+esc(x.month)+'</td><td>'+x.gross+'</td><td>'+x.pf+'</td><td>'+x.pt+'</td><td>'+x.net+'</td></tr>'))+'</div>';
 $('hrApply').onclick=()=>hrmsRender('reports');
 $('hrReportCsv').onclick=()=>{const rows=[['Report','Month','Department','Employee','Date','Status','Gross','PF','PT','Net'],...att.map(x=>['Attendance',month,x.department||'',x.name,x.date,x.status,'','','','']),...payroll.map(x=>['Payroll',month,db.employees.find(e=>e.id===x.employeeId)?.department||'',emp(x.employeeId),'','',''+x.gross,x.pf,x.pt,x.net]),...leaves.map(x=>['Leave',month,db.employees.find(e=>e.id===x.employeeId)?.department||'',emp(x.employeeId),x.from+' to '+x.to,x.status,'','','',''])];const csv=String.fromCharCode(65279)+rows.map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\n');const u=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=u;a.download='HR-Reports-'+month+'.csv';a.click();URL.revokeObjectURL(u);};
 $('hrReportPrint').onclick=()=>{const w=window.open('','_blank');if(!w)return alert('Print विंडो उघडता आली नाही.');w.document.write('<html><meta charset="utf-8"><title>HR Report</title><h2>'+esc(h.company.name||'HR Report')+'</h2><p>'+month+' '+esc(dept||'All Departments')+'</p>'+root.innerHTML+'</html>');w.document.close();w.focus();w.print();};
 }else if(tab==='self'){
 if(activeHrmsUser?.role==='Employee'){
  const own=db.employees.find(e=>e.id===activeHrmsUser.employeeId);
  if(!own){root.innerHTML='<div class="panel">या लॉगिनला कर्मचारी नोंद जोडलेली नाही. प्रशासकाशी संपर्क साधा.</div>';return;}
  const ownAttendance=db.attendance.filter(z=>attendanceMatchesEmployee(z,own)).sort((a,b)=>b.date.localeCompare(a.date));
  const ownPays=h.payroll.filter(z=>z.employeeId===own.id),ownLeaves=h.leaves.filter(z=>z.employeeId===own.id);
  root.innerHTML='<div class="panel"><h2>माझे कर्मचारी पोर्टल</h2><h3>'+esc(own.name)+'</h3><p>पद: '+esc(own.designation||'')+' · विभाग: '+esc(own.department||'')+' · मोबाईल: '+esc(own.phone||'')+'</p><p>जन्मतारीख: '+esc(own.dob||'')+' · पत्ता: '+esc(own.address||'')+'</p><p>मासिक पगार: ₹'+Number(own.salary||0).toLocaleString('en-IN')+'</p></div><div class="panel"><h3>माझी हजेरी</h3>'+tbl(['दिनांक','स्थिती'],ownAttendance.map(z=>'<tr><td>'+esc(z.date)+'</td><td>'+esc(statusMr(z.status))+'</td></tr>'))+'</div><div class="panel"><h3>माझे रजा अर्ज</h3>'+tbl(['प्रकार','कालावधी','स्थिती'],ownLeaves.map(z=>'<tr><td>'+esc(z.type)+'</td><td>'+esc(z.from)+' ते '+esc(z.to)+'</td><td>'+esc(z.status)+'</td></tr>'))+'</div><div class="panel"><h3>माझे पगारपत्रक</h3>'+tbl(['महिना','Gross','PF','ESI','PT','Advance कपात','Net'],ownPays.map(z=>'<tr><td>'+esc(z.month)+'</td><td>₹'+Number(z.gross).toFixed(2)+'</td><td>₹'+Number(z.pf||0).toFixed(2)+'</td><td>₹'+Number(z.esi||0).toFixed(2)+'</td><td>₹'+Number(z.pt||0).toFixed(2)+'</td><td>₹'+Number(z.advanceCut||0).toFixed(2)+'</td><td>₹'+Number(z.net).toFixed(2)+'</td></tr>'))+'</div>';
  return;
 }
 root.innerHTML='<div class="panel"><h2>कर्मचारी Self-Service पोर्टल</h2><p class="muted">प्रशासकाने प्रत्येक कर्मचाऱ्यासाठी वैयक्तिक PIN सेट करावा. कर्मचारी स्वतःचे नाव व PIN वापरून स्वतःची माहिती पाहू शकतो.</p><form id="pinForm" class="formrow"><label>कर्मचारी<select name="employeeId" required>'+opts+'</select></label><label>नवीन 4 ते 8 अंकी PIN<input name="pin" type="password" inputmode="numeric" minlength="4" maxlength="8" pattern="[0-9]{4,8}" required></label><button class="primary">कर्मचारी PIN सेट करा</button></form></div><div class="panel"><h3>कर्मचारी लॉगिन</h3><form id="portalLogin" class="formrow"><label>कर्मचारी<select name="employeeId" required>'+opts+'</select></label><label>PIN<input name="pin" type="password" inputmode="numeric" required></label><button class="primary">माझे पोर्टल उघडा</button></form><div id="portalResult"></div></div>';
 const hashPin=async(salt,pin)=>{const bytes=new TextEncoder().encode(salt+':'+pin);const digest=await crypto.subtle.digest('SHA-256',bytes);return [...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('');};
 $('pinForm').onsubmit=async e=>{e.preventDefault();const x=Object.fromEntries(new FormData(e.target));const employee=db.employees.find(z=>z.id===x.employeeId);if(!employee)return;employee.portalSalt=crypto.randomUUID();employee.portalPinHash=await hashPin(employee.portalSalt,x.pin);await persist();hrmsRender(tab);alert('कर्मचारी PIN सेट झाला.');};
 $('portalLogin').onsubmit=async e=>{e.preventDefault();const x=Object.fromEntries(new FormData(e.target));const employee=db.employees.find(z=>z.id===x.employeeId);const out=$('portalResult');if(!employee||!employee.portalPinHash||!employee.portalSalt)return out.textContent='या कर्मचाऱ्यासाठी PIN सेट केलेला नाही.';if(await hashPin(employee.portalSalt,x.pin)!==employee.portalPinHash)return out.textContent='PIN चुकीचा आहे.';const attendance=db.attendance.filter(z=>attendanceMatchesEmployee(z,employee)).sort((p,q)=>q.date.localeCompare(p.date));const pays=h.payroll.filter(z=>z.employeeId===employee.id);const leaves=h.leaves.filter(z=>z.employeeId===employee.id);out.innerHTML='<div class="panel"><h3>'+esc(employee.name)+' · माझी माहिती</h3><p>पद: '+esc(employee.designation||'')+' | विभाग: '+esc(employee.department||'')+' | मोबाईल: '+esc(employee.phone||'')+'</p><p>जन्मतारीख: '+esc(employee.dob||'')+' | पत्ता: '+esc(employee.address||'')+'</p><p>पगार: ₹'+Number(employee.salary||0).toLocaleString('en-IN')+'</p><h4>माझी हजेरी</h4>'+tbl(['दिनांक','स्थिती'],attendance.map(z=>'<tr><td>'+esc(z.date)+'</td><td>'+esc(statusMr(z.status))+'</td></tr>'))+'<h4>माझे रजा अर्ज</h4>'+tbl(['प्रकार','कालावधी','स्थिती'],leaves.map(z=>'<tr><td>'+esc(z.type)+'</td><td>'+esc(z.from)+' ते '+esc(z.to)+'</td><td>'+esc(z.status)+'</td></tr>'))+'<h4>माझे पगारपत्रक</h4>'+tbl(['महिना','Gross','Net'],pays.map(z=>'<tr><td>'+esc(z.month)+'</td><td>₹'+Number(z.gross).toFixed(2)+'</td><td>₹'+Number(z.net).toFixed(2)+'</td></tr>'))+'</div>';};
 }else if(tab==='time'){
 h.overtime=h.overtime||[];h.holidays=h.holidays||[];
 root.innerHTML='<div class="panel"><h2>ओव्हरटाइम नोंद</h2><form id="otForm" class="formrow"><label>कर्मचारी<select name="employeeId" required>'+opts+'</select></label><label>दिनांक<input name="date" type="date" required></label><label>ओव्हरटाइम तास<input name="hours" type="number" min=".25" max="24" step=".25" required></label><button class="primary">ओव्हरटाइम जतन</button></form></div><div class="panel"><h3>ओव्हरटाइम नोंदी</h3>'+tbl(['कर्मचारी','दिनांक','तास','स्थिती','कृती'],h.overtime.map((x,i)=>'<tr><td>'+esc(emp(x.employeeId))+'</td><td>'+esc(x.date)+'</td><td>'+Number(x.hours).toFixed(2)+'</td><td>'+esc(x.status)+'</td><td><button data-ot="'+i+'" data-s="Approved" class="secondary">मंजूर</button> <button data-ot="'+i+'" data-s="Rejected" class="danger">नाकारा</button></td></tr>'))+'</div><div class="panel"><h2>सार्वजनिक / कंपनी सुट्ट्या</h2><form id="holidayForm" class="formrow"><label>सुट्टीचे नाव<input name="name" required></label><label>दिनांक<input name="date" type="date" required></label><label>प्रकार<select name="type"><option>Public Holiday</option><option>Company Holiday</option><option>Weekly Off</option></select></label><button class="primary">सुट्टी जोडा</button></form>'+tbl(['सुट्टी','दिनांक','प्रकार','कृती'],h.holidays.map((x,i)=>'<tr><td>'+esc(x.name)+'</td><td>'+esc(x.date)+'</td><td>'+esc(x.type)+'</td><td><button data-holiday="'+i+'" class="danger">काढा</button></td></tr>'))+'</div>';
 $('otForm').onsubmit=async e=>{e.preventDefault();const x=Object.fromEntries(new FormData(e.target));if(!window.HRMSCore.isValidIsoDate(x.date))return alert('ओव्हरटाइमची तारीख योग्य निवडा.');x.hours=Number(x.hours);if(!Number.isFinite(x.hours)||x.hours<=0||x.hours>24)return alert('ओव्हरटाइम तास ० पेक्षा जास्त आणि २४ पर्यंत असावेत.');if(h.overtime.some(o=>o.employeeId===x.employeeId&&o.date===x.date&&o.status!=='Rejected'))return alert('या दिवशी ओव्हरटाइम नोंद आधीच आहे.');const item={...x,status:'Pending',id:crypto.randomUUID(),createdAt:new Date().toISOString()};h.overtime.push(item);h.approvals.push({id:crypto.randomUUID(),kind:'Overtime',refId:item.id,employeeId:item.employeeId,status:'Pending',createdAt:item.createdAt});await persist();hrmsRender(tab);};
 $('holidayForm').onsubmit=async e=>{e.preventDefault();const x=Object.fromEntries(new FormData(e.target));if(!window.HRMSCore.isValidIsoDate(x.date))return alert('सुट्टीची तारीख योग्य निवडा.');if(h.holidays.some(z=>z.date===x.date))return alert('या दिनांकाची सुट्टी आधीच आहे.');h.holidays.push({...x,id:crypto.randomUUID()});await persist();hrmsRender(tab);};
 root.querySelectorAll('[data-ot]').forEach(btn=>btn.onclick=async()=>{const item=h.overtime[+btn.dataset.ot];const transition=window.HRMSCore.transitionApproval(item.status,btn.dataset.s);if(!transition.ok){alert(transition.error);hrmsRender(tab);return;}item.status=transition.status;item.updatedAt=new Date().toISOString();const approval=h.approvals.find(a=>a.refId===item.id);if(approval){approval.status=item.status;approval.updatedAt=item.updatedAt;}await persist();hrmsRender(tab);});
 root.querySelectorAll('[data-holiday]').forEach(btn=>btn.onclick=async()=>{h.holidays.splice(+btn.dataset.holiday,1);await persist();hrmsRender(tab);});
 }else if(tab==='settings'){
 const x=h.company, users=h.users||(h.users=[]);
 root.innerHTML='<div class="panel zoom-settings"><div class="panelhead"><h2>स्क्रीन झूम</h2></div><p class="muted">Ctrl + माऊस स्क्रोल किंवा खालील बटणे वापरून स्क्रीन मोठी / लहान करा.</p><div class="actions zoom-controls"><button type="button" id="zoomOutBtn" class="secondary">− Zoom Out</button><strong id="zoomValue" class="zoom-value">'+Math.round(appZoomFactor*100)+'%</strong><button type="button" id="zoomResetBtn" class="secondary">100% Reset</button><button type="button" id="zoomInBtn" class="primary">+ Zoom In</button></div></div><div class="panel"><h2>कंपनी प्रोफाइल व नियम</h2><form id="hrForm" class="formrow"><label>कंपनीचे नाव<input name="name" value="'+esc(x.name||'')+'" required></label><label>कंपनीचा लोगो (फोटो)<input name="logo" type="file" accept="image/png,image/jpeg,image/webp"></label><div class="company-logo-preview">'+(x.logoDataUrl?'<img id="companyLogoPreview" src="'+esc(x.logoDataUrl)+'" alt="Company logo" style="width:64px;height:64px;object-fit:contain;border-radius:10px">':'<img id="companyLogoPreview" alt="Company logo" style="display:none;width:64px;height:64px;object-fit:contain;border-radius:10px">')+'</div><label>पत्ता<input name="address" value="'+esc(x.address||'')+'"></label><label>ई-मेल<input name="email" type="email" value="'+esc(x.email||'')+'"></label><label>फोन<input name="phone" value="'+esc(x.phone||'')+'"></label><label>GSTIN / नोंदणी क्रमांक<input name="gstin" value="'+esc(x.gstin||'')+'"></label><label>आर्थिक वर्ष<input name="financialYear" value="'+esc(x.financialYear||'')+'"></label><label>PF दर (%)<input name="pfRate" type="number" min="0" max="100" step=".01" value="'+Number(x.pfRate??12)+'"></label><label>ESI दर (%)<input name="esiRate" type="number" min="0" max="100" step=".01" value="'+Number(x.esiRate??0)+'"></label><label>PT ₹<input name="pt" type="number" min="0" value="'+Number(x.pt||0)+'"></label><label>मासिक कामाचे तास<input name="monthlyHours" type="number" min="1" value="'+Number(x.monthlyHours||208)+'"></label><label>ओव्हरटाइम गुणक<input name="overtimeMultiplier" type="number" min="1" step=".1" value="'+Number(x.overtimeMultiplier||1.5)+'"></label><button class="primary">कंपनी सेटिंग जतन</button></form></div><div class="panel"><h3>विभाग व्यवस्थापन</h3><form id="deptForm" class="formrow"><label>नवीन विभागाचे नाव<input name="department" required></label><button class="primary">विभाग जोडा</button></form>'+tbl(['विभाग'],DEPARTMENTS.map(d=>'<tr><td>'+esc(d)+'</td></tr>'))+'</div><div class="panel"><h3>सॉफ्टवेअर वापरकर्ते व भूमिका</h3><p class="muted">भूमिकेनुसार HRMS मॉड्यूल व मुख्य स्क्रीनचा प्रवेश नियंत्रित केला जातो. वापरकर्त्याला आवश्यक तेवढाच प्रवेश द्या.</p><form id="userForm" class="formrow"><label>वापरकर्त्याचे नाव<input name="name" required></label><label>Login ID<input name="username" required></label><label>भूमिका<select name="role"><option>Admin</option><option>HR</option><option>Manager</option><option>Supervisor</option><option>Employee</option></select></label><label>Supervisor टीम<select name="supervisorId"><option value="">टीम निवडा</option>'+((db.supervisors||[]).map(s=>'<option value="'+esc(s.id)+'">'+esc(s.name)+' · '+esc(s.department)+'</option>').join(''))+'</select></label><label>Password<input name="password" type="password" minlength="8" required></label><label>जोडलेला कर्मचारी (Employee भूमिकेसाठी)<select name="employeeId"><option value="">कर्मचारी निवडा</option>'+opts+'</select></label><button class="primary">वापरकर्ता जोडा</button></form>'+tbl(['नाव','Login ID','भूमिका','स्थिती','कृती'],users.map((u,i)=>'<tr><td>'+esc(u.name)+'</td><td>'+esc(u.username)+'</td><td>'+esc(u.role)+'</td><td>'+esc(u.active===false?'Inactive':'Active')+'</td><td><button type="button" class="secondary" data-user-toggle="'+i+'">'+(u.active===false?'सक्रिय करा':'बंद करा')+'</button></td></tr>'))+'</div>';
 $('zoomOutBtn').onclick=()=>void applyAppZoom(appZoomFactor-.05);
 $('zoomInBtn').onclick=()=>void applyAppZoom(appZoomFactor+.05);
 $('zoomResetBtn').onclick=()=>void applyAppZoom(1);
 const logoInput=$('hrForm').elements.namedItem('logo');
 if(logoInput)logoInput.onchange=()=>{const file=logoInput.files?.[0],preview=$('companyLogoPreview');if(!file||!preview)return;if(!file.type.startsWith('image/'))return alert('कृपया image फाईल निवडा.');if(file.size>2*1024*1024)return alert('लोगो फाईल 2 MB पेक्षा लहान असावी.');const reader=new FileReader();reader.onload=()=>{preview.src=String(reader.result||'');preview.style.display='';};reader.readAsDataURL(file);};
 $('hrForm').onsubmit=async e=>{e.preventDefault();const v=Object.fromEntries(new FormData(e.target));const logoFile=logoInput?.files?.[0];if(logoFile){if(!logoFile.type.startsWith('image/')||logoFile.size>2*1024*1024)return alert('लोगो फाईल image स्वरूपात आणि 2 MB पेक्षा लहान असावी.');v.logoDataUrl=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result||''));reader.onerror=()=>reject(new Error('Logo वाचता आला नाही.'));reader.readAsDataURL(logoFile);});}else v.logoDataUrl=x.logoDataUrl||'';delete v.logo;['pfRate','esiRate','pt','monthlyHours','overtimeMultiplier'].forEach(k=>v[k]=Number(v[k]));v.departments=x.departments||[];h.company=v;await persist();applyCompanyBranding();hrmsRender(tab);};
 $('deptForm').onsubmit=async e=>{e.preventDefault();const d=new FormData(e.target).get('department').trim();if(!d)return;const canonical=canonicalDepartmentName(d);if(DEPARTMENTS.some(v=>canonicalDepartmentName(v)===canonical))return alert('हा विभाग आधीच आहे.');h.company.departments=[...new Set([...(h.company.departments||[]).map(canonicalDepartmentName),canonical])];DEPARTMENTS=[...new Set([...DEPARTMENTS,canonical])];fillDepartmentSelects();await persist();hrmsRender(tab);};
 $('userForm').onsubmit=async e=>{e.preventDefault();const v=Object.fromEntries(new FormData(e.target));if(v.role==='Employee'&&!v.employeeId)return alert('Employee भूमिकेसाठी कर्मचारी नोंद जोडणे आवश्यक आहे.');if(v.role==='Supervisor'&&!v.supervisorId)return alert('Supervisor भूमिकेसाठी टीम निवडणे आवश्यक आहे.');if(users.some(u=>u.username.toLowerCase()===v.username.toLowerCase()))return alert('हा Login ID आधीच वापरात आहे.');const password=v.password;delete v.password;const salt=crypto.randomUUID();const passwordHash=await window.HRMSCore.hashPassword(password,salt);users.push({...v,passwordSalt:salt,passwordHash,passwordAlgorithm:'PBKDF2-SHA256',id:crypto.randomUUID(),active:true,createdAt:new Date().toISOString()});await persist();hrmsRender(tab);};
 root.querySelectorAll('[data-user-toggle]').forEach(btn=>btn.onclick=async()=>{const user=users[+btn.dataset.userToggle];if(!user)return;if(activeHrmsUser?.id===user.id)return alert('सध्या लॉगिन असलेला वापरकर्ता बंद करता येणार नाही.');if(user.role==='Admin'&&user.active!==false&&users.filter(x=>x.role==='Admin'&&x.active!==false).length<=1)return alert('शेवटचा सक्रिय Admin बंद करता येणार नाही.');user.active=user.active===false;await persist();hrmsRender(tab);});

 }
}

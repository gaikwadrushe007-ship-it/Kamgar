let db;
let activeHrmsUser=null;
const HRMS_ROLE_ACCESS={Admin:{views:['dashboard','employees','attendance','import','hrms'],tabs:['payroll','leave','shift','approval','reports','time','self','settings']},HR:{views:['dashboard','employees','attendance','import','hrms'],tabs:['payroll','leave','shift','approval','reports','time','self']},Manager:{views:['dashboard','attendance','employees','hrms'],tabs:['leave','approval','reports','time','self']},Employee:{views:['hrms'],tabs:['self']}};
const DEFAULT_DEPARTMENTS = ['Office Staff','Lonavala Staff','C Vibhag','G Vibhag','F Vibhag','D Vibhag','H Vibhag','विभाग नेमलेला नाही'];
let DEPARTMENTS = [...DEFAULT_DEPARTMENTS];
const DEFAULT_SUPERVISORS = [
  {id:'sup-jagdish-pagare',name:'Jagdish Pagare',department:'Lonavala Staff',sortOrder:0},
  {id:'sup-shivkumar-chandaliya',name:'Shivkumar Chandaliya',department:'C Vibhag',sortOrder:1},
  {id:'sup-dipak-godse',name:'Dipak Godse',department:'C Vibhag',sortOrder:2},
  {id:'sup-dipak-shendge',name:'Dipak Shendge',department:'D Vibhag',sortOrder:3},
  {id:'sup-akash-sajjan',name:'Akash Sajjan',aliases:['Aakash Sajjan'],department:'D Vibhag',sortOrder:4},
  {id:'sup-swapnil-bhandare',name:'Swapnil Bhandare',department:'D Vibhag',sortOrder:5},
  {id:'sup-namdev-waghmare',name:'Namdev Waghmare',department:'F Vibhag',sortOrder:6},
  {id:'sup-prashant-jagtap',name:'Prashant Jagtap',department:'G Vibhag',sortOrder:7},
  {id:'sup-dinesh-waghmare',name:'Dinesh Waghmare',department:'G Vibhag',sortOrder:8},
  {id:'sup-karan-choure',name:'Karan Choure',department:'G Vibhag',sortOrder:9},
  {id:'sup-atul-shinde',name:'Atul Shinde',department:'G Vibhag',sortOrder:10},
  {id:'sup-ravi-adagale',name:'Ravi Adagale',department:'H Vibhag',sortOrder:11},
  {id:'sup-rohidas-pawar',name:'Rohidas Pawar',department:'H Vibhag',sortOrder:12},
  {id:'sup-aadesh-chitnis',name:'Aadesh Chitnis',department:'H Vibhag',sortOrder:13},
  {id:'sup-dayanand-kamble',name:'Dayanand Kamble',department:'H Vibhag',sortOrder:14},
  {id:'sup-sandip-bhosale',name:'Sandip Bhosale',department:'H Vibhag',sortOrder:15}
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
    [normalizePersonName('Office Staff')]:'Office Staff',[normalizePersonName('Office')]:'Office Staff',[normalizePersonName('ऑफिस')]:'Office Staff',[normalizePersonName('ऑफिस स्टाफ')]:'Office Staff',
    [normalizePersonName('Lonavala Staff')]:'Lonavala Staff',[normalizePersonName('Lonavala')]:'Lonavala Staff',[normalizePersonName('लोणावळा')]:'Lonavala Staff',[normalizePersonName('लोणावळा स्टाफ')]:'Lonavala Staff',
    [normalizePersonName('C Vibhag')]:'C Vibhag',[normalizePersonName('C Zone')]:'C Vibhag',[normalizePersonName('C')]:'C Vibhag',[normalizePersonName('सी विभाग')]:'C Vibhag',[normalizePersonName('क प्रभाग')]:'C Vibhag',[normalizePersonName('क विभाग')]:'C Vibhag',
    [normalizePersonName('G Vibhag')]:'G Vibhag',[normalizePersonName('G Zone')]:'G Vibhag',[normalizePersonName('G')]:'G Vibhag',[normalizePersonName('जी विभाग')]:'G Vibhag',[normalizePersonName('ग प्रभाग')]:'G Vibhag',[normalizePersonName('ग विभाग')]:'G Vibhag',
    [normalizePersonName('F Vibhag')]:'F Vibhag',[normalizePersonName('F Zone')]:'F Vibhag',[normalizePersonName('F')]:'F Vibhag',[normalizePersonName('एफ विभाग')]:'F Vibhag',[normalizePersonName('एफ प्रभाग')]:'F Vibhag',[normalizePersonName('फ प्रभाग')]:'F Vibhag',[normalizePersonName('फ विभाग')]:'F Vibhag',
    [normalizePersonName('D Vibhag')]:'D Vibhag',[normalizePersonName('D Zone')]:'D Vibhag',[normalizePersonName('D')]:'D Vibhag',[normalizePersonName('डी विभाग')]:'D Vibhag',[normalizePersonName('ड प्रभाग')]:'D Vibhag',[normalizePersonName('ड विभाग')]:'D Vibhag',
    [normalizePersonName('H Vibhag')]:'H Vibhag',[normalizePersonName('H Zone')]:'H Vibhag',[normalizePersonName('H')]:'H Vibhag',[normalizePersonName('एच विभाग')]:'H Vibhag',[normalizePersonName('ह प्रभाग')]:'H Vibhag',[normalizePersonName('ह विभाग')]:'H Vibhag',
    [normalizePersonName('विभाग नेमलेला नाही')]:'विभाग नेमलेला नाही',[normalizePersonName('Unassigned')]:'विभाग नेमलेला नाही'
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
    const e = {...raw,id:raw.id||crypto.randomUUID(),name:canonicalEmployeeName(String(raw.name||'').trim().replace(/\s+/g,' ')),department:canonicalDepartmentName(raw.department||'')};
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
function show(view) {
  if(activeHrmsUser && !(HRMS_ROLE_ACCESS[activeHrmsUser.role]?.views||[]).includes(view)) return alert('तुमच्या भूमिकेला या विभागाची परवानगी नाही.');
  document.querySelectorAll('.view').forEach(x => x.classList.add('hidden'));
  $(view).classList.remove('hidden');
  document.querySelectorAll('.nav').forEach(x => x.classList.toggle('active', x.dataset.view === view));
  $('pageTitle').textContent = ({dashboard:'डॅशबोर्ड',attendance:'हजेरी नोंद',employees:'कर्मचारी',import:'WhatsApp आयात',hrms:'HR व्यवस्थापन'})[view];
  render();
}
document.querySelectorAll('.nav').forEach(b => b.onclick = () => show(b.dataset.view));
document.querySelectorAll('[data-goto]').forEach(b => b.onclick = () => show(b.dataset.goto));
function table(headers, rows) {
  return rows.length
    ? '<table><thead><tr>' + headers.map(h => '<th>' + h + '</th>').join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table>'
    : '<div class="empty">नोंदी उपलब्ध नाहीत.</div>';
}
const statusMr = s => ({Present:'P',Absent:'A','Half Day':'HD',Leave:'L'}[s] || s);
function supervisorOptions(employee) {
  const list=(db.supervisors||DEFAULT_SUPERVISORS).filter(x=>x.department===(employee.department||'विभाग नेमलेला नाही'));
  if(employee.isSupervisor) return '<option value="'+esc(employee.id)+'" selected>स्वतः सुपरवायझर</option>';
  return '<option value="">टीम निवडा</option>'+list.map(x=>'<option value="'+esc(x.id)+'"'+(employee.supervisorId===x.id?' selected':'')+'>'+esc(x.name)+'</option>').join('');
}
function applyAppearanceSettings() {
  const settings=db?.hrms?.company?.appearance||{},root=document.documentElement;
  const family=settings.fontFamily||'Inter,Arial,sans-serif';
  const size=Math.max(12,Math.min(20,Number(settings.fontSize)||14));
  const accent=/^#[0-9a-f]{6}$/i.test(settings.accentColor||'')?settings.accentColor:'#3987ff';
  document.body.classList.toggle('theme-light',settings.theme==='light');
  root.style.setProperty('--app-font-family',family);
  root.style.setProperty('--app-font-size',size+'px');
  root.style.setProperty('--accent-color',accent);
}
function applyCompanyBranding() {
  const company=db?.hrms?.company||{};
  const name=String(company.name||'').trim();
  const nameNode=$('companyName'),logoNode=$('companyLogo');
  if(nameNode)nameNode.textContent=name||'KAMGAR HAJERI';
  if(logoNode&&company.logoDataUrl)logoNode.src=company.logoDataUrl;
  else if(logoNode)logoNode.src='src/assets/vr-enterprises.jpg';
}
function render() {
  applyCompanyBranding();
  applyAppearanceSettings();
  DEPARTMENTS = [...new Set([...DEFAULT_DEPARTMENTS, ...((db?.hrms?.company?.departments)||[]).map(canonicalDepartmentName), ...(db?.employees || []).map(e => canonicalDepartmentName(e.department || ''))].map(canonicalDepartmentName))];
  if (db?.hrms?.company) db.hrms.company.departments = [...new Set((db.hrms.company.departments || []).map(canonicalDepartmentName))].filter(d => !DEFAULT_DEPARTMENTS.includes(d));
  const todays = db.attendance.filter(a => a.date === today);
  fillDepartmentSelects();
  const selectedDepartment = $('dashboardDepartment')?.value || '';
  const employeeDepartmentFilter = $('employeeListDepartment')?.value || '';
  const departmentTodays = todays.filter(a => !selectedDepartment || (a.department || 'विभाग नेमलेला नाही') === selectedDepartment);
  $('totalEmployees').textContent = db.employees.filter(e => !selectedDepartment || (e.department || 'विभाग नेमलेला नाही') === selectedDepartment).length;
  const attendanceSummary = getDepartmentAttendanceSummary(
    db.employees.filter(e => !selectedDepartment || canonicalDepartmentName(e.department || '') === canonicalDepartmentName(selectedDepartment)),
    departmentTodays
  );
  $('presentToday').textContent = attendanceSummary.present;
  $('absentToday').textContent = attendanceSummary.absent;
  $('totalRecords').textContent = db.attendance.length;
  const searchBox=$('dashboardSearch'),query=String(searchBox?.value||'').trim().toLocaleLowerCase('mr-IN');
  const searchResults=query?db.employees.filter(e=>[e.name,e.department,e.phone].some(v=>String(v||'').toLocaleLowerCase('mr-IN').includes(query))).slice(0,25):[];
  $('dashboardSearchResults').innerHTML=query?table(['कर्मचारी','विभाग','मोबाईल'],searchResults.map(e=>'<tr><td>'+esc(e.name)+'</td><td>'+esc(e.department||'')+'</td><td>'+esc(e.phone||'')+'</td></tr>')):'नाव, विभाग किंवा मोबाईलने कर्मचारी शोधा.';
  if(searchBox)searchBox.oninput=render;
  const pendingLeaves=(db.hrms?.leaves||[]).filter(x=>['Pending','Processing'].includes(x.status)).length;
  const pendingOT=(db.hrms?.overtime||[]).filter(x=>x.status==='Pending').length;
  const departmentEmployees=db.employees.filter(e=>!selectedDepartment||canonicalDepartmentName(e.department||'')===canonicalDepartmentName(selectedDepartment));
  const outstanding=attendanceSummary.outstanding;
  const notices=[];
  if(pendingLeaves)notices.push(pendingLeaves+' रजा अर्ज मंजुरीसाठी प्रलंबित');
  if(pendingOT)notices.push(pendingOT+' ओव्हरटाइम नोंदी मंजुरीसाठी प्रलंबित');
  if(outstanding)notices.push(outstanding+' कर्मचाऱ्यांची आजची हजेरी नोंद बाकी');
  $('dashboardNotifications').innerHTML=notices.length?'<ul>'+notices.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'सध्या प्रलंबित सूचना नाहीत.';
  $('todayList').innerHTML = table(['नाव','विभाग','स्थिती'], departmentTodays.map(a => '<tr><td>' + esc(a.name) + '</td><td>' + esc(a.department || 'विभाग नेमलेला नाही') + '</td><td>' + esc(statusMr(a.status)) + '</td></tr>'));
  const onLeave=(db.hrms?.leaves||[]).filter(item=>item.status==='Approved'&&item.from<=today&&item.to>=today&&(!selectedDepartment||canonicalDepartmentName(db.employees.find(e=>e.id===item.employeeId)?.department||'')===canonicalDepartmentName(selectedDepartment))).length;
  const pendingRequests=pendingLeaves+pendingOT;
  const markedToday=attendanceSummary.present+attendanceSummary.absent;
  const attendancePercent=markedToday?Math.round((attendanceSummary.present/markedToday)*1000)/10:0;
  if($('onLeaveCount'))$('onLeaveCount').textContent=String(onLeave);
  if($('onDutyCount'))$('onDutyCount').textContent=String(attendanceSummary.present);
  if($('pendingRequestsCount'))$('pendingRequestsCount').textContent=String(pendingRequests);
  if($('attendanceRate'))$('attendanceRate').textContent=attendancePercent.toFixed(1)+'%';
  const chartEnd=new Date(today+'T00:00:00');
  const chartDays=Array.from({length:7},(_,index)=>{const date=new Date(chartEnd);date.setDate(date.getDate()-(6-index));return date.toISOString().slice(0,10);});
  const chartValues=chartDays.map(date=>{
    const rows=db.attendance.filter(row=>row.date===date&&(!selectedDepartment||canonicalDepartmentName(row.department||'')===canonicalDepartmentName(selectedDepartment)));
    return {date,present:rows.filter(row=>row.status==='Present').length,absent:rows.filter(row=>row.status==='Absent').length};
  });
  const chartMax=Math.max(1,...chartValues.flatMap(value=>[value.present,value.absent]));
  const chartX=index=>24+index*72,chartY=value=>112-(value/chartMax)*88;
  const presentPoints=chartValues.map((value,index)=>chartX(index)+','+chartY(value.present)).join(' ');
  const absentPoints=chartValues.map((value,index)=>chartX(index)+','+chartY(value.absent)).join(' ');
  if($('attendanceOverviewChart'))$('attendanceOverviewChart').innerHTML='<svg viewBox="0 0 480 142" role="img" aria-label="मागील सात दिवसांची उपस्थिती आणि अनुपस्थिती"><line x1="20" y1="112" x2="460" y2="112" stroke="#405474" stroke-width="1"/><polyline points="'+presentPoints+'" fill="none" stroke="#42a5ff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><polyline points="'+absentPoints+'" fill="none" stroke="#a77bff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'+chartValues.map((value,index)=>'<text x="'+chartX(index)+'" y="133" text-anchor="middle" fill="#8da4c5" font-size="10">'+value.date.slice(5)+'</text><circle cx="'+chartX(index)+'" cy="'+chartY(value.present)+'" r="3.5" fill="#42a5ff"/><circle cx="'+chartX(index)+'" cy="'+chartY(value.absent)+'" r="3.5" fill="#a77bff"/>').join('')+'</svg>';
  const departmentCounts=new Map();
  departmentEmployees.forEach(employee=>{const department=canonicalDepartmentName(employee.department||'');departmentCounts.set(department,(departmentCounts.get(department)||0)+1);});
  const departmentRows=[...departmentCounts.entries()].sort((a,b)=>b[1]-a[1]);
  const chartColors=['#3987ff','#9167ff','#21c5c5','#f3a64a','#e36d9a','#63c78c','#8ba4c8'];
  let degree=0;const segments=departmentRows.map(([name,count],index)=>{const start=degree;degree+=departmentEmployees.length?count/departmentEmployees.length*360:0;return {name,count,color:chartColors[index%chartColors.length],start,end:degree};});
  if($('departmentOverviewChart'))$('departmentOverviewChart').style.background=segments.length?'conic-gradient('+segments.map(x=>x.color+' '+x.start+'deg '+x.end+'deg').join(',')+')':'conic-gradient(#33445f 0deg 360deg)';
  if($('departmentTotal'))$('departmentTotal').textContent=String(departmentEmployees.length);
  if($('departmentOverviewLegend'))$('departmentOverviewLegend').innerHTML=segments.map(x=>'<div><i style="background:'+x.color+'"></i><span>'+esc(x.name)+'</span><strong>'+x.count+'</strong></div>').join('')||'<span class="muted">विभागीय माहिती उपलब्ध नाही.</span>';
  const filter = $('filterDate')?.value;
  const monthFilter = $('dashboardMonth')?.value || '';
  const records = [...db.attendance].filter(a => (!filter || a.date === filter) && (!monthFilter || String(a.date).startsWith(monthFilter)) && (!selectedDepartment || (a.department || 'विभाग नेमलेला नाही') === selectedDepartment)).sort((a,b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name,'mr'));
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
  $('employeeList').innerHTML = employeeDepartmentFilter ? table(['नाव','पद','सुपरवायझरची टीम','पगार (₹/महिना)','विभाग','मोबाईल','आधार (शेवटचे ४ अंक)','कागदपत्रे','कृती'], db.employees.slice().sort((a,b)=>(a.sortOrder??999999)-(b.sortOrder??999999)).filter(e => (e.department || 'विभाग नेमलेला नाही') === employeeDepartmentFilter).map(e =>
    '<tr><td>' + esc(e.name) + '</td><td>' + esc(e.designation||'') + '</td><td><select class="dept-select" data-empsup="' + esc(e.id) + '" ' + (e.isSupervisor?'disabled':'') + '>' + supervisorOptions(e) + '</select></td><td>₹' + Number(e.salary || 0).toLocaleString('en-IN') + '</td><td><select class="dept-select" data-empdept="' + esc(e.id) + '" ' + (e.isSupervisor?'disabled':'') + '>' + departmentOptions(e.department || 'विभाग नेमलेला नाही') + '</select></td><td>' + esc(e.phone || '') + '</td><td>' + esc(e.aadhaar ? '•••• •••• ' + e.aadhaar.slice(-4) : '') + '</td><td>' + (e.documents||[]).map(d=>'<a download="'+esc(d.name)+'" href="'+esc(d.dataUrl)+'">'+esc(d.name)+'</a>').join('<br>') + '</td><td><button class="secondary" data-empedit="' + esc(e.id) + '">बदला</button> <button class="danger" data-del="' + esc(e.id) + '">काढा</button></td></tr>'
  )) : '<div class="empty">कामगारांची यादी पाहण्यासाठी आधी विभाग निवडा.</div>';
  $('supervisorList').innerHTML = table(['सुपरवायझर','विभाग','टीममधील कर्मचारी'], (db.supervisors||DEFAULT_SUPERVISORS).slice().sort((a,b)=>(a.sortOrder??0)-(b.sortOrder??0)).map(s=>'<tr><td>'+esc(s.name)+'</td><td>'+esc(s.department)+'</td><td>'+db.employees.filter(e=>e.supervisorId===s.id&&!e.isSupervisor).length+'</td></tr>'));
  document.querySelectorAll('[data-empsup]').forEach(el=>el.onchange=async()=>{
    const employee=db.employees.find(e=>e.id===el.dataset.empsup);
    if(!employee||employee.isSupervisor)return;
    const supervisor=(db.supervisors||[]).find(x=>x.id===el.value);
    if(el.value&&(!supervisor||supervisor.department!==employee.department))return alert('कर्मचारी आणि सुपरवायझर एकाच विभागात असणे आवश्यक आहे.');
    employee.supervisorId=el.value||null;
    await persist();
  });
  document.querySelectorAll('[data-empdept]').forEach(el => el.onchange = async () => {
    const employee = db.employees.find(e => e.id === el.dataset.empdept);
    if (!employee) return;
    const nextDepartment=canonicalDepartmentName(el.value);
    const duplicate=db.employees.some(e=>e.id!==employee.id&&window.HRMSCore.employeeNameKey(e.name)===window.HRMSCore.employeeNameKey(employee.name)&&canonicalDepartmentName(e.department||'')===nextDepartment);
    if(duplicate){alert('या विभागात या नावाचा कर्मचारी आधीच आहे.');el.value=employee.department;return;}
    employee.department = nextDepartment;
    if(employee.salaryByDepartment&&employee.salaryByDepartment[window.HRMSCore.canonicalDepartmentKey(el.value)]!==undefined) employee.salary=Number(employee.salaryByDepartment[window.HRMSCore.canonicalDepartmentKey(el.value)]||0);
    const assignedSupervisor=(db.supervisors||[]).find(x=>x.id===employee.supervisorId);
    if(assignedSupervisor&&assignedSupervisor.department!==el.value) employee.supervisorId=null;
    // Historical attendance keeps the department recorded on that date.
    await persist();
  });
  document.querySelectorAll('[data-empedit]').forEach(b => b.onclick = () => {
    const employee = db.employees.find(x => x.id === b.dataset.empedit);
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
    const target=db.employees.find(e=>e.id===b.dataset.del);
    if(target?.isSupervisor) return alert('Supervisor ची कायमस्वरूपी नोंद काढता येणार नाही.');
    if (!confirm('हा कर्मचारी यादीतून काढायचा? जुन्या हजेरी नोंदी कायम राहतील.')) return;
    db.employees = db.employees.filter(e => e.id !== b.dataset.del);
    await persist();
  });
  $('employeeNames').innerHTML = db.employees.map(e => '<option value="' + esc(e.name) + '"></option>').join('');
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

function parseAadhaarOcrText(rawText){ return window.HRMSCore.parseAadhaarOcrText(rawText); }

async function runAadhaarOcr(target){
 try{
  const result=await window.attendanceAPI.readAadhaarOcr();
  if(result.canceled)return;
  const {name,aadhaar,mobile,dob,address}=parseAadhaarOcrText(result.text);
  const set=(id,v)=>{if(v&&$(id))$(id).value=v;};
  if(target==='edit'){set('editEmployeeName',name);set('editEmployeeAadhaar',aadhaar);set('editEmployeePhone',mobile);set('editEmployeeDob',dob);set('editEmployeeAddress',address);}
  else{set('empName',name);set('empAadhaar',aadhaar);set('empPhone',mobile);set('empDob',dob);set('empAddress',address);}
  alert('OCR पूर्ण. वाचलेली माहिती तपासूनच जतन करा.\n'+(name?'नाव: '+name+'\n':'')+(aadhaar?'आधार: •••• •••• '+aadhaar.slice(-4)+'\n':'')+(mobile?'मोबाईल: '+mobile+'\n':'')+(dob?'जन्मतारीख: '+dob+'\n':'')+(address?'पत्ता: '+address:'')+(!name&&!aadhaar&&!mobile&&!dob&&!address?'माहिती स्पष्ट वाचता आली नाही. फोटो सरळ व स्पष्ट ठेवा.':''));
 }catch(e){alert('OCR चालवता आला नाही. OCR भाषा मॉडेल उपलब्ध आहे का ते तपासा.');}
}
$('aadhaarOcrAdd').onclick=()=>runAadhaarOcr('add');
$('aadhaarOcrEdit').onclick=()=>runAadhaarOcr('edit');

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
        updated++;
      }else{
        const salary=Number(row.salary||0);
        db.employees.push({id:crypto.randomUUID(),name,phone:row.phone||'',designation:row.designation||'',address:row.address||'',dob:window.HRMSCore.parseDateLine(row.dob)||'',aadhaar:/^\d{12}$/.test(row.aadhaar||'')?row.aadhaar:'',uan:row.uan||'',department,salary,salaryByDepartment:normalizeSalaryByDepartment(row.salaryByDepartment,department,salary),sortOrder:row.sortOrder??row.firstOrder??db.employees.length,supervisorId:row.supervisorId||null,isSupervisor:!!row.isSupervisor,allDays:!!row.allDays});added++;
      }
    }
    const namdevSupervisorId=(db.supervisors||[]).find(x=>window.HRMSCore.employeeNameKey(x.name)===window.HRMSCore.employeeNameKey('Namdev Waghmare'))?.id||'sup-namdev-waghmare';
    const removedRaju=db.employees.filter(employee=>window.HRMSCore.employeeNameKey(employee.name)===window.HRMSCore.employeeNameKey('Raju Jadhav')&&employee.supervisorId===namdevSupervisorId&&!importedKeys.has(window.HRMSCore.employeeNameKey(employee.name))).length;
    db.employees=db.employees.filter(employee=>!(window.HRMSCore.employeeNameKey(employee.name)===window.HRMSCore.employeeNameKey('Raju Jadhav')&&employee.supervisorId===namdevSupervisorId&&!importedKeys.has(window.HRMSCore.employeeNameKey(employee.name))));
    db.employees.forEach((employee,index)=>{if(!importedKeys.has(window.HRMSCore.employeeNameKey(canonicalEmployeeName(employee.name)))) employee.sortOrder=100000+index;});
    migrateAndDeduplicateEmployees();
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
    let matchedEmployee=findEmployeeByName(parsed.name);
    if(!matchedEmployee){
      const parsedKey=window.HRMSCore.employeeNameKey(parsed.name);
      const candidates=db.employees.filter(e=>window.HRMSCore.employeeNameKey(e.name)===parsedKey);
      if(candidates.length){
        invalid.push(item.number+'. '+item.line+' (एकाच नावाचे अनेक कर्मचारी आहेत; नोंद तपासा)');
        continue;
      }
      const selectedDepartment=canonicalDepartmentName($('importDepartment').value||'');
      if(!selectedDepartment||selectedDepartment==='विभाग नेमलेला नाही'){
        invalid.push(item.number+'. '+item.line+' (नवीन नावासाठी विभाग निवडा)');
        continue;
      }
      matchedEmployee=ensureEmployee(parsed.name,selectedDepartment);
      if(!matchedEmployee){
        invalid.push(item.number+'. '+item.line+' (कर्मचारी नोंद तयार करता आली नाही)');
        continue;
      }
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
  db.hrms = {leaves:[],shifts:[],payroll:[],approvals:[],overtime:[],holidays:[],users:[],company:{pfRate:12,esiRate:0,pt:0},...(db.hrms||{})};
  $('dashboardMonth').value = today.slice(0,7);
  await window.attendanceAPI.save(db);
  $('today').textContent = new Date().toLocaleDateString('mr-IN',{dateStyle:'full'});
  hrmsInit();
  $('attDate').value = today; $('importDate').value = today; render();
  window.__APP_READY=true;
})();

// GreyHR-inspired offline HRMS extension
function hrmsInit(){
 db.hrms={leaves:[],shifts:[],payroll:[],approvals:[],overtime:[],holidays:[],users:[],company:{pfRate:12,esiRate:0,pt:0},...(db.hrms||{})};
 DEPARTMENTS=[...new Set([...DEFAULT_DEPARTMENTS,...(Array.isArray(db.hrms.company.departments)?db.hrms.company.departments:[]),...(Array.isArray(db.employees)?db.employees.map(e=>e.department||''):[])].map(x=>String(x||'').trim()).filter(Boolean))];
 fillDepartmentSelects();
 const nav=document.querySelector('.sidebar nav');
 if(nav&&!document.querySelector('[data-view="hrms"]')){
  const b=document.createElement('button');b.className='nav';b.dataset.view='hrms';b.textContent='▣ HR व्यवस्थापन';nav.appendChild(b);b.onclick=()=>show('hrms');
 }
 if(!$('hrms')){const s=document.createElement('section');s.id='hrms';s.className='view hidden';s.innerHTML='<div class="panel"><h2>HR व्यवस्थापन</h2><div class="actions" id="hrTabs"><button class="secondary" data-hr="payroll">पगार</button><button class="secondary" data-hr="leave">रजा</button><button class="secondary" data-hr="shift">शिफ्ट</button><button class="secondary" data-hr="approval">मंजुरी</button><button class="secondary" data-hr="reports">रिपोर्ट</button><button class="secondary" data-hr="time">ओव्हरटाइम / सुट्ट्या</button><button class="secondary" data-hr="self">कर्मचारी पोर्टल</button><button class="secondary" data-hr="settings">सेटिंग्ज</button></div></div><div id="hrContent"></div>';document.querySelector('main').insertBefore(s,document.querySelector('footer'));}
 document.querySelectorAll('[data-hr]').forEach(b=>b.onclick=()=>{if(activeHrmsUser&&!(HRMS_ROLE_ACCESS[activeHrmsUser.role]?.tabs||[]).includes(b.dataset.hr))return alert('या HRMS मॉड्यूलची परवानगी नाही.');hrmsRender(b.dataset.hr);});
 if(!document.getElementById('hrmsLoginGate')&&db.hrms.users?.length){
  const gate=document.createElement('div');gate.id='hrmsLoginGate';gate.style.cssText='position:fixed;inset:0;z-index:99999;background:#080d1b;display:flex;align-items:center;justify-content:center;padding:24px';
  gate.innerHTML='<div class="panel" style="width:min(440px,95vw)"><h2>VR Enterprises · सुरक्षित लॉगिन</h2><p>सॉफ्टवेअर वापरण्यासाठी तुमचा Login ID आणि Password भरा.</p><form id="hrmsLoginForm" class="formrow"><label>Login ID<input name="username" required autocomplete="username"></label><label>Password<input name="password" type="password" required autocomplete="current-password"></label><button class="primary">लॉगिन</button></form><div id="hrmsLoginError" class="muted"></div></div>';
  document.body.appendChild(gate);
  const digest=async(salt,pwd)=>{const v=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(salt+':'+pwd));return [...new Uint8Array(v)].map(n=>n.toString(16).padStart(2,'0')).join('');};
  $('hrmsLoginForm').onsubmit=async e=>{e.preventDefault();const v=Object.fromEntries(new FormData(e.target));const u=db.hrms.users.find(x=>x.username.toLowerCase()===v.username.toLowerCase()&&x.active!==false);if(!u||!u.passwordHash||!u.passwordSalt||await digest(u.passwordSalt,v.password)!==u.passwordHash)return $('hrmsLoginError').textContent='Login ID किंवा Password चुकीचा आहे.';activeHrmsUser={id:u.id,name:u.name,role:u.role,employeeId:u.employeeId||null};gate.remove();applyHrmsPermissions();const allowed=HRMS_ROLE_ACCESS[u.role]||HRMS_ROLE_ACCESS.Employee;hrmsRender(allowed.tabs[0]||'self');show(allowed.views[0]||'hrms');};
 }
 if(!db.hrms.users?.length)activeHrmsUser={id:'local-admin',name:'Administrator',role:'Admin'};
 applyHrmsPermissions();
 hrmsRender('leave');
}
function applyHrmsPermissions(){
 const role=activeHrmsUser?.role||'Admin', access=HRMS_ROLE_ACCESS[role]||HRMS_ROLE_ACCESS.Employee;
 document.querySelectorAll('.sidebar .nav').forEach(b=>{b.style.display=access.views.includes(b.dataset.view)?'':'none';});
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
 root.innerHTML='<div class="panel"><h2>मासिक पेरोल प्रक्रिया</h2><p class="muted">PF गणना gross वेतनावर आधारित आहे. लागू PF वेतनमर्यादा/कायदेशीर पात्रता कंपनीने तपासून PF Wage निश्चित करावा. PT व आगाऊ कपात PF Wage बदलत नाहीत.</p><form id="hrForm" class="formrow"><label>कर्मचारी<select name="employeeId" id="payEmployee" required>'+opts+'</select></label><label>महिना<input name="month" type="month" value="'+today.slice(0,7)+'" required></label><label>महिन्याचे एकूण दिवस<input name="monthDays" type="number" min="1" max="31" value="'+new Date(Number(today.slice(0,4)),Number(today.slice(5,7)),0).getDate()+'" required></label><label>पगाराचे दिवस<input name="paidDays" type="number" min="0" max="31" value="'+new Date(Number(today.slice(0,4)),Number(today.slice(5,7)),0).getDate()+'" required></label><label>मासिक Gross Salary ₹<input name="gross" type="number" min="0" step=".01" required></label><label>मंजूर OT तास<input name="overtimeHours" id="payOtHours" type="number" readonly value="0"></label><label>OT रक्कम ₹<input name="overtimePay" id="payOtPay" type="number" readonly value="0"></label><label>PF Wage ₹<input name="pfWage" type="number" min="0" step=".01" required></label><label>PF (%)<input name="pfRate" type="number" min="0" max="100" step=".01" value="'+Number(h.company.pfRate??12)+'"></label><label>PF ₹<input name="pf" type="number" min="0" step=".01" value="0"></label><label>ESI दर (%)<input name="esiRate" type="number" min="0" max="100" step=".01" value="'+Number(h.company.esiRate||0)+'"></label><label>ESI ₹<input name="esi" type="number" min="0" step=".01" value="0"></label><label>PT ₹<input name="pt" type="number" min="0" value="'+Number(h.company.pt||0)+'"></label><label>मागील शिल्लक Advance ₹<input name="oldAdvance" type="number" min="0" step=".01" value="0"></label><label>नवीन Advance ₹<input name="advance" type="number" min="0" step=".01" value="0"></label><label>Advance कपात ₹<input name="advanceCut" type="number" min="0" step=".01" value="0"></label><label>इतर कपात ₹<input name="other" type="number" min="0" step=".01" value="0"></label><button class="primary">पगार जतन व गणना</button></form></div><div class="panel"><h2>पगार पत्रक व Advance Ledger</h2>'+tbl(['कर्मचारी','महिना','Gross','PF Wage','PF','PT','जुना Advance','नवीन Advance','कपात','शिल्लक','Net Pay','कृती'],h.payroll.map((x,i)=>'<tr><td>'+esc(emp(x.employeeId))+'</td><td>'+esc(x.month)+'</td><td>'+Number(x.gross).toFixed(2)+'</td><td>'+Number(x.pfWage??x.gross).toFixed(2)+'</td><td>'+Number(x.pf).toFixed(2)+'</td><td>'+Number(x.pt).toFixed(2)+'</td><td>'+Number(x.oldAdvance||0).toFixed(2)+'</td><td>'+Number(x.advance||0).toFixed(2)+'</td><td>'+Number(x.advanceCut||0).toFixed(2)+'</td><td>'+Number(x.remainingAdvance||0).toFixed(2)+'</td><td><b>'+Number(x.net).toFixed(2)+'</b></td><td><button class="secondary" data-slip="'+i+'">Print</button> <button class="secondary" data-edit-pay="'+i+'">Edit</button> <button class="danger" data-delete-pay="'+i+'">Delete</button></td></tr>'))+'<button id="hrCsv" class="secondary">ECR / पेरोल CSV डाउनलोड</button><button id="hrExcel" class="primary">HRMS Excel डाउनलोड</button></div>';
 const updatePayrollOT=()=>{const id=$('payEmployee').value,month=$('hrForm').elements.month.value;const hours=(h.overtime||[]).filter(o=>o.employeeId===id&&String(o.date||'').startsWith(month)&&o.status==='Approved').reduce((s,o)=>s+Number(o.hours||0),0);const empRec=db.employees.find(z=>z.id===id)||{};const hourly=Number(empRec.salary||0)/Math.max(1,Number(h.company.monthlyHours||208));$('payOtHours').value=hours.toFixed(2);$('payOtPay').value=(hourly*Number(h.company.overtimeMultiplier||1.5)*hours).toFixed(2);};
 $('payEmployee').onchange=e=>{const old=previousAdvance(e.target.value,$('hrForm').elements.month.value),employee=db.employees.find(z=>z.id===e.target.value)||{},salary=Number(employee.salary||0);$('hrForm').elements.oldAdvance.value=old;$('hrForm').elements.advanceCut.value=0;$('hrForm').elements.gross.value=salary;$('hrForm').elements.pfWage.value=salary;$('hrForm').elements.pf.value=0;updatePayrollOT();};
 $('payEmployee').dispatchEvent(new Event('change'));
 $('hrForm').elements.month.onchange=()=>{const [year,month]=String($('hrForm').elements.month.value||'').split('-').map(Number);if(year&&month){const previousDays=Number($('hrForm').elements.monthDays.value),previousPaid=Number($('hrForm').elements.paidDays.value),days=new Date(year,month,0).getDate();$('hrForm').elements.monthDays.value=days;if(previousPaid===previousDays||previousPaid>days)$('hrForm').elements.paidDays.value=days;}const employeeId=$('payEmployee').value;$('hrForm').elements.oldAdvance.value=previousAdvance(employeeId,$('hrForm').elements.month.value);updatePayrollOT();};
 let editingPayrollId=null;
 $('hrForm').onsubmit=async e=>{e.preventDefault();const result=calculatePayroll(Object.fromEntries(new FormData(e.target)));if(result.error)return alert(result.error);const x=result.value;x.uan=db.employees.find(e=>e.id===x.employeeId)?.uan||'';if(h.payroll.some(p=>p.employeeId===x.employeeId&&p.month===x.month&&p.id!==editingPayrollId))return alert('या कर्मचाऱ्याचा या महिन्याचा पगार आधीच तयार आहे.');if(editingPayrollId){const index=h.payroll.findIndex(p=>p.id===editingPayrollId);if(index<0)return alert('पगार नोंद सापडली नाही.');h.payroll[index]={...h.payroll[index],...x,updatedAt:new Date().toISOString()};editingPayrollId=null;}else h.payroll.push({...x,id:crypto.randomUUID(),createdAt:new Date().toISOString()});await persist();hrmsRender(tab);};
 root.querySelectorAll('[data-edit-pay]').forEach(btn=>btn.onclick=()=>{const x=h.payroll[+btn.dataset.editPay];if(!x)return;editingPayrollId=x.id;for(const [key,value] of Object.entries(x)){const field=$('hrForm').elements.namedItem(key);if(field&&field.type!=='button'){const formValue=key==='gross'?(x.grossMonthly??value):key==='pfWage'?(x.pfWageMonthly??value):value;field.value=formValue??'';}}$('hrForm').scrollIntoView({behavior:'smooth',block:'center'});});
 root.querySelectorAll('[data-delete-pay]').forEach(btn=>btn.onclick=async()=>{const x=h.payroll[+btn.dataset.deletePay];if(!x||!confirm(emp(x.employeeId)+' '+x.month+' पगार नोंद कायमची काढायची?'))return;if(editingPayrollId===x.id)editingPayrollId=null;h.payroll.splice(+btn.dataset.deletePay,1);await persist();hrmsRender(tab);});
 $('hrExcel').onclick=async()=>{try{const result=await window.attendanceAPI.exportHrmsExcel(db);if(!result.canceled)alert('HRMS Excel अहवाल जतन झाला.');}catch(err){alert('Excel तयार करता आला नाही: '+(err.message||'त्रुटी'));}};
 $('hrCsv').onclick=()=>{const rows=[['UAN','Employee','Month','Gross Wages','PF Wage','Employee PF','ESI','PT','Advance Cut','Net Pay','Advance Balance'],...h.payroll.map(x=>[x.uan||'',emp(x.employeeId),x.month,x.gross,x.pfWage??x.gross,x.pf,x.esi,x.pt,x.advanceCut,x.net,x.remainingAdvance])];const csv=String.fromCharCode(65279)+rows.map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\n');const u=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=u;a.download='Payroll-ECR-'+today+'.csv';a.click();URL.revokeObjectURL(u);};
 root.querySelectorAll('[data-slip]').forEach(btn=>btn.onclick=()=>{const x=h.payroll[+btn.dataset.slip];const w=window.open('','_blank');if(!w)return alert('Print विंडो उघडता आली नाही.');w.document.write('<html><meta charset="utf-8"><title>Payslip</title><style>body{font:14px Arial;padding:30px}table{width:100%;border-collapse:collapse}td,th{border:1px solid #aaa;padding:9px}</style><h2>'+esc(h.company.name||'Company')+'</h2><h3>Salary Slip / पगारपत्रक</h3><p>'+esc(emp(x.employeeId))+' | '+esc(x.month)+'</p><table>'+[['Gross Salary',x.gross],['Approved Overtime',x.overtimePay],['PF Wage',x.pfWage??x.gross],['PF',x.pf],['ESI',x.esi],['PT',x.pt],['Old Advance',x.oldAdvance],['New Advance',x.advance],['Advance Cut',x.advanceCut],['Other',x.other],['Remaining Advance',x.remainingAdvance],['Net Pay',x.net]].map(v=>'<tr><td>'+v[0]+'</td><td>₹'+Number(v[1]||0).toFixed(2)+'</td></tr>').join('')+'</table><p>Created by V R Enterprises</p></html>');w.document.close();w.focus();w.print();});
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
  const monthlyAttendance=new Map();
  for(const record of ownAttendance){
   const month=String(record.date||'').slice(0,7);if(!/^\\d{4}-\\d{2}$/.test(month))continue;
   const row=monthlyAttendance.get(month)||{present:0,absent:0,half:0,leave:0};
   if(record.status==='Present')row.present++;
   else if(record.status==='Absent')row.absent++;
   else if(record.status==='Half Day')row.half++;
   else if(record.status==='Leave')row.leave++;
   monthlyAttendance.set(month,row);
  }
  root.innerHTML += '<div class="panel"><h3>मासिक उपस्थिती सारांश</h3>'+tbl(['महिना','Present','Absent','Half Day','Leave','Paid Days'],[...monthlyAttendance.entries()].sort((a,b)=>b[0].localeCompare(a[0])).map(([month,row])=>'<tr><td>'+esc(month)+'</td><td>'+row.present+'</td><td>'+row.absent+'</td><td>'+row.half+'</td><td>'+row.leave+'</td><td>'+(row.present+row.half*.5)+'</td></tr>'))+'</div>';
  root.innerHTML += '<div class="panel"><h3>नवीन रजा अर्ज</h3><form id="employeeLeaveRequest" class="formrow"><label>रजेचा प्रकार<select name="type"><option>Casual Leave</option><option>Sick Leave</option><option>Paid Leave</option><option>Unpaid Leave</option></select></label><label>सुरुवातीची तारीख<input name="from" type="date" required></label><label>शेवटची तारीख<input name="to" type="date" required></label><label>कारण<input name="reason" maxlength="300" required></label><button class="primary">रजा मंजुरीसाठी पाठवा</button></form><div id="employeeLeaveResult" class="muted"></div></div>';
  $('employeeLeaveRequest').onsubmit=async e=>{
   e.preventDefault();
   const values=Object.fromEntries(new FormData(e.target));
   const request={id:crypto.randomUUID(),employeeId:own.id,type:values.type,from:values.from,to:values.to,reason:values.reason.trim(),status:'Pending',createdAt:new Date().toISOString()};
   if(!window.HRMSCore.isValidIsoDate(request.from)||!window.HRMSCore.isValidIsoDate(request.to)||request.to<request.from)return $('employeeLeaveResult').textContent='रजेच्या तारखा तपासा.';
   if(window.HRMSCore.hasLeaveOverlap(h.leaves,request))return $('employeeLeaveResult').textContent='या कालावधीत आधीच रजा अर्ज आहे किंवा तारीख चुकीची आहे.';
   request.days=window.HRMSCore.leaveDaysInYear(request.from,request.to,Number(request.from.slice(0,4)));
   h.leaves.push(request);
   h.approvals=h.approvals||[];
   h.approvals.push({id:crypto.randomUUID(),kind:'Leave',employeeId:own.id,refId:request.id,status:'Pending',createdAt:request.createdAt,updatedAt:request.createdAt});
   await persist();
   hrmsRender(tab);
  };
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
 root.innerHTML='<div class="panel"><h2>कंपनी प्रोफाइल व नियम</h2><form id="hrForm" class="formrow"><label>कंपनीचे नाव<input name="name" value="'+esc(x.name||'')+'" required></label><label>पत्ता<input name="address" value="'+esc(x.address||'')+'"></label><label>ई-मेल<input name="email" type="email" value="'+esc(x.email||'')+'"></label><label>फोन<input name="phone" value="'+esc(x.phone||'')+'"></label><label>GSTIN / नोंदणी क्रमांक<input name="gstin" value="'+esc(x.gstin||'')+'"></label><label>आर्थिक वर्ष<input name="financialYear" value="'+esc(x.financialYear||'')+'"></label><label>PF दर (%)<input name="pfRate" type="number" min="0" max="100" step=".01" value="'+Number(x.pfRate??12)+'"></label><label>ESI दर (%)<input name="esiRate" type="number" min="0" max="100" step=".01" value="'+Number(x.esiRate??0)+'"></label><label>PT ₹<input name="pt" type="number" min="0" value="'+Number(x.pt||0)+'"></label><label>मासिक कामाचे तास<input name="monthlyHours" type="number" min="1" value="'+Number(x.monthlyHours||208)+'"></label><label>ओव्हरटाइम गुणक<input name="overtimeMultiplier" type="number" min="1" step=".1" value="'+Number(x.overtimeMultiplier||1.5)+'"></label><button class="primary">कंपनी सेटिंग जतन</button></form></div><div class="panel"><h3>विभाग व्यवस्थापन</h3><form id="deptForm" class="formrow"><label>नवीन विभागाचे नाव<input name="department" required></label><button class="primary">विभाग जोडा</button></form>'+tbl(['विभाग'],DEPARTMENTS.map(d=>'<tr><td>'+esc(d)+'</td></tr>'))+'</div><div class="panel"><h3>सॉफ्टवेअर वापरकर्ते व भूमिका</h3><p class="muted">भूमिकेनुसार HRMS मॉड्यूल व मुख्य स्क्रीनचा प्रवेश नियंत्रित केला जातो. वापरकर्त्याला आवश्यक तेवढाच प्रवेश द्या.</p><form id="userForm" class="formrow"><label>वापरकर्त्याचे नाव<input name="name" required></label><label>Login ID<input name="username" required></label><label>भूमिका<select name="role"><option>Admin</option><option>HR</option><option>Manager</option><option>Employee</option></select></label><label>Password<input name="password" type="password" minlength="8" required></label><label>जोडलेला कर्मचारी (Employee भूमिकेसाठी)<select name="employeeId"><option value="">कर्मचारी निवडा</option>'+opts+'</select></label><button class="primary">वापरकर्ता जोडा</button></form>'+tbl(['नाव','Login ID','भूमिका','स्थिती','कृती'],users.map((u,i)=>'<tr><td>'+esc(u.name)+'</td><td>'+esc(u.username)+'</td><td>'+esc(u.role)+'</td><td>'+esc(u.active===false?'Inactive':'Active')+'</td><td><button type="button" class="secondary" data-user-toggle="'+i+'">'+(u.active===false?'सक्रिय करा':'बंद करा')+'</button></td></tr>'))+'</div>';
 root.innerHTML += '<div class="panel"><h3>कंपनीचा लोगो</h3><form id="companyLogoForm" class="formrow"><label>लोगो निवडा<input name="logo" type="file" accept="image/png,image/jpeg,image/webp" required></label><button class="secondary">लोगो जतन करा</button></form></div><div class="panel"><h3>ॲप दिसण्याच्या सेटिंग्ज</h3><form id="appearanceForm" class="formrow"><label>Font निवडा<select name="fontFamily"><option value="Inter,Arial,sans-serif">Inter</option><option value="Arial,sans-serif">Arial</option><option value="Mukta,Arial,sans-serif">Mukta</option><option value="Noto Sans Devanagari,Arial,sans-serif">Noto Sans Devanagari</option><option value="Tiro Devanagari Marathi,serif">Tiro Devanagari Marathi</option></select></label><label>Font Size<input name="fontSize" type="range" min="12" max="20" step="1" value="14"></label><label>Theme<select name="theme"><option value="dark">Dark</option><option value="light">Light</option></select></label><label>मुख्य रंग<input name="accentColor" type="color" value="#3987ff"></label><button class="primary">दिसण्याच्या सेटिंग्ज जतन करा</button></form></div>';
 root.innerHTML += addition;
 const appearance=h.company.appearance||{};
 const appearanceForm=$('appearanceForm');
 if(appearanceForm){
  appearanceForm.elements.fontFamily.value=appearance.fontFamily||'Inter,Arial,sans-serif';
  appearanceForm.elements.fontSize.value=String(appearance.fontSize||14);
  appearanceForm.elements.theme.value=appearance.theme||'dark';
  appearanceForm.elements.accentColor.value=appearance.accentColor||'#3987ff';
  appearanceForm.onsubmit=async e=>{
   e.preventDefault();const v=Object.fromEntries(new FormData(e.target));
   h.company.appearance={fontFamily:v.fontFamily,fontSize:Number(v.fontSize),theme:v.theme,accentColor:v.accentColor};
   applyAppearanceSettings();await persist();hrmsRender(tab);
  };
 }
 const logoForm=$('companyLogoForm');
 if(logoForm)logoForm.onsubmit=async e=>{
  e.preventDefault();const file=logoForm.elements.logo.files[0];if(!file)return;
  if(file.size>2*1024*1024)return alert('लोगो फाईल 2 MB पेक्षा लहान असावी.');
  const reader=new FileReader();reader.onload=async()=>{h.company.logoDataUrl=String(reader.result||'');await persist();applyCompanyBranding();hrmsRender(tab);};
  reader.readAsDataURL(file);
 };
 applyAppearanceSettings();
 root.insertAdjacentHTML('beforeend','<div class="panel"><h3>विभाग / प्रभागाचे नाव बदला</h3><form id="renameDepartmentForm" class="formrow"><label>जुने नाव<select name="oldDepartment" required>'+DEPARTMENTS.map(d=>'<option value="'+esc(d)+'">'+esc(d)+'</option>').join('')+'</select></label><label>नवीन नाव<input name="newDepartment" maxlength="80" required></label><button class="secondary">विभागाचे नाव बदला</button></form><p class="muted">नाव बदलताना कर्मचारी, हजेरी आणि सुपरवायझरच्या नोंदीही त्याच विभागाशी जोडलेल्या राहतील.</p></div>');
 const renameDepartmentForm=$('renameDepartmentForm');
 if(renameDepartmentForm)renameDepartmentForm.onsubmit=async e=>{
  e.preventDefault();const v=Object.fromEntries(new FormData(e.target));
  const oldName=canonicalDepartmentName(v.oldDepartment),newName=canonicalDepartmentName(v.newDepartment);
  if(!newName||oldName===newName)return alert('नवीन विभागाचे वेगळे नाव द्या.');
  if(DEPARTMENTS.some(d=>canonicalDepartmentName(d)===newName))return alert('या नावाचा विभाग आधीच उपलब्ध आहे.');
  db.employees.forEach(employee=>{if(canonicalDepartmentName(employee.department)===oldName)employee.department=newName;});
  db.attendance.forEach(record=>{if(canonicalDepartmentName(record.department)===oldName)record.department=newName;});
  (db.supervisors||[]).forEach(supervisor=>{if(canonicalDepartmentName(supervisor.department)===oldName)supervisor.department=newName;});
  h.company.departments=[...new Set([...(h.company.departments||[]).map(d=>canonicalDepartmentName(d)===oldName?newName:canonicalDepartmentName(d))])];
  await persist();render();hrmsRender(tab);
 };
 $('hrForm').onsubmit=async e=>{e.preventDefault();const v=Object.fromEntries(new FormData(e.target));['pfRate','esiRate','pt','monthlyHours','overtimeMultiplier'].forEach(k=>v[k]=Number(v[k]));v.departments=x.departments||[];h.company={...x,...v};await persist();applyCompanyBranding();applyAppearanceSettings();hrmsRender(tab);};
 $('deptForm').onsubmit=async e=>{e.preventDefault();const d=new FormData(e.target).get('department').trim();if(!d)return;const canonical=canonicalDepartmentName(d);if(DEPARTMENTS.some(v=>canonicalDepartmentName(v)===canonical))return alert('हा विभाग आधीच आहे.');h.company.departments=[...new Set([...(h.company.departments||[]).map(canonicalDepartmentName),canonical])];DEPARTMENTS=[...new Set([...DEPARTMENTS,canonical])];fillDepartmentSelects();await persist();hrmsRender(tab);};
 $('userForm').onsubmit=async e=>{e.preventDefault();const v=Object.fromEntries(new FormData(e.target));if(v.role==='Employee'&&!v.employeeId)return alert('Employee भूमिकेसाठी कर्मचारी नोंद जोडणे आवश्यक आहे.');if(users.some(u=>u.username.toLowerCase()===v.username.toLowerCase()))return alert('हा Login ID आधीच वापरात आहे.');const password=v.password;delete v.password;const salt=crypto.randomUUID();const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(salt+':'+password));const passwordHash=[...new Uint8Array(digest)].map(n=>n.toString(16).padStart(2,'0')).join('');users.push({...v,passwordSalt:salt,passwordHash,id:crypto.randomUUID(),active:true,createdAt:new Date().toISOString()});await persist();hrmsRender(tab);};
 root.querySelectorAll('[data-user-toggle]').forEach(btn=>btn.onclick=async()=>{const user=users[+btn.dataset.userToggle];if(!user)return;if(activeHrmsUser?.id===user.id)return alert('सध्या लॉगिन असलेला वापरकर्ता बंद करता येणार नाही.');if(user.role==='Admin'&&user.active!==false&&users.filter(x=>x.role==='Admin'&&x.active!==false).length<=1)return alert('शेवटचा सक्रिय Admin बंद करता येणार नाही.');user.active=user.active===false;await persist();hrmsRender(tab);});

 }
}

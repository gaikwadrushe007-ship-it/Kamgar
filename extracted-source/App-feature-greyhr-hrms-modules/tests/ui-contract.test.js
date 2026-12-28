const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const root=path.join(__dirname,'..');const html=fs.readFileSync(path.join(root,'index.html'),'utf8');const renderer=fs.readFileSync(path.join(root,'renderer.js'),'utf8');const main=fs.readFileSync(path.join(root,'main.js'),'utf8');const preload=fs.readFileSync(path.join(root,'preload.js'),'utf8');const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'));const css=fs.readFileSync(path.join(root,'styles.css'),'utf8');
test('HRMS core loads before renderer and is packaged',()=>{assert.ok(html.indexOf('src/hrms-core.js')>=0);assert.ok(html.indexOf('src/hrms-core.js')<html.indexOf('renderer.js'));assert.ok(pkg.build.files.includes('src/hrms-core.js'));});
test('employee and dashboard controls are wired in the UI',()=>{for(const id of ['dashboardSearch','dashboardSearchResults','dashboardNotifications','empDesignation','editEmployeeDesignation'])assert.ok(html.includes('id="'+id+'"'),id);assert.ok(renderer.includes("searchBox.oninput=render"));assert.ok(renderer.includes("employee.designation = $('editEmployeeDesignation').value.trim()"));});
test('WhatsApp import uses roster matching and has no manual department picker',()=>{const start=html.indexOf('id="import"'),end=html.indexOf('</section>',start);const importView=html.slice(start,end);assert.ok(importView.includes('parseWhatsApp'));assert.ok(!importView.includes('importDepartment'));assert.match(renderer,/findEmployeeByName\(name,\s*department\)/);});
test('print, export, approvals and self-service handlers are present',()=>{for(const token of ["$('hrReportPrint').onclick","$('hrReportCsv').onclick","$('hrExcel').onclick","$('hrCsv').onclick","window.HRMSCore.transitionApproval","if(activeHrmsUser?.role==='Employee')"])assert.ok(renderer.includes(token),token);});
test('creator credit is exact and aligned right',()=>{assert.ok(html.includes('Created by VR Enterprises'));assert.ok(css.includes('.creator-credit{display:block'));assert.ok(css.includes('text-align:right'));});

test('monthly attendance export creates exactly two sheets with the requested columns',()=>{
 const start=main.indexOf('async function buildExcel'),end=main.indexOf('function createWindow',start),block=main.slice(start,end);
 assert.equal((block.match(/workbook\.addWorksheet\(/g)||[]).length,2);
 assert.ok(block.includes("'विभाग'"));
 assert.ok(block.includes("'मासिक पगार'"));
 assert.ok(block.includes("'पेमेंट'"));
 assert.ok(block.includes("'एकूण दिवस'"));
});
test('employee template download matches the employee Excel import columns',()=>{
 assert.ok(html.includes('id="downloadEmployeeTemplate"'));
 assert.ok(renderer.includes('attendanceAPI.downloadEmployeeTemplate'));
 assert.ok(main.includes("ipcMain.handle('employees:templateExcel'"));
 assert.ok(main.includes('Name of theEmployees'));
 assert.ok(main.includes('Monthly Gross A'));
 assert.ok(main.includes('Prabhag'));
 assert.ok(main.includes('ESIC Gross Wages'));
 assert.ok(main.includes('31'));
});
test('zoom is available through Ctrl+wheel and persistent settings controls',()=>{
 assert.ok(renderer.includes('event.ctrlKey'));
 assert.ok(renderer.includes('zoomOutBtn'));
 assert.ok(renderer.includes('zoomInBtn'));
 assert.ok(renderer.includes('zoomResetBtn'));
 assert.ok(preload.includes('setZoom'));
 assert.ok(main.includes("ipcMain.handle('window:setZoom'"));
 assert.ok(css.includes('.zoom-settings'));
});
test('main navigation exposes direct salary and settings screens',()=>{
 assert.ok(html.includes('data-hr-tab="payroll"'));
 assert.ok(html.includes('data-hr-tab="settings"'));
 assert.ok(renderer.includes("hrmsRender(hrTab)"));
});

test('salary slip prints as a half-page A4 with a stamp area and no employee photo',()=>{
 assert.ok(renderer.includes('@page{size:A4 portrait;margin:0}'));
 assert.ok(renderer.includes('.slip{height:143mm'));
 assert.ok(renderer.includes('class="stamp"'));
 assert.ok(renderer.includes('class="sign"'));
});
test('company branding comes from saved company profile',()=>{
 assert.ok(html.includes('id="companyBrandName"'));
 assert.ok(html.includes('id="companyBrandLogo"'));
 assert.ok(!html.includes('src="src/assets/vr-enterprises.jpg"'));
 assert.ok(renderer.includes('function applyCompanyBranding()'));
 assert.ok(renderer.includes('name="logo" type="file"'));
});
test('dashboard shows monthly department P A HD and total days',()=>{
 assert.ok(html.includes('id="dashboardMonthlySummary"'));
 assert.ok(renderer.includes("table(['कर्मचारी','A','P','HD','Total Days']"));
});

test('PF wage ceiling uses revised 25000 limit and allows documented higher-wage continuation',()=>{
 assert.ok(renderer.includes('pfWageCeiling:25000'));
 assert.ok(renderer.includes('Math.min(Number(payrollInput.pfWage||0),Number(h.company.pfWageCeiling||25000))'));
 assert.ok(renderer.includes('higherPfWageInput.onchange'));
});

test('PF wage applies the 50 percent allowance rule to entered salary components',()=>{
 assert.ok(renderer.includes('name="basicDa"'));
 assert.ok(renderer.includes('name="pfAllowances"'));
 assert.ok(renderer.includes('basicDa+Math.max(0,pfAllowances-Number(payrollInput.gross||0)*0.5)'));
});

test('monthly department dashboard summary has its own grid area above backup controls',()=>{
 assert.ok(css.includes('"monthly monthly"'));
 assert.ok(css.includes('#dashboard>.panel:nth-child(6){grid-area:monthly}'));
 assert.ok(css.includes('#dashboard>.panel:nth-child(7){grid-area:backup}'));
});

test('Supervisor login is assigned to one team and dashboard data is scoped to that team',()=>{
 assert.match(renderer,/Supervisor:\{views:\['dashboard'\],tabs:\[\]\}/);
 assert.ok(renderer.includes('getVisibleEmployees()'));
 assert.ok(renderer.includes('getVisibleAttendance()'));
 assert.ok(renderer.includes('employee.supervisorId===activeHrmsUser.supervisorId'));
 assert.ok(renderer.includes('name="supervisorId"'));
 assert.ok(renderer.includes("v.role==='Supervisor'&&!v.supervisorId"));
 assert.ok(renderer.includes('supervisorId:u.supervisorId||null'));
});

test('dark CSS controls, responsive layouts and accessibility rules are present',()=>{
 assert.match(css,/select\s*\{[^}]*color-scheme\s*:\s*dark/s);
 assert.match(css,/select option,\s*select optgroup\s*\{[^}]*background-color\s*:/s);
 assert.match(css,/input:focus-visible,select:focus-visible,textarea:focus-visible/);
 assert.match(css,/@media\s*\(max-width:\s*760px\)/);
 assert.match(css,/@media\s*\(prefers-reduced-motion:\s*reduce\)/);
 assert.match(css,/\.edit-dialog\s*\{[^}]*max-height:\s*90vh/s);
 let depth=0;
 for(const char of css){if(char==='{')depth++;if(char==='}')depth--;assert.ok(depth>=0,'CSS closing brace without an opening brace');}
 assert.equal(depth,0,'CSS braces must be balanced');
});

test('employee documents management is visible and upload/remove actions are wired',()=>{
 assert.ok(html.includes('id="employeeDocumentsList"'));
 assert.ok(html.includes('id="empDocs"'));
 assert.ok(renderer.includes("const documentRows=visibleEmployees.flatMap"));
 assert.ok(renderer.includes("data-docdel"));
 assert.ok(renderer.includes("employee.documents=(employee.documents||[]).filter"));
 assert.ok(main.includes("employeeDocumentsList"));
});

test('Electron smoke test exercises employee registration, manual attendance and WhatsApp import',()=>{
 assert.ok(main.includes("const smokeName='Smoke Test Employee'"));
 assert.ok(main.includes("await employeeForm.onsubmit"));
 assert.ok(main.includes("await attendanceForm.onsubmit"));
 assert.ok(main.includes("await importButton.onclick()"));
 assert.ok(main.includes('employeeDocumentsList'));
});

test('fresh install requires authenticated Admin login instead of local unauthenticated fallback',()=>{
 assert.ok(renderer.includes('function ensureBootstrapAdmin()'));
 assert.ok(renderer.includes('ensureBootstrapAdmin();'));
 assert.ok(renderer.includes('passwordSalt:'));
 assert.ok(renderer.includes('passwordHash:'));
 assert.ok(renderer.includes("passwordAlgorithm:'PBKDF2-SHA256'"));
 assert.ok(renderer.includes('window.HRMSCore.hashPassword'));
 assert.ok(renderer.includes('legacyDigest'));
 assert.ok(renderer.includes("function openHrmsLoginGate(requestedTab='')"));
 assert.ok(renderer.includes("b.dataset.view === 'hrms' ? openHrmsLoginGate(b.dataset.hrTab||'')"));
 assert.ok(!renderer.includes("if(!document.getElementById('hrmsLoginGate')&&db.hrms.users?.length)"));
 assert.ok(!renderer.includes("id:'local-admin',name:'Administrator',role:'Admin'"));
});

test('attendance form writes to the database and not a render-local filtered array',()=>{
 const start=renderer.indexOf("$('attendanceForm').onsubmit");
 const end=renderer.indexOf("$('importEmployeeExcel').onclick",start);
 const handler=renderer.slice(start,end);
 assert.ok(start>=0&&end>start);
 assert.ok(handler.includes('db.attendance.filter'));
 assert.ok(handler.includes('db.attendance.push'));
 assert.ok(!handler.includes('visibleAttendance'));
});

test('clean-start migration resets legacy employee and attendance data only once',()=>{
 assert.ok(main.includes("const CLEAN_START_VERSION = 'kamgar-clean-start-2026-12-28'"));
 assert.ok(main.includes("CREATE TABLE IF NOT EXISTS app_meta"));
 assert.ok(main.includes("DELETE FROM app_state"));
 assert.ok(main.includes("clean-start-version"));
 assert.ok(!main.includes('legacyJsonPath'));
 assert.ok(main.includes('Clean-start migration retained legacy employee or attendance data.'));
});

test('ECR CSV and HRMS Excel include month days, paid days and days cut',()=>{
 assert.ok(renderer.includes("'Month Days','Paid Days','Days Cut'"));
 assert.ok(renderer.includes("$('hrEcrPrint').onclick"));
 assert.ok(renderer.includes("Math.max(0,Number(x.monthDays||0)-Number(x.paidDays||0))"));
 assert.ok(main.includes("'Month Days','Paid Days','Days Cut'"));
});

test('supervisor teams can span departments and the second-team mapping is applied',()=>{
 assert.ok(renderer.includes('function applyKnownSupervisorAssignments()'));
 assert.ok(renderer.includes('applyKnownSupervisorAssignments();'));
 assert.ok(renderer.includes('const list=(db.supervisors||DEFAULT_SUPERVISORS);'));
 assert.ok(renderer.includes("if(el.value&&!supervisor)return alert"));
 assert.ok(!renderer.includes('सुपरवायझर एकाच विभागात असणे आवश्यक आहे'));
 const departmentChange=renderer.slice(renderer.indexOf("document.querySelectorAll('[data-empdept]')"),renderer.indexOf("document.querySelectorAll('[data-empedit]')"));
 assert.ok(!departmentChange.includes('employee.supervisorId=null'));
});

test('retired Aadhaar OCR is absent from the app and build dependencies',()=>{
 assert.ok(!html.includes('aadhaarOcr'));
 assert.ok(!renderer.includes('runAadhaarOcr'));
 assert.ok(!renderer.includes('parseAadhaarOcrText'));
 assert.ok(!main.includes("aadhaar:ocr"));
 assert.ok(!main.includes("tesseract.js"));
 assert.equal(pkg.dependencies['tesseract.js'],undefined);
});

test('backup and restore are exercised through the Electron IPC round trip',()=>{
 assert.ok(main.includes("ipcMain.handle('db:backup'"));
 assert.ok(main.includes("ipcMain.handle('db:restore'"));
 assert.ok(main.includes("const smokeBackupPath"));
 assert.ok(main.includes("Database restore failed to recover employee or user data"));
});

test('Electron smoke test imports Excel twice and verifies duplicate salary merge and supervisor mapping',()=>{
 assert.ok(main.includes("addRow(['Name','Department','Salary'])"));
 assert.ok(main.includes("await importEmployeeButton.onclick();"));
 assert.ok(main.includes("Excel import mismatch:"));
 assert.ok(main.includes('Fixed Office team department corrections failed during Excel import'));
});

test('Excel import builds the supervisor alias lookup and normalizes header whitespace',()=>{
 assert.ok(main.includes('const byKey=new Map()'));
 assert.ok(main.includes("byKey.set(norm(alias)+'|'+departmentKey,supervisor)"));
 assert.ok(main.includes("replace(/[\\p{P}\\p{S}\\s]+/gu,'' )")||main.includes("replace(/[\\p{P}\\p{S}\\s]+/gu,'')"));
});

test('fixed Office team members are normalized to the Office department',()=>{
 assert.ok(renderer.includes('function applyKnownDepartmentAssignments()'));
 assert.ok(renderer.includes("employee.department='Office'"));
 assert.ok(renderer.includes("record.department='Office'"));
 assert.ok(renderer.includes("['Bhagvan Deahmukh','Bhagwan Deshmukh']"));
 assert.ok(renderer.includes("['Laxmi Mavshi','Laxmi Mavshi']"));
});

test('Electron smoke test imports ten WhatsApp attendance lines across departments',()=>{
 assert.ok(main.includes("Array.from({length:9}"));
 assert.ok(main.includes("10 नवीन"));
 assert.ok(main.includes("WhatsApp import failed for 10 employees across departments"));
});

test('monthly Excel export fills all-days workers and highlights Sundays',()=>{
 assert.ok(main.includes("employee.allDays === true ? 'Present' : byDay.get(day)"));
 assert.ok(main.includes("new Date(year,month-1,day).getDay() === 0"));
 assert.ok(main.includes("const firstHeaders = ['विभाग','नाव',...dayHeaders,'एकूण दिवस']"));
});

test('Raju Jadhav is removed from Namdev Waghmare even if still present in the imported roster',()=>{
 assert.ok(renderer.includes("employee.supervisorId===namdevSupervisorId).length"));
 assert.ok(renderer.includes("employee.supervisorId===namdevSupervisorId));"));
});

test('Electron smoke test saves payroll with PF, days-cut and advance calculations',()=>{
 assert.ok(main.includes("Payroll save, PF, days cut or advance balance calculation failed"));
 assert.ok(main.includes("payrollForm.onsubmit({preventDefault()"));
});

test('Electron smoke test saves and validates leave, shift, overtime, approvals, self-service and company setup',()=>{
 for(const phrase of ['Overlapping leave request was not blocked','Overlapping shift was not blocked','Overtime or holiday duplicate validation failed','Leave or overtime approval did not update its source record','Employee self-service PIN login failed','Company profile save failed'])assert.ok(main.includes(phrase));
});

test('Electron smoke test edits employee details without creating a duplicate',()=>{
 assert.ok(main.includes('Employee edit did not update the existing record'));
 assert.ok(main.includes("editEmployeeButton.click()"));
});

test('Electron smoke test edits and deletes a shift after overlap validation',()=>{
 assert.ok(main.includes("Shift edit or delete failed"));
 assert.ok(main.includes("deleteShiftButton.onclick()"));
});

test('Electron smoke test re-imports WhatsApp attendance as an update without duplicates',()=>{
 assert.ok(main.includes('WhatsApp re-import did not update existing attendance without duplication'));
 assert.ok(main.includes("updatedAttendance.length!==1"));
});

test('Electron smoke test updates manual attendance on the same date without duplication',()=>{
 assert.ok(main.includes('Manual attendance update created a duplicate or failed to update status'));
});

test('Electron smoke test exercises attendance edit and delete actions',()=>{
 assert.ok(main.includes('Attendance edit action failed'));
 assert.ok(main.includes('Attendance delete action failed'));
});

test('Electron smoke test deletes an employee after removing their attendance record',()=>{
 assert.ok(main.includes('Employee delete action failed'));
 assert.ok(main.includes("deleteEmployeeButton.onclick()"));
});

test('Electron smoke test verifies Dipak Shendge second-team member mapping',()=>{
 assert.ok(main.includes("const dipakSecondTeam=['Vaibhav Ambhore','Ajay More','Rohan Gevande']"));
 assert.ok(main.includes('Dipak Shendge second team mapping failed'));
});

test('Electron smoke test merges duplicate Aadesh Chitnis roster rows into one employee',()=>{
 assert.ok(main.includes("employee.name==='Aadesh Chitnis').length!==1"));
});

test('WhatsApp import is nested directly under attendance in the main navigation',()=>{const attendance=html.indexOf('data-view="attendance"'),importButton=html.indexOf('data-view="import"'),groupStart=html.lastIndexOf('<div class="nav-group">',attendance),groupEnd=html.indexOf('</div>',importButton);assert.ok(groupStart>=0&&attendance<importButton&&importButton<groupEnd);assert.ok(html.indexOf('data-view="employees"')<attendance);assert.ok(html.indexOf('data-hr-tab="payroll"')>importButton);assert.ok(css.includes('.nav-child{'));});

test('startup leaves the main application clickable and opens HRMS authentication only on HRMS navigation',()=>{
 const startup=renderer.slice(renderer.indexOf('(async () => {'),renderer.indexOf('// GreyHR-inspired offline HRMS extension'));
 assert.ok(startup.includes('hrmsInit();'));
 assert.ok(!startup.includes('hrmsLoginGate'));
 assert.ok(renderer.includes("b.dataset.view === 'hrms' ? openHrmsLoginGate(b.dataset.hrTab||'')"));
 assert.ok(renderer.includes("if(document.getElementById('hrmsLoginGate'))return;"));
 assert.ok(renderer.includes("gate.style.cssText='position:fixed;inset:0;z-index:99999"));
});


test('complete application theme keeps native controls, dropdown menus and dialogs in dark mode',()=>{
 assert.match(css,/:root\s*\{[^}]*color-scheme:\s*dark/s);
 assert.match(css,/input,select,textarea\s*\{[^}]*background:[^}]*color:/s);
 assert.match(css,/select\s*\{[^}]*color-scheme:\s*dark/s);
 assert.match(css,/select option,\s*select optgroup\s*\{[^}]*background-color:\s*#[0-9a-f]{3,8}[^}]*color:/is);
 assert.match(css,/select option:checked\s*\{[^}]*background-color:/s);
 assert.match(css,/select option:disabled\s*\{[^}]*color:/s);
 assert.match(css,/\.edit-dialog\s*\{[^}]*background:[^}]*color:/s);
 assert.match(css,/\.edit-dialog::backdrop\s*\{[^}]*background:/s);
 assert.match(css,/input:disabled,select:disabled,textarea:disabled/);
});

test('dark theme has visible focus, hover, table, scrollbar and reduced-motion states',()=>{
 assert.match(css,/button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible/);
 assert.match(css,/input:hover,select:hover,textarea:hover/);
 assert.match(css,/tbody tr:hover td/);
 assert.match(css,/::-webkit-scrollbar-track\s*\{[^}]*background:/s);
 assert.match(css,/::-webkit-scrollbar-thumb\s*\{[^}]*background:/s);
 assert.match(css,/@media\s*\(prefers-reduced-motion:\s*reduce\)/);
 assert.match(css,/@media\s*\(max-width:\s*760px\)/);
});

test('dashboard keeps monthly summary before backup at desktop and compact widths',()=>{
 assert.match(css,/#dashboard>\.panel:nth-child\(6\)\{grid-area:monthly\}/);
 assert.match(css,/#dashboard>\.panel:nth-child\(7\)\{grid-area:backup\}/);
 assert.match(css,/@media\(max-width:1180px\)[\s\S]*?grid-template-areas:"filters" "stats" "quick" "today" "notifications" "monthly" "backup"/s);
});

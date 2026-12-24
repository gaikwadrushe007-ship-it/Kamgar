const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const root=path.join(__dirname,'..');const html=fs.readFileSync(path.join(root,'index.html'),'utf8');const renderer=fs.readFileSync(path.join(root,'renderer.js'),'utf8');const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'));const css=fs.readFileSync(path.join(root,'styles.css'),'utf8');
test('HRMS core loads before renderer and is packaged',()=>{assert.ok(html.indexOf('src/hrms-core.js')>=0);assert.ok(html.indexOf('src/hrms-core.js')<html.indexOf('renderer.js'));assert.ok(pkg.build.files.includes('src/hrms-core.js'));});
test('employee and dashboard controls are wired in the UI',()=>{for(const id of ['dashboardSearch','dashboardSearchResults','dashboardNotifications','empDesignation','editEmployeeDesignation','aadhaarOcrAdd','aadhaarOcrEdit'])assert.ok(html.includes('id="'+id+'"'),id);assert.ok(renderer.includes("searchBox.oninput=render"));assert.ok(renderer.includes("employee.designation = $('editEmployeeDesignation').value.trim()"));});
test('WhatsApp import uses roster matching and department assignment for new employees',()=>{const start=html.indexOf('id="import"'),end=html.indexOf('</section>',start);const importView=html.slice(start,end);assert.ok(importView.includes('parseWhatsApp'));assert.ok(importView.includes('importDepartment'));assert.ok(renderer.includes('findEmployeeByName(name,department)'));});
test('print, export, approvals and self-service handlers are present',()=>{for(const token of ["$('hrReportPrint').onclick","$('hrReportCsv').onclick","$('hrExcel').onclick","$('hrCsv').onclick","window.HRMSCore.transitionApproval","if(activeHrmsUser?.role==='Employee')"])assert.ok(renderer.includes(token),token);});
test('creator credit is exact and aligned right',()=>{assert.ok(html.includes('Created by VR Enterprises'));assert.ok(css.includes('.creator-credit{display:block'));assert.ok(css.includes('text-align:right'));});

test('company branding and appearance preferences are wired',()=>{
 assert.ok(html.includes('id="companyName"'));
 assert.ok(html.includes('id="companyLogo"'));
 assert.ok(renderer.includes('function applyCompanyBranding()'));
 assert.ok(renderer.includes('function applyAppearanceSettings()'));
 assert.ok(renderer.includes('company.logoDataUrl'));
 assert.ok(css.includes('--app-font-family'));
 assert.ok(css.includes('body.theme-light'));
});
test('employee self-service includes a validated leave request form',()=>{
 assert.ok(renderer.includes('id="employeeLeaveRequest"'));
 assert.ok(renderer.includes('window.HRMSCore.hasLeaveOverlap'));
 assert.ok(renderer.includes("status:'Pending'"));
 assert.ok(renderer.includes("kind:'Leave'"));
});

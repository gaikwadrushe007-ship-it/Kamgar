const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const HRMSCore = require('../src/hrms-core');

const source = fs.readFileSync(path.join(__dirname, '..', 'renderer.js'), 'utf8');
const between = (start, end) => {
  const a = source.indexOf(start);
  const b = source.indexOf(end, a);
  if (a < 0 || b < 0) throw new Error('Could not locate source block: ' + start);
  return source.slice(a, b);
};
const normalize = between('function normalizePersonName(value) {', 'function firstLastNameKey');
const firstLast = between('function firstLastNameKey(value) {', 'function canonicalDepartmentName');
const department = between('function canonicalDepartmentName(value) {', 'function normalizeSalaryByDepartment');
const salaryMap = between('function normalizeSalaryByDepartment(map,department,salary){', 'function stripAttendanceSuffix');
const stripSuffix = between('function stripAttendanceSuffix(value) {', 'function canonicalEmployeeName');
const canonicalEmployee = between('function canonicalEmployeeName(value) {', 'function findEmployeeByName');
const ensure = between('function ensureEmployee(name, department=', 'function migrateAndDeduplicateEmployees() {');
const migration = between('function migrateAndDeduplicateEmployees() {', 'const $ = id =>');
const findEmployee = between('function findEmployeeByName(name, department=', 'function attendanceMatchesEmployee');
const attendanceMatch = between('function attendanceMatchesEmployee(record, employee) {', 'function ensureEmployee');
const attendanceSummary = between('function getDepartmentAttendanceSummary(employees, records) {', 'function ensureEmployee');
const visibleTeam = between('function getVisibleEmployees(){', 'function render() {');
const bootstrapAdmin = between('function ensureBootstrapAdmin(){', 'function hrmsInit(){');
const parseAttendance = between('function parseLine(line) {', "$('parseWhatsApp').onclick");
const payrollCalc = between('function calculatePayroll(input){', 'function hrmsRender(tab){');
const ocrParser = between('function parseAadhaarOcrText(rawText){', 'async function runAadhaarOcr(target){');
const parseDate = 'function parseDateLine(line){return window.HRMSCore.parseDateLine(line);}';
let generatedId=0;
const sandbox = { db: { employees: [], attendance: [], supervisors: [] }, activeHrmsUser: null, window: { HRMSCore }, DEFAULT_SUPERVISORS: [], crypto: { randomUUID:()=>`generated-${++generatedId}` } };
vm.runInNewContext([normalize, firstLast, department, salaryMap, stripSuffix, canonicalEmployee, findEmployee, attendanceMatch, attendanceSummary, visibleTeam, bootstrapAdmin, ensure, migration, parseAttendance, parseDate, payrollCalc, ocrParser,
  'globalThis.api={normalizePersonName,firstLastNameKey,canonicalDepartmentName,stripAttendanceSuffix,findEmployeeByName,attendanceMatchesEmployee,getDepartmentAttendanceSummary,getVisibleEmployees,getVisibleAttendance,ensureBootstrapAdmin,ensureEmployee,migrateAndDeduplicateEmployees,parseLine,parseDateLine,calculatePayroll,parseAadhaarOcrText};'
].join('\n'), sandbox);
const api = sandbox.api;

test('WhatsApp attendance statuses parse correctly', () => {
  const cases = [
    ['Rohidas Pawar P', 'Rohidas Pawar', 'Present'],
    ['Deepak Shendge Absent', 'Deepak Shendge', 'Absent'],
    ['Vaibhav Ambhore Half Day', 'Vaibhav Ambhore', 'Half Day'],
    ['Vaibhav Ambhore HD', 'Vaibhav Ambhore', 'Half Day'],
    ['संदीप पवार उपस्थित', 'संदीप पवार', 'Present'],
    ['राहुल गैरहजर', 'राहुल', 'Absent'],
    ['सीमा अर्धा दिवस', 'सीमा', 'Half Day']
  ];
  for (const [line, name, status] of cases) {
    const result = api.parseLine(line);
    assert.equal(result.name, name, line);
    assert.equal(result.status, status, line);
  }
});

test('WhatsApp date headings accept valid dates and reject impossible dates', () => {
  assert.equal(api.parseDateLine('2026-12-21'), '2026-12-21');
  assert.equal(api.parseDateLine('21/12/2026'), '2026-12-21');
  assert.equal(api.parseDateLine('दिनांक: 21/12/2026'), '2026-12-21');
  assert.equal(api.parseDateLine('31/02/2026'), '');
  assert.equal(api.parseDateLine('2026-13-01'), '');
});

test('employee matching does not merge identical names across departments', () => {
  sandbox.db.employees = [
    { id: 'one', name: 'Rohidas Pawar', department: 'H Vibhag' },
    { id: 'two', name: 'Rohidas Pawar', department: 'G Vibhag' }
  ];
  assert.equal(api.findEmployeeByName('Rohidas Pawar'), null);
  assert.equal(api.findEmployeeByName('Rohidas Pawar', 'H Vibhag').id, 'one');
});

test('attendance suffix variants normalize to the same employee key', () => {
  assert.equal(
    api.normalizePersonName(api.stripAttendanceSuffix('Deepak Shendge A')),
    api.normalizePersonName('Deepak Shendge')
  );
});

test('payroll prorates gross and PF wage before PT and advance deductions', () => {
  const result = api.calculatePayroll({
    employeeId: 'emp-1', month: '2026-12', monthDays: 30, paidDays: 26,
    gross: 18000, overtimeHours: 2, overtimePay: 500,
    pfWage: 15000, pfRate: 12, pf: 0, esi: 0, pt: 200,
    oldAdvance: 3000, advance: 500, advanceCut: 1500, other: 0
  });
  assert.equal(result.error, undefined);
  assert.equal(result.value.gross, 15600);
  assert.equal(result.value.pfWage, 13000);
  assert.equal(result.value.pf, 1560);
  assert.equal(result.value.remainingAdvance, 2000);
  assert.equal(result.value.net, 12840);
});

test('payroll rejects advance deductions above available balance', () => {
  const result = api.calculatePayroll({
    employeeId: 'emp-1', month: '2026-12', monthDays: 31, paidDays: 31,
    gross: 20000, overtimeHours: 0, overtimePay: 0, pfWage: 20000,
    pfRate: 12, pf: 0, esi: 0, pt: 0, oldAdvance: 100,
    advance: 0, advanceCut: 101, other: 0
  });
  assert.match(result.error, /Advance/);
});

test('custom department names are preserved instead of becoming unassigned', () => {
  assert.equal(api.canonicalDepartmentName('Warehouse Night Shift'), 'Warehouse Night Shift');
  assert.equal(api.canonicalDepartmentName(''), 'विभाग नेमलेला नाही');
});

test('legacy attendance department aliases do not cross-match another department', () => {
  const first = { id: 'one', name: 'Rohidas Pawar', department: 'H Vibhag' };
  const second = { id: 'two', name: 'Rohidas Pawar', department: 'G Vibhag' };
  assert.equal(api.attendanceMatchesEmployee({name:'Rohidas Pawar',department:'G Vibhag'}, first), false);
  assert.equal(api.attendanceMatchesEmployee({name:'Rohidas Pawar',department:'H Zone'}, first), true);
  assert.equal(api.attendanceMatchesEmployee({name:'Rohidas Pawar',department:'H Zone'}, second), false);
});

test('Aadhaar OCR parser extracts identity fields without mistaking Aadhaar digits for mobile', () => {
  const result = api.parseAadhaarOcrText('Name: Ramesh Pawar\nAadhaar: 2345 6789 0123\nMobile: 9876543210\nDOB: 12/05/1995\nAddress: Pune Maharashtra');
  assert.equal(result.name, 'Ramesh Pawar');
  assert.equal(result.aadhaar, '234567890123');
  assert.equal(result.mobile, '9876543210');
  assert.equal(result.dob, '1995-05-12');
  assert.match(result.address, /Pune/);
});

test('Aadhaar OCR parser rejects impossible birth dates', () => {
  const result = api.parseAadhaarOcrText('Name: Ramesh Pawar\nDOB: 31/02/1995');
  assert.equal(result.dob, '');
});

test('unique first-and-last-name variants match, but ambiguous variants are rejected', () => {
  sandbox.db.employees = [{id:'one',name:'Rohidas B Pawar',department:'H Vibhag'}];
  assert.equal(api.firstLastNameKey('Rohidas B Pawar'),api.firstLastNameKey('Rohidas Pawar'));
  assert.equal(api.canonicalDepartmentName('H Zone'),'H');
  assert.equal(api.findEmployeeByName('Rohidas Pawar','H Zone')?.id,'one');
  sandbox.db.employees.push({id:'two',name:'Rohidas S Pawar',department:'H Vibhag'});
  assert.equal(api.findEmployeeByName('Rohidas Pawar','H Zone'),null);
});

test('historic employee and attendance variants merge within department only',()=>{
 sandbox.db={
  employees:[
   {id:'h1',name:'Rohidas B Pawar',department:'H Vibhag',supervisorId:'sup-h',sortOrder:1},
   {id:'h2',name:'Rohidas Pawar',department:'H Zone',supervisorId:'sup-h',sortOrder:2},
   {id:'g1',name:'Rohidas Pawar',department:'G Vibhag',supervisorId:'sup-g',sortOrder:3}
  ],
  attendance:[
   {id:'a1',name:'Rohidas B Pawar',department:'H Zone',date:'2026-12-01',status:'Present'},
   {id:'a2',name:'Rohidas Pawar A',department:'H Vibhag',date:'2026-12-01',status:'Half Day'},
   {id:'a3',name:'Rohidas Pawar',department:'G Vibhag',date:'2026-12-01',status:'Absent'}
  ]
 };
 api.migrateAndDeduplicateEmployees();
 assert.equal(sandbox.db.employees.length,2);
 assert.equal(sandbox.db.attendance.length,2);
 assert.equal(sandbox.db.attendance.find(x=>x.department==='H').status,'Half Day');
 assert.equal(sandbox.db.attendance.find(x=>x.department==='G').status,'Absent');
});

test('unmatched historic attendance does not recreate a deleted employee',()=>{sandbox.db={employees:[{id:'keep',name:'Rohidas Pawar',department:'H Vibhag'}],attendance:[{id:'old',name:'Raju Jadhav',department:'F Vibhag',date:'2026-12-01',status:'Present'}]};api.migrateAndDeduplicateEmployees();assert.equal(sandbox.db.employees.length,1);assert.equal(sandbox.db.attendance.length,1);assert.equal(sandbox.db.attendance[0].name,'Raju Jadhav');});

test('dashboard counts unique employee identities, not duplicate attendance rows or name variants',()=>{
  sandbox.db.employees=[
    {id:'one',name:'Rohidas B Pawar',department:'H Vibhag'},
    {id:'two',name:'Deepak Shendge',department:'H Vibhag'},
    {id:'three',name:'Vaibhav Ambhore',department:'H Vibhag'}
  ];
  const summary=api.getDepartmentAttendanceSummary(sandbox.db.employees,[
    {name:'Rohidas Pawar',department:'H Zone',status:'Present'},
    {name:'Rohidas B Pawar',department:'H Vibhag',status:'Present'},
    {name:'Deepak Shendge A',department:'H Vibhag',status:'Absent'}
  ]);
  assert.deepEqual(JSON.parse(JSON.stringify(summary)),{marked:2,present:1,absent:1,outstanding:1});
});

test('duplicate employee salary rows are combined within the same department',()=>{
 sandbox.db={
  employees:[
   {id:'salary-a',name:'Rohidas B Pawar',department:'H Vibhag',salary:12000},
   {id:'salary-b',name:'Rohidas Pawar',department:'H Zone',salary:8000}
  ],
  attendance:[]
 };
 api.migrateAndDeduplicateEmployees();
 assert.equal(sandbox.db.employees.length,1);
 assert.equal(sandbox.db.employees[0].salary,20000);
 assert.equal(sandbox.db.employees[0].salaryByDepartment.h,20000);
});

test('manual attendance cannot create a duplicate employee variant in another department',()=>{
 sandbox.db.employees=[{id:'master',name:'Rohidas B Pawar',department:'H Vibhag'}];
 assert.equal(api.ensureEmployee('Rohidas Pawar','H Vibhag').id,'master');
 assert.equal(api.ensureEmployee('Rohidas Pawar','G Vibhag'),null);
 assert.equal(sandbox.db.employees.length,1);
});

test('Supervisor dashboard scope returns only assigned team employees and attendance',()=>{
 sandbox.db.employees=[
  {id:'team-a1',name:'Rohidas Pawar',department:'H',supervisorId:'sup-a'},
  {id:'team-a2',name:'Deepak Shendge',department:'D',supervisorId:'sup-a'},
  {id:'team-b1',name:'Sunil Kuchekar',department:'Office',supervisorId:'sup-b'},
  {id:'sup-a-row',name:'Jagdish Pagare',department:'H',supervisorId:'sup-a',isSupervisor:true}
 ];
 sandbox.db.attendance=[
  {id:'att-a',name:'Rohidas Pawar',department:'H',supervisorId:'sup-a',status:'Present'},
  {id:'att-b',name:'Sunil Kuchekar',department:'Office',supervisorId:'sup-b',status:'Absent'},
  {id:'att-cross',name:'Sunil Kuchekar',department:'Office',supervisorId:'sup-a',status:'Present'},
  {id:'att-a-legacy',name:'Deepak Shendge',department:'D',status:'Present'}
 ];
 sandbox.activeHrmsUser={role:'Supervisor',supervisorId:'sup-a'};
 assert.deepEqual(JSON.parse(JSON.stringify(api.getVisibleEmployees().map(x=>x.id))),['team-a1','team-a2']);
 assert.deepEqual(JSON.parse(JSON.stringify(api.getVisibleAttendance().map(x=>x.id))),['att-a','att-a-legacy']);
 sandbox.activeHrmsUser={role:'Admin'};
 assert.equal(api.getVisibleEmployees().length,4);
 assert.equal(api.getVisibleAttendance().length,4);
});

test('employee document files and IDs survive duplicate employee migration',()=>{
 sandbox.db={
  employees:[
   {id:'doc-employee-a',name:'Rohidas B Pawar',department:'H Vibhag',documents:[{id:'doc-a',name:'Aadhaar.pdf',type:'application/pdf',dataUrl:'data:one'}]},
   {id:'doc-employee-b',name:'Rohidas Pawar',department:'H Zone',documents:[{name:'Photo.png',type:'image/png',dataUrl:'data:two'}]}
  ],
  attendance:[]
 };
 api.migrateAndDeduplicateEmployees();
 assert.equal(sandbox.db.employees.length,1);
 assert.equal(sandbox.db.employees[0].documents.length,2);
 assert.ok(sandbox.db.employees[0].documents.every(doc=>doc.id));
 assert.ok(sandbox.db.employees[0].documents.some(doc=>doc.name==='Aadhaar.pdf'));
 assert.ok(sandbox.db.employees[0].documents.some(doc=>doc.name==='Photo.png'));
});

test('fresh install seeds a salted-hash Admin account and does not duplicate it',()=>{
 sandbox.db.hrms={users:[]};
 api.ensureBootstrapAdmin();
 assert.equal(sandbox.db.hrms.users.length,1);
 const user=sandbox.db.hrms.users[0];
 assert.equal(user.role,'Admin');
 assert.equal(user.username,'Admin');
 assert.equal(user.active,true);
 assert.equal(user.passwordSalt.length,32);
 assert.equal(user.passwordHash.length,64);
 assert.equal(user.passwordAlgorithm,'PBKDF2-SHA256');
 assert.ok(!Object.prototype.hasOwnProperty.call(user,'password'));
 api.ensureBootstrapAdmin();
 assert.equal(sandbox.db.hrms.users.length,1);
});

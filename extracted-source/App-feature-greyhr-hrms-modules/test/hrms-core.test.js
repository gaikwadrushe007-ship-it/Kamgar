const test=require('node:test');const assert=require('node:assert/strict');const core=require('../src/hrms-core');
test('accepts valid ISO and Marathi date label',()=>{assert.equal(core.parseDateLine('2026-12-21'),'2026-12-21');assert.equal(core.parseDateLine('दिनांक: 21/12/2026'),'2026-12-21');assert.equal(core.parseDateLine('Date: 21/12/2026'),'2026-12-21');});
test('rejects impossible date',()=>{assert.equal(core.parseDateLine('31/02/2026'),'');});
test('parses present, absent and half day statuses',()=>{assert.deepEqual(core.parseAttendanceLine('Rohidas Pawar P'),{name:'Rohidas Pawar',status:'Present'});assert.deepEqual(core.parseAttendanceLine('Deepak Shendge Absent'),{name:'Deepak Shendge',status:'Absent'});assert.deepEqual(core.parseAttendanceLine('Aadesh Chitnis Half Day'),{name:'Aadesh Chitnis',status:'Half Day'});});
test('strips WhatsApp timestamp prefix',()=>{assert.deepEqual(core.parseAttendanceLine('[21/12/2026, 8:30 AM] Rohidas Pawar Present'),{name:'Rohidas Pawar',status:'Present'});});
test('payroll prorates gross and PF wage before deductions',()=>{const out=core.calculatePayroll({employeeId:'e1',month:'2026-12',monthDays:31,paidDays:15,gross:31000,pfWage:15000,pfRate:12,pt:200,oldAdvance:1000,advance:500,advanceCut:300,other:0,overtimeHours:0,overtimePay:0,esi:0});assert.equal(out.value.gross,15000);assert.equal(out.value.pfWage,Number((15000*15/31).toFixed(2)));assert.equal(out.value.pf,Number((15000*15/31*.12).toFixed(2)));assert.equal(out.value.net,Number((15000-out.value.pf-200-300).toFixed(2)));assert.equal(out.value.remainingAdvance,1200);});
test('rejects excess advance cut and negative amounts',()=>{assert.ok(core.calculatePayroll({employeeId:'e1',month:'2026-12',monthDays:31,paidDays:31,gross:1000,oldAdvance:0,advance:10,advanceCut:11}).error);assert.ok(core.calculatePayroll({employeeId:'e1',month:'2026-12',monthDays:31,paidDays:31,gross:-1}).error);});

test('approval workflow permits only valid forward transitions',()=>{assert.equal(core.transitionApproval('Pending','Processing').status,'Processing');assert.equal(core.transitionApproval('Processing','Approved').status,'Approved');assert.equal(core.transitionApproval('Approved','Completed').status,'Completed');assert.equal(core.transitionApproval('Pending','Completed').ok,false);assert.equal(core.transitionApproval('Completed','Rejected').ok,false);});

test('strict ISO dates reject impossible calendar dates',()=>{assert.equal(core.isValidIsoDate('2026-12-21'),true);assert.equal(core.isValidIsoDate('2026-02-31'),false);assert.equal(core.isValidIsoDate('21/12/2026'),false);});

test('advance carry-forward starts in December 2026 and ignores earlier and future payroll months',()=>{const rows=[{employeeId:'e1',month:'2026-10',remainingAdvance:900},{employeeId:'e1',month:'2026-12',remainingAdvance:300},{employeeId:'e1',month:'2027-01',remainingAdvance:100},{employeeId:'e2',month:'2026-10',remainingAdvance:700}];assert.equal(core.previousAdvanceBalance(rows,'e1','2026-12'),0);assert.equal(core.previousAdvanceBalance(rows,'e1','2027-02'),100);assert.equal(core.previousAdvanceBalance(rows,'e2','2026-12'),0);assert.equal(core.previousAdvanceBalance(rows,'e1','2026-09'),0);});

test('employee name keys unify middle initials and attendance suffixes',()=>{assert.equal(core.employeeNameKey('Rohidas B Pawar'),core.employeeNameKey('Rohidas Pawar'));assert.equal(core.employeeNameKey('Deepak Shendge A'),core.employeeNameKey('Deepak Shendge'));assert.notEqual(core.employeeNameKey('Rohidas Pawar'),core.employeeNameKey('Deepak Pawar'));});

test('legacy Zone and current Vibhag aliases share department keys',()=>{assert.equal(core.canonicalDepartmentKey('H Zone'),core.canonicalDepartmentKey('H Vibhag'));assert.equal(core.canonicalDepartmentKey('C Zone'),core.canonicalDepartmentKey('C Vibhag'));assert.equal(core.canonicalDepartmentKey('Office'),core.canonicalDepartmentKey('Office Staff'));});

test('payroll rejects invalid PF rate and PF wage',()=>{const base={employeeId:'e1',month:'2026-12',monthDays:31,paidDays:31,gross:20000,pfWage:15000};assert.ok(core.calculatePayroll({...base,pfRate:101}).error);assert.ok(core.calculatePayroll({...base,pfRate:12,pfWage:21000}).error);});

test('payroll rejects out-of-range month values',()=>{assert.ok(core.calculatePayroll({employeeId:'e1',month:'2026-13',monthDays:31,paidDays:31,gross:1000}).error);});

test('annual leave usage counts only days inside the selected calendar year',()=>{
 assert.equal(core.leaveDaysInYear('2026-12-29','2027-01-03',2026),3);
 assert.equal(core.leaveDaysInYear('2026-12-29','2027-01-03',2027),3);
 assert.equal(core.leaveDaysInYear('2024-02-27','2024-03-01',2024),4);
 assert.equal(core.leaveDaysInYear('2026-03-01','2026-02-28',2026),0);
 assert.equal(core.leaveDaysInYear('bad','2026-02-28',2026),0);
});


test('PF and ESI amounts recalculate from prorated wages when rates are set',()=>{
 const out=core.calculatePayroll({employeeId:'e1',month:'2026-12',monthDays:31,paidDays:15,gross:31000,pfWage:15000,pfRate:12,pf:9999,esiRate:1,esi:9999});
 assert.equal(out.value.pf,Number((15000*15/31*.12).toFixed(2)));
 assert.equal(out.value.esi,Number((31000*15/31*.01).toFixed(2)));
});
test('manual PF and ESI values remain available when rates are zero',()=>{
 const out=core.calculatePayroll({employeeId:'e1',month:'2026-12',monthDays:30,paidDays:30,gross:20000,pfWage:15000,pfRate:0,pf:1800,esiRate:0,esi:150});
 assert.equal(out.value.pf,1800);assert.equal(out.value.esi,150);
});

test('shift overlap detects same-day and overnight collisions',()=>{
 const existing=[{employeeId:'e1',date:'2026-12-21',start:'22:00',end:'06:00',overnight:true}];
 assert.equal(core.hasShiftOverlap(existing,{employeeId:'e1',date:'2026-12-22',start:'05:00',end:'09:00'}),true);
 assert.equal(core.hasShiftOverlap(existing,{employeeId:'e1',date:'2026-12-22',start:'06:00',end:'09:00'}),false);
 assert.equal(core.hasShiftOverlap(existing,{employeeId:'e1',date:'2026-12-21',start:'21:00',end:'23:00'}),true);
 assert.equal(core.hasShiftOverlap(existing,{employeeId:'e2',date:'2026-12-21',start:'22:00',end:'23:00'}),false);
});


test('leave overlap prevents duplicate and intersecting requests but permits adjacent dates and rejected requests',()=>{
 const existing=[{employeeId:'e1',from:'2026-12-10',to:'2026-12-12',status:'Pending'},{employeeId:'e1',from:'2026-12-20',to:'2026-12-22',status:'Rejected'}];
 assert.equal(core.hasLeaveOverlap(existing,{employeeId:'e1',from:'2026-12-12',to:'2026-12-14'}),true);
 assert.equal(core.hasLeaveOverlap(existing,{employeeId:'e1',from:'2026-12-13',to:'2026-12-15'}),false);
 assert.equal(core.hasLeaveOverlap(existing,{employeeId:'e1',from:'2026-12-21',to:'2026-12-23'}),false);
 assert.equal(core.hasLeaveOverlap(existing,{employeeId:'e2',from:'2026-12-10',to:'2026-12-12'}),false);
 assert.equal(core.hasLeaveOverlap(existing,{employeeId:'e1',from:'2026-02-31',to:'2026-03-01'}),true);
});

test('shift validation rejects missing employee, invalid date, and zero-duration shifts',()=>{
 assert.equal(core.hasShiftOverlap([],{employeeId:'e1',date:'2026-12-21',start:'09:00',end:'09:00'}),true);
 assert.equal(core.hasShiftOverlap([],{date:'2026-12-21',start:'09:00',end:'10:00'}),true);
 assert.equal(core.hasShiftOverlap([],{employeeId:'e1',date:'2026-02-31',start:'09:00',end:'10:00'}),true);
});


test('approval workflow enforces valid forward-only transitions',()=>{
 assert.deepEqual(core.transitionApproval('Pending','Processing'),{ok:true,status:'Processing'});
 assert.deepEqual(core.transitionApproval('Processing','Approved'),{ok:true,status:'Approved'});
 assert.deepEqual(core.transitionApproval('Approved','Completed'),{ok:true,status:'Completed'});
 assert.equal(core.transitionApproval('Rejected','Approved').ok,false);
 assert.equal(core.transitionApproval('Completed','Pending').ok,false);
 assert.equal(core.transitionApproval('Pending','Completed').ok,false);
});

test('payroll rejects invalid wage, contribution rate, and excessive advance cut',()=>{
 const base={employeeId:'e1',month:'2026-12',monthDays:31,paidDays:31,gross:30000,pfWage:15000,pfRate:12,esiRate:0,pt:200,oldAdvance:500,advance:0,advanceCut:100,other:0};
 assert.ok(core.calculatePayroll({...base,pfWage:35000}).error);
 assert.ok(core.calculatePayroll({...base,pfRate:101}).error);
 assert.ok(core.calculatePayroll({...base,advanceCut:501}).error);
 assert.ok(core.calculatePayroll({...base,paidDays:32}).error);
});

test('attendance parser keeps employee names intact while parsing status tokens',()=>{
 const a=core.parseAttendanceLine('12) Rohidas B Pawar - Present');
 assert.equal(a.name,'Rohidas B Pawar');assert.equal(a.status,'Present');
 const b=core.parseAttendanceLine('दीपक शिंदे अर्धा दिवस');
 assert.equal(b.name,'दीपक शिंदे');assert.equal(b.status,'Half Day');
 const c=core.parseAttendanceLine('Sunil Kuchekar A');
 assert.equal(c.name,'Sunil Kuchekar');assert.equal(c.status,'Absent');
});


test('PF base remains separate from PT and advance deductions in net salary',()=>{
 const out=core.calculatePayroll({employeeId:'e2',month:'2026-12',monthDays:30,paidDays:30,gross:30000,pfWage:15000,pfRate:12,esiRate:0,pt:200,oldAdvance:1000,advance:500,advanceCut:300,other:100,overtimePay:0});
 assert.equal(out.value.pf,1800);
 assert.equal(out.value.pfWage,15000);
 assert.equal(out.value.remainingAdvance,1200);
 assert.equal(out.value.net,27600);
});

test('calendar date validation handles leap years and impossible month lengths',()=>{
 assert.equal(core.isValidIsoDate('2024-02-29'),true);
 assert.equal(core.isValidIsoDate('2026-02-29'),false);
 assert.equal(core.isValidIsoDate('2026-13-01'),false);
 assert.equal(core.isValidIsoDate('2026-04-31'),false);
});


test('payroll edit values can be recalculated without applying proration twice',()=>{
 const input={employeeId:'e3',month:'2026-12',monthDays:31,paidDays:15,gross:31000,pfWage:15000,pfRate:12,esiRate:0,pt:200,oldAdvance:0,advance:0,advanceCut:0,other:0};
 const first=core.calculatePayroll(input).value;
 const edited=core.calculatePayroll({...input,gross:first.grossMonthly,pfWage:first.pfWageMonthly}).value;
 assert.equal(edited.gross,first.gross);
 assert.equal(edited.pfWage,first.pfWage);
 assert.equal(edited.pf,first.pf);
});



test('WhatsApp date grouping supports date above a multi-day attendance block',()=>{
 const groups=core.groupAttendanceLinesByDate(['Date: 20/12/2026','Rohidas Pawar Present','Deepak Shendge Absent','Date: 21/12/2026','Sunil Kuchekar P'],'2026-12-01');
 assert.deepEqual(groups.map(g=>[g.date,g.lines.map(x=>x.line)]),[
  ['2026-12-20',['Rohidas Pawar Present','Deepak Shendge Absent']],
  ['2026-12-21',['Sunil Kuchekar P']]
 ]);
});

test('WhatsApp date grouping supports date below each attendance block',()=>{
 const groups=core.groupAttendanceLinesByDate(['Rohidas Pawar Present','Deepak Shendge Absent','Date: 20/12/2026','Sunil Kuchekar P','Date: 21/12/2026'],'2026-12-01');
 assert.deepEqual(groups.map(g=>[g.date,g.lines.map(x=>x.line)]),[
  ['2026-12-20',['Rohidas Pawar Present','Deepak Shendge Absent']],
  ['2026-12-21',['Sunil Kuchekar P']]
 ]);
});



test('previous advance balance ignores payroll months before December 2026',()=>{
 const payroll=[
  {employeeId:'e1',month:'2026-11',remainingAdvance:900},
  {employeeId:'e1',month:'2026-12',remainingAdvance:300},
  {employeeId:'e1',month:'2027-01',remainingAdvance:100}
 ];
 assert.equal(core.previousAdvanceBalance(payroll,'e1','2026-12'),0);
 assert.equal(core.previousAdvanceBalance(payroll,'e1','2027-01'),300);
 assert.equal(core.previousAdvanceBalance(payroll,'e1','2027-02'),100);
});

test('PBKDF2 password hashes are salted and deterministic for the same salt',async()=>{
 const first=await core.hashPassword('sample-password','salt-one');
 const same=await core.hashPassword('sample-password','salt-one');
 const different=await core.hashPassword('sample-password','salt-two');
 assert.equal(first.length,64);
 assert.equal(first,same);
 assert.notEqual(first,different);
});


// Additional focused regression cases for the first-phase attendance and HRMS audit.
test('name normalization handles Marathi Unicode and punctuation consistently',()=>{
 assert.equal(core.normalizePersonName('  रोहिदास-पवार  '),core.normalizePersonName('रोहिदास पवार'));
});
test('department aliases normalize Marathi and English spellings',()=>{
 assert.equal(core.canonicalDepartmentKey('एच विभाग'),'h');
 assert.equal(core.canonicalDepartmentKey('H Zone'),'h');
 assert.equal(core.canonicalDepartmentKey('ऑफिस'),'office');
});
test('WhatsApp parser recognizes Marathi leave status',()=>{
 assert.deepEqual(core.parseAttendanceLine('लक्ष्मी मावशी रजा'),{name:'लक्ष्मी मावशी',status:'Leave'});
});
test('WhatsApp parser rejects a line with no attendance status',()=>{
 assert.ok(core.parseAttendanceLine('Rohidas Pawar').error);
});
test('WhatsApp parser strips numbered bullets and preserves middle initials',()=>{
 assert.deepEqual(core.parseAttendanceLine('3. Rohidas B Pawar - Present'),{name:'Rohidas B Pawar',status:'Present'});
});
test('date grouping uses selected date when no date heading exists',()=>{
 const groups=core.groupAttendanceLinesByDate(['Rohidas Pawar P','Deepak Shendge A'],'2026-12-24');
 assert.equal(groups.length,1);
 assert.equal(groups[0].date,'2026-12-24');
 assert.equal(groups[0].lines.length,2);
});
test('date grouping does not mix attendance blocks separated by dates',()=>{
 const groups=core.groupAttendanceLinesByDate(['Rohidas Pawar P','2026-12-24','Deepak Shendge A'],'2026-12-01');
 assert.deepEqual(groups.map(x=>x.date),['2026-12-24','2026-12-24']);
 assert.equal(groups[0].lines[0].line,'Rohidas Pawar P');
 assert.equal(groups[1].lines[0].line,'Deepak Shendge A');
});
test('payroll accepts the maximum supported 31-day month',()=>{
 const out=core.calculatePayroll({employeeId:'e1',month:'2026-12',monthDays:31,paidDays:31,gross:31000,pfWage:15000,pfRate:0,esiRate:0});
 assert.equal(out.value.gross,31000);
});
test('payroll rejects a month length above 31 days',()=>{
 assert.ok(core.calculatePayroll({employeeId:'e1',month:'2026-12',monthDays:32,paidDays:31,gross:31000}).error);
});
test('payroll rejects net pay below zero after deductions',()=>{
 const out=core.calculatePayroll({employeeId:'e1',month:'2026-12',monthDays:30,paidDays:30,gross:100,pt:200,pfWage:0,pfRate:0,esiRate:0});
 assert.match(out.error,/कपात पगारापेक्षा जास्त/);
});
test('advance carry-forward is isolated by employee and month',()=>{
 const rows=[{employeeId:'e1',month:'2026-12',remainingAdvance:250},{employeeId:'e2',month:'2026-12',remainingAdvance:900}];
 assert.equal(core.previousAdvanceBalance(rows,'e1','2027-01'),250);
 assert.equal(core.previousAdvanceBalance(rows,'e2','2027-01'),900);
});
test('leave overlap allows an immediately following non-overlapping request',()=>{
 const rows=[{employeeId:'e1',from:'2026-12-10',to:'2026-12-12',status:'Approved'}];
 assert.equal(core.hasLeaveOverlap(rows,{employeeId:'e1',from:'2026-12-13',to:'2026-12-15'}),false);
});
test('shift overlap allows adjacent shifts and rejects invalid time formats',()=>{
 const rows=[{employeeId:'e1',date:'2026-12-24',start:'09:00',end:'17:00'}];
 assert.equal(core.hasShiftOverlap(rows,{employeeId:'e1',date:'2026-12-24',start:'17:00',end:'20:00'}),false);
 assert.equal(core.hasShiftOverlap(rows,{employeeId:'e1',date:'2026-12-24',start:'9am',end:'12:00'}),true);
});

(function(root){
'use strict';
function normalizePersonName(value){
 return String(value||'').normalize('NFKC').trim().toLocaleLowerCase('mr-IN').replace(/[\p{P}\p{S}\s]+/gu,'');
}
function canonicalDepartmentKey(value){
 const key=normalizePersonName(value),aliases={
  office:'office',officestaff:'office','ऑफिस':'office','ऑफिसस्टाफ':'office',
  lonavala:'lonavala',lonavalastaff:'lonavala','लोणावळा':'lonavala','लोणावळास्टाफ':'lonavala',
  cvibhag:'c',czone:'c','सीविभाग':'c','कविभाग':'c','कप्रभाग':'c','cविभाग':'c',
  gvibhag:'g',gzone:'g','जीविभाग':'g','गविभाग':'g','गप्रभाग':'g','gविभाग':'g',
  fvibhag:'f',fzone:'f','एफविभाग':'f','फविभाग':'f','fविभाग':'f',
  dvibhag:'d',dzone:'d','डीविभाग':'d','डविभाग':'d','dविभाग':'d',
  hvibhag:'h',hzone:'h','एचविभाग':'h','हविभाग':'h','hविभाग':'h',
  unassigned:'unassigned','विभागनेमलेलानाही':'unassigned'
 };
 return aliases[key]||key||'unassigned';
}
function employeeNameKey(value){
 const clean=String(value||'').normalize('NFKC').trim().replace(/[.,;:]+$/,'');
 const tokens=clean.split(/\s+/).filter(Boolean);
 while(tokens.length>=3&&/^[A-D]$/i.test(tokens[tokens.length-1]))tokens.pop();
 if(tokens.length<2)return normalizePersonName(clean);
 return normalizePersonName(tokens[0])+'|'+normalizePersonName(tokens[tokens.length-1]);
}
function isValidIsoDate(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const [y,m,d]=value.split('-').map(Number),dt=new Date(Date.UTC(y,m-1,d));
 return dt.getUTCFullYear()===y&&dt.getUTCMonth()===m-1&&dt.getUTCDate()===d;
}
function parseDateLine(line){
 const s=String(line||'').trim();let m=s.match(/^(?:(?:दिनांक|date)\s*[:：-]?\s*)?(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/i);
 if(m){const y=+m[1],mo=+m[2],d=+m[3],dt=new Date(Date.UTC(y,mo-1,d));if(dt.getUTCFullYear()===y&&dt.getUTCMonth()===mo-1&&dt.getUTCDate()===d)return y+'-'+String(mo).padStart(2,'0')+'-'+String(d).padStart(2,'0');return '';}
 m=s.match(/^(?:(?:दिनांक|date)\s*[:：-]?\s*)?(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/i);
 if(m){let y=+m[3];if(y<100)y+=2000;const mo=+m[2],d=+m[1],dt=new Date(Date.UTC(y,mo-1,d));if(dt.getUTCFullYear()===y&&dt.getUTCMonth()===mo-1&&dt.getUTCDate()===d)return y+'-'+String(mo).padStart(2,'0')+'-'+String(d).padStart(2,'0');}
 return '';
}
function parseAttendanceLine(line){
 let clean=String(line||'').trim();if(!clean)return {error:'रिकामी ओळ'};
 clean=clean.replace(/^\s*\[[^\]]+\]\s*/,'').replace(/^\s*\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4},?\s+\d{1,2}:\d{2}\s*(?:am|pm)?\s*[-:]\s*/i,'').replace(/^\s*\d{1,2}:\d{2}\s*(?:am|pm)?\s*[-:]\s*/i,'').replace(/^\s*[-*•\d.)]+\s*/,'').trim();
 if(!clean)return {error:'नाव किंवा स्थिती नाही'};
 const re=/(^|[\s:|,;()\-–—])((?:half[\s-]*day|present|absent|leave|l|upasthit|gairhajar|hajer|hajri|अनुपस्थित|गैरहजर|उपस्थित|हजर|रजा|अर्धा[\s-]*दिवस|p|a|hd))(?=$|[\s:|,;()\-–—])/i;
 const match=clean.match(re);if(!match)return {error:'स्थिती ओळखता आली नाही'};
 const token=match[2].toLowerCase().replace(/[\s-]+/g,'');let status;
 if(['leave','l','रजा'].includes(token))status='Leave';
 else if(['absent','a','gairhajar','गैरहजर','अनुपस्थित'].includes(token))status='Absent';
 else if(['halfday','hd','अर्धादिवस'].includes(token))status='Half Day';else status='Present';
 const name=(clean.slice(0,match.index)+' '+clean.slice(match.index+match[0].length)).replace(/^[\s:|,;()\-–—]+|[\s:|,;()\-–—]+$/g,'').replace(/[\s:|,;()\-–—]+/g,' ').trim();
 return name?{name,status}:{error:'नाव सापडले नाही'};
}
function groupAttendanceLinesByDate(rawLines,selectedDate){
 const lines=Array.isArray(rawLines)?rawLines:[];
 const firstDateIndex=lines.findIndex(line=>!!parseDateLine(line));
 const dateOrientation=firstDateIndex>=0&&lines.slice(0,firstDateIndex).some(line=>{const value=String(line||'').trim();return value&&!parseDateLine(value)&&!parseAttendanceLine(value).error;})?'suffix':'prefix';
 const groups=[];let currentLines=[],precedingDate=null;
 for(let index=0;index<lines.length;index++){
  const line=String(lines[index]||'').trim();if(!line)continue;
  const detectedDate=parseDateLine(line);
  if(detectedDate){groups.push({lines:currentLines,precedingDate,followingDate:detectedDate});currentLines=[];precedingDate=detectedDate;continue;}
  currentLines.push({line,number:index+1});
 }
 groups.push({lines:currentLines,precedingDate,followingDate:null});
 return groups.filter(group=>group.lines.length).map(group=>({
  date:((dateOrientation==='prefix'?(group.precedingDate||group.followingDate):(group.followingDate||group.precedingDate))||selectedDate),
  lines:group.lines
 }));
}
function parseAadhaarOcrText(rawText){
 const lines=String(rawText||'').replace(/\r/g,'').split(/\n+/).map(x=>x.trim()).filter(Boolean);
 const joined=lines.join(' ');
 const getValue=pattern=>{const line=lines.find(x=>pattern.test(x));return line?line.replace(pattern,'').trim():'';};
 let name=getValue(/^(?:name|नाम|नाव)\s*[:：-]?\s*/i);
 name=name.replace(/\s+(?:aadhaar|uid|mobile|phone|dob|date of birth|address).*$/i,'').trim();
 if(!name){
  const excluded=/(?:government\s+of\s+india|unique\s+identification|authority\s+of\s+india|uidai|aadhaar|आधार|date\s+of\s+birth|\bdob\b|male|female|पुरुष|स्त्री|address|पत्ता|enrolment|enrollment|year\s+of\s+birth|जन्म)/i;
  const candidate=lines.find(line=>!excluded.test(line)&&/^[\p{L}\p{M}][\p{L}\p{M}\s.'’\-]{2,}$/u.test(line)&&line.split(/\s+/).filter(Boolean).length>=2&&line.split(/\s+/).length<=5);
  if(candidate)name=candidate.trim();
 }
 let aadhaar='';const labeledAadhaar=joined.match(/(?:aadhaar|uid|आधार(?:\s*क्रमांक)?)\D{0,24}(\d{4}[\s-]?\d{4}[\s-]?\d{4})/i);
 if(labeledAadhaar)aadhaar=labeledAadhaar[1].replace(/\D/g,'');
 if(!aadhaar){const m=joined.match(/(?:^|\D)(\d{4}[\s-]?\d{4}[\s-]?\d{4})(?:\D|$)/);if(m)aadhaar=m[1].replace(/\D/g,'');}
 let mobile='';const labeledMobile=joined.match(/(?:mobile|phone|मोबाईल|मोबाइल|फोन)\D{0,20}(?:\+?91[\s-]?)?([6-9]\d{9})/i);
 if(labeledMobile)mobile=labeledMobile[1];
 if(!mobile){const candidates=[...joined.matchAll(/(?:^|\D)([6-9]\d{9})(?!\d)/g)].map(x=>x[1]);mobile=candidates.find(x=>x!==aadhaar.slice(-10))||'';}
 const dobRaw=getValue(/^(?:dob|date of birth|जन्मतारीख|जन्म तारीख|जन्मदिनांक|जन्म दिनांक)\s*[:：-]?\s*/i);
 let dob='';const dm=dobRaw.match(/(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/),iso=dobRaw.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
 if(dm||iso){let y,mo,d;if(dm){d=+dm[1];mo=+dm[2];y=+dm[3];}else{y=+iso[1];mo=+iso[2];d=+iso[3];}const dt=new Date(Date.UTC(y,mo-1,d));if(y>=1900&&dt.getUTCFullYear()===y&&dt.getUTCMonth()===mo-1&&dt.getUTCDate()===d)dob=y+'-'+String(mo).padStart(2,'0')+'-'+String(d).padStart(2,'0');}
 const addressIndex=lines.findIndex(x=>/^(?:address|पत्ता)\s*[:：-]?/i.test(x));
 let address='';
 if(addressIndex>=0){
  const first=lines[addressIndex].replace(/^(?:address|पत्ता)\s*[:：-]?\s*/i,'').trim();
  const parts=first?[first]:[];
  for(let i=addressIndex+1;i<Math.min(lines.length,addressIndex+5);i++){
   const line=lines[i];
   if(/^(?:name|नाम|नाव|aadhaar|uid|आधार|mobile|phone|मोबाईल|मोबाइल|फोन|dob|date of birth|जन्मतारीख|जन्म तारीख|जन्मदिनांक|जन्म दिनांक|gender|लिंग)\s*[:：-]?/i.test(line)||/\b\d{4}\s*\d{4}\s*\d{4}\b/.test(line))break;
   if(parts.join(' ').length+line.length>240)break;
   parts.push(line);
  }
  address=parts.join(', ').replace(/\s+/g,' ').trim();
 }
 return {name,aadhaar,mobile,dob,address};
}
function calculatePayroll(input){
 const x={...input},fields=['monthDays','paidDays','gross','overtimeHours','overtimePay','basicDa','pfAllowances','pfWage','pfRate','pf','esi','esiRate','pt','oldAdvance','advance','advanceCut','other'];
 for(const key of fields){x[key]=Number(x[key]||0);if(!Number.isFinite(x[key])||x[key]<0)return {error:'पगारातील रक्कम किंवा दिवस योग्य नाहीत.'};}
 if(!x.employeeId||!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(x.month||''))return {error:'कर्मचारी आणि पगाराचा महिना निवडा.'};
 if(x.paidDays>x.monthDays)return {error:'पगाराचे दिवस एकूण दिवसांपेक्षा जास्त असू शकत नाहीत.'};
 if(x.pfRate>100||x.esiRate>100)return {error:'PF किंवा ESI दर १०० टक्क्यांपेक्षा जास्त असू शकत नाही.'};
 if(x.pfWage>x.gross)return {error:'PF Wage हा Gross Salary पेक्षा जास्त असू शकत नाही.'};
 if(x.monthDays<1||x.monthDays>31)return {error:'महिन्याचे दिवस तपासा.'};
 if(x.advanceCut>x.oldAdvance+x.advance)return {error:'Advance कपात उपलब्ध Advance पेक्षा जास्त आहे.'};
 x.grossMonthly=x.gross;x.pfWageMonthly=x.pfWage;const factor=x.paidDays/Math.max(1,x.monthDays);
 x.gross=Number((x.grossMonthly*factor).toFixed(2));x.pfWage=Number((x.pfWageMonthly*factor).toFixed(2));
 // When a contribution rate is configured, always recompute from the prorated wage.
 // Manual PF/ESI amounts are retained only when the corresponding rate is zero.
 if(x.pfRate>0)x.pf=Number((x.pfWage*x.pfRate/100).toFixed(2));
 if(x.esiRate>0)x.esi=Number((x.gross*x.esiRate/100).toFixed(2));
 x.totalAdvance=x.oldAdvance+x.advance;x.remainingAdvance=Number((x.totalAdvance-x.advanceCut).toFixed(2));
 x.net=Number((x.gross+x.overtimePay-x.pf-x.esi-x.pt-x.advanceCut-x.other).toFixed(2));
 if(x.net<0)return {error:'कपात पगारापेक्षा जास्त आहे.'};return {value:x};
}
function leaveDaysInYear(from,to,year){
 const y=Number(year);
 if(!Number.isInteger(y)||y<1900||y>9999||!isValidIsoDate(from)||!isValidIsoDate(to)||to<from)return 0;
 const start=from>String(y)+'-01-01'?from:String(y)+'-01-01';
 const end=to<String(y)+'-12-31'?to:String(y)+'-12-31';
 if(end<start)return 0;
 return Math.floor((Date.parse(end+'T00:00:00Z')-Date.parse(start+'T00:00:00Z'))/86400000)+1;
}
function hasLeaveOverlap(existingLeaves,candidate){
 if(!candidate||!candidate.employeeId||!isValidIsoDate(candidate.from)||!isValidIsoDate(candidate.to)||candidate.to<candidate.from)return true;
 return (Array.isArray(existingLeaves)?existingLeaves:[]).some(x=>x.employeeId===candidate.employeeId&&x.status!=='Rejected'&&isValidIsoDate(x.from)&&isValidIsoDate(x.to)&&candidate.from<=x.to&&candidate.to>=x.from);
}
function previousAdvanceBalance(payroll,employeeId,month){
 const appStartMonth='2026-12';
 const prior=(Array.isArray(payroll)?payroll:[]).filter(p=>p.employeeId===employeeId&&String(p.month||'')>=appStartMonth&&String(p.month||'')<String(month||'')).sort((a,b)=>String(a.month).localeCompare(String(b.month)));
 return prior.length?Number(prior[prior.length-1].remainingAdvance??0):0;
}
function hasShiftOverlap(existingShifts,candidate){
 if(!candidate||!candidate.employeeId||!isValidIsoDate(candidate.date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(candidate.start||'')||!/^([01]\d|2[0-3]):[0-5]\d$/.test(candidate.end||'')||candidate.start===candidate.end)return true;
 const day=Date.parse(candidate.date+'T00:00:00Z')/60000;
 const toMinutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3,5));
 const start=day+toMinutes(candidate.start),end=start+(candidate.end<candidate.start?1440:0)+toMinutes(candidate.end)-toMinutes(candidate.start);
 return (Array.isArray(existingShifts)?existingShifts:[]).some(x=>{
  if(x.employeeId!==candidate.employeeId||!isValidIsoDate(x.date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(x.start||'')||!/^([01]\d|2[0-3]):[0-5]\d$/.test(x.end||''))return false;
  const base=Date.parse(x.date+'T00:00:00Z')/60000,a=base+toMinutes(x.start),b=a+(x.end<x.start?1440:0)+toMinutes(x.end)-toMinutes(x.start);
  return start<b&&end>a;
 });
}
function transitionApproval(current,next){
 const allowed={Pending:['Processing','Approved','Rejected'],Processing:['Approved','Rejected'],Approved:['Completed'],Rejected:[],Completed:[]};
 if(current===next)return {ok:true,status:current};
 if(!Object.prototype.hasOwnProperty.call(allowed,current)||!allowed[current].includes(next))return {ok:false,error:'ही मंजुरी स्थिती बदलण्याची परवानगी नाही.'};
 return {ok:true,status:next};
}
async function hashPassword(password,salt){
 const cryptoApi=root.crypto;
 if(!cryptoApi?.subtle)throw new Error('सुरक्षित पासवर्ड एन्क्रिप्शन उपलब्ध नाही.');
 const key=await cryptoApi.subtle.importKey('raw',new TextEncoder().encode(String(password)),'PBKDF2',false,['deriveBits']);
 const bits=await cryptoApi.subtle.deriveBits({name:'PBKDF2',salt:new TextEncoder().encode(String(salt)),iterations:210000,hash:'SHA-256'},key,256);
 return [...new Uint8Array(bits)].map(value=>value.toString(16).padStart(2,'0')).join('');
}
const api={hashPassword,parseDateLine,parseAttendanceLine,groupAttendanceLinesByDate,calculatePayroll,parseAadhaarOcrText,transitionApproval,isValidIsoDate,previousAdvanceBalance,leaveDaysInYear,hasLeaveOverlap,hasShiftOverlap,normalizePersonName,employeeNameKey,canonicalDepartmentKey};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.HRMSCore=api;
})(typeof window!=='undefined'?window:globalThis);

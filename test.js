const fs=require("fs"),path=require("path"),assert=require("assert");
const html=fs.readFileSync(path.join(__dirname,"index.html"),"utf8");

assert(html.includes("<!DOCTYPE html>"));
assert(html.includes("</html>"));
assert((html.match(/<script/g)||[]).length===(html.match(/<\/script>/g)||[]).length, "unbalanced script tags");
assert((html.match(/<style/g)||[]).length===(html.match(/<\/style>/g)||[]).length, "unbalanced style tags");
const core=/<script id="core">([\s\S]*?)<\/script>/.exec(html);
assert(core, "missing script#core");
const m={exports:{}};
new Function("module",core[1])(m);
const C=m.exports;
const a=assert;

a.equal(C.parseHHMM("06:00"),360);
a.equal(C.parseHHMM("0600"),360);
a.equal(C.parseHHMM("18:00"),1080);
a.equal(C.parseHHMM("24:00"),null);
a.equal(C.parseHHMM("7:30"),450);
a.equal(C.parseHHMM("bad"),null);
a.equal(C.parseHHMM("06:00:00"),360);
a.equal(C.parseHHMM("18:00:00"),1080);
a.equal(C.prettyTime("0600"),"06:00");
a.equal(C.prettyTime(90),"01:30");

a.equal(C.shiftHours("06:00","18:00"),12);
a.equal(C.shiftHours("18:00","06:00"),12);
a.equal(C.shiftHours("06:00","06:00"),24);
a.equal(C.shiftHours("10:00","22:00"),12);
a.equal(C.shiftHours("22:00","06:00"),8);
a.equal(C.shiftHours("07:30","19:00"),11.5);

const iv=C.shiftInterval("2026-11-09","18:00","06:00");
a.equal(iv.hours,12);
a.ok(iv.end>iv.start);
const iv24=C.shiftInterval("2026-11-09","06:00","06:00");
a.equal(iv24.hours,24);
a.equal(iv24.end-iv24.start,24*3600000);

const day=C.shiftInterval("2026-11-09","06:00","18:00");
const night=C.shiftInterval("2026-11-09","18:00","06:00");
a.equal(C.overlaps(day,night),false); // touch at 18:00 is not overlap
a.equal(C.restHours(day,night),0);
const other=C.shiftInterval("2026-11-09","08:00","20:00");
a.equal(C.overlaps(day,other),true);
const nextDay=C.shiftInterval("2026-11-10","06:00","18:00");
a.equal(C.overlaps(night,nextDay),false);
a.equal(C.restHours(night,nextDay),0);

a.equal(C.startOfWeek("2026-11-12",0),"2026-11-08"); // Thu -> Sun
a.equal(C.startOfWeek("2026-11-12",1),"2026-11-09"); // Thu -> Mon
a.equal(C.addDays("2026-11-08",7),"2026-11-15");
a.deepEqual(C.weekDates("2026-11-08"),["2026-11-08","2026-11-09","2026-11-10","2026-11-11","2026-11-12","2026-11-13","2026-11-14"]);
a.equal(C.formatWeekLabel("2026-11-08"),"Nov 8–14, 2026");
a.equal(C.formatWeekLabel("2026-11-30"),"Nov 30 – Dec 6, 2026");
a.equal(C.weekdayName("2026-11-09","short"),"Mon");
a.equal(C.shortName("Jordan Hale"),"Hale");
a.equal(C.shortName("Riley"),"Riley");
a.equal(C.fmtHours(36),"36");
a.equal(C.fmtHours(11.5),"11.5");

const week="2026-11-08";
const shifts=[
  {id:"a",date:"2026-11-09",start:"06:00",end:"18:00",employeeId:"e1",siteId:"s1"},
  {id:"b",date:"2026-11-09",start:"06:00",end:"18:00",employeeId:"e1",siteId:"s2"}, // double-book same hours, two sites
  {id:"c",date:"2026-11-10",start:"06:00",end:"18:00",employeeId:"e2",siteId:"s1"},
  {id:"d",date:"2026-11-10",start:"18:00",end:"06:00",employeeId:"e2",siteId:"s1"}, // 0h rest after day
  {id:"e",date:"2026-11-13",start:"06:00",end:"06:00",employeeId:"e3",siteId:"s3"}, // 24h Fri
  {id:"f",date:"2026-11-11",start:"06:00",end:"18:00",employeeId:"e3",siteId:"s1"},
  {id:"g",date:"2026-11-12",start:"06:00",end:"18:00",employeeId:"e3",siteId:"s1"},
  {id:"h",date:"2026-11-14",start:"06:00",end:"18:00",employeeId:"e3",siteId:"s1"},
  {id:"open",date:"2026-11-10",start:"06:00",end:"18:00",employeeId:null,siteId:"s2"}
];
// e3 hours: Wed 12 + Thu 12 + Fri 24 + Sat 12 = 60 exactly — should NOT flag at cap 60
a.equal(C.weekHours(shifts,"e3",week),60);
a.equal(C.weekHours(shifts,"e1",week),24);
a.equal(C.openShifts(shifts,week).length,1);

let issues=C.findConflicts(shifts,{minRestHours:8,maxWeekHours:60,weekStart:week});
const types=issues.map(i=>i.type+"-"+i.employeeId).sort();
a.ok(types.includes("overlap-e1"), types);
a.ok(types.includes("rest-e2"), types);
a.ok(!types.includes("overhours-e3"), "60h exactly should be allowed: "+JSON.stringify(issues.filter(i=>i.employeeId==="e3")));
a.ok(!issues.some(i=>i.type==="overlap"&&i.employeeId==="e2"), "touching day/night should not be overlap");

// drop 1h under rest min, and push e3 over 60
const shifts2=shifts.concat([{id:"i",date:"2026-11-08",start:"06:00",end:"18:00",employeeId:"e3",siteId:"s1"}]);
issues=C.findConflicts(shifts2,{minRestHours:8,maxWeekHours:60,weekStart:week});
a.ok(issues.some(i=>i.type==="overhours"&&i.employeeId==="e3"&&i.hours===72));

// 8h rest exactly is OK; 7.5h is not
const restOk=[
  {id:"r1",date:"2026-11-09",start:"06:00",end:"18:00",employeeId:"e9",siteId:"s1"},
  {id:"r2",date:"2026-11-10",start:"02:00",end:"14:00",employeeId:"e9",siteId:"s1"}
];
issues=C.findConflicts(restOk,{minRestHours:8,maxWeekHours:60,weekStart:week});
a.equal(issues.filter(i=>i.employeeId==="e9").length,0,"8h rest should pass");
const restBad=[
  {id:"r1",date:"2026-11-09",start:"06:00",end:"18:00",employeeId:"e9",siteId:"s1"},
  {id:"r2",date:"2026-11-10",start:"01:30",end:"13:30",employeeId:"e9",siteId:"s1"}
];
issues=C.findConflicts(restBad,{minRestHours:8,maxWeekHours:60,weekStart:week});
a.ok(issues.some(i=>i.type==="rest"&&i.employeeId==="e9"));
a.equal(issues.find(i=>i.type==="rest"&&i.employeeId==="e9").hours,7.5);

// overnight from previous week counts for rest into Sunday
const edge=[
  {id:"n1",date:"2026-11-07",start:"18:00",end:"06:00",employeeId:"e8",siteId:"s1"}, // Sat prev week
  {id:"n2",date:"2026-11-08",start:"10:00",end:"22:00",employeeId:"e8",siteId:"s1"}  // 4h rest
];
issues=C.findConflicts(edge,{minRestHours:8,maxWeekHours:60,weekStart:week});
a.ok(issues.some(i=>i.type==="rest"&&i.employeeId==="e8"&&i.hours===4), JSON.stringify(issues));

let n=0;const nid=()=>"n"+(++n);
const copied=C.copyWeek(shifts,week,"2026-11-15",nid);
a.equal(copied.length,shifts.length);
a.ok(copied.every(s=>s.date>="2026-11-15"&&s.date<="2026-11-21"));
a.equal(copied.find(s=>s.id==="n1").date,"2026-11-16"); // Mon 11/9 -> Mon 11/16
a.ok(copied.every(s=>s.example===false));

const dayCopy=C.copyDay(shifts,"2026-11-09",["2026-11-11","2026-11-12"],nid);
a.equal(dayCopy.length,4); // two Monday shifts x two target days
a.equal(dayCopy.filter(s=>s.date==="2026-11-11").length,2);
a.equal(dayCopy.filter(s=>s.date==="2026-11-12").length,2);

const rep=C.repeatShift({id:"z",date:"2026-11-09",start:"06:00",end:"18:00",employeeId:"e1",siteId:"s1"},3,nid);
a.deepEqual(rep.map(s=>s.date),["2026-11-10","2026-11-11","2026-11-12"]);

const emp={id:"e1",name:"Jordan Hale",role:"Paramedic",phone:""};
const sites=[{id:"s1",name:"Westfield Construction",client:"Westfield"},{id:"s2",name:"Gulf Coast Energy Yard"}];
const templates=[{id:"t-day",name:"Day",start:"06:00",end:"18:00"}];
const shareShifts=[{id:"a",date:"2026-11-09",start:"06:00",end:"18:00",employeeId:"e1",siteId:"s1",templateId:"t-day"}];
const text=C.formatEmployeeShare(emp,shareShifts,sites,templates,week);
a.ok(text.includes("Jordan Hale (Paramedic)"));
a.ok(text.includes("CMD Health Partners"));
a.ok(text.includes("Mon 11/9  Day 06:00–18:00  Westfield Construction  (12h)"));
a.ok(text.includes("Tue 11/10  Off"));
a.ok(text.includes("Total: 12 hours"));

const csv=C.formatWeekCSV(shareShifts.concat([{id:"open",date:"2026-11-10",start:"06:00",end:"18:00",employeeId:null,siteId:"s2",templateId:"t-day"}]),[emp],sites,templates,week);
a.ok(csv.startsWith("Date,Day,Site,Client,Shift,Start,End,Hours,Employee,Role,Phone"));
a.ok(csv.includes("2026-11-09,Mon,Westfield Construction,Westfield,Day,06:00,18:00,12,Jordan Hale,Paramedic,"));
a.ok(csv.includes("OPEN"));
a.equal(C.csvEscape('A,B'),'"A,B"');
a.equal(C.csvEscape('He said "hi"'),'"He said ""hi"""');



a.equal(C.startOfMonth("2026-11-12"),"2026-11-01");
a.equal(C.endOfMonth("2026-11-12"),"2026-11-30");
a.equal(C.endOfMonth("2026-02-01"),"2026-02-28");
a.equal(C.endOfMonth("2024-02-15"),"2024-02-29");
a.equal(C.addMonths("2026-11-01",1),"2026-12-01");
a.equal(C.addMonths("2026-12-01",1),"2027-01-01");
a.equal(C.addMonths("2026-11-01",-1),"2026-10-01");
a.equal(C.formatMonthLabel("2026-11-12"),"November 2026");
a.equal(C.monthDates("2026-11-01").length,30);
a.equal(C.monthDates("2026-11-01")[0],"2026-11-01");
a.equal(C.monthDates("2026-11-01")[29],"2026-11-30");
a.equal(C.inMonth("2026-11-30","2026-11-01"),true);
a.equal(C.inMonth("2026-12-01","2026-11-01"),false);
a.equal(C.inMonth("2026-10-31","2026-11-01"),false);

// Nov 2026 starts on Sunday
a.equal(C.monthGridDates("2026-11-01",0)[0],"2026-11-01");
a.equal(C.monthGridDates("2026-11-01",0).slice(-1)[0],"2026-12-05");
a.equal(C.monthGridDates("2026-11-01",0).length,35);
// Monday week start: pad back to Mon Oct 26
a.equal(C.monthGridDates("2026-11-01",1)[0],"2026-10-26");
a.equal(C.monthGridDates("2026-11-01",1).slice(-1)[0],"2026-12-06");
a.deepEqual(C.weekdayHeaders(0),["Sun","Mon","Tue","Wed","Thu","Fri","Sat"]);
a.deepEqual(C.weekdayHeaders(1),["Mon","Tue","Wed","Thu","Fri","Sat","Sun"]);

// Month hours count only shifts whose date is in the month (not grid padding)
const mShifts=[
  {id:"m1",date:"2026-10-31",start:"06:00",end:"18:00",employeeId:"e1",siteId:"s1"},
  {id:"m2",date:"2026-11-01",start:"06:00",end:"18:00",employeeId:"e1",siteId:"s1"},
  {id:"m3",date:"2026-11-15",start:"18:00",end:"06:00",employeeId:"e1",siteId:"s1"},
  {id:"m4",date:"2026-11-30",start:"06:00",end:"06:00",employeeId:"e1",siteId:"s1"},
  {id:"m5",date:"2026-12-01",start:"06:00",end:"18:00",employeeId:"e1",siteId:"s1"},
  {id:"m6",date:"2026-11-10",start:"06:00",end:"18:00",employeeId:"e2",siteId:"s2"},
  {id:"openm",date:"2026-11-10",start:"06:00",end:"18:00",employeeId:null,siteId:"s2"}
];
a.equal(C.monthHours(mShifts,"e1","2026-11-01"),48); // 12 + 12 + 24
a.equal(C.monthHours(mShifts,"e2","2026-11-01"),12);
a.equal(C.openShiftsMonth(mShifts,"2026-11-01").length,1);
a.equal(C.hoursByEmployeeMonth(mShifts,[{id:"e1",name:"Jordan Hale",role:"Paramedic"}],"2026-11-01")[0].hours,48);
a.equal(C.filterMonthShifts(mShifts,"2026-11-01").length,5); // 4 assigned in Nov + 1 open (excludes Oct 31 and Dec 1)
a.equal(C.filterMonthShifts(mShifts,"2026-11-01",{type:"site",id:"s2"}).length,2);
a.equal(C.monthHours(mShifts,"e1","2026-11-01",{type:"site",id:"s2"}),0);
a.equal(C.openShiftsMonth(mShifts,"2026-11-01",{type:"site",id:"s1"}).length,0);

const memp={id:"e1",name:"Jordan Hale",role:"Paramedic",phone:""};
const msites=[{id:"s1",name:"Westfield Construction",client:"Westfield"},{id:"s2",name:"Gulf Coast Energy Yard"}];
const mtpl=[{id:"t-day",name:"Day",start:"06:00",end:"18:00"}];
const mcsv=C.formatMonthCSV([
  {id:"a",date:"2026-11-01",start:"06:00",end:"18:00",employeeId:"e1",siteId:"s1",templateId:"t-day"},
  {id:"open",date:"2026-11-10",start:"06:00",end:"18:00",employeeId:null,siteId:"s2",templateId:"t-day"},
  {id:"out",date:"2026-10-31",start:"06:00",end:"18:00",employeeId:"e1",siteId:"s1",templateId:"t-day"}
],[memp],msites,mtpl,"2026-11-01");
a.ok(mcsv.startsWith("Date,Day,Site,Client,Shift,Start,End,Hours,Employee,Role,Phone"));
a.ok(mcsv.includes("2026-11-01,Sun,Westfield Construction,Westfield,Day,06:00,18:00,12,Jordan Hale,Paramedic,"));
a.ok(mcsv.includes("OPEN"));
a.ok(!mcsv.includes("2026-10-31"));
a.ok(!mcsv.includes("2026-12-01"));

a.equal(C.initials("Jordan Hale"),"JH");
a.equal(C.initials("Riley"),"RI");
a.equal(C.initials(""),"—");
a.equal(C.siteAbbrev("Westfield Construction"),"WC");
a.equal(C.siteAbbrev("Gulf Coast Energy Yard"),"GCE");
a.equal(C.siteAbbrev("Yard"),"Yar");


// Month conflicts: week overhours entirely in October should not appear in November
const prevWeekOver=[
  {id:"po1",date:"2026-10-25",start:"06:00",end:"06:00",employeeId:"e4",siteId:"s1"},
  {id:"po2",date:"2026-10-26",start:"06:00",end:"06:00",employeeId:"e4",siteId:"s1"},
  {id:"po3",date:"2026-10-27",start:"06:00",end:"06:00",employeeId:"e4",siteId:"s1"}
];
let mIssues=C.findConflictsMonth(prevWeekOver,{minRestHours:8,maxWeekHours:60,weekStartsOn:0,monthStart:"2026-11-01"});
a.ok(!mIssues.some(i=>i.employeeId==="e4"), "prior-week overhours should not flag the next month: "+JSON.stringify(mIssues));

// Rest from Oct 31 night into Nov 1 should flag November
const edgeMonth=[
  {id:"en1",date:"2026-10-31",start:"18:00",end:"06:00",employeeId:"e5",siteId:"s1"},
  {id:"en2",date:"2026-11-01",start:"10:00",end:"22:00",employeeId:"e5",siteId:"s1"}
];
mIssues=C.findConflictsMonth(edgeMonth,{minRestHours:8,maxWeekHours:60,weekStartsOn:0,monthStart:"2026-11-01"});
a.ok(mIssues.some(i=>i.type==="rest"&&i.employeeId==="e5"&&i.hours===4), JSON.stringify(mIssues));

// 24+24+12=60 exactly should not flag; 24 more hours in the same week should
const novExact=[
  {id:"no1",date:"2026-11-08",start:"06:00",end:"06:00",employeeId:"e6",siteId:"s1"},
  {id:"no2",date:"2026-11-09",start:"06:00",end:"06:00",employeeId:"e6",siteId:"s1"},
  {id:"no3",date:"2026-11-10",start:"06:00",end:"18:00",employeeId:"e6",siteId:"s1"}
];
mIssues=C.findConflictsMonth(novExact,{minRestHours:8,maxWeekHours:60,weekStartsOn:0,monthStart:"2026-11-01"});
a.equal(mIssues.filter(i=>i.type==="overhours"&&i.employeeId==="e6").length,0,"60h exactly should be allowed in month too");
mIssues=C.findConflictsMonth(novExact.concat([{id:"no4",date:"2026-11-11",start:"06:00",end:"18:00",employeeId:"e6",siteId:"s1"}]),{minRestHours:8,maxWeekHours:60,weekStartsOn:0,monthStart:"2026-11-01"});
a.ok(mIssues.some(i=>i.type==="overhours"&&i.employeeId==="e6"&&i.hours===72), JSON.stringify(mIssues));

// DST-safe duration: 24h is always 24 via UTC math
a.equal(C.shiftInterval("2026-03-07","06:00","06:00").hours,24); // US spring-forward weekend
a.equal(C.shiftInterval("2026-11-01","18:00","06:00").hours,12); // US fall-back


// Custom-time shifts: hours come from the saved start/end, including minutes, overnight, and 12-hour strings.
a.equal(C.shiftHours("09:00","13:00"),4);
a.equal(C.shiftHours("07:30","15:45"),8.25);
a.equal(C.shiftHours("22:00","06:30"),8.5);
a.equal(C.shiftHours("06:00","06:00"),24);
a.equal(C.parseHHMM("7:30 AM"),450);
a.equal(C.parseHHMM("3:45 PM"),945);
a.equal(C.parseHHMM("12:00 AM"),0);
a.equal(C.parseHHMM("12:15 PM"),735);
a.equal(C.parseHHMM("12:00 PM"),720);
a.equal(C.shiftHours("7:30 AM","3:45 PM"),8.25);
a.equal(C.shiftHours("10:00 PM","6:30 AM"),8.5);
a.equal(C.shiftHours("",""),0);
a.equal(C.shiftHours(null,undefined),0);
a.equal(C.shiftHours("bad","18:00"),0);
a.equal(C.shiftHours("09:00","nope"),0);
a.ok(!Number.isNaN(C.shiftHours("bad","worse")));

const customWeek="2026-12-27";
const customShifts=[
  {id:"p",date:"2026-12-28",start:"06:00",end:"18:00",employeeId:"e1",siteId:"s1",templateId:"t-day"}, // 12
  {id:"c1",date:"2026-12-29",start:"09:00",end:"13:00",employeeId:"e1",siteId:"s1",templateId:null}, // 4 custom
  {id:"c2",date:"2026-12-30",start:"07:30",end:"15:45",employeeId:"e1",siteId:"s1",templateId:null}, // 8.25 custom
  {id:"c3",date:"2026-12-31",start:"22:00",end:"06:30",employeeId:"e1",siteId:"s1",templateId:"custom"}, // 8.5 overnight custom
  {id:"c4",date:"2027-01-01",start:"7:30 AM",end:"3:45 PM",employeeId:"e1",siteId:"s1",templateId:null}, // 8.25 12-hour custom
  {id:"c5",date:"2027-01-02",start:"",end:"",employeeId:"e1",siteId:"s1",templateId:null}, // invalid custom -> 0
  {id:"c6",date:"2026-12-29",start:"bad",end:"18:00",employeeId:"e1",siteId:"s1",templateId:null} // invalid custom -> 0
];
a.equal(C.weekHours(customShifts,"e1",customWeek),12+4+8.25+8.5+8.25);
a.ok(!Number.isNaN(C.weekHours(customShifts,"e1",customWeek)));
a.equal(C.hoursByEmployee(customShifts,[{id:"e1",name:"Jordan Hale",role:"Paramedic"}],customWeek)[0].hours,41);

const customMonth=[
  {id:"m1",date:"2026-12-02",start:"08:15",end:"12:45",employeeId:"e1",siteId:"s1",templateId:null}, // 4.5
  {id:"m2",date:"2026-12-03",start:"06:00",end:"18:00",employeeId:"e1",siteId:"s1",templateId:"t-day"}, // 12
  {id:"m3",date:"2026-12-04",start:"19:00",end:"07:00",employeeId:"e1",siteId:"s1",templateId:null}, // 12 overnight
  {id:"m4",date:"2026-11-30",start:"08:00",end:"16:00",employeeId:"e1",siteId:"s1",templateId:null} // outside month
];
a.equal(C.monthHours(customMonth,"e1","2026-12-01"),4.5+12+12);

// Missing preset times fall back to the template; missing custom times stay 0.
const tpls=[{id:"t-day",name:"Day",start:"06:00",end:"18:00"}];
a.equal(C.shiftHoursOf({start:"",end:"",templateId:"t-day"},tpls),12);
a.equal(C.shiftHoursOf({templateId:"t-day"},tpls),12);
a.equal(C.shiftHoursOf({start:"09:00",end:"13:00",templateId:null},tpls),4);
a.equal(C.shiftHoursOf({start:"",end:"",templateId:null},tpls),0);
a.equal(C.weekHours([{id:"mt",date:"2026-12-28",employeeId:"e1",templateId:"t-day"}],"e1",customWeek,tpls),12);

const shareCustom=C.formatEmployeeShare(
  {id:"e1",name:"Jordan Hale",role:"Paramedic",phone:""},
  [{id:"c1",date:"2026-12-29",start:"09:00",end:"13:00",employeeId:"e1",siteId:"s1",templateId:null}],
  [{id:"s1",name:"Westfield",client:""}],
  tpls,
  customWeek
);
a.ok(shareCustom.includes("Custom 09:00–13:00"), shareCustom);
a.ok(shareCustom.includes("(4h)"), shareCustom);
a.ok(shareCustom.includes("Total: 4 hours"), shareCustom);

const csvCustom=C.formatWeekCSV(
  [{id:"c1",date:"2026-12-29",start:"07:30",end:"15:45",employeeId:"e1",siteId:"s1",templateId:null}],
  [{id:"e1",name:"Jordan Hale",role:"Paramedic",phone:""}],
  [{id:"s1",name:"Westfield",client:""}],
  tpls,
  customWeek
);
a.ok(csvCustom.includes("Custom,07:30,15:45,8.25,Jordan Hale"), csvCustom);

// Overnight custom shift still participates in rest checks.
const customRest=C.findConflicts([
  {id:"n1",date:"2026-12-28",start:"22:00",end:"06:30",employeeId:"e1",siteId:"s1",templateId:null},
  {id:"n2",date:"2026-12-29",start:"10:00",end:"14:00",employeeId:"e1",siteId:"s1",templateId:null}
],{minRestHours:8,maxWeekHours:60,weekStart:customWeek});
a.ok(customRest.some(i=>i.type==="rest"&&i.employeeId==="e1"&&i.hours===3.5), JSON.stringify(customRest));

console.log("ALL PASS");

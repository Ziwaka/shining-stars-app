"use client";
import { useEffect, useState, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { gasRead } from '@/lib/gasClient';
import { personMatchFields, directoryPersonFields, findDirectoryPerson } from '@/lib/personSearch';
import { isAbsentExamValue, ABSENT_LABEL, normalizeExamSubject } from '@/lib/examDisplay';
import { normalizeGradeKey } from '@/lib/gradeKey';
import {
  MAX_COMPARE_STUDENTS, topCompareIds, compareSectionsPresent,
  searchCompareCandidates, addCompareId, removeCompareId, validCompareIds,
} from '@/lib/comparePicker';
import { rankByStream, rankCohort, byRankingOrder, STREAM_ORDER, STREAM_LABEL } from '@/lib/examRanking';
// Exam rows store bare grade ('10'); the directory may say 'Grade 10'.
// Compare by canonical key, never raw string, or a whole grade vanishes.
const examGrade = (v) => normalizeGradeKey(v) || String(v ?? '').trim();

/* ==================== HELPER FUNCTIONS ==================== */
const SUBJECT_DISTINCTION_MAP = {
  Myan: 75, Eng: 75, Bio: 75, Eco: 75,
  Maths: 80, Phys: 80, Chem: 80, Social: 80
};

const isDistinction = (subject, percentage) => {
  const threshold = SUBJECT_DISTINCTION_MAP[subject];
  return threshold ? percentage >= threshold : false;
};

const isFail = (percentage) => percentage < 40;

const getMonthKey = (examName) => {
  const name = (examName || '').toUpperCase();
  if (name.includes('MAY')) return 'MAY';
  if (name.includes('JUL') || name.includes('JULY')) return 'JUL';
  if (name.includes('OCT') || name.includes('OCTOBER')) return 'OCT';
  if (name.includes('DEC') || name.includes('DECEMBER')) return 'DEC';
  if (name.includes('FEB') || name.includes('FEBRUARY')) return 'FEB';
  return null;
};

// Month order for display
const MONTH_ORDER = ['MAY', 'JUL', 'OCT', 'DEC', 'FEB'];
const MONTH_LABEL = { MAY:'မေ', JUL:'ဇူလိုင်', OCT:'အောက်တိုဘာ', DEC:'ဒီဇင်ဘာ', FEB:'ဖေဖော်ဝါရီ' };

/* ==================== STYLE CONSTANTS ==================== */
const S = {
  page: { display:'flex', flexDirection:'column', height:'100dvh', overflow:'hidden', background:'#0f0a1e', color:'#fff', fontFamily:'system-ui,sans-serif' },
  header: { zIndex:40, background:'rgba(15,10,30,0.97)', backdropFilter:'blur(12px)', borderBottom:'1px solid rgba(255,255,255,0.07)', padding:'12px 16px', display:'flex', alignItems:'center', justifyContent:'space-between' },
  card:   { background:'rgba(255,255,255,0.05)', border:'1px solid rgba(255,255,255,0.1)', borderRadius:'16px', padding:'16px' },
  select: { background:'rgba(255,255,255,0.06)', border:'1px solid rgba(255,255,255,0.12)', borderRadius:'12px', padding:'9px 14px', color:'#fff', fontSize:'12px', outline:'none' },
  tabOn:  { background:'#fbbf24', color:'#0f172a', border:'none', borderRadius:'10px', padding:'7px 18px', fontSize:'10px', fontWeight:900, textTransform:'uppercase', cursor:'pointer' },
  tabOff: { background:'rgba(255,255,255,0.06)', color:'rgba(255,255,255,0.4)', border:'none', borderRadius:'10px', padding:'7px 18px', fontSize:'10px', fontWeight:900, textTransform:'uppercase', cursor:'pointer' },
  input:  { background:'rgba(255,255,255,0.06)', border:'1px solid rgba(255,255,255,0.12)', borderRadius:'12px', padding:'9px 14px', color:'#fff', fontSize:'12px', outline:'none', flex:1 },
};

const pctColor = (p) => p >= 80 ? '#34d399' : p >= 60 ? '#60a5fa' : p >= 40 ? '#fbbf24' : '#f87171';
const safeNum = (v) => { const n = parseFloat(v); return isNaN(n) ? 0 : n; };
const RANK_ICON = ['🥇','🥈','🥉'];

/* ==================== COMPONENT ==================== */
export default function MgtPerformanceHub() {
  const router = useRouter();
  const [data, setData]               = useState({ students:[], points:[], rankings:{}, grades:[], subjects:[], scoresData:[], totalActiveByGradeStream:{} });
  const [loading, setLoading]         = useState(true);
  const [selectedGrade, setSelectedGrade] = useState('All');
  const [tab, setTab]                 = useState('rankings');

  const [searchName, setSearchName] = useState('');
  const [perfFilter, setPerfFilter] = useState('All');
  const [selectedSubject, setSelectedSubject] = useState('');
  const [selectedCompareIds, setSelectedCompareIds] = useState([]);
  const [compareQuery, setCompareQuery] = useState('');
  const [compareSection, setCompareSection] = useState('All');
  // Grade whose Compare selection was already initialised once, so a
  // data reload or tab switch never overrides the user's own choices.
  const compareInitGradeRef = useRef(null);
  const [expandedStudentId, setExpandedStudentId] = useState(null);
  const [rankMonth, setRankMonth] = useState(''); // '' = latest exam
  const [rankStream, setRankStream] = useState('Bio');

  // ── UPDATED AUTH CHECK: Allow staff with permission ──
  useEffect(() => {
    const saved = localStorage.getItem('user');
    if (!saved) { router.push('/login'); return; }
    const u = JSON.parse(saved);
    
    // Management user ကို ဒီအတိုင်း ဝင်ခွင့်ပြုသည်။
    if (u.userRole === 'management') {
      loadData();
      return;
    }
    
    // Staff user ဖြစ်ပါက Can_View_Performance_Hub permission ရှိမှသာ ဝင်ခွင့်ပြုသည်။
    if (u.userRole === 'staff') {
      const hasPerm = u['Can_View_Performance_Hub'] === true || u['Can_View_Performance_Hub'] === 'TRUE';
      if (hasPerm) {
        loadData();
        return;
      }
    }
    
    // အထက်ပါအခြေအနေများနှင့် မကိုက်ညီပါက login သို့ ပြန်ညွှန်သည်။
    router.push('/login');
  }, [router]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [init, score, pt] = await Promise.all([
        gasRead({ action:'getInitialData' }),
        gasRead({ action:'getData', sheetName:'Exam_Records' }),
        gasRead({ action:'getData', sheetName:'House_Points' }),
      ]);

      const students = init.students || [];
      const scoresData = score.data || [];
      const points   = (pt.data || []).reverse();

      const grades = [...new Set(students.map(s => examGrade(s.Grade)).filter(Boolean))].sort((a,b)=>(Number(a)||0)-(Number(b)||0) || String(a).localeCompare(String(b)));
      const subjects = [...new Set(scoresData.map(sc => normalizeExamSubject(sc.Subject || sc.Subject_Name)).filter(Boolean))].sort();

      // Calculate total active per grade+stream
      const totalActiveByGradeStream = {};
      scoresData.forEach(sc => {
        const grade = examGrade(sc.Grade);
        const subject = normalizeExamSubject(sc.Subject);
        if (!grade || (subject !== 'Bio' && subject !== 'Eco')) return;
        const key = `${grade}_${subject}`;
        if (!totalActiveByGradeStream[key]) totalActiveByGradeStream[key] = new Set();
        const studentId = sc.Student_ID ? String(sc.Student_ID).trim() : '';
        if (studentId) totalActiveByGradeStream[key].add(studentId);
      });
      const totalActiveCounts = {};
      Object.keys(totalActiveByGradeStream).forEach(key => {
        totalActiveCounts[key] = totalActiveByGradeStream[key].size;
      });

      setData({ students, points, rankings:{}, grades, subjects, scoresData, totalActiveByGradeStream: totalActiveCounts });
    } finally { setLoading(false); }
  };

  const grades = data.grades || [];
  const subjects = data.subjects || [];

  // ── Compare tab: multi‑month data ──
  const availableMonths = useMemo(() => {
    if (selectedGrade === 'All' || !data.scoresData.length) return [];
    const months = new Set();
    data.scoresData
      .filter(sc => examGrade(sc.Grade) === selectedGrade)
      .forEach(sc => {
        const m = getMonthKey(sc.Exam_Name || sc.Term);
        if (m) months.add(m);
      });
    return MONTH_ORDER.filter(m => months.has(m));
  }, [selectedGrade, data.scoresData]);

  const compareData = useMemo(() => {
    if (selectedGrade === 'All' || availableMonths.length === 0 || !data.scoresData.length) return {};
    const gradeScores = data.scoresData.filter(sc => examGrade(sc.Grade) === selectedGrade);
    const result = {};
    const sectionMonthIdx = {}; // studentId -> MONTH_ORDER index the section came from

    gradeScores.forEach(sc => {
      const monthKey = getMonthKey(sc.Exam_Name || sc.Term);
      if (!monthKey || !availableMonths.includes(monthKey)) return;
      const studentId = sc.Student_ID?.toString().trim();
      if (!studentId) return;
      const subject = normalizeExamSubject(sc.Subject);
      if (!subject) return;
      const absent = isAbsentExamValue(sc);
      // Blank with no absent marker is no data, never a fake 0
      // (Number('') is 0 — the old residual). မဖြေ is a real 0 that
      // counts in the fail count, as the approved import counts it.
      if (!absent && (sc.Score === '' || sc.Score === null || sc.Score === undefined)) return;
      const score = absent ? 0 : Number(sc.Score);
      if (isNaN(score)) return;

      if (!result[studentId]) {
        result[studentId] = { name: sc.Name, section: '', months: {} };
      }
      // Latest non-empty section, for the picker dropdown and cards:
      // a student who moved section is found where they are now.
      const section = String(sc.Section || '').trim();
      if (section && MONTH_ORDER.indexOf(monthKey) >= (sectionMonthIdx[studentId] ?? -1)) {
        result[studentId].section = section;
        sectionMonthIdx[studentId] = MONTH_ORDER.indexOf(monthKey);
      }
      if (!result[studentId].months[monthKey]) {
        result[studentId].months[monthKey] = { subs: {}, maxes: {}, absentSubs: {}, total: 0, stream: 'General' };
      }
      let mappedSubject = subject;
      if (subject === 'Bio' || subject === 'Eco') mappedSubject = 'Bio/Eco';
      else if (subject === 'Social') mappedSubject = 'SS';
      const mo = result[studentId].months[monthKey];
      if (subject === 'Bio' || subject === 'Eco') mo.stream = subject;
      else if (mo.stream === 'General' && (sc.Stream === 'Bio' || sc.Stream === 'Eco')) mo.stream = sc.Stream;
      mo.subs[mappedSubject] = score;
      mo.maxes[mappedSubject] = Number(sc.Max_Score) > 0 ? Number(sc.Max_Score) : 100;
      if (absent) mo.absentSubs[mappedSubject] = true; else delete mo.absentSubs[mappedSubject];
      // Recompute, never accumulate: a duplicate spelling of one
      // subject overwrites its cell instead of double-counting.
      result[studentId].months[monthKey].total = Object.values(result[studentId].months[monthKey].subs).reduce((a,v)=>a+v,0);
    });

    // ONE ranking rule (src/lib/examRanking.js): this exam only,
    // Bio/Eco separate, fewer fails first, total desc, ties share a
    // rank and the next rank is skipped (1,2,2,4). Rankings, Compare
    // and Top 5 all read these same ranks, so they cannot disagree.
    availableMonths.forEach(month => {
      const entries = Object.entries(result)
        .filter(([, stu]) => stu.months[month] && Object.keys(stu.months[month].subs).length)
        .map(([id, stu]) => {
          const mo = stu.months[month];
          mo.max = Object.values(mo.maxes).reduce((a,v)=>a+v,0);
          mo.pct = mo.max > 0 ? Math.round((mo.total / mo.max) * 1000) / 10 : 0;
          mo.absents = Object.keys(mo.absentSubs).length;
          mo.failCount = Object.entries(mo.subs).filter(([sub,v]) => (v / (mo.maxes[sub] || 100)) * 100 < 40).length;
          return { id, name: stu.name, total: mo.total, failCount: mo.failCount, stream: mo.stream };
        });
      Object.values(rankByStream(entries)).forEach(list => {
        list.forEach(e => {
          result[e.id].months[month].rank = e.rank;
          result[e.id].months[month].cohortSize = list.length;
        });
      });
    });
    Object.values(result).forEach(stu => {
      for (let i = availableMonths.length - 1; i >= 0; i--) {
        if (stu.months[availableMonths[i]]) { stu.stream = stu.months[availableMonths[i]].stream; break; }
      }
    });

    return result;
  }, [selectedGrade, availableMonths, data.scoresData]);

  const latestMonth = availableMonths.length > 0 ? availableMonths[availableMonths.length - 1] : null;

  // ── Rankings tab: the SAME ranks Compare shows ──
  const selectedMonth = availableMonths.includes(rankMonth) ? rankMonth : latestMonth;
  const streamsFor = (month) => STREAM_ORDER.filter(st =>
    Object.values(compareData).some(stu => stu.months[month]?.stream === st));
  const monthStreams = selectedMonth ? streamsFor(selectedMonth) : [];
  const effectiveStream = monthStreams.includes(rankStream) ? rankStream : (monthStreams[0] || 'Bio');
  const latestStreams = latestMonth ? streamsFor(latestMonth) : [];
  const topStream = latestStreams.includes(rankStream) ? rankStream : (latestStreams[0] || 'Bio');

  const rankingList = useMemo(() => {
    if (!selectedMonth) return [];
    return Object.entries(compareData)
      .filter(([, stu]) => stu.months[selectedMonth]?.stream === effectiveStream)
      .map(([id, stu]) => ({ id, name: stu.name, section: stu.section, ...stu.months[selectedMonth] }))
      .sort(byRankingOrder);
  }, [compareData, selectedMonth, effectiveStream]);

  const currentRankings = useMemo(() => {
    let list = rankingList;
    if (perfFilter === 'Weak') list = list.filter(s => s.pct < 40);
    else if (perfFilter === 'Medium') list = list.filter(s => s.pct >= 40 && s.pct <= 70);
    else if (perfFilter === 'Strong') list = list.filter(s => s.pct > 70);
    if (searchName.trim()) {
      const q = searchName.trim();
      list = list.filter(s => {
        const dirRow = findDirectoryPerson(data.students || [], [], s.id, s.name);
        return personMatchFields([s.name, s.id, ...directoryPersonFields(dirRow)], q);
      });
    }
    return list;
  }, [rankingList, data.students, perfFilter, searchName]);

  const analytics = useMemo(() => {
    if (!rankingList.length) return null;
    return {
      totalAvg: Math.round(rankingList.reduce((sum,s) => sum + s.pct, 0) / rankingList.length * 10) / 10,
      highest: rankingList[0],
      weakCount: rankingList.filter(s => s.pct < 40).length,
      strongCount: rankingList.filter(s => s.pct > 70).length,
      totalStudents: rankingList.length,
    };
  }, [rankingList]);

  // ── By Subject: the selected exam only, ties share a rank ──
  const subjectRankings = useMemo(() => {
    if (selectedGrade === 'All' || !selectedSubject || !selectedMonth) return [];
    const byId = {};
    data.scoresData.forEach(sc => {
      if (examGrade(sc.Grade) !== selectedGrade) return;
      if (getMonthKey(sc.Exam_Name || sc.Term) !== selectedMonth) return;
      if (normalizeExamSubject(sc.Subject || sc.Subject_Name) !== selectedSubject) return;
      const id = String(sc.Student_ID || '').trim();
      if (!id || isAbsentExamValue(sc) || sc.Score === '' || sc.Score == null) return;
      const score = Number(sc.Score);
      if (!isNaN(score)) byId[id] = { id, name: sc.Name, total: score, score, failCount: 0 };
    });
    return rankCohort(Object.values(byId));
  }, [selectedGrade, selectedSubject, selectedMonth, data.scoresData]);

  // Open Compare with the Top 5 ONCE per grade. The old effect re-ran
  // on every compareData identity change and silently undid a Clear
  // or the user's own picks; the ref makes the user's choices stick.
  useEffect(() => {
    if (tab !== 'compare' || selectedGrade === 'All') return;
    if (compareInitGradeRef.current === selectedGrade) return;
    if (!latestMonth || Object.keys(compareData).length === 0) return;
    compareInitGradeRef.current = selectedGrade;
    setSelectedCompareIds(topCompareIds(compareData, latestMonth, 5, topStream));
  }, [tab, selectedGrade, latestMonth, compareData, topStream]);

  const compareIds = useMemo(
    () => validCompareIds(compareData, selectedCompareIds),
    [compareData, selectedCompareIds]
  );
  const compareSections = useMemo(() => compareSectionsPresent(compareData), [compareData]);
  // Universal search fields per student, joined from the directory
  // exactly like the Rankings tab: father/mother, phone, previous
  // school, registration no., town, ... all find the student.
  const compareFieldsById = useMemo(() => {
    const out = {};
    Object.entries(compareData).forEach(([id, stu]) => {
      out[id] = directoryPersonFields(findDirectoryPerson(data.students || [], [], id, stu.name));
    });
    return out;
  }, [compareData, data.students]);
  const compareSearch = useMemo(() => searchCompareCandidates(compareData, {
    query: compareQuery, section: compareSection, selectedIds: compareIds,
    fieldsById: compareFieldsById, latestMonth,
  }), [compareData, compareQuery, compareSection, compareIds, compareFieldsById, latestMonth]);
  const compareFull = compareIds.length >= MAX_COMPARE_STUDENTS;

  const getEnrollment = (student) => (student['Enrollment No.'] || student['Enrollment Number'] || student['Enrollment no.'] || '').toString().trim();

  const filteredPoints = useMemo(() => data.points.filter(p => {
    const pts = safeNum(p.Points ?? p.points ?? p.Point ?? p.Score);
    if (pts === 0) return false;
    if (selectedGrade === 'All') return true;
    const s = data.students.find(st => getEnrollment(st) === p.Student_ID?.toString());
    return examGrade(s?.Grade) === selectedGrade;
  }), [data.points, selectedGrade, data.students]);

  const toggleExpand = (id) => {
    setExpandedStudentId(prev => prev === id ? null : id);
  };

  const StudentExamDetail = ({ studentId, grade }) => {
    if (!studentId || !grade) return null;
    const studentScores = data.scoresData.filter(sc => {
      const id = sc.Student_ID ? String(sc.Student_ID).trim() : '';
      return id === studentId;
    });

    const subjectsList = ['Myan', 'Eng', 'Maths', 'Chem', 'Phys', 'Bio/Eco', 'SS'];
    const monthOrder = MONTH_ORDER;
    const subjectScores = {};
    subjectsList.forEach(sub => {
      subjectScores[sub] = {};
      monthOrder.forEach(m => { subjectScores[sub][m] = null; });
    });

    studentScores.forEach(sc => {
      const subject = normalizeExamSubject(sc.Subject);
      const examName = sc.Exam_Name || sc.Term || '';
      const monthKey = getMonthKey(examName);
      if (!monthKey) return;


      let matchedSubject = null;
      if (subject === 'Bio' || subject === 'Eco') {
        matchedSubject = 'Bio/Eco';
      } else if (subject === 'Social') {
        matchedSubject = 'SS';
      } else {
        matchedSubject = subjectsList.find(s => s === subject);
      }
      if (matchedSubject && subjectScores[matchedSubject]) {
        if (isAbsentExamValue(sc)) subjectScores[matchedSubject][monthKey] = 'ABSENT';
        else {
          const score = Number(sc.Score);
          if (!isNaN(score)) subjectScores[matchedSubject][monthKey] = score;
        }
      }
    });

    const hasAnyScore = monthOrder.some(m => subjectsList.some(sub => subjectScores[sub][m] !== null));
    if (!hasAnyScore) return <div className="text-slate-500 italic p-4">No exam records found for this student.</div>;

    return (
      <div style={{ overflowX:'auto', marginTop:'12px' }}>
        <table className="ss-card-table" style={{ width:'100%', fontSize:'12px', borderCollapse:'collapse', color:'#fff' }}>
          <thead>
            <tr style={{ background:'rgba(255,255,255,0.05)' }}>
              <th style={{ padding:'6px 8px', textAlign:'left', fontWeight:900 }}>Subject</th>
              {monthOrder.map(m => (
                <th key={m} style={{ padding:'6px 8px', textAlign:'center', fontWeight:900 }}>{m}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {subjectsList.map(sub => (
              <tr key={sub} style={{ borderBottom:'1px solid rgba(255,255,255,0.06)' }}>
                <td className="ss-card-title" style={{ padding:'6px 8px', fontWeight:700 }}>{sub}</td>
                {monthOrder.map(m => {
                  const score = subjectScores[sub][m];
                  if (score === null) return <td key={m} data-label={m} style={{ padding:'6px 8px', textAlign:'center', color:'rgba(255,255,255,0.3)' }}>—</td>;
                  if (score === 'ABSENT') return <td key={m} data-label={m} style={{ padding:'6px 8px', textAlign:'center', fontWeight:900, color:'#f87171' }}>{ABSENT_LABEL}</td>;
                  const dist = isDistinction(sub === 'Bio/Eco' ? 'Bio' : sub === 'SS' ? 'Social' : sub, score);
                  const fail = isFail(score);
                  return (
                    <td key={m} data-label={m} style={{ padding:'6px 8px', textAlign:'center', fontWeight:900, color: fail ? '#f87171' : dist ? '#fbbf24' : '#e2e8f0' }}>
                      {score}
                      {dist && <span style={{ color:'#fbbf24', marginLeft:'2px' }}>⭐</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
            {/* Total row */}
            <tr style={{ borderTop:'2px solid rgba(255,255,255,0.1)' }}>
              <td className="ss-card-title" style={{ padding:'6px 8px', fontWeight:900, color:'#60a5fa' }}>Total</td>
              {monthOrder.map(m => {
                const total = subjectsList.reduce((sum, sub) => {
                  const v = subjectScores[sub][m];
                  return typeof v === 'number' ? sum + v : sum; // absent adds 0, never a string
                }, 0);
                const hasScore = subjectsList.some(sub => subjectScores[sub][m] !== null);
                return (
                  <td key={m} data-label={m} style={{ padding:'6px 8px', textAlign:'center', fontWeight:900, color: hasScore ? '#60a5fa' : 'rgba(255,255,255,0.3)' }}>
                    {hasScore ? total : '—'}
                  </td>
                );
              })}
            </tr>
            {/* Rank row */}
            <tr style={{ borderTop:'1px solid rgba(251,191,36,0.3)' }}>
              <td className="ss-card-title" style={{ padding:'6px 8px', fontWeight:900, color:'#fbbf24' }}>🏆 Rank</td>
              {monthOrder.map(m => {
                const hasScore = subjectsList.some(sub => subjectScores[sub][m] !== null);
                if (!hasScore) return <td key={m} data-label={m} style={{ padding:'6px 8px', textAlign:'center', color:'rgba(255,255,255,0.3)' }}>—</td>;
                const mo = compareData[studentId]?.months[m];
                const displayRank = mo?.rank ? `${mo.rank} / ${mo.cohortSize}` : '—';
                return <td key={m} data-label={m} style={{ padding:'6px 8px', textAlign:'center', fontWeight:900, color:'#fbbf24' }}>{displayRank}</td>;
              })}
            </tr>
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div style={S.page}>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}*{box-sizing:border-box}`}</style>

      {/* header */}
      <div style={S.header}>
        <button onClick={() => router.back()} style={{width:'44px',height:'44px',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0, background:'none', border:'none', color:'rgba(255,255,255,0.4)', cursor:'pointer', fontSize:'14px' }}>← Back</button>
        <div style={{ textAlign:'center' }}>
          <p style={{ fontWeight:900, fontSize:'13px', textTransform:'uppercase', letterSpacing:'0.1em', margin:0 }}>Performance Hub</p>
          <p style={{ fontSize:'10px', color:'rgba(255,255,255,0.25)', margin:0, textTransform:'uppercase', letterSpacing:'0.1em' }}>Analytics & Rankings</p>
        </div>
        <button onClick={loadData} style={{width:'44px',height:'44px',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0, background:'none', border:'none', color:'rgba(255,255,255,0.4)', cursor:'pointer', fontSize:'18px' }}>↻</button>
      </div>

      {/* tabs */}
      <div style={{ padding:'12px 16px', display:'flex', gap:'8px', alignItems:'center', flexWrap:'wrap' }}>
        <button onClick={() => setTab('rankings')} style={tab==='rankings'?S.tabOn:S.tabOff}>🏆 Rankings</button>
        <button onClick={() => setTab('bysubject')} style={tab==='bysubject'?S.tabOn:S.tabOff}>📘 By Subject</button>
        <button onClick={() => setTab('compare')}   style={tab==='compare'?S.tabOn:S.tabOff}>⚖️ Compare</button>
        <button onClick={() => setTab('points')}    style={tab==='points'?S.tabOn:S.tabOff}>⭐ House Points</button>
      </div>

      {/* main scrollable */}
      <div style={{flex:1, overflowY:'auto', WebkitOverflowScrolling:'touch', paddingBottom:'80px'}}>
      
      {/* Global filter row */}
      <div style={{ padding:'0 16px 12px', display:'flex', gap:'8px', alignItems:'center', flexWrap:'wrap' }}>
        <select value={selectedGrade} onChange={e => { setSelectedGrade(e.target.value); setExpandedStudentId(null); setSelectedCompareIds([]); setCompareQuery(''); setCompareSection('All'); setSelectedSubject(''); }} style={S.select}>
          <option value="All" style={{ background:'#1a1030', color:'#fff' }}>All Grades</option>
          {grades.map(g => <option key={g} value={g} style={{ background:'#1a1030', color:'#fff' }}>Grade {g}</option>)}
        </select>
        {(tab === 'rankings' || tab === 'bysubject') && selectedGrade !== 'All' && availableMonths.length > 0 && (
          <select data-testid="rank-month" value={selectedMonth || ''} onChange={e => setRankMonth(e.target.value)} style={S.select}>
            {availableMonths.map(m => <option key={m} value={m} style={{ background:'#1a1030', color:'#fff' }}>{MONTH_LABEL[m]} စာမေးပွဲ</option>)}
          </select>
        )}
        {(tab === 'rankings' || tab === 'compare') && selectedGrade !== 'All' && (tab === 'compare' ? latestStreams : monthStreams).length > 1 && (
          <select data-testid="rank-stream" value={tab === 'compare' ? topStream : effectiveStream} onChange={e => setRankStream(e.target.value)} style={S.select}>
            {(tab === 'compare' ? latestStreams : monthStreams).map(st => <option key={st} value={st} style={{ background:'#1a1030', color:'#fff' }}>{STREAM_LABEL[st]}</option>)}
          </select>
        )}
        {tab === 'rankings' && selectedGrade !== 'All' && (
          <>
            <select value={perfFilter} onChange={e => setPerfFilter(e.target.value)} style={S.select}>
              <option value="All" style={{ background:'#1a1030', color:'#fff' }}>All Students</option>
              <option value="Weak" style={{ background:'#1a1030', color:'#fff' }}>Weak (&lt;40%)</option>
              <option value="Medium" style={{ background:'#1a1030', color:'#fff' }}>Medium (40-70%)</option>
              <option value="Strong" style={{ background:'#1a1030', color:'#fff' }}>Strong (&gt;70%)</option>
            </select>
            <input type="text" placeholder="Search anything — name, parent, phone, school, ID..." value={searchName} onChange={e => setSearchName(e.target.value)} style={{ ...S.input, flex:'1 1 220px', minWidth:0 }} />
          </>
        )}
        {tab === 'bysubject' && selectedGrade !== 'All' && (
          <select value={selectedSubject} onChange={e => setSelectedSubject(e.target.value)} style={S.select}>
            <option value="" style={{ background:'#1a1030', color:'#fff' }}>-- Select Subject --</option>
            {subjects.map(sub => <option key={sub} value={sub} style={{ background:'#1a1030', color:'#fff' }}>{sub}</option>)}
          </select>
        )}
      </div>

      <div style={{ padding:'0 16px' }}>
        {loading ? (
          <div style={{ display:'flex', justifyContent:'center', padding:'60px 0' }}>
            <div style={{ width:'32px', height:'32px', border:'3px solid rgba(255,255,255,0.1)', borderTop:'3px solid #fbbf24', borderRadius:'50%', animation:'spin 0.8s linear infinite' }}/>
          </div>
        ) : (
          <>
            {/* ==================== RANKINGS TAB ==================== */}
            {tab === 'rankings' && (
              <div>
                {analytics && (
                  <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(100px,1fr))', gap:'8px', marginBottom:'12px' }}>
                    <div style={{...S.card, padding:'10px', textAlign:'center'}}>
                      <div style={{fontSize:'10px', color:'rgba(255,255,255,0.4)'}}>ပျမ်းမျှ ရမှတ်</div>
                      <div style={{fontWeight:900, fontSize:'20px', color:'#60a5fa'}}>{analytics.totalAvg}%</div>
                    </div>
                    <div style={{...S.card, padding:'10px', textAlign:'center'}}>
                      <div style={{fontSize:'10px', color:'rgba(255,255,255,0.4)'}}>အဆင့် ၁</div>
                      <div style={{fontWeight:900, fontSize:'20px', color:'#34d399'}}>{analytics.highest.total}/{analytics.highest.max}</div>
                      <div style={{fontSize:'10px', color:'rgba(255,255,255,0.3)'}}>{analytics.highest.name}</div>
                    </div>
                    <div style={{...S.card, padding:'10px', textAlign:'center'}}>
                      <div style={{fontSize:'10px', color:'rgba(255,255,255,0.4)'}}>ရမှတ် 40% အောက်</div>
                      <div style={{fontWeight:900, fontSize:'20px', color:'#f87171'}}>{analytics.weakCount}</div>
                    </div>
                    <div style={{...S.card, padding:'10px', textAlign:'center'}}>
                      <div style={{fontSize:'10px', color:'rgba(255,255,255,0.4)'}}>ရမှတ် 70% အထက်</div>
                      <div style={{fontWeight:900, fontSize:'20px', color:'#34d399'}}>{analytics.strongCount}</div>
                    </div>
                  </div>
                )}
                {selectedGrade !== 'All' && selectedMonth && (
                  <p data-testid="rank-note" style={{ fontSize:'11px', color:'rgba(255,255,255,0.45)', margin:'0 0 10px', lineHeight:1.7 }}>
                    {MONTH_LABEL[selectedMonth]} စာမေးပွဲ · {STREAM_LABEL[effectiveStream]} · ကျောင်းသား {rankingList.length} ဦး — ကျဘာသာ နည်းသူ အရင်၊ အမှတ်တူရင် အဆင့်တူ (နောက်အဆင့် ကျော်သည်)။ % သည် ထိုစာမေးပွဲ ရမှတ် ဖြစ်ပါသည်။
                  </p>
                )}
                {selectedGrade === 'All' ? (
                  <div style={{ textAlign:'center', padding:'50px 0', color:'rgba(255,255,255,0.2)' }}>Grade တစ်ခု ရွေးပါ</div>
                ) : currentRankings.length === 0 ? (
                  <div style={{ textAlign:'center', padding:'50px 0', color:'rgba(255,255,255,0.2)' }}>No students found</div>
                ) : (
                  <div style={{ display:'flex', flexDirection:'column', gap:'8px' }}>
                    {currentRankings.map((s) => (
                      <div key={s.id}>
                        <div
                          onClick={() => toggleExpand(s.id)}
                          style={{ ...S.card, display:'flex', alignItems:'center', gap:'12px', padding:'12px 16px',
                            background: expandedStudentId===s.id ? 'rgba(251,191,36,0.1)' : (s.rank===1 ? 'rgba(251,191,36,0.08)' : 'rgba(255,255,255,0.04)'),
                            borderLeft: `4px solid ${expandedStudentId===s.id ? '#fbbf24' : pctColor(s.pct)}`,
                            cursor:'pointer' }}>
                          <div data-testid="rank-number" style={{ flexShrink:0, width:'44px', textAlign:'center', fontWeight:900, fontSize:'15px', color: s.rank <= 3 ? '#fbbf24' : 'rgba(255,255,255,0.55)' }}>
                            {RANK_ICON[s.rank-1] ? `${RANK_ICON[s.rank-1]}${s.rank}` : `#${s.rank}`}
                          </div>
                          <div style={{ flex:1 }}>
                            <p style={{ fontWeight:900, fontSize:'13px', color:'#fff', margin:'0 0 3px' }}>{s.name}{s.section ? <span style={{ fontSize:'10px', color:'rgba(255,255,255,0.35)', fontWeight:700 }}> · အခန်း {s.section}</span> : ''}{s.failCount > 0 ? <span style={{ fontSize:'10px', color:'#f87171' }}> · ကျဘာသာ {s.failCount}{s.absents ? ` (မဖြေ ${s.absents})` : ''}</span> : ''}</p>
                            <div style={{ height:'4px', background:'rgba(255,255,255,0.06)', borderRadius:'99px', overflow:'hidden' }}>
                              <div style={{ height:'100%', width:`${Math.min(100, s.pct)}%`, background: pctColor(s.pct), borderRadius:'99px' }}/>
                            </div>
                          </div>
                          <div style={{ textAlign:'right', flexShrink:0 }}>
                            <p style={{ fontWeight:900, fontSize:'18px', color: pctColor(s.pct), margin:0 }}>{s.total}<span style={{ fontSize:'11px', color:'rgba(255,255,255,0.35)' }}>/{s.max}</span></p>
                            <p style={{ fontSize:'10px', color:'rgba(255,255,255,0.45)', margin:0 }}>ရမှတ် {s.pct}%</p>
                          </div>
                        </div>
                        {/* expand: student info + exam detail table */}
                        {expandedStudentId === s.id && (
                          <div style={{ marginTop:'4px', padding:'8px 16px', background:'rgba(255,255,255,0.03)', borderRadius:'12px' }}>
                            {/* Extra info: Boarding/School, Previous School, City */}
                            {(() => {
                              const student = data.students.find(st => getEnrollment(st) === s.id?.toString());
                              if (student) {
                                const boarding   = student['School/Hostel']      || '—';
                                const prevSchool = student['Transferred from']   || '—';
                                const city       = student['မြို့'] || student['Town'] || '—';
                                return (
                                  <div style={{ display:'flex', flexWrap:'wrap', gap:'12px', marginBottom:'10px', fontSize:'11px', color:'rgba(255,255,255,0.6)' }}>
                                    <span>🏠 <b style={{color:'#fff'}}>{boarding}</b></span>
                                    <span>🏫 <b style={{color:'#fff'}}>{prevSchool}</b></span>
                                    <span>📍 <b style={{color:'#fff'}}>{city}</b></span>
                                  </div>
                                );
                              }
                              return null;
                            })()}
                            {/* Exam detail table */}
                            <StudentExamDetail studentId={s.id} grade={selectedGrade} />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ==================== BY SUBJECT TAB ==================== */}
            {tab === 'bysubject' && (
              <div>
                {selectedGrade === 'All' ? (
                  <div style={{ textAlign:'center', padding:'50px 0', color:'rgba(255,255,255,0.2)' }}>Grade တစ်ခု ရွေးပါ</div>
                ) : !selectedSubject ? (
                  <div style={{ textAlign:'center', padding:'50px 0', color:'rgba(255,255,255,0.2)' }}>Subject တစ်ခု ရွေးပါ</div>
                ) : subjectRankings.length === 0 ? (
                  <div style={{ textAlign:'center', padding:'50px 0', color:'rgba(255,255,255,0.2)' }}>No data for {selectedSubject}</div>
                ) : (
                  <div style={{ display:'flex', flexDirection:'column', gap:'6px' }}>
                    <p style={{ fontSize:'12px', color:'rgba(255,255,255,0.4)', margin:'0 0 8px' }}>{MONTH_LABEL[selectedMonth]} စာမေးပွဲ · <b style={{color:'#fff'}}>{selectedSubject}</b> — ကျောင်းသား {subjectRankings.length} ဦး · အမှတ်တူရင် အဆင့်တူ</p>
                    {subjectRankings.map((s) => (
                      <div key={s.id} style={{...S.card, padding:'10px 16px', display:'flex', alignItems:'center', gap:'10px', background:'rgba(255,255,255,0.03)' }}>
                        <span style={{ width:'32px', textAlign:'center', fontWeight:900, color: s.rank <= 3 ? '#fbbf24' : 'rgba(255,255,255,0.4)' }}>#{s.rank}</span>
                        <span style={{ flex:1, fontWeight:700 }}>{s.name}</span>
                        <span style={{ fontWeight:900, color: pctColor(s.score), fontSize:'16px' }}>{s.score}</span>
                        <div style={{ width:'80px', height:'4px', background:'rgba(255,255,255,0.06)', borderRadius:'99px', overflow:'hidden' }}>
                          <div style={{ height:'100%', width:`${s.score}%`, background: pctColor(s.score), borderRadius:'99px' }}/>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ==================== COMPARE TAB (Multi‑month, Auto all exams) ==================== */}
            {tab === 'compare' && (
              <div>
                {selectedGrade === 'All' ? (
                  <div style={{ textAlign:'center', padding:'50px 0', color:'rgba(255,255,255,0.2)' }}>Grade တစ်ခု ရွေးပါ</div>
                ) : availableMonths.length === 0 ? (
                  <div style={{ textAlign:'center', padding:'50px 0', color:'rgba(255,255,255,0.2)' }}>No exam data for this grade yet</div>
                ) : (
                  <>
                    {/* Search-first picker: the full class list is never
                        rendered (the old tab showed one checkbox per
                        student and pushed the comparison off screen). */}
                    <div data-testid="compare-picker" style={{ marginBottom:'10px' }}>
                      <p data-testid="compare-count" style={{ fontSize:'12px', color:'rgba(255,255,255,0.45)', margin:'0 0 6px' }}>
                        <b style={{color:'#fbbf24'}}>{availableMonths.join(', ')}</b>
                        {' '}· ကျောင်းသား {Object.keys(compareData).length} ဦး · ရွေးထားသည် <b style={{color:'#fff'}}>{compareIds.length}/{MAX_COMPARE_STUDENTS}</b>
                      </p>
                      <div style={{ display:'flex', gap:'8px', alignItems:'center', flexWrap:'wrap' }}>
                        <input
                          data-testid="compare-search"
                          type="text"
                          placeholder="ကျောင်းသား ရှာရန် — အမည်၊ မိဘ၊ ဖုန်း၊ ID…"
                          value={compareQuery}
                          onChange={e => setCompareQuery(e.target.value)}
                          style={{ ...S.input, flex:'1 1 200px', minWidth:0, maxWidth:'440px' }}
                        />
                        <select data-testid="compare-section" value={compareSection} onChange={e => setCompareSection(e.target.value)} style={S.select}>
                          <option value="All" style={{ background:'#1a1030', color:'#fff' }}>အခန်းအားလုံး</option>
                          {compareSections.map(sec => <option key={sec} value={sec} style={{ background:'#1a1030', color:'#fff' }}>အခန်း {sec}</option>)}
                        </select>
                      </div>

                      {compareQuery.trim() && (
                        <div data-testid="compare-results" style={{ marginTop:'8px', display:'flex', flexDirection:'column', gap:'4px' }}>
                          {compareSearch.results.length === 0 ? (
                            <p data-testid="compare-no-match" style={{ fontSize:'12px', color:'rgba(255,255,255,0.4)', margin:'4px 0' }}>
                              မတွေ့ပါ — အမည်၊ မိဘ၊ ဖုန်း သို့မဟုတ် ID ဖြင့် ထပ်ရှာကြည့်ပါ
                            </p>
                          ) : compareSearch.results.map(r => (
                            <button
                              key={r.id}
                              data-testid="compare-result"
                              data-student-id={r.id}
                              disabled={r.selected || compareFull}
                              onClick={() => setSelectedCompareIds(prev => addCompareId(validCompareIds(compareData, prev), r.id).ids)}
                              style={{ display:'flex', alignItems:'center', gap:'10px', width:'100%', textAlign:'left', background: r.selected ? 'rgba(251,191,36,0.1)' : 'rgba(255,255,255,0.05)', border:'1px solid rgba(255,255,255,0.08)', borderRadius:'12px', padding:'8px 12px', color:'#fff', cursor: (r.selected || compareFull) ? 'default' : 'pointer', opacity: (!r.selected && compareFull) ? 0.45 : 1 }}
                            >
                              <span style={{ flex:1, minWidth:0 }}>
                                <span style={{ display:'block', fontWeight:900, fontSize:'13px', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{r.name}</span>
                                <span style={{ display:'block', fontSize:'10px', color:'rgba(255,255,255,0.4)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                                  {r.id}{r.section ? ` · အခန်း ${r.section}` : ''}{r.latestTotal !== null ? ` · ${latestMonth} ${r.latestTotal}` : ''}{r.latestRank ? ` · အဆင့် ${r.latestRank}` : ''}
                                </span>
                              </span>
                              <span style={{ flexShrink:0, fontSize:'11px', fontWeight:900, color: r.selected ? '#fbbf24' : '#34d399' }}>
                                {r.selected ? '✓ ရွေးပြီး' : '+ ထည့်မည်'}
                              </span>
                            </button>
                          ))}
                          {compareSearch.moreCount > 0 && (
                            <p data-testid="compare-more" style={{ fontSize:'11px', color:'rgba(255,255,255,0.4)', margin:'4px 0 0' }}>
                              +{compareSearch.moreCount} ဦး ကျန်ပါသေးသည် — ဆက်ရိုက်ပြီး ကျဉ်းအောင် ရှာပါ
                            </p>
                          )}
                        </div>
                      )}

                      {compareFull && (
                        <p data-testid="compare-full-note" style={{ fontSize:'11px', color:'#fbbf24', margin:'8px 0 0' }}>
                          အများဆုံး {MAX_COMPARE_STUDENTS} ဦးသာ နှိုင်းနိုင်ပါသည် — ထပ်ထည့်လိုပါက တစ်ဦး အရင် ဖယ်ပါ
                        </p>
                      )}

                      {/* Quick picks and selected chips share one wrapping
                          row — no row is spent on buttons alone. */}
                      <div style={{ display:'flex', flexWrap:'wrap', alignItems:'center', gap:'6px', marginTop:'8px' }}>
                        <button
                          data-testid="compare-top5"
                          onClick={() => setSelectedCompareIds(topCompareIds(compareData, latestMonth, 5, topStream))}
                          style={{ background:'rgba(251,191,36,0.15)', color:'#fbbf24', border:'1px solid rgba(251,191,36,0.35)', borderRadius:'12px', padding:'7px 12px', fontSize:'12px', fontWeight:900, cursor:'pointer', whiteSpace:'nowrap' }}
                         title={`${MONTH_LABEL[latestMonth]} · ${STREAM_LABEL[topStream]}`}>🏆 ထိပ်ဆုံး 5</button>
                        <button
                          data-testid="compare-clear"
                          onClick={() => setSelectedCompareIds([])}
                          disabled={compareIds.length === 0}
                          style={{ background:'rgba(255,255,255,0.06)', color: compareIds.length ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.25)', border:'1px solid rgba(255,255,255,0.12)', borderRadius:'12px', padding:'7px 12px', fontSize:'12px', fontWeight:900, cursor: compareIds.length ? 'pointer' : 'default', whiteSpace:'nowrap' }}
                        >ရှင်းမည်</button>
                          {compareIds.map(id => (
                            <span key={id} data-testid="compare-chip" data-student-id={id} style={{ display:'inline-flex', alignItems:'center', gap:'6px', background:'rgba(251,191,36,0.15)', border:'1px solid rgba(251,191,36,0.3)', padding:'2px 4px 2px 10px', borderRadius:'20px', fontSize:'11px', fontWeight:700, lineHeight:1.5 }}>
                              {compareData[id].name}
                              <button
                                data-testid="compare-chip-remove"
                                aria-label={`${compareData[id].name} ကို ဖယ်မည်`}
                                onClick={() => setSelectedCompareIds(prev => removeCompareId(prev, id))}
                                style={{ background:'rgba(255,255,255,0.1)', border:'none', color:'rgba(255,255,255,0.8)', borderRadius:'50%', width:'18px', height:'18px', lineHeight:'18px', padding:0, fontSize:'11px', cursor:'pointer', flexShrink:0 }}
                              >✕</button>
                            </span>
                          ))}
                      </div>
                    </div>

                    {/* One compact card per student: Subject × months fits
                        a phone, so nothing ever scrolls sideways. The old
                        table put up to 10 students × every month in one
                        overflowX row. */}
                    {compareIds.length === 0 ? (
                      <div data-testid="compare-empty" style={{ textAlign:'center', padding:'36px 12px', color:'rgba(255,255,255,0.35)', fontSize:'12px', lineHeight:1.8 }}>
                        နှိုင်းကြည့်ရန် ကျောင်းသား ရှာပြီး ရွေးပါ<br />သို့မဟုတ် “ထိပ်ဆုံး 5” ကို နှိပ်ပါ
                      </div>
                    ) : (
                      <div data-testid="compare-cards" style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(min(300px, 100%), 1fr))', gap:'10px', alignItems:'start' }}>
                        {compareIds.map(id => {
                          const stu = compareData[id];
                          return (
                            <div key={id} data-testid="compare-card" data-student-id={id} style={{ ...S.card, padding:'12px 14px', minWidth:0 }}>
                              <div style={{ display:'flex', alignItems:'flex-start', gap:'8px', marginBottom:'6px' }}>
                                <div style={{ flex:1, minWidth:0 }}>
                                  <p style={{ fontWeight:900, fontSize:'13px', color:'#fbbf24', margin:0, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{stu.name}</p>
                                  <p style={{ fontSize:'10px', color:'rgba(255,255,255,0.4)', margin:'2px 0 0', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                                    {id}{stu.section ? ` · အခန်း ${stu.section}` : ''}{stu.stream ? ` · ${STREAM_LABEL[stu.stream]}` : ''}
                                  </p>
                                </div>
                                <button
                                  data-testid="compare-card-remove"
                                  aria-label={`${stu.name} ကို ဖယ်မည်`}
                                  onClick={() => setSelectedCompareIds(prev => removeCompareId(prev, id))}
                                  style={{ background:'rgba(255,255,255,0.07)', border:'none', color:'rgba(255,255,255,0.6)', borderRadius:'50%', width:'24px', height:'24px', lineHeight:'24px', padding:0, fontSize:'11px', cursor:'pointer', flexShrink:0 }}
                                >✕</button>
                              </div>
                              <table className="ss-readable-table" style={{ width:'100%', borderCollapse:'collapse', fontSize:'12px', color:'#fff', tableLayout:'fixed' }}>
                                <thead>
                                  <tr style={{ borderBottom:'1px solid rgba(255,255,255,0.12)' }}>
                                    <th style={{ width:'28%', padding:'4px 4px', textAlign:'left', fontSize:'10px', color:'rgba(255,255,255,0.45)' }}>Subject</th>
                                    {availableMonths.map(m => (
                                      <th key={m} style={{ padding:'4px 4px', textAlign:'center', fontSize:'10px', color:'rgba(255,255,255,0.45)' }}>{m}</th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody>
                                  {['Myan', 'Eng', 'Maths', 'Chem', 'Phys', 'Bio/Eco', 'SS'].map(sub => (
                                    <tr key={sub} style={{ borderBottom:'1px solid rgba(255,255,255,0.05)' }}>
                                      <td style={{ padding:'5px 4px', fontWeight:700, whiteSpace:'nowrap' }}>{sub}</td>
                                      {availableMonths.map(m => {
                                        const score = stu.months[m]?.subs[sub];
                                        if (score === undefined || score === null) {
                                          return <td key={m} style={{ padding:'5px 4px', textAlign:'center', color:'rgba(255,255,255,0.3)' }}>—</td>;
                                        }
                                        if (stu.months[m]?.absentSubs?.[sub]) {
                                          return <td key={m} style={{ padding:'5px 4px', textAlign:'center', fontWeight:900, color:'#f87171', whiteSpace:'nowrap' }}>{ABSENT_LABEL}</td>;
                                        }
                                        const dist = isDistinction(sub === 'Bio/Eco' ? 'Bio' : sub === 'SS' ? 'Social' : sub, score);
                                        const fail = isFail(score);
                                        return (
                                          <td key={m} style={{ padding:'5px 4px', textAlign:'center', fontWeight:900, whiteSpace:'nowrap', color: fail ? '#f87171' : dist ? '#fbbf24' : '#e2e8f0' }}>
                                            {score}
                                            {dist && <span style={{ fontSize:'10px', marginLeft:'1px' }}>⭐</span>}
                                          </td>
                                        );
                                      })}
                                    </tr>
                                  ))}
                                  <tr style={{ borderTop:'2px solid rgba(255,255,255,0.12)' }}>
                                    <td style={{ padding:'6px 4px', fontWeight:900, color:'#60a5fa' }}>Total</td>
                                    {availableMonths.map(m => {
                                      const total = stu.months[m]?.total ?? null;
                                      return (
                                        <td key={m} style={{ padding:'6px 4px', textAlign:'center', fontWeight:900, whiteSpace:'nowrap', color: total !== null ? '#60a5fa' : 'rgba(255,255,255,0.3)' }}>
                                          {total !== null ? total : '—'}
                                        </td>
                                      );
                                    })}
                                  </tr>
                                  <tr style={{ borderTop:'1px solid rgba(251,191,36,0.3)' }}>
                                    <td style={{ padding:'6px 4px', fontWeight:900, color:'#fbbf24', whiteSpace:'nowrap' }}>🏆 Rank</td>
                                    {availableMonths.map(m => {
                                      const rank = stu.months[m]?.rank;
                                      return (
                                        <td key={m} style={{ padding:'6px 4px', textAlign:'center', fontWeight:900, whiteSpace:'nowrap', color: rank ? '#fbbf24' : 'rgba(255,255,255,0.3)' }}>
                                          {rank ? rank : '—'}
                                        </td>
                                      );
                                    })}
                                  </tr>
                                </tbody>
                              </table>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* ==================== HOUSE POINTS TAB ==================== */}
            {tab === 'points' && (
              <div style={{ display:'flex', flexDirection:'column', gap:'8px' }}>
                {filteredPoints.length === 0 ? (
                  <div style={{ textAlign:'center', padding:'50px 0', color:'rgba(255,255,255,0.2)' }}>House points records မရှိသေးပါ</div>
                ) : filteredPoints.slice(0, 30).map((p, i) => {
                  const pts = safeNum(p.Points ?? p.points ?? p.Point ?? p.Score);
                  const pos = pts >= 0;
                  return (
                    <div key={i} style={{ ...S.card, padding:'12px 16px', display:'flex', justifyContent:'space-between', alignItems:'center',
                      borderLeft:`4px solid ${pos?'#34d399':'#f87171'}`,
                      background:`rgba(${pos?'52,211,153':'248,113,113'},0.05)` }}>
                      <div style={{ flex:1 }}>
                        <div style={{ display:'flex', alignItems:'center', gap:'8px', marginBottom:'3px', flexWrap:'wrap' }}>
                          <p style={{ fontWeight:900, fontSize:'12px', color:'#fff', margin:0 }}>{p.Name}</p>
                          <span style={{ fontSize:'10px', padding:'1px 8px', borderRadius:'99px', background:'rgba(255,255,255,0.08)', color:'rgba(255,255,255,0.4)', fontWeight:900 }}>{p.Category}</span>
                          {p.House_Name && <span style={{ fontSize:'10px', color:'rgba(255,255,255,0.3)' }}>{p.House_Name}</span>}
                        </div>
                        {p.Remark && <p style={{ fontSize:'10px', color:'rgba(255,255,255,0.35)', margin:0, fontStyle:'italic' }}>&quot;{p.Remark}&quot;</p>}
                        <p style={{ fontSize:'10px', color:'rgba(255,255,255,0.2)', margin:'3px 0 0' }}>{p.Date} · {p.Recorded_By}</p>
                      </div>
                      <div style={{ flexShrink:0, marginLeft:'12px', textAlign:'right' }}>
                        <span style={{ fontWeight:900, fontSize:'20px', color: pos?'#34d399':'#f87171' }}>
                          {pos?'+':''}{pts}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
      </div>
    </div>
  );
}
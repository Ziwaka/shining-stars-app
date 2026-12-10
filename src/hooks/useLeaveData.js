// src/hooks/useLeaveData.js
import { useState, useEffect, useMemo } from 'react';
import { WEB_APP_URL } from '@/lib/api';
import {
  getTodayMM,
  formatMMDate,
  parseMMDate,
  isDateInRange,
  compareMMDates
} from '@/features/leave/components/DateHelpers';

// Leave durations are recomputed via src/lib/duration.js (never trust Total_Days).
import { displayLeaveDays } from '@/lib/duration';

// Project fetched rows to named fields at the fetch boundary. Whole-row
// state is dropped. STAFF_LOGIN: GAS getData returns the Staff_Login
// floor to MANAGEMENT ONLY, so fetchStaff is denied for staff and
// student sessions; the denial is surfaced honestly via the
// staffDenied flag (empty staff list + staffDenied=true, no crash).
// Do NOT migrate to getStaffDirectory speculatively: its live
// headers/allowlist are unverified.
function projectLeaveRow(l) {
  return {
    Date_Applied: l.Date_Applied, User_Type: l.User_Type, User_ID: l.User_ID,
    Name: l.Name, Leave_Type: l.Leave_Type, Start_Date: l.Start_Date,
    End_Date: l.End_Date, Total_Days: l.Total_Days, Reason: l.Reason,
    Reporter_Name: l.Reporter_Name, Relationship: l.Relationship,
    Phone: l.Phone, Email: l.Email, Method: l.Method,
    Approved_By: l.Approved_By, Status: l.Status, Remark: l.Remark,
    Role: l.Role, Grade: l.Grade, Section: l.Section, Class: l.Class,
    Notes: l.Notes, Attachment_Link: l.Attachment_Link,
    Leave_Mode: l.Leave_Mode, Duration_Type: l.Duration_Type,
    Half_Day_Part: l.Half_Day_Part, Period_Range: l.Period_Range,
    Leave_Detail: l.Leave_Detail,
  };
}
function projectStudentRow(s) {
  return {
    Student_ID: s.Student_ID, 'Enrollment No.': s['Enrollment No.'],
    Name: s.Name, 'Name (ALL CAPITAL)': s['Name (ALL CAPITAL)'],
    'အမည်': s['အမည်'],
    Grade: s.Grade, Section: s.Section, Class: s.Class,
    Status: s.Status, Phone: s.Phone, Email: s.Email,
    Sex: s.Sex,
    'School/Hostel': s['School/Hostel'], School_Hostel: s.School_Hostel,
  };
}
function projectStaffRow(s) {
  return {
    Staff_ID: s.Staff_ID, Name: s.Name,
    'Name (ALL CAPITAL)': s['Name (ALL CAPITAL)'],
    'အမည်': s['အမည်'], Name_MM: s.Name_MM,
    Position: s.Position, Department: s.Department,
    Phone: s.Phone, Email: s.Email, Status: s.Status,
  };
}

export default function useLeaveData() {
  const [allLeaves, setAllLeaves] = useState([]);
  const [allStudents, setAllStudents] = useState([]);
  const [allStaff, setAllStaff] = useState([]);
  const [staffDenied, setStaffDenied] = useState(false);
  const [statsList, setStatsList] = useState([]);
  const [pending, setPending] = useState([]);
  const [loading, setLoading] = useState(true);

  // getDuplicates: overlapping-date rows for the same person (§6.1).
  // Same person = getPersonHistory OR convention (ApprovalPage
  // :34-38): (User_ID truthy AND equal) OR (Name truthy AND equal).
  // Overlap: startA <= endB && startB <= endA on formatMMDate
  // normalised YYYY-MM-DD dates (End_Date || Start_Date). Type
  // ignored. Rejected and Merged never count (subject or counterpart). Self
  // excluded by _rowIndex (F-F0) + object identity. Display only:
  // this function NEVER feeds any total/count.
  const getDuplicates = (leave) => {
    if (!leave || !allLeaves?.length) return [];
    if (leave.Status === 'Rejected') return [];
    if (leave.Status === 'Merged') return [];
    const normDate = (v) => {
      const s = formatMMDate(v);
      return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
    };
    const sA = normDate(leave.Start_Date);
    const eA = normDate(leave.End_Date || leave.Start_Date);
    if (!sA || !eA) return [];
    return allLeaves.filter((o) => {
      if (o === leave) return false;
      if (leave._rowIndex != null && o._rowIndex != null && o._rowIndex === leave._rowIndex) return false;
      if (o.Status === 'Rejected') return false;
      if (o.Status === 'Merged') return false;
      const sameId = leave.User_ID && leave.User_ID === o.User_ID;
      const sameName = leave.Name && leave.Name === o.Name;
      if (!(sameId || sameName)) return false;
      const sB = normDate(o.Start_Date);
      const eB = normDate(o.End_Date || o.Start_Date);
      if (!sB || !eB) return false;
      return sA <= eB && sB <= eA;
    });
  };

  const fetchLeaves = async () => {
    setLoading(true);
    try {
      const res = await fetch(WEB_APP_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'getData', sheetName: 'Leave_Records' })
      });
      const data = await res.json();
      if (data.success) {
        // Format all dates using our central date utilities
        const formattedLeaves = (data.data || []).map(projectLeaveRow).map((l, index) => {
          const startDate = formatMMDate(l.Start_Date);
          const endDate = formatMMDate(l.End_Date || l.Start_Date);
          const dateApplied = formatMMDate(l.Date_Applied);
          
          return {
            ...l,
            // _rowIndex: full-array index + 2 (header row). Assigned ONCE
            // here so allLeaves AND pending carry the same identity.
            _rowIndex: index + 2,
            Start_Date: startDate,
            End_Date: endDate,
            Date_Applied: dateApplied,
            // Add a field for easy date comparison
            _startObj: startDate !== '-' ? parseMMDate(startDate) : null,
            _endObj: endDate !== '-' ? parseMMDate(endDate) : null,
          };
        });
        
        setAllLeaves(formattedLeaves);
        
        // Pending rows reuse the _rowIndex assigned in formattedLeaves
        // above (full-array index + 2, before filtering).
        const pendingLeaves = formattedLeaves.filter(l => l.Status === 'Pending');
        
        setPending(pendingLeaves);
      }
    } catch (e) {
      console.error('Failed to fetch leaves:', e);
    } finally {
      setLoading(false);
    }
  };

  const fetchStudents = async () => {
    try {
      const res = await fetch(WEB_APP_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'getData', sheetName: 'Student_Directory' })
      });
      const data = await res.json();
      if (data.success) setAllStudents((data.data || []).map(projectStudentRow));
    } catch (e) {
      console.error('Failed to fetch students:', e);
    }
  };

  const fetchStaff = async () => {
    try {
      const res = await fetch(WEB_APP_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'getData', sheetName: 'Staff_Login' })
      });
      // Staff_Login may be denied by GAS (protected sheet): an HTTP 401 or
      // a success:false response means an empty staff list plus the
      // staffDenied flag, rendered gracefully (lookups fall back to
      // the leave row itself). No crash, no silent empty data.
      if (!res.ok) { setAllStaff([]); setStaffDenied(true); return; }
      const data = await res.json();
      if (data.success) { setAllStaff((data.data || []).map(projectStaffRow)); setStaffDenied(false); }
      else { setAllStaff([]); setStaffDenied(true); }
    } catch (e) {
      console.error('Failed to fetch staff:', e);
    }
  };

  useEffect(() => {
    Promise.all([fetchLeaves(), fetchStudents(), fetchStaff()]);
  }, []);

  // Today in Myanmar time (YYYY-MM-DD)
  const today = getTodayMM();

  // Get today's absent users
  const getTodayAbsentUsers = useMemo(() => {
    const todayLeaves = allLeaves.filter(l => 
      (l.Status === 'Approved' || l.Status === 'AWOL') && 
      isDateInRange(today, l.Start_Date, l.End_Date)
    );

    const seenToday = new Set();
    return todayLeaves.filter(l => {
      const todayKey = `${l.User_Type || ''}_${l.User_ID || l.Name}`;
      if (seenToday.has(todayKey)) return false;
      seenToday.add(todayKey);
      return true;
    }).map(l => {
      const student = allStudents.find(s => s.Student_ID === l.User_ID || s.Name === l.Name);
      const staff = allStaff.find(s => s.Staff_ID === l.User_ID || s.Name === l.Name);
      const userInfo = student || staff || {};
      
      return {
        id: l.User_ID,
        name: l.Name,
        type: l.User_Type || (student ? 'STUDENT' : 'STAFF'),
        grade: student?.Grade || '',
        totalDays: displayLeaveDays(l),
        todayReason: {
          text: l.Reason,
          type: l.Leave_Type,
          attachment: l.Attachment_Link,
          remark: l.Remark || '',  // Include remark
          Start_Date: l.Start_Date,
          End_Date: l.End_Date,
          Leave_Mode: l.Leave_Mode,
          Duration_Type: l.Duration_Type,
          Half_Day_Part: l.Half_Day_Part,
          Period_Range: l.Period_Range,
          Leave_Detail: l.Leave_Detail
        },
        // For detailed view
        reasons: [{
          start: l.Start_Date,
          end: l.End_Date,
          text: l.Reason,
          type: l.Leave_Type,
          status: l.Status,
          remark: l.Remark || ''  // Include remark
        }]
      };
    });
  }, [allLeaves, allStudents, allStaff, today]);

  const getTodayAbsentCount = useMemo(() => 
    getTodayAbsentUsers.length, [getTodayAbsentUsers]
  );

  // Generate comprehensive stats for each user
  const statsListData = useMemo(() => {
    const userMap = new Map();

    // Process all approved leaves
    allLeaves.filter(l => l.Status === 'Approved' || l.Status === 'AWOL').forEach(l => {
      const key = `${l.User_Type}_${l.User_ID || l.Name}`;
      
      if (!userMap.has(key)) {
        const student = allStudents.find(s => s.Student_ID === l.User_ID || s.Name === l.Name);
        const staff = allStaff.find(s => s.Staff_ID === l.User_ID || s.Name === l.Name);
        
        userMap.set(key, {
          id: l.User_ID,
          name: l.Name,
          type: l.User_Type || (student ? 'STUDENT' : 'STAFF'),
          grade: student?.Grade || '',
          section: student?.Section || '',
          enrollmentNo: student?.['Enrollment No.'] || '',
          position: staff?.Position || '',
          department: staff?.Department || '',
          phone: l.Phone || student?.Phone || staff?.Phone || '',
          email: l.Email || student?.Email || staff?.Email || '',
          totalDays: 0,
          consecutiveMax: 0,
          weekCount: 0,
          monthCount: 0,
          quarterCount: 0,
          yearCount: 0,
          leaveTypes: {},
          reasons: [],
          allReasons: [],
          leaveDates: []
        });
      }

      const user = userMap.get(key);
      const days = displayLeaveDays(l);
      user.totalDays += days;

      // Track leave types
      user.leaveTypes[l.Leave_Type] = (user.leaveTypes[l.Leave_Type] || 0) + days;

      // Store reason with remark
      user.reasons.push({
        start:      l.Start_Date,
        end:        l.End_Date,
        text:       l.Reason,
        type:       l.Leave_Type,
        status:     l.Status,
        remark:     l.Remark   || '',
        notes:      l.Notes    || '',
        attachment: l.Attachment_Link,
        days: days
      });

      // Track individual dates for consecutive calculation
      if (l._startObj && l._endObj) {
        const currentDate = new Date(l._startObj);
        while (currentDate <= l._endObj) {
          const dateStr = currentDate.toLocaleDateString('en-CA',{timeZone:'Asia/Yangon'});
          user.leaveDates.push(dateStr);
          currentDate.setDate(currentDate.getDate() + 1);
        }
      } else {
        // Fallback if objects not available
        const startParts = l.Start_Date.split('-').map(Number);
        const endParts = l.End_Date.split('-').map(Number);
        if (startParts.length === 3 && endParts.length === 3) {
          const start = new Date(Date.UTC(startParts[0], startParts[1] - 1, startParts[2]));
          const end = new Date(Date.UTC(endParts[0], endParts[1] - 1, endParts[2]));
          for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
            const dateStr = d.toLocaleDateString('en-CA',{timeZone:'Asia/Yangon'});
            user.leaveDates.push(dateStr);
          }
        }
      }
    });

    // All-status history for the detail modal (display only; the stats
    // above stay Approved/AWOL-only). Keyed the same way as userMap.
    allLeaves.forEach(l => {
      if (l.Status === 'Merged') return;
      const aKey = `${l.User_Type}_${l.User_ID || l.Name}`;
      const aUser = userMap.get(aKey);
      if (!aUser) return;
      aUser.allReasons.push({
        start: l.Start_Date,
        end: l.End_Date,
        text: l.Reason,
        type: l.Leave_Type,
        status: l.Status || 'Pending',
        remark: l.Remark || '',
        notes: l.Notes || '',
        attachment: l.Attachment_Link
      });
    });

    // Calculate additional stats for each user
    userMap.forEach(user => {
      // Calculate max consecutive days
      if (user.leaveDates.length > 0) {
        const sortedDates = [...new Set(user.leaveDates)].sort();
        let maxConsecutive = 1;
        let currentConsecutive = 1;
        
        for (let i = 1; i < sortedDates.length; i++) {
          const prev = new Date(sortedDates[i-1]);
          const curr = new Date(sortedDates[i]);
          const diffDays = Math.round((curr - prev) / (1000 * 60 * 60 * 24));
          
          if (diffDays === 1) {
            currentConsecutive++;
            maxConsecutive = Math.max(maxConsecutive, currentConsecutive);
          } else {
            currentConsecutive = 1;
          }
        }
        user.consecutiveMax = maxConsecutive;
      }

      // Count leaves in recent periods using date comparison
      const todayObj = parseMMDate(today);
      const oneWeekAgo = new Date(todayObj); 
      oneWeekAgo.setDate(todayObj.getDate() - 7);
      const oneMonthAgo = new Date(todayObj); 
      oneMonthAgo.setMonth(todayObj.getMonth() - 1);
      const threeMonthsAgo = new Date(todayObj); 
      threeMonthsAgo.setMonth(todayObj.getMonth() - 3);

      // Convert to YYYY-MM-DD for comparison
      const weekAgoStr = oneWeekAgo.toLocaleDateString('en-CA',{timeZone:'Asia/Yangon'});
      const monthAgoStr = oneMonthAgo.toLocaleDateString('en-CA',{timeZone:'Asia/Yangon'});
      const oneYearAgo = new Date(todayObj);
      oneYearAgo.setMonth(todayObj.getMonth() - 12);
      const quarterAgoStr = threeMonthsAgo.toLocaleDateString('en-CA',{timeZone:'Asia/Yangon'});
      const yearAgoStr = oneYearAgo.toLocaleDateString('en-CA',{timeZone:'Asia/Yangon'});

      user.weekCount = user.reasons.filter(r => 
        compareMMDates(r.start, weekAgoStr) >= 0
      ).reduce((sum, r) => sum + (r.days || 0), 0);

      user.monthCount = user.reasons.filter(r => 
        compareMMDates(r.start, monthAgoStr) >= 0
      ).reduce((sum, r) => sum + (r.days || 0), 0);

      user.quarterCount = user.reasons.filter(r => 
        compareMMDates(r.start, quarterAgoStr) >= 0
      ).reduce((sum, r) => sum + (r.days || 0), 0);

      user.yearCount = user.reasons.filter(r =>
        compareMMDates(r.start, yearAgoStr) >= 0
      ).reduce((sum, r) => sum + (r.days || 0), 0);

      // Sort reasons by date (newest first)
      user.reasons.sort((a, b) => compareMMDates(b.start, a.start));
      user.allReasons.sort((a, b) => compareMMDates(b.start, a.start));
    });

    return Array.from(userMap.values());
  }, [allLeaves, allStudents, allStaff, today]);

  // High risk users (3+ consecutive days)
  const highRiskUsers = useMemo(() => 
    statsListData.filter(u => u.consecutiveMax >= 3)
      .sort((a, b) => b.consecutiveMax - a.consecutiveMax)
  , [statsListData]);

  // Top 20 absentees
  const topAbsentees = useMemo(() => 
    statsListData.filter(u => u.totalDays > 0)
      .sort((a, b) => b.totalDays - a.totalDays)
      .slice(0, 20)
  , [statsListData]);

  return {
    allLeaves,
    allStudents,
    allStaff,
    staffDenied,
    statsList: statsListData,
    pending,
    loading,
    fetchLeaves,
    getDuplicates,
    getTodayAbsentUsers,
    getTodayAbsentCount,
    highRiskUsers,
    topAbsentees
  };
}
import { id, range, date, iso, dayKey } from './context.mjs';
export const teachers = [
  'Rahul Sharma',
  'Meera Iyer',
  'Arjun Nair',
  'Kavita Joshi',
  'Imran Khan',
  'Sneha Das',
  'Aditya Verma',
  'Priyanka Patil',
  'Dev Menon',
  'Leena Kapoor',
];
export const subjects = [
  'Mathematics',
  'Science',
  'English',
  'Hindi',
  'Social Science',
  'Computing',
  'Art',
  'Physical Education',
  'Music',
  'Marathi',
];
export const rahulSections = [10, 12, 14, 15, 16];
export const uid = (i) => id('user' + i);
export const names = teachers.map((name, i) => ({
  firstName: name.split(' ')[0],
  lastName: name.split(' ')[1],
  email: i ? 'teacher' + (i + 1) + '@teacher-lab.example.test' : 'teacher@example.com',
}));
const given = [
  'Aarav',
  'Ananya',
  'Vihaan',
  'Diya',
  'Kabir',
  'Saanvi',
  'Ishaan',
  'Meera',
  'Rohan',
  'Ira',
  'Advik',
  'Zoya',
  'Vivaan',
  'Nandini',
  'Atharv',
  'Fatima',
  'Ayaan',
  'Riya',
  'Shaurya',
  'Aditi',
];
const family = [
  'Agarwal',
  'Desai',
  'Tripathi',
  'Nair',
  'Jain',
  'Roy',
  'Khan',
  'Kulkarni',
  'Reddy',
  'Singh',
  'Mishra',
  'Pillai',
  'Kapoor',
  'Mehta',
  'Patel',
  'Bose',
  'Yadav',
  'Saxena',
  'Das',
  'Kaur',
];
const parents = ['Sunita', 'Vikram', 'Deepa', 'Suresh', 'Asha', 'Manoj', 'Farah', 'Sanjay', 'Anita', 'Ravi'];
const student = (i) => id('student' + i),
  staff = (i) => id('staff' + i),
  section = (i) => id('section' + i),
  subject = (i) => id('subject' + i);
const year = Number(dayKey.slice(0, 4)) - (Number(dayKey.slice(5, 7)) < 4 ? 1 : 0);
export const academicYearId = id('year' + year);
const daysAgo = (n) => date(-n);
const holidays = [-1, 0, 1].map(
  (n) => (Date.UTC(date(0).getUTCFullYear(), date(0).getUTCMonth() + n, 25) - date(0).getTime()) / 86400000,
);
export const working = (d) =>
  ![0, 6].includes(d.getUTCDay()) && !holidays.some((n) => iso(date(n)) === iso(d));
export const history = [];
for (let n = 1; history.length < 30; n++) if (working(daysAgo(n))) history.push(daysAgo(n));
export const todaySections = working(date(0)) ? range(20, (i) => i).filter((i) => i % 2 === 0) : [];
const owner = (s, k) => (rahulSections.includes(s) && k < 2 ? 0 : 1 + ((s + k) % 8));
const scope = (s, k) => ({ academicYearId, sectionId: section(s), subjectId: subject(k) });
const sections = range(20, (i) => i);
const assignmentPairs = sections.flatMap((s) => [0, 1, 2 + (s % 8)].map((k) => [s, k]));

const topics = [
  'Fractions and ratios',
  'Light and reflection',
  'Story structure',
  'कविता अभ्यास',
  'Mapping rivers',
  'Logical sequences',
  'Colour studies',
  'Team sports',
  'Rhythm and tempo',
  'शब्दसंग्रह',
];
const dates = [-8, -3, 2, 5, 9];
export function fixtures() {
  const rows = {};
  const submissions = [],
    tasks = [],
    schedules = [],
    marks = [],
    bands = [];
  rows.academicYear = [
    {
      id: academicYearId,
      name: year + '–' + (year + 1),
      startDate: new Date(year + '-04-01'),
      endDate: new Date(year + 1 + '-03-31'),
      isCurrent: true,
    },
  ];
  rows.schoolClass = range(10, (i) => ({ id: id('class' + i), name: 'Class ' + (i + 1), sortOrder: i + 1 }));
  rows.section = sections.map((i) => ({
    id: section(i),
    schoolClassId: id('class' + Math.floor(i / 2)),
    name: i % 2 ? 'B' : 'A',
  }));
  rows.subject = subjects.map((name, i) => ({ id: subject(i), name, code: 'SUB' + (i + 1) }));
  rows.staffMember = names.map((t, i) => ({
    id: staff(i),
    ...t,
    employeeNumber: 'TCH' + String(i + 1).padStart(3, '0'),
    phone: '00000100' + String(i).padStart(2, '0'),
    type: 'TEACHING',
    designation: i ? 'Subject Teacher' : 'Class Teacher · 8-A',
    department: i ? 'Academics' : 'Mathematics and Science',
    dateOfJoining: daysAgo(520 + i * 113),
  }));
  rows.schoolUserProfile = teachers.map((displayName, i) => ({
    id: id('profile' + i),
    displayName,
    platformUserId: uid(i),
  }));
  rows.staffSubjectAssignment = assignmentPairs.map(([s, k]) => ({
    id: id('mapping' + s + '-' + k),
    ...scope(s, k),
    staffMemberId: staff(owner(s, k)),
  }));
  rows.student = range(400, (i) => ({
    id: student(i),
    admissionNumber: 'SPS-' + year + '-' + String(i + 1).padStart(4, '0'),
    firstName: given[i % 20],
    lastName: family[(Math.floor(i / 20) + i) % 20],
    dateOfBirth: new Date(Date.UTC(year - 6 - Math.floor(i / 40), i % 12, 1 + (i % 27))),
    gender: i % 2 ? 'FEMALE' : 'MALE',
    admittedAt: rows.academicYear[0].startDate,
  }));
  rows.guardian = rows.student.map((child, i) => ({
    id: id('guardian' + i),
    firstName: parents[i % 10],
    lastName: child.lastName,
    phone: '000002' + String(i).padStart(4, '0'),
    email: 'guardian' + i + '@teacher-lab.example.test',
  }));
  rows.studentGuardian = rows.guardian.map((g, i) => ({
    studentId: student(i),
    guardianId: g.id,
    relationship: i % 2 ? 'Father' : 'Mother',
    isPrimary: true,
  }));
  rows.studentEnrollment = rows.student.map((r, i) => ({
    id: id('enroll' + i),
    studentId: r.id,
    academicYearId,
    sectionId: section(Math.floor(i / 20)),
    enrolledAt: rows.academicYear[0].startDate,
  }));
  rows.portalGuardianAccount = range(20, (i) => ({
    id: id('link' + i),
    guardianId: id('guardian' + (280 + i)),
    platformUserId: uid(10 + i),
    linkedBy: uid(0),
  }));
  rows.studentLeaveRequest = range(20, (i) => ({
    id: id('leave' + i),
    studentId: student(280 + i),
    requestedByUserId: uid(10 + i),
    fromDate: i % 3 === 0 ? date(4) : history[3 + i],
    toDate: i % 3 === 0 ? date(4) : history[3 + i],
    status: ['PENDING', 'APPROVED', 'REJECTED'][i % 3],
    reason: ['Family function', 'Medical appointment', 'Travel'][i % 3],
    createdAt: daysAgo(39),
    ...(i % 3
      ? {
          reviewedByUserId: uid(0),
          reviewedAt: daysAgo(38),
          reviewNote: i % 3 === 1 ? 'Guardian confirmed.' : 'Please submit supporting details.',
        }
      : {}),
  }));
  const attendance = (i, d) => ['ABSENT', 'LATE', 'EXCUSED'][(i + d.getUTCDate()) % 17] ?? 'PRESENT';
  const days = working(date(0)) ? [...history, date(0)] : history;
  rows.studentAttendance = days.flatMap((d) =>
    rows.studentEnrollment.flatMap(({ studentId, sectionId }, i) => {
      const s = Math.floor(i / 20);
      if (iso(d) === dayKey && !todaySections.includes(s)) return [];
      const leave = rows.studentLeaveRequest[i - 280];
      return [
        {
          id: id('sa' + i + iso(d)),
          academicYearId,
          sectionId,
          studentId,
          attendanceDate: d,
          markedAt: d,
          status:
            leave?.status === 'APPROVED' && iso(leave.fromDate) === iso(d) ? 'EXCUSED' : attendance(i, d),
          markedBy: uid(owner(s, 0)),
        },
      ];
    }),
  );
  rows.staffAttendance = days.flatMap((d) =>
    range(10, (i) => ({
      id: id('ta' + i + iso(d)),
      staffMemberId: staff(i),
      attendanceDate: d,
      markedAt: d,
      markedBy: uid(0),
      status: i ? attendance(i, d) : 'PRESENT',
    })),
  );
  for (let i = 0; i < 50; i++) {
    const j = i % 30,
      primary = j < 10,
      [s, k] = primary ? [rahulSections[j % 5], Math.floor(j / 5)] : assignmentPairs[(j - 10) * 3 + 2];
    const assignedBy = uid(owner(s, k)),
      taskId = id('task' + i),
      status = ['CLOSED', 'PUBLISHED', 'PUBLISHED', 'DRAFT', 'PUBLISHED'][j % 5];
    tasks.push({
      id: taskId,
      ...scope(s, k),
      assignedBy,
      type: i < 30 ? 'HOMEWORK' : 'ASSIGNMENT',
      status,
      title: topics[k] + ' · ' + (i < 30 ? 'Practice ' : 'Portfolio ') + (i + 1),
      instructions: 'Review the chapter on ' + topics[k] + '. Explain two examples and show your reasoning.',
      maximumScore: 20,
      dueDate: date(dates[j % 5]),
      createdAt: daysAgo(14),
    });
    if (status === 'DRAFT') continue;
    for (let r = 0; r < 20; r++) {
      const state =
        status === 'CLOSED'
          ? 'SUBMITTED'
          : dates[j % 5] > 0
            ? ['PENDING', 'SUBMITTED', 'SUBMITTED', 'PENDING', 'PENDING'][r % 5]
            : ['PENDING', 'SUBMITTED', 'SUBMITTED', 'LATE', 'MISSING'][r % 5];
      const submitted = ['SUBMITTED', 'LATE'].includes(state),
        evaluated = submitted && (status === 'CLOSED' || r % 5 !== 1);
      submissions.push({
        id: id('submission' + i + '-' + r),
        taskId,
        studentId: student(s * 20 + r),
        status: state,
        ...(submitted
          ? {
              answerText: 'I compared the two examples and explained each step in my notebook.',
              submittedAt: daysAgo(j % 5 === 1 ? (state === 'LATE' ? 2 : 4) : status === 'CLOSED' ? 10 : 2),
            }
          : {}),
        ...(evaluated
          ? {
              score: 10 + (r % 11),
              feedback:
                r % 2 ? 'Good reasoning. Include a labelled diagram.' : 'Clear explanation and careful work.',
              reviewedBy: assignedBy,
              reviewedAt: status === 'CLOSED' ? daysAgo(8) : daysAgo(1),
            }
          : {}),
      });
    }
  }
  rows.learningTask = tasks;
  rows.learningSubmission = submissions;
  rows.learningMaterial = assignmentPairs.map(([s, k], i) => ({
    id: id('material' + i),
    ...scope(s, k),
    title: subjects[k] + ' · NCERT textbooks',
    description: 'Choose your class and subject to open the textbook.',
    resourceUrl: 'https://ncert.nic.in/textbook.php',
    createdBy: uid(owner(s, k)),
  }));
  rows.examination = range(5, (i) => {
    const examinationId = id('exam' + i),
      offset = [-38, -22, -8, 2, 15][i],
      slots = [];
    for (let n = offset; slots.length < 24; n++)
      if (working(date(n)))
        for (const startTime of ['09:00', '10:30', '12:00', '14:00'])
          slots.push({ examDate: date(n), startTime, teachers: new Set(), sections: new Set() });
    const startDate = slots[0].examDate;
    let endDate = startDate;
    for (const [grade, minimumPercent] of [
      ['A', 85],
      ['B', 70],
      ['C', 50],
      ['D', 35],
      ['F', 0],
    ])
      bands.push({ id: id('band' + i + grade), examinationId, grade, minimumPercent });
    for (const [s, k] of assignmentPairs) {
      const scheduleId = id('exam' + i + '-' + s + '-' + k);
      const slot = slots.find((x) => !x.teachers.has(owner(s, k)) && !x.sections.has(s));
      slot.teachers.add(owner(s, k));
      slot.sections.add(s);
      if (slot.examDate > endDate) endDate = slot.examDate;
      schedules.push({
        id: scheduleId,
        examinationId,
        sectionId: section(s),
        subjectId: subject(k),
        examDate: slot.examDate,
        startTime: slot.startTime,
        durationMinutes: 60,
        maximumMarks: 100,
        passingMarks: 35,
      });
      if (i < 3)
        for (let r = 0; r < (i === 2 ? 10 : 20); r++)
          marks.push({
            id: id(scheduleId + '-' + r),
            scheduleId,
            studentId: student(s * 20 + r),
            enteredBy: uid(owner(s, k)),
            enteredAt: slot.examDate,
            marks: 22 + ((r * 13 + i * 7 + s + k) % 79),
          });
    }
    return {
      id: examinationId,
      academicYearId,
      name: [
        'First unit assessment',
        'Mid-term examination',
        'Second unit assessment',
        'Winter assessment',
        'Practical assessment',
      ][i],
      type: ['UNIT_TEST', 'MID_TERM', 'UNIT_TEST', 'OTHER', 'PRACTICAL'][i],
      startDate,
      endDate,
      status: ['COMPLETED', 'COMPLETED', 'MARKS_ENTRY', 'SCHEDULED', 'SCHEDULED'][i],
      createdBy: uid(0),
    };
  });
  rows.examinationGradeBand = bands;
  rows.examSchedule = schedules;
  rows.examinationMark = marks;
  const notices = [
    'Parent–teacher meeting',
    'Winter assessment',
    'Science exhibition',
    'Library returns',
    'Sports day',
    'School holiday',
    'Staff meeting',
    'Art exhibition',
    'Reading circle',
    'Mathematics workshop',
  ];
  const bodies = [
    'Meet guardians in the auditorium at 10 am.',
    'Check the upcoming exam schedules and pending marks.',
    'Submit project titles to the science department.',
    'Return borrowed books before the break.',
    'Confirm house teams with the sports department.',
    'Check the calendar for the school closure.',
    'Bring class attendance summaries to the staff room.',
    'Display selected work in the assembly hall.',
    'Choose a short story for group reading.',
    'Bring examples of practical geometry.',
  ];
  rows.schoolNotification = range(20, (i) => ({
    id: id('notification' + i),
    dedupeKey: 'teacher-lab-' + i,
    userId: uid(i < 10 ? 0 : 1 + (i % 8)),
    kind: 'REMINDER',
    title: notices[i % 10],
    body: bodies[i % 10],
    target: '/teacher/notifications',
    createdAt: daysAgo(i + 1),
    readAt: i % 2 ? daysAgo(i) : null,
  }));
  rows.schoolAnnouncement = notices.map((title, i) => ({
    id: id('announcement' + i),
    title,
    body: bodies[i],
    audience: 'SCHOOL',
    status: 'PUBLISHED',
    publishedAt: daysAgo(i + 1),
    createdBy: uid(0),
  }));
  rows.schoolCalendarEvent = [...holidays, 3, 5, 7].map((n, i) => ({
    id: id('event' + i),
    title: [
      'School closure',
      'Winter holiday',
      'Founders Day holiday',
      'Parent–teacher meeting',
      'Science exhibition',
      'Staff meeting',
    ][i],
    eventType: i < 3 ? 'HOLIDAY' : i === 4 ? 'SCHOOL_EVENT' : 'MEETING',
    startDate: date(n),
    endDate: date(n),
    createdBy: uid(0),
  }));
  return rows;
}

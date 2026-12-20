import { AppLanguage, EventType, ExamType, MessageCategory, PriorityLevel } from '../types/entities';

interface TranslationBundle {
  appName: string;
  navHome: string;
  navInbox: string;
  navDeadlines: string;
  navCalendar: string;
  navExams: string;
  navSettings: string;
  greetingMorning: string;
  greetingAfternoon: string;
  greetingEvening: string;
  productivityNote: string;
  overviewPendingDeadlines: string;
  overviewUpcomingExams: string;
  overviewAssignments: string;
  overviewUnreadMessages: string;
  upcomingDeadlines: string;
  upcomingExams: string;
  recentMessages: string;
  quickActions: string;
  addMessage: string;
  addDeadline: string;
  addExam: string;
  addEvent: string;
  openInbox: string;
  viewAll: string;
  searchPlaceholder: string;
  unreadOnly: string;
  favouritesOnly: string;
  sortNewest: string;
  sortOldest: string;
  sortPriority: string;
  allCategories: string;
  manuallyAdded: string;
  sampleData: string;
  whatsappFuture: string;
  markRead: string;
  markUnread: string;
  createDeadline: string;
  readAloud: string;
  stopReading: string;
  save: string;
  cancel: string;
  delete: string;
  edit: string;
  completed: string;
  pending: string;
  overdue: string;
  dueToday: string;
  dueTomorrow: string;
  upcoming: string;
  categories: Record<MessageCategory, string>;
  priorities: Record<PriorityLevel, string>;
  examTypes: Record<ExamType, string>;
  eventTypes: Record<EventType, string>;
}

export const STRINGS: Record<AppLanguage, TranslationBundle> = {
  [AppLanguage.EN]: {
    appName: 'Campus Sync',
    navHome: 'Home',
    navInbox: 'Inbox',
    navDeadlines: 'Deadlines',
    navCalendar: 'Calendar',
    navExams: 'Exams',
    navSettings: 'Settings',
    greetingMorning: 'Good morning',
    greetingAfternoon: 'Good afternoon',
    greetingEvening: 'Good evening',
    productivityNote: 'Stay ahead of submissions, circulars, and exam schedules.',
    overviewPendingDeadlines: 'Pending deadlines',
    overviewUpcomingExams: 'Upcoming exams',
    overviewAssignments: 'Assignments',
    overviewUnreadMessages: 'Unread messages',
    upcomingDeadlines: 'Upcoming deadlines',
    upcomingExams: 'Upcoming examinations',
    recentMessages: 'Recent messages',
    quickActions: 'Quick actions',
    addMessage: 'Add message',
    addDeadline: 'Add deadline',
    addExam: 'Add exam',
    addEvent: 'Add event',
    openInbox: 'Open inbox',
    viewAll: 'View all',
    searchPlaceholder: 'Search messages, groups, or titles…',
    unreadOnly: 'Unread',
    favouritesOnly: 'Favourites',
    sortNewest: 'Newest',
    sortOldest: 'Oldest',
    sortPriority: 'Priority',
    allCategories: 'All',
    manuallyAdded: 'Manually added',
    sampleData: 'Sample data',
    whatsappFuture: 'WhatsApp notification',
    markRead: 'Mark as read',
    markUnread: 'Mark as unread',
    createDeadline: 'Create deadline',
    readAloud: 'Read aloud',
    stopReading: 'Stop reading',
    save: 'Save',
    cancel: 'Cancel',
    delete: 'Delete',
    edit: 'Edit',
    completed: 'Completed',
    pending: 'Pending',
    overdue: 'Overdue',
    dueToday: 'Due today',
    dueTomorrow: 'Due tomorrow',
    upcoming: 'Upcoming',
    categories: {
      [MessageCategory.DEADLINE]: 'Deadlines',
      [MessageCategory.ASSIGNMENT]: 'Assignments',
      [MessageCategory.EXAM]: 'Exams',
      [MessageCategory.CIRCULAR]: 'Circulars',
      [MessageCategory.HOLIDAY]: 'Holidays',
      [MessageCategory.ANNOUNCEMENT]: 'Announcements',
    },
    priorities: {
      [PriorityLevel.HIGH]: 'High',
      [PriorityLevel.MEDIUM]: 'Medium',
      [PriorityLevel.LOW]: 'Low',
    },
    examTypes: {
      [ExamType.INTERNAL]: 'Internal',
      [ExamType.MIDTERM]: 'Midterm',
      [ExamType.SEMESTER]: 'Semester',
      [ExamType.LAB_PRACTICAL]: 'Lab Practical',
      [ExamType.VIVA]: 'Viva',
    },
    eventTypes: {
      [EventType.DEADLINE]: 'Deadline',
      [EventType.ASSIGNMENT]: 'Assignment',
      [EventType.EXAM]: 'Exam',
      [EventType.HOLIDAY]: 'Holiday',
      [EventType.ANNOUNCEMENT]: 'Announcement',
      [EventType.CIRCULAR]: 'Circular',
      [EventType.OTHER]: 'Event',
    },
  },
  [AppLanguage.TE]: {
    appName: 'క్యాంపస్ సింక్',
    navHome: 'హోమ్',
    navInbox: 'ఇన్‌బాక్స్',
    navDeadlines: 'గడువులు',
    navCalendar: 'క్యాలెండర్',
    navExams: 'పరీక్షలు',
    navSettings: 'సెట్టింగ్‌లు',
    greetingMorning: 'శుభోదయం',
    greetingAfternoon: 'శుభ మధ్యాహ్నం',
    greetingEvening: 'శుభ సాయంత్రం',
    productivityNote: 'మీ అసైన్‌మెంట్లు, సర్క్యులర్లు మరియు పరీక్షల షెడ్యూల్‌ను క్రమబద్ధంగా ఉంచండి.',
    overviewPendingDeadlines: 'పెండింగ్ గడువులు',
    overviewUpcomingExams: 'రాబోయే పరీక్షలు',
    overviewAssignments: 'అసైన్‌మెంట్లు',
    overviewUnreadMessages: 'చదవని సందేశాలు',
    upcomingDeadlines: 'రాబోయే గడువులు',
    upcomingExams: 'రాబోయే పరీక్షలు',
    recentMessages: 'తాజా సందేశాలు',
    quickActions: 'త్వరిత చర్యలు',
    addMessage: 'సందేశం చేర్చండి',
    addDeadline: 'గడువు చేర్చండి',
    addExam: 'పరీక్ష చేర్చండి',
    addEvent: 'ఈవెంట్ చేర్చండి',
    openInbox: 'ఇన్‌బాక్స్ తెరవండి',
    viewAll: 'అన్నీ చూడండి',
    searchPlaceholder: 'సందేశాలు, గ్రూపులు లేదా శీర్షికలను వెతకండి…',
    unreadOnly: 'చదవనివి',
    favouritesOnly: 'ఇష్టమైనవి',
    sortNewest: 'తాజావి',
    sortOldest: 'పాతవి',
    sortPriority: 'ప్రాధాన్యత',
    allCategories: 'అన్నీ',
    manuallyAdded: 'మాన్యువల్‌గా చేర్చబడింది',
    sampleData: 'నమూనా డేటా',
    whatsappFuture: 'వాట్సాప్ నోటిఫికేషన్',
    markRead: 'చదివినట్లు గుర్తించండి',
    markUnread: 'చదవనిదిగా గుర్తించండి',
    createDeadline: 'గడువు సృష్టించండి',
    readAloud: 'బిగ్గరగా చదవండి',
    stopReading: 'ఆపండి',
    save: 'సేవ్ చేయండి',
    cancel: 'రద్దు చేయండి',
    delete: 'తొలగించండి',
    edit: 'సవరించండి',
    completed: 'పూర్తయింది',
    pending: 'పెండింగ్',
    overdue: 'గడువు ముగిసింది',
    dueToday: 'ఈరోజు చివరి తేదీ',
    dueTomorrow: 'రేపు చివరి తేదీ',
    upcoming: 'రాబోయేది',
    categories: {
      [MessageCategory.DEADLINE]: 'గడువులు',
      [MessageCategory.ASSIGNMENT]: 'అసైన్‌మెంట్లు',
      [MessageCategory.EXAM]: 'పరీక్షలు',
      [MessageCategory.CIRCULAR]: 'సర్క్యులర్లు',
      [MessageCategory.HOLIDAY]: 'సెలవులు',
      [MessageCategory.ANNOUNCEMENT]: 'ప్రకటనలు',
    },
    priorities: {
      [PriorityLevel.HIGH]: 'అధికం',
      [PriorityLevel.MEDIUM]: 'మధ్యస్థం',
      [PriorityLevel.LOW]: 'తక్కువ',
    },
    examTypes: {
      [ExamType.INTERNAL]: 'ఇంటర్నల్',
      [ExamType.MIDTERM]: 'మిడ్‌టర్మ్',
      [ExamType.SEMESTER]: 'సెమిస్టర్',
      [ExamType.LAB_PRACTICAL]: 'ల్యాబ్ ప్రాక్టికల్',
      [ExamType.VIVA]: 'వైవా',
    },
    eventTypes: {
      [EventType.DEADLINE]: 'గడువు',
      [EventType.ASSIGNMENT]: 'అసైన్‌మెంట్',
      [EventType.EXAM]: 'పరీక్ష',
      [EventType.HOLIDAY]: 'సెలవు',
      [EventType.ANNOUNCEMENT]: 'ప్రకటన',
      [EventType.CIRCULAR]: 'సర్క్యులర్',
      [EventType.OTHER]: 'ఈవెంట్',
    },
  },
  [AppLanguage.HI]: {
    appName: 'कैंपस सिंक',
    navHome: 'होम',
    navInbox: 'इनबॉक्स',
    navDeadlines: 'समय-सीमा',
    navCalendar: 'कैलेंडर',
    navExams: 'परीक्षाएँ',
    navSettings: 'सेटिंग्स',
    greetingMorning: 'सुप्रभात',
    greetingAfternoon: 'नमस्कार',
    greetingEvening: 'शुभ संध्या',
    productivityNote: 'अपने असाइनमेंट, परिपत्र और परीक्षा समय-सारिणी के साथ आगे रहें।',
    overviewPendingDeadlines: 'लंबित समय-सीमा',
    overviewUpcomingExams: 'आगामी परीक्षाएँ',
    overviewAssignments: 'असाइनमेंट',
    overviewUnreadMessages: 'अपठित संदेश',
    upcomingDeadlines: 'आगामी समय-सीमा',
    upcomingExams: 'आगामी परीक्षाएँ',
    recentMessages: 'हाल के संदेश',
    quickActions: 'त्वरित कार्य',
    addMessage: 'संदेश जोड़ें',
    addDeadline: 'समय-सीमा जोड़ें',
    addExam: 'परीक्षा जोड़ें',
    addEvent: 'कार्यक्रम जोड़ें',
    openInbox: 'इनबॉक्स खोलें',
    viewAll: 'सभी देखें',
    searchPlaceholder: 'संदेश, समूह या शीर्षक खोजें…',
    unreadOnly: 'अपठित',
    favouritesOnly: 'पसंदीदा',
    sortNewest: 'नवीनतम',
    sortOldest: 'पुराने',
    sortPriority: 'प्राथमिकता',
    allCategories: 'सभी',
    manuallyAdded: 'मैनुअल रूप से जोड़ा गया',
    sampleData: 'नमूना डेटा',
    whatsappFuture: 'व्हाट्सएप अधिसूचना',
    markRead: 'पढ़ा हुआ चिह्नित करें',
    markUnread: 'अपठित चिह्नित करें',
    createDeadline: 'समय-सीमा बनाएँ',
    readAloud: 'पढ़कर सुनाएँ',
    stopReading: 'रोकें',
    save: 'सहेजें',
    cancel: 'रद्द करें',
    delete: 'हटाएँ',
    edit: 'संपादित करें',
    completed: 'पूर्ण',
    pending: 'लंबित',
    overdue: 'अतिदेय',
    dueToday: 'आज अंतिम दिन',
    dueTomorrow: 'कल अंतिम दिन',
    upcoming: 'आगामी',
    categories: {
      [MessageCategory.DEADLINE]: 'समय-सीमा',
      [MessageCategory.ASSIGNMENT]: 'असाइनमेंट',
      [MessageCategory.EXAM]: 'परीक्षाएँ',
      [MessageCategory.CIRCULAR]: 'परिपत्र',
      [MessageCategory.HOLIDAY]: 'अवकाश',
      [MessageCategory.ANNOUNCEMENT]: 'घोषणाएँ',
    },
    priorities: {
      [PriorityLevel.HIGH]: 'उच्च',
      [PriorityLevel.MEDIUM]: 'मध्यम',
      [PriorityLevel.LOW]: 'कम',
    },
    examTypes: {
      [ExamType.INTERNAL]: 'आंतरिक',
      [ExamType.MIDTERM]: 'मिडटर्म',
      [ExamType.SEMESTER]: 'सेमेस्टर',
      [ExamType.LAB_PRACTICAL]: 'लैब प्रैक्टिकल',
      [ExamType.VIVA]: 'वाइवा',
    },
    eventTypes: {
      [EventType.DEADLINE]: 'समय-सीमा',
      [EventType.ASSIGNMENT]: 'असाइनमेंट',
      [EventType.EXAM]: 'परीक्षा',
      [EventType.HOLIDAY]: 'अवकाश',
      [EventType.ANNOUNCEMENT]: 'घोषणा',
      [EventType.CIRCULAR]: 'परिपत्र',
      [EventType.OTHER]: 'कार्यक्रम',
    },
  },
};

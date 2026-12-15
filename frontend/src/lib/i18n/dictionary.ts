import type { LanguageCode } from "@/types/database";

const en = {
  brand: "WorkFlow",
  tagline: "Work Allocation & Operations",
  nav: {
    overview: "Overview",
    operationsDesk: "Operations Desk",
    employees: "Employees",
    projects: "Projects & Clients",
    tasks: "Task Allocations",
    bulkImport: "Bulk Import",
    taskTemplates: "Task Templates",
    recurringTasks: "Recurring Tasks",
    submissions: "Submission Reviews",
    requests: "Requests",
    calendar: "Calendar",
    reports: "Reports",
    announcements: "Announcements",
    support: "Support Tickets",
    audit: "Audit & Security",
    settings: "Company Settings",
    myTasks: "My Tasks",
    myHistory: "Work History",
    notifications: "Notifications",
    profile: "My Profile",
    signOut: "Sign out",
  },
  roles: {
    super_admin: "Super Admin",
    admin: "Admin",
    worker: "Worker",
  },
  actions: {
    save: "Save",
    cancel: "Cancel",
    create: "Create",
    submit: "Submit",
    approve: "Approve",
    reject: "Reject",
    search: "Search...",
  },
};

const ta: typeof en = {
  brand: "WorkFlow",
  tagline: "பணி ஒதுக்கீடு & செயல்பாடுகள்",
  nav: {
    overview: "முகப்பு",
    operationsDesk: "செயல்பாட்டு மையம்",
    employees: "பணியாளர்கள்",
    projects: "திட்டங்கள் & வாடிக்கையாளர்கள்",
    tasks: "பணி ஒதுக்கீடுகள்",
    bulkImport: "மொத்த பணி இறக்குமதி",
    taskTemplates: "பணி வார்ப்புருக்கள்",
    recurringTasks: "தொடர் பணிகள்",
    submissions: "சமர்ப்பிப்பு மதிப்பாய்வு",
    requests: "கோரிக்கைகள்",
    calendar: "நாட்காட்டி",
    reports: "அறிக்கைகள்",
    announcements: "அறிவிப்புகள்",
    support: "உதவி டிக்கெட்டுகள்",
    audit: "தணிக்கை & பாதுகாப்பு",
    settings: "நிறுவன அமைப்புகள்",
    myTasks: "என் பணிகள்",
    myHistory: "பணி வரலாறு",
    notifications: "அறிவிப்புகள்",
    profile: "என் சுயவிவரம்",
    signOut: "வெளியேறு",
  },
  roles: {
    super_admin: "முதன்மை நிர்வாகி",
    admin: "நிர்வாகி",
    worker: "பணியாளர்",
  },
  actions: {
    save: "சேமி",
    cancel: "ரத்து செய்",
    create: "உருவாக்கு",
    submit: "சமர்ப்பி",
    approve: "அங்கீகரி",
    reject: "நிராகரி",
    search: "தேடு...",
  },
};

export type Dictionary = typeof en;

export function getDictionary(lang: LanguageCode): Dictionary {
  return lang === "ta" ? ta : en;
}

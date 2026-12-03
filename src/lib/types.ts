export type Role = 'admin' | 'management' | 'trainer' | 'student'
export type Profile = { id: string; email: string; full_name: string; role: Role; is_active: boolean }
export type AttendanceStatus = 'present' | 'absent' | 'late' | 'leave'
export type NavItem = { label: string; href: string; roles: Role[]; icon: string }

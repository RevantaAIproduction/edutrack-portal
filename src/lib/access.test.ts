import { canExportInstituteReports, canMarkAttendance, canViewAdminTools, visibleStudentScope } from './access'
describe('EduTrack role navigation and action affordances',()=>{
  it('keeps account and role administration admin-only',()=>{expect(canViewAdminTools('admin')).toBe(true);expect(canViewAdminTools('management')).toBe(false);expect(canViewAdminTools('trainer')).toBe(false);expect(canViewAdminTools('student')).toBe(false)})
  it('exposes attendance marking to trainers and administrators only',()=>{expect(canMarkAttendance('admin')).toBe(true);expect(canMarkAttendance('trainer')).toBe(true);expect(canMarkAttendance('management')).toBe(false);expect(canMarkAttendance('student')).toBe(false)})
  it('allows exports only to roles with an authorized report view',()=>{expect(canExportInstituteReports('admin')).toBe(true);expect(canExportInstituteReports('management')).toBe(true);expect(canExportInstituteReports('trainer')).toBe(true);expect(canExportInstituteReports('student')).toBe(false)})
  it('describes row scopes for the four roles',()=>{expect(visibleStudentScope('admin')).toBe('institute');expect(visibleStudentScope('management')).toBe('institute');expect(visibleStudentScope('trainer')).toBe('assigned');expect(visibleStudentScope('student')).toBe('own')})
})

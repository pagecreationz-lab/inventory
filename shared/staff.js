export function staffRole(member) {
  return member.role === 'Disabled' ? member.previousRole || 'Manager' : member.role
}

/**
 * Form validation — returns a { field: message } map (empty when valid).
 * Shared by Login, Register, Edit Profile, Change Password and class forms.
 */

export function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value || '').trim());
}

function required(value) {
  return String(value || '').trim().length > 0;
}

export function validateLogin({ identifier, password }) {
  const errors = {};
  if (!required(identifier)) errors.identifier = 'Enter your ID number or email.';
  if (!required(password)) errors.password = 'Enter your password.';
  return errors;
}

export function validateRegister({
  fullName, idNumber, email, password, confirm,
}) {
  const errors = {};
  if (fullName.trim().length < 2) errors.fullName = 'Enter your full name.';
  if (idNumber.trim().length < 3) errors.idNumber = 'Enter your ID number.';
  if (!isEmail(email)) errors.email = 'Enter a valid email address.';
  if (password.length < 8) errors.password = 'Password must be at least 8 characters.';
  if (confirm !== password) errors.confirm = 'Passwords do not match.';
  return errors;
}

export function validateProfile({ fullName, idNumber, email }) {
  const errors = {};
  if (fullName.trim().length < 2) errors.fullName = 'Enter your full name.';
  if (idNumber.trim().length < 3) errors.idNumber = 'Enter your ID number.';
  if (!isEmail(email)) errors.email = 'Enter a valid email address.';
  return errors;
}

export function validatePasswordChange({ current, next, confirm }) {
  const errors = {};
  if (!required(current)) errors.current = 'Enter your current password.';
  if (next.length < 8) errors.next = 'Password must be at least 8 characters.';
  if (confirm !== next) errors.confirm = 'Passwords do not match.';
  return errors;
}

export function validateJoinCode(code) {
  const errors = {};
  if (code.trim().length < 4) errors.code = 'Enter the class code (e.g. K7QF2M).';
  return errors;
}

export function validateClassForm({ courseName, room, term, days }) {
  const errors = {};
  if (courseName.trim().length < 2) errors.courseName = 'Enter the course name.';
  if (room.trim().length < 1) errors.room = 'Enter the room.';
  if (term.trim().length < 1) errors.term = 'Enter the term (e.g. 2026 - 1st Semester).';
  if (!days || days.length === 0) errors.days = 'Pick at least one schedule day.';
  return errors;
}

export function validateTask({ title, dueDate }) {
  const errors = {};
  if (title.trim().length < 2) errors.title = 'Enter the task description.';
  if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) errors.dueDate = 'Use a valid due date.';
  return errors;
}

export function validateNote(text) {
  const errors = {};
  if (String(text || '').trim().length < 1) errors.text = 'Write something first.';
  return errors;
}

/** Merge any number of error maps; returns true when everything is clean. */
export function isValid(...maps) {
  return maps.every((m) => Object.keys(m || {}).length === 0);
}

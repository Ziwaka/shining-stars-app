// Session student profile (v1.00.00). A logged-in student must see their
// own session profile (Grade/Class/Section/House/Photo_URL/Name from the
// login response extraInfo), never a generic placeholder. When the
// directory row is genuinely missing, pages show PROFILE_NOT_FOUND_MY
// (Burmese) instead of inventing a name, grade or house.
export const PROFILE_NOT_FOUND_MY = 'ပရိုဖိုင် ရှာမတွေ့ပါ — ရုံးခန်းသို့ ဆက်သွယ်ပါ';
export const HOUSE_NOT_ASSIGNED_MY = 'အိမ် မသတ်မှတ်ရသေးပါ';
export function sessionStudentFields(user) {
  const u = user || {};
  return {
    id: String(u.Student_ID || u['Enrollment No.'] || u.username || '').trim(),
    name: u.Name || u.name || '',
    grade: u.Grade != null ? String(u.Grade).trim() : '',
    className: u.Class != null ? String(u.Class).trim() : '',
    section: u.Section != null ? String(u.Section).trim() : '',
    house: u.House != null ? String(u.House).trim() : '',
    photoUrl: u.Photo_URL || u['Photo URL'] || u.Photo || u.Photo_Link || ''
  };
}

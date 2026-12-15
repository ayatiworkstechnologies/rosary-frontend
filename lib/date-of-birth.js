// Same range as the API (app/schemas/admin_student.py in the backend).
export const EARLIEST_DATE_OF_BIRTH = "1900-01-01";

export function latestDateOfBirth() {
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
  return yesterday.toISOString().split("T")[0];
}

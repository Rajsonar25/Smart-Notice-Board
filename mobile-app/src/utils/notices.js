export function filterActiveNotices(notices, year) {
  const now = Date.now();
  return (notices || []).filter((notice) => {
    if (notice.is_active === false) return false;
    const startMs = notice.start_at ? new Date(notice.start_at).getTime() : null;
    const endMs = notice.end_at ? new Date(notice.end_at).getTime() : null;
    if (startMs && now < startMs) return false;
    if (endMs && now > endMs) return false;
    if (year) {
      const years = notice.target_years || [2, 3, 4];
      return years.includes(year);
    }
    return true;
  });
}

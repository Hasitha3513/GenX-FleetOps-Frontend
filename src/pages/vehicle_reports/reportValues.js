export function remainingDays(value) {
  if (value == null || String(value).trim() === '') return NaN;
  return Number(value);
}

export function insuranceStatus(row) {
  const status = String(row.insuranceStatus ?? '').trim().toLowerCase();
  if (['cancelled', 'canceled', 'suspended'].includes(status)) return 'Suspended';
  if (status === 'expired' || remainingDays(row.daysRemaining) < 0) return 'Expired';
  return ['valid', 'active'].includes(status) ? 'Valid' : 'Unknown';
}

export function insuranceTotals(rows) {
  const stats = { total: rows.length, valid: 0, expired: 0, expiringSoon: 0 };
  for (const row of rows) {
    const status = insuranceStatus(row);
    if (status === 'Expired') stats.expired++;
    if (status === 'Valid') {
      stats.valid++;
      const days = remainingDays(row.daysRemaining);
      if (days >= 0 && days <= 30) stats.expiringSoon++;
    }
  }
  return stats;
}

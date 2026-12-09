// Thin fetch wrapper: attaches the JWT and turns API errors into thrown Errors.
let token = localStorage.getItem('tw_token');
export const getToken = () => token;
export const setToken = (t) => { token = t; t ? localStorage.setItem('tw_token', t) : localStorage.removeItem('tw_token'); };
export async function api(path, method = 'GET', body) {
  const r = await fetch('/api' + path, { method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) }, body: body && JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Request failed');
  return d;
}
// Display currency uses fixed approximate rates (simulated app). Amounts are always stored in INR paise.
const CUR = { INR: ['₹', 1, 'en-IN'], USD: ['$', 0.012, 'en-US'], EUR: ['€', 0.011, 'de-DE'] };
let cur = CUR.INR;
export const setCurrency = (c) => { cur = CUR[c] || CUR.INR; };
export const inr = (p, d = 2) => (p < 0 ? '-' : '') + cur[0] + Math.abs((p / 100) * cur[1]).toLocaleString(cur[2], { minimumFractionDigits: d, maximumFractionDigits: d });

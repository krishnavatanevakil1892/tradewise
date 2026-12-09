// Deterministic simulated market: price is a pure function of (symbol, base, day). No randomness, no external API.
export const SEED = [
  ['RELIANCE','Reliance Industries','Energy',2950],['TCS','Tata Consultancy Services','IT',4100],
  ['INFY','Infosys','IT',1850],['HDFCBANK','HDFC Bank','Banking',1680],['ICICIBANK','ICICI Bank','Banking',1250],
  ['SBIN','State Bank of India','Banking',830],['ITC','ITC Limited','FMCG',470],['TATAMOTORS','Tata Motors','Auto',980],
  ['LT','Larsen & Toubro','Infrastructure',3600],['WIPRO','Wipro','IT',540],['BHARTIARTL','Bharti Airtel','Telecom',1550],
  ['AXISBANK','Axis Bank','Banking',1180],['MARUTI','Maruti Suzuki','Auto',12400],['HINDUNILVR','Hindustan Unilever','FMCG',2350],
  ['TATASTEEL','Tata Steel','Metals',155],
];
const k = (s) => [...s].reduce((a, c) => a + c.charCodeAt(0), 0);
export const today = () => Math.floor(Date.now() / 864e5);
// Returns integer paise.
export const priceOn = (sym, basePaise, day) =>
  Math.round(basePaise * (1 + 0.07 * Math.sin(day / 11 + k(sym)) + 0.03 * Math.sin(day / 3.7 + 2 * k(sym))));

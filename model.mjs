// All amounts are integer cents. The largest intermediate is below 15 billion.
export const initial = Object.freeze([12000,2400,1200,90,80,600,3200,20,95,2600]);
export const fields = Object.freeze([
  'Value if usable', 'Your time per hour', 'Draft fee', 'Draft review', 'Draft usable',
  'Draft delivery cost', 'Checked fee', 'Checked review', 'Checked usable', 'Checked delivery cost'
]);
export const units = Object.freeze(['USD','USD/h','USD','min','%','USD','USD','min','%','USD']);
const limits = [9999999,9999999,9999999,1440,100,9999999,9999999,1440,100,9999999];
function indexOK(i) {
  return Number.isInteger(i) && i >= 0 && i < limits.length;
}
function bound(i,n) {
  if (!indexOK(i) || !Number.isSafeInteger(n) || n < 0 || n > limits[i]) throw Error('Outside range');
  return n;
}
export function parseInput(i,raw) {
  if (!indexOK(i) || typeof raw !== 'string' || raw.length > 8) throw Error('Bad field');
  if (units[i].startsWith('USD')) {
    if (!/^(0|[1-9]\d{0,4})(\.\d{1,2})?$/.test(raw)) throw Error('Enter a dollar amount');
    const [whole,frac = ''] = raw.split('.');
    return bound(i, Number(whole)*100 + Number(frac.padEnd(2,'0')));
  }
  if (!/^(0|[1-9]\d{0,3})$/.test(raw)) throw Error('Enter a whole number');
  return bound(i, Number(raw));
}

const nearest = (numerator,denominator) => Math.floor((numerator + denominator/2) / denominator);
export function calculate(v) {
  if (!Array.isArray(v) || v.length !== limits.length) throw Error('Missing values');
  for (let i=0; i<limits.length; i++) bound(i,v[i]);
  function estimate(fee,minutes,chance,delivery) {
    const gross = nearest(v[0]*chance,100);
    const time = nearest(v[1]*minutes,60);
    const total = fee + time;
    return {gross,time,total,net:gross-total,provider:fee-delivery};
  }
  const a = estimate(...v.slice(2,6));
  const b = estimate(...v.slice(6));
  // Discrete search keeps the strict crossover consistent with the two cash roundings.
  let threshold = null;
  for (let p=0; p<=100; p++) {
    if (nearest(v[0]*p,100)-b.total > a.net) {threshold = p; break;}
  }
  return {a,b,advantage:b.net-a.net,threshold};
}

const currency = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
export function usd(cents,signed=false) {
  const sign = cents < 0 ? '−' : signed && cents > 0 ? '+' : '';
  return sign + currency.format(Math.abs(cents)/100);
}
export function inputText(i,n) {
  return units[i].startsWith('USD') ? (n/100).toFixed(2) : String(n);
}
export function display(i,n) {
  if (units[i]==='USD/h') return usd(n) + '/h';
  if (units[i]==='USD') return usd(n);
  return n + (units[i]==='%' ? '%' : ' min');
}
export function changes(prior,v) {
  if (!prior) return [];
  return fields.flatMap((label,i) => prior[i]===v[i] ? [] : [
    label + ' from ' + display(i,prior[i]) + ' to ' + display(i,v[i])
  ]);
}
export function verdict({a,b,advantage}) {
  const lead = advantage===0 ? 'The paths tie.' :
    (advantage>0 ? 'Checked' : 'Draft')+' leads by '+usd(Math.abs(advantage))+'.';
  return lead + (Math.max(a.net,b.net)<0 ? ' Both paths lose value.' :
    Math.max(a.net,b.net)===0 ? ' Neither produces a gain.' : '');
}
export function crossover(p) {
  if (p===null) return 'Even at 100% usability, Checked cannot pull ahead.';
  if (p===0) return 'Checked leads even at 0% usability because its total cost is low enough.';
  return 'Checked pulls ahead at '+p+'% chance of usable work or higher, all else equal.';
}

export function split({a,b}) {
  return 'Expected benefit changes by '+usd(b.gross-a.gross,true)+
    '. The effect of a different total cost is '+usd(a.total-b.total,true)+
    '. Both changes are relative to Draft.';
}

// Hold every assumption except Checked review minutes fixed. A cent-rounded
// time cost is monotone, but ties may span many minutes or be skipped entirely.
export function timeWindow(v) {
  const {a,b}=calculate(v);
  const budget=b.gross-v[6]-a.net;
  const max=limits[7];
  function first(costExceeds) {
    let lo=0, hi=max+1;
    while (lo<hi) {
      const mid=Math.floor((lo+hi)/2);
      if (costExceeds(nearest(v[1]*mid,60))) hi=mid;
      else lo=mid+1;
    }
    return lo;
  }
  const stop=first(cost=>cost>=budget);
  const loss=first(cost=>cost>budget);
  return {
    lastChecked: stop ? stop-1 : null,
    tieStart: stop<loss ? stop : null,
    tieEnd: stop<loss ? loss-1 : null,
    firstDraft: loss<=max ? loss : null
  };
}

// Both the interactive study and scriptless print use the same inclusive cutoffs.
export function reviewBands(v) {
  const {lastChecked,tieStart,tieEnd,firstDraft}=timeWindow(v);
  return [
    ['Checked leads',0,lastChecked,lastChecked],
    ['Tie',tieStart,tieEnd,tieStart],
    ['Draft leads',firstDraft,limits[7],firstDraft]
  ].filter(([,lo,hi])=>lo!==null && hi!==null).map(([label,lo,hi,minute])=>({
    label, minute, range:(lo===hi ? String(lo) : lo+'–'+hi)+' min',
    active:lo<=v[7] && v[7]<=hi
  }));
}

export function reviewText(v) {
  return reviewBands(v).map(b=>b.label+' at '+b.range+'.').join(' ');
}

export function trade(v,r) {
  // Delta of rounded time costs rather than the cost of rounded minutes saved.
  const fee=v[6]-v[2];
  const minutes=v[3]-v[7];
  const saving=r.a.time-r.b.time;
  const price=fee===0 ? 'The fees are equal' :
    'Checked costs '+usd(Math.abs(fee))+(fee>0?' more':' less')+' upfront';
  const review=minutes===0 ? 'both take the same review time' :
    'you spend '+Math.abs(minutes)+' min '+(minutes>0?'less':'more')+' reviewing Checked';
  return price+' and '+review+'. The time difference is worth '+usd(saving,true)+
    ' to you. Expected usable value changes by '+usd(r.b.gross-r.a.gross,true)+'.';
}

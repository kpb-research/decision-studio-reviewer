import {calculate, initial, units, fields} from './model.mjs';

const encoder = new TextEncoder();
const hex = bytes => [...bytes].map(n=>n.toString(16).padStart(2,'0')).join('');
export const fresh = () => snapshot(hex(crypto.getRandomValues(new Uint8Array(16))),1,initial,null);
export const equal = (a,b) => JSON.stringify(a)===JSON.stringify(b);
const maxBytes = 8192;
const dollars = units.map(u=>u.replace('USD','US cents'));
const description = 'Synthetic one-order supplier comparison. Draft: 30 days of access, buyer checks. Checked: three days, checks included. Full fee and human time always spent. If unusable, value is zero.';
export async function snapshot(id,revision,inputs,prior) {
  if (typeof id!=='string' || !/^[0-9a-f]{32}$/.test(id) ||
      !Number.isInteger(revision) || revision<1 || revision>999999) throw Error('Invalid identity');
  if (revision===1) {
    if (prior!==null || !equal(inputs,initial)) throw Error('Invalid starting point');
  } else {
    calculate(prior);
    if (equal(prior,inputs) || (revision===2 && !equal(prior,initial)) ||
        (revision===3 && equal(prior,initial))) throw Error('Invalid revision');
  }
  const payload = {
    format:'kpb.studio/1', id, revision, inputs, prior,
    model:'usable-work/1', description, fields, units:dollars,
    resultsIn:'US cents except threshold (whole percent, null when impossible)',
    method:'Round gross and time to cent separately, halves up. Net = value × chance / 100 − fee − rate × active minutes / 60. Provider = fee − delivery cost. Advantage = Checked net − Draft net.',
    result:calculate(inputs)
  };
  const sha256 = hex(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(JSON.stringify(payload)))));
  const fragment = ['work1',id,revision,inputs.join(','),prior ? prior.join(',') : '-',sha256].join('.');
  return {payload,sha256,fragment,body:JSON.stringify({payload,sha256})};
}

export async function fromLink(hash) {
  if (hash.length>450) throw Error('Link too long');
  const [,id,revision,inputs,prior] = hash.slice(1).split('.');
  const vector = s => s.split(',').map(Number);
  const obj = await snapshot(id, Number(revision), vector(inputs), prior==='-' ? null : vector(prior));
  if ('#'+obj.fragment!==hash) throw Error('Damaged or incompatible link');
  return obj;
}
export async function fromFile(file) {
  if (!file || !file.size || file.size>maxBytes) throw Error('Unsupported file size');
  const text = new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await file.arrayBuffer());
  const {id,revision,inputs,prior} = JSON.parse(text).payload;
  const verified = await snapshot(id,revision,inputs,prior);
  // Byte-exact reconstruction rejects duplicate fields, invalid units, extra keys,
  // a wrong result even if rehashed, noncanonical numeric tokens and a BOM.
  if (verified.body!==text) throw Error('Unexpected contents');
  return verified;
}

import {calculate, trade, crossover, reviewText, display, fields, usd, verdict} from './model.mjs';

// Text comes only from fixed copy, typed numbers and the two validated hex IDs.
export function report({payload:p,sha256}) {
  const {inputs:v,prior,result:r}=p;
  const amount=(value)=>usd(value,true);
  const inputRows=fields.map((name,i)=>
    '<tr><th scope="row">'+name+'</th><td>'+(prior?display(i,prior[i]):'—')+'</td><td>'+
    display(i,v[i])+(prior&&v[i]!==prior[i]?' *':'')+'</td></tr>').join('');
  const format=(key,value)=>['net','provider'].includes(key)?amount(value):usd(value);
  const outputs=[['gross','Expected usable value'],['time','Review time cost'],['total','Total user cost'],
    ['net','Expected net value'],['provider','Provider contribution']].map(([key,label])=>
    '<tr><th scope="row">'+label+'</th><td>'+format(key,r.a[key])+'</td><td>'+format(key,r.b[key])+'</td></tr>').join('');
  return `<!doctype html><html lang="en"><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Supplier comparison · Revision ${p.revision}</title>
<style>
body{font:16px/1.45 Arial,sans-serif;color:#103e36;margin:30px auto;max-width:44em;padding:0 5%;overflow-wrap:anywhere}
header,footer{font-size:.9em}h1,h2{font:normal 2em Georgia;margin:1rem 0 .45rem}h2{font-size:1.4em}
table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}th,td{text-align:right;padding:.23em;border-bottom:1px solid #aabcb4}
th:first-child{text-align:left}tbody th{font-weight:400}p{margin:.45em 0}code{font-size:.92em}
@media print{body{font-size:10.5pt;line-height:1.29;margin:0;max-width:none;padding:0}table{break-inside:avoid}h2{break-after:avoid}}
@page{size:A4;margin:14mm}</style><main>
<header>KPB · Decision studio / Model 1 · USD · Revision ${p.revision}<br>Scenario <code>${p.id}</code></header>
<h1>${verdict(r)}</h1>
<p>${p.description}</p>
<p>${crossover(r.threshold)} Checked minus Draft is <b>${amount(r.advantage)}</b>.${prior?' Previous gap was '+amount(calculate(prior).advantage)+'.':''}</p>
<p>${trade(v,r)}</p>
<p><b>Vary only Checked review time.</b> ${reviewText(v)}</p><h2>What each path delivers</h2>
<table><thead><tr><th>USD per job</th><th>Draft</th><th>Checked</th></tr></thead><tbody>${outputs}</tbody></table>
<h2>Assumptions${prior?' · * changed':''}</h2>
<table><thead><tr><th>Input</th><th>Prior</th><th>Current</th></tr></thead><tbody>${inputRows}</tbody></table>
<p>${p.method} Time is the only charge for human effort. Delivery cost excludes overhead.</p>
<footer><p>Illustrative assumptions only. No live service, measured probability or verified savings. Open the companion JSON in the studio to continue.</p>
<p>Payload SHA-256 · <code>${sha256}</code>. Compare with a trusted copy. This does not establish authorship.</p></footer></main></html>`;
}

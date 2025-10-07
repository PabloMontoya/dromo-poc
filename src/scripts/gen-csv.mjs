// scripts/gen-csv.mjs
import { writeFileSync } from 'node:fs';

const N = 50000;
const statuses = ['pending','completed','failed'];

function randUuid() {
  // quick-and-dirty UUID v4-ish (ok for demo)
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{
    const r = Math.random()*16|0, v = c=='x'?r:(r&0x3|0x8);
    return v.toString(16);
  });
}

let out = 'txn_id,amt,stat,txn_date\n';
for (let i=0;i<N;i++){
  const bad = Math.random() < 0.02; // 2% invalid
  const id = bad ? 'not-a-uuid' : randUuid();
  const amt = bad ? -5 : (Math.random()*1000).toFixed(2);
  const st = bad ? 'unknown' : statuses[Math.floor(Math.random()*statuses.length)];
  const dt = bad ? '2025-13-99' : new Date(Date.now()-Math.random()*1e11).toISOString();
  out += `${id},${amt},${st},${dt}\n`;
}
writeFileSync('sample-50k.csv', out);
console.log('Wrote sample-50k.csv');

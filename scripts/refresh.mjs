// Node.js 22+. Run from any directory with node scripts/refresh.mjs.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import assert from 'node:assert/strict';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const icons = JSON.parse(await readFile(resolve(root,'scripts/icons.json'),'utf8'));
const account = 'medamineelaamery05-cpu';
const project = 'SafeHaven';
const api = 'https://api.github.com';
const token = process.env.GITHUB_TOKEN;
const headers = { 'User-Agent':'github-profile-readme', Accept:'application/vnd.github+json' };
if (token) headers.Authorization = 'Bearer ' + token;
const fetchJson = async (path, options={}) => {
  const response = await fetch(api + path, {headers, signal:AbortSignal.timeout(18000), ...options});
  if (!response.ok) throw new Error(path + ' returned HTTP ' + response.status);
  const json = await response.json();
  if (json.errors?.length) throw new Error(json.errors[0].message);
  return json;
};

// Without an Actions token, read the same calendar shown on the public profile.
async function publicCalendar() {
  const response = await fetch('https://github.com/users/'+account+'/contributions', {
    headers:{'User-Agent':'github-profile-readme', 'Accept-Language':'en-US'}, signal:AbortSignal.timeout(20000)
  });
  if (!response.ok) throw new Error('Public contribution calendar unavailable: ' + response.status);
  const html = await response.text();
  const days = [];
  const counts = new Map([...html.matchAll(/<tool-tip\b[^>]*\bfor="(contribution-day-[^"]+)"[^>]*>\s*(No|[\d,]+)\s+contributions?\b/gi)]
    .map(([,id,count])=>[id, count==='No'?0:Number(count.replaceAll(',',''))]));
  for (const [td] of html.matchAll(/<td\b[^>]*\bdata-date="[^"]+"[^>]*>/g)) {
    const date = td.match(/\bdata-date="([\d-]+)"/)?.[1];
    const id = td.match(/\bid="([^"]+)"/)?.[1];
    const level = Number(td.match(/\bdata-level="([0-4])"/)?.[1]);
    if (date && id) days.push({date, level, count:counts.get(id)});
  }
  return days;
}
async function calendar() {
  if (!token) return publicCalendar();
  try {
    const query = 'query($login:String!){user(login:$login){contributionsCollection{contributionCalendar{weeks{contributionDays{date contributionCount contributionLevel}}}}}}';
    const result = await fetchJson('/graphql',{method:'POST',body:JSON.stringify({query,variables:{login:account}})});
    const levels = ['NONE','FIRST_QUARTILE','SECOND_QUARTILE','THIRD_QUARTILE','FOURTH_QUARTILE'];
    return result.data.user.contributionsCollection.contributionCalendar.weeks.flatMap(w =>
      w.contributionDays.map(day => ({date:day.date,count:day.contributionCount,level:levels.indexOf(day.contributionLevel)})));
  } catch {
    console.warn('Using the public calendar as a fallback.');
    return publicCalendar();
  }
}
const [profile, languages, days] = await Promise.all([
  fetchJson('/users/'+account),
  fetchJson('/repos/'+account+'/'+project+'/languages'),
  calendar()
]);
assert.equal(profile.login.toLowerCase(),account);
assert(Number.isInteger(profile.public_repos));
assert(days.length>=180 && new Set(days.map(d=>d.date)).size===days.length, 'Incomplete activity data');
for(const day of days) {
  assert(/^\d{4}-\d{2}-\d{2}$/.test(day.date) && Number.isInteger(day.count) && day.count>=0);
  assert(Number.isInteger(day.level) && day.level>=0 && day.level<=4);
}
days.sort((a,b)=>a.date.localeCompare(b.date));
const weekDay = d => new Date(d.date+'T00:00Z').getUTCDay();
const weeks=26;
const recent = days.slice(-((weeks-1)*7+weekDay(days.at(-1))+1));
const total = recent.reduce((sum,d)=>sum+d.count,0);
const active = recent.filter(d=>d.count>0).length;
const sum = Object.values(languages).reduce((a,b)=>a+b,0);
assert(sum>0, 'No language values returned');
const colors={JavaScript:'#f9d96f',PHP:'#a7a2ff',CSS:'#64ceff',TypeScript:'#669bff',Python:'#70c7d6',HTML:'#ff916a'};
const top=Object.entries(languages).sort((a,b)=>b[1]-a[1]).slice(0,3);
const parts=top.map(([name,bytes])=>({name,share:bytes/sum,color:colors[name]||'#6ce4cc'}));
const rest=1-parts.reduce((sum,p)=>sum+p.share,0);
if (rest>0.00001) parts.push({name:'Other',share:rest,color:'#9aaeca'});

const white='#eff6ff', dim='#afbdd4', mint='#78ebdf', purple='#c0a1ff';
const mono='ui-monospace,Consolas,monospace';
const esc = x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const format = n=>n.toLocaleString('en-US');
const text=(x,y,value,size=20,color=white,weight=500,align='start',font='Arial,Helvetica,sans-serif')=>
  '<text x="'+x+'" y="'+y+'" fill="'+color+'" font-family="'+font+'" font-size="'+size+'" font-weight="'+weight+'" text-anchor="'+align+'">'+esc(value)+'</text>';
const rect=(x,y,w,h,r,c,stroke='none',s=1)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+c+'" stroke="'+stroke+'" stroke-width="'+s+'"/>';
const icon=(x,y,size,d,color,outline=false)=>'<g transform="translate('+x+' '+y+') scale('+size/24+')"><path d="'+d+'" '+(outline?'fill="none" stroke="'+color+'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"':'fill="'+color+'"')+'/></g>';
const group=(x,y,contents)=>'<g transform="translate('+x+' '+y+')">'+contents.join('\n')+'</g>';
const panel = () => rect(1,1,588,312,24,'url(#panel)','#23334b',2);
function stack() {
  const out=[panel(), icon(30,29,29,'M7 7 2 12l5 5m10-10 5 5-5 5M14 4l-4 16',mint,true),text(73,53,'Tech stack',28,white,700)];
  const tools=[['react','React','#6bddff'],['javascript','JS','#fadb69'],['php','PHP','#b0b5fd'],['symfony','Symfony','#f6f7fe'],['mariadb','MariaDB','#7ce1ce']];
  tools.forEach(([key,label,c],i)=>{
    const x=30+i*108;
    out.push(rect(x,81,98,105,14,'#0e1a2c','#253854',1.5),
      icon(x+27,95,44,icons[key],c),text(x+49,168,label,18,white,600,'middle'));
  });
  out.push(text(31,225,project+' languages',18,dim,600));
  let x=31;
  const width=528-3*(parts.length-1);
  parts.forEach((v,i)=>{
    const w=+(v.share*width).toFixed(2);
    out.push(rect(x,240,w,9,Math.min(4,w/2),v.color)); x+=w+3;
    const pct=v.share<.01?'<1%':Math.round(v.share*100)+'%';
    const lx=[31,214,337,454][i];
    out.push(rect(lx,273,11,11,6,v.color),text(lx+17,285,v.name+' '+pct,17,dim,500));
  });
  return out;
}
function activity() {
  const out=[panel(),icon(30,28,30,'M2 12h5l3-9 4 18 3-9h5',mint,true),text(73,53,'GitHub activity',28,white,700),text(560,52,'26 weeks',18,dim,500,'end',mono)];
  const levels=['#1b2a40','#205d69','#218c92','#36bfb6','#72ffe0'];
  const stats=[[total,'Contributions',mint],[active,'Active days',purple],[profile.public_repos,profile.public_repos===1?'Public repo':'Public repos','#82c8ff']];
  stats.forEach(([n,label,c],i)=>{
    const x=[32,220,402][i];
    out.push(text(x,110,format(n),34,c,700),text(x,136,label,19,dim));
    if(i)out.push(rect(x-32,84,1,52,0,'#293751'));
  });
  let prev=-4;
  recent.forEach((day,i)=>{
    const col=Math.floor(i/7),row=weekDay(day),x=31+col*20.4,y=162+row*16.1;
    if (day.level>0) out.push(rect(x-2,y-2,21,17.5,5,'none',levels[day.level],1.1));
    out.push(rect(x,y,17,13.5,3.3,levels[day.level]));
    if (row===0 && (day.date.slice(-2)<='07'||i===0) && col-prev>=3 && col<=24){
      out.push(text(x,297,new Date(day.date+'T00:00Z').toLocaleString('en',{month:'short',timeZone:'UTC'}),15.5,dim,500,'start',mono));
      prev=col;
    }
  });
  return out;
}
function dashboard(mobile) {
  const w=mobile?590:1200,h=mobile?646:314;
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'" role="img">',
    '<title>Tech stack and GitHub activity</title>',
    '<desc>React, JavaScript, PHP, Symfony and MariaDB. '+total+' contributions over '+active+' active days in the calendar through '+recent.at(-1).date+'.</desc>',
    '<defs><linearGradient id="panel" x2="1" y2="1"><stop stop-color="#0c1626"/><stop offset="1" stop-color="#070d17"/></linearGradient></defs>',
    group(0,0,stack()),group(mobile?0:610,mobile?332:0,activity()),'</svg>\n'
  ].join('\n');
}
for (const mobile of [false,true]) {
  await writeFile(resolve(root,'assets',mobile?'activity-mobile.svg':'activity.svg'),dashboard(mobile));
}
console.log({through:recent.at(-1).date,total,active,publicRepos:profile.public_repos,languages:top.map(t=>t[0])});


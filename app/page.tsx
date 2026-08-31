'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, XAxis, YAxis } from 'recharts';
import * as XLSX from 'xlsx';
import {
  BarChart3, CalendarDays, Check, ChevronDown, Clock3, Download, FileSpreadsheet,
  Database, GitCompare, Moon, Pencil, Plus, RotateCcw, Search, Sparkles, Sun, Trash2, TrendingUp, X,
} from 'lucide-react';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

type RecordItem = { id: string; timestamp: string; value: number; note: string; details: string };
type DatePreset = 'all' | 'today' | 'yesterday' | 'custom' | 'range';
const STORE = 'moment-ledger-records-v1';
const COLORS = ['#20a679', '#2f7fba', '#d29132', '#c4564b'];

const pad = (n: number) => String(n).padStart(2, '0');
const localDateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const displayDate = (d: Date) => `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}`;
const displayTime = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
const hourRange = (d: Date) => `${pad(d.getHours())}:00–${pad((d.getHours() + 1) % 24)}:00`;
const category = (v: number) => v >= 1000 ? '1000x+' : v >= 500 ? '500x+' : v >= 100 ? '100x+' : '10x+';
const gapLabel = (seconds: number) => {
  if (!Number.isFinite(seconds)) return '—';
  const h = Math.floor(seconds / 3600), m = Math.floor((seconds % 3600) / 60), s = Math.floor(seconds % 60);
  return h ? `${h}h ${m}m` : m ? `${m}m ${s}s` : `${s}s`;
};

const apiRecord = (item: RecordItem) => {
  const d = new Date(item.timestamp);
  return { ...item, eventDate: localDateKey(d), minuteOfDay: d.getHours() * 60 + d.getMinutes() };
};
const saveRemote = async (item: RecordItem, method: 'POST' | 'PUT' = 'POST') => {
  const response = await fetch('/api/records', { method, headers: {'Content-Type':'application/json'}, body: JSON.stringify(method === 'POST' ? {record: apiRecord(item)} : apiRecord(item)) });
  if (!response.ok) throw new Error('Could not save record');
};

export default function Home() {
  const [records, setRecords] = useState<RecordItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [dark, setDark] = useState(false);
  const [noteFocusId, setNoteFocusId] = useState<string | null>(null);
  const [editing, setEditing] = useState<RecordItem | null>(null);
  const [deleting, setDeleting] = useState<RecordItem | null>(null);
  const [toast, setToast] = useState('');
  const [preset, setPreset] = useState<DatePreset>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [hourFrom, setHourFrom] = useState('0');
  const [hourTo, setHourTo] = useState('23');
  const [minValue, setMinValue] = useState('0');
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState('all');
  const [syncState, setSyncState] = useState<'syncing'|'saved'|'offline'>('syncing');
  const noteRefs = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    const initialize = async () => {
      let local: RecordItem[] = [];
      try { local = JSON.parse(localStorage.getItem(STORE) || '[]'); } catch { local = []; }
      const cutoff = Date.now() - 24 * 60 * 60 * 1000;
      local = local.filter(r => r.value >= 100 || +new Date(r.timestamp) >= cutoff);
      try {
        if (local.length) await fetch('/api/records', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({records:local.map(apiRecord)}) });
        const response = await fetch('/api/records');
        if (!response.ok) throw new Error('Database unavailable');
        const data = await response.json() as {records:RecordItem[]};
        setRecords(data.records);
        setSyncState('saved');
      } catch {
        setRecords(local);
        setSyncState('offline');
      } finally { setLoaded(true); }
    };
    initialize();
    const savedTheme = localStorage.getItem('moment-ledger-theme');
    setDark(savedTheme === 'dark' || (!savedTheme && matchMedia('(prefers-color-scheme: dark)').matches));
  }, []);
  useEffect(() => { if (loaded) localStorage.setItem(STORE, JSON.stringify(records)); }, [records, loaded]);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    if (loaded) localStorage.setItem('moment-ledger-theme', dark ? 'dark' : 'light');
  }, [dark, loaded]);
  useEffect(() => {
    if (!noteFocusId) return;
    const timer = setTimeout(() => noteRefs.current[noteFocusId]?.focus(), 40);
    return () => clearTimeout(timer);
  }, [noteFocusId, records]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 2400); return () => clearTimeout(t); }, [toast]);

  const recordNow = useCallback(async () => {
    const item: RecordItem = { id: crypto.randomUUID(), timestamp: new Date().toISOString(), value: 10, note: '', details: '' };
    setRecords(r => [item, ...r]);
    setNoteFocusId(item.id);
    setToast('Timestamp recorded');
    try { await saveRemote(item); setSyncState('saved'); } catch { setSyncState('offline'); }
  }, []);
  const undo = useCallback(async () => {
    const latest = records[0];
    setRecords(r => r.length ? r.slice(1) : r);
    setToast(records.length ? 'Latest record undone' : 'Nothing to undo');
    if (latest) try { await fetch('/api/records',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:latest.id})}); } catch { setSyncState('offline'); }
  }, [records]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !editing) { e.preventDefault(); undo(); return; }
      if (!typing && (e.key.toLowerCase() === 'r' || e.code === 'Space')) { e.preventDefault(); recordNow(); }
    };
    addEventListener('keydown', onKey); return () => removeEventListener('keydown', onKey);
  }, [recordNow, undo, editing]);

  const sorted = useMemo(() => [...records].sort((a,b) => +new Date(b.timestamp) - +new Date(a.timestamp)), [records]);
  const filtered = useMemo(() => sorted.filter(r => {
    const d = new Date(r.timestamp), key = localDateKey(d), now = new Date();
    const today = localDateKey(now), yesterday = localDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
    if (preset === 'today' && key !== today) return false;
    if (preset === 'yesterday' && key !== yesterday) return false;
    if (preset === 'custom' && dateFrom && key !== dateFrom) return false;
    if (preset === 'range' && ((dateFrom && key < dateFrom) || (dateTo && key > dateTo))) return false;
    if (d.getHours() < +hourFrom || d.getHours() > +hourTo) return false;
    const threshold = Math.max(+(tab === 'all' ? minValue : tab), +minValue);
    if (r.value < threshold) return false;
    return !search || (r.note + ' ' + r.details).toLowerCase().includes(search.toLowerCase());
  }), [sorted, preset, dateFrom, dateTo, hourFrom, hourTo, minValue, search, tab]);

  const todayKey = localDateKey(new Date());
  const hourly = useMemo(() => Array.from({length:24}, (_,h) => ({
    hour: `${pad(h)}:00`, count: records.filter(r => new Date(r.timestamp).getHours() === h).length,
  })), [records]);
  const active = hourly.reduce((best, cur) => cur.count > best.count ? cur : best, hourly[0]);
  const activeHours = hourly.filter(h => h.count > 0).length;
  const daily = useMemo(() => {
    const map = new Map<string,number>();
    records.forEach(r => { const k = localDateKey(new Date(r.timestamp)); map.set(k, (map.get(k)||0)+1); });
    return [...map].sort().slice(-10).map(([day,count]) => ({day: day.slice(5), count}));
  }, [records]);
  const distribution = [10,100,500,1000].map((v,i) => ({name: `${v}x+`, value: records.filter(r => r.value >= v && (i===3 || r.value < [100,500,1000,Infinity][i])).length}));
  const gaps = useMemo(() => [...records].sort((a,b) => +new Date(a.timestamp)-+new Date(b.timestamp)).slice(1).map((r,i,a) => (+new Date(r.timestamp) - +new Date((i===0 ? [...records].sort((x,y)=>+new Date(x.timestamp)-+new Date(y.timestamp))[0] : a[i-1]).timestamp))/1000), [records]);
  const avgGap = gaps.length ? gaps.reduce((a,b)=>a+b,0)/gaps.length : NaN;

  const dayArchive = useMemo(() => {
    const map = new Map<string,{total:number;x100:number;x500:number;x1000:number}>();
    records.filter(r=>r.value>=100).forEach(r=>{
      const key=localDateKey(new Date(r.timestamp)), row=map.get(key)||{total:0,x100:0,x500:0,x1000:0};
      row.total++; if(r.value>=1000) row.x1000++; else if(r.value>=500) row.x500++; else row.x100++; map.set(key,row);
    });
    return [...map.entries()].sort((a,b)=>b[0].localeCompare(a[0]));
  },[records]);

  const matches = useMemo(() => {
    const items=records.filter(r=>r.value>=100), seen=new Set<number>(), groups:{time:string;items:RecordItem[];dates:string[]}[]=[];
    const seconds=(r:RecordItem)=>{const d=new Date(r.timestamp);return d.getHours()*3600+d.getMinutes()*60+d.getSeconds()};
    for(let start=0;start<items.length;start++){
      if(seen.has(start)) continue;
      const component=new Set<number>([start]), queue=[start]; seen.add(start);
      while(queue.length){const i=queue.shift()!; for(let j=0;j<items.length;j++){
        if(component.has(j)||localDateKey(new Date(items[i].timestamp))===localDateKey(new Date(items[j].timestamp))) continue;
        if(Math.abs(seconds(items[i])-seconds(items[j]))<=120){component.add(j);seen.add(j);queue.push(j);}
      }}
      const grouped=[...component].map(i=>items[i]), dates=[...new Set(grouped.map(r=>localDateKey(new Date(r.timestamp))))];
      if(dates.length>1){const avg=Math.round(grouped.reduce((sum,r)=>sum+seconds(r),0)/grouped.length);groups.push({time:`${pad(Math.floor(avg/3600)%24)}:${pad(Math.floor((avg%3600)/60))}`,items:grouped.sort((a,b)=>+new Date(b.timestamp)-+new Date(a.timestamp)),dates});}
    }
    return groups.sort((a,b)=>b.dates.length-a.dates.length||a.time.localeCompare(b.time));
  },[records]);
  const matchingIds = useMemo(()=>new Set(matches.flatMap(m=>m.items.map(r=>r.id))),[matches]);

  const updateInline = (id: string, patch: Partial<RecordItem>) => setRecords(r => r.map(x => x.id === id ? {...x,...patch} : x));
  const persistItem = async (item:RecordItem) => { try{await saveRemote(item,'PUT');setSyncState('saved');}catch{setSyncState('offline');setToast('Saved locally; database will retry next visit');} };
  const saveEdit = async (item: RecordItem) => { setRecords(r => r.map(x => x.id === item.id ? item : x)); setEditing(null); await persistItem(item); setToast('Record updated'); };
  const deleteRecord = async () => { if (!deleting) return; const item=deleting; setRecords(r => r.filter(x => x.id !== item.id)); setDeleting(null); try{await fetch('/api/records',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:item.id})});setSyncState('saved');}catch{setSyncState('offline');} setToast('Record deleted'); };
  const clearFilters = () => { setPreset('all'); setDateFrom(''); setDateTo(''); setHourFrom('0'); setHourTo('23'); setMinValue('0'); setSearch(''); setTab('all'); };

  const exportRows = (scope: 'filtered' | 'all' | number) => {
    const source = scope === 'all' ? sorted : typeof scope === 'number' ? sorted.filter(r => r.value >= scope) : filtered;
    if (!source.length) { setToast('No records to export'); return; }
    const rows = source.map(r => { const d = new Date(r.timestamp); return {
      Date: displayDate(d), Timestamp: displayTime(d), 'X Value': `${r.value}x`, Note: r.note, Details: r.details, 'Hour Range': hourRange(d), 'ISO Timestamp': r.timestamp,
    }; });
    const sheet = XLSX.utils.json_to_sheet(rows);
    sheet['!cols'] = [{wch:13},{wch:12},{wch:10},{wch:28},{wch:28},{wch:14},{wch:26}];
    const book = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(book, sheet, 'Timestamps');
    XLSX.writeFile(book, `moment-ledger-${scope}-${todayKey}.xlsx`); setToast(`${source.length} records exported`);
  };

  if (!loaded) return <main className="grid min-h-screen place-items-center bg-background"><Clock3 className="animate-pulse text-primary" /></main>;
  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1500px] items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground"><Clock3 size={18} /></span>
            <div><p className="font-semibold tracking-tight">Moment Ledger</p><p className="text-[11px] text-muted-foreground">Timestamp recorder</p></div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={undo} className="icon-button" aria-label="Undo latest record" title="Undo latest record"><RotateCcw size={16}/></button>
            <button onClick={()=>setDark(!dark)} className="icon-button" aria-label="Toggle dark mode">{dark?<Sun size={17}/>:<Moon size={17}/>}</button>
            <details className="relative">
              <summary className="secondary-button cursor-pointer list-none"><Download size={16}/> <span className="hidden sm:inline">Export XLSX</span><ChevronDown size={14}/></summary>
              <div className="export-menu">
                <button onClick={()=>exportRows('all')}><FileSpreadsheet/>All records</button>
                {[10,100,500,1000].map(v=><button key={v} onClick={()=>exportRows(v)}><TrendingUp/>{v}x+ records</button>)}
                <button onClick={()=>exportRows('filtered')}><Search/>Current filters / date & hour range</button>
              </div>
            </details>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1500px] px-4 py-5 pb-28 sm:px-6 sm:py-7">
        <section className="record-panel">
          <div><p className="eyebrow">Quick record mode</p><h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Capture the moment.</h1><p className="mt-2 text-sm text-muted-foreground">One click saves the exact date and time. Add context right after.</p></div>
          <button onClick={recordNow} className="record-button"><Plus size={22} strokeWidth={2.4}/>Record timestamp <kbd>R</kbd></button>
        </section>

        <section className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
          {[
            ['Total', records.length], ['Today', records.filter(r=>localDateKey(new Date(r.timestamp))===todayKey).length],
            ['10x+', records.filter(r=>r.value>=10).length], ['100x+',records.filter(r=>r.value>=100).length],
            ['500x+',records.filter(r=>r.value>=500).length], ['1000x+',records.filter(r=>r.value>=1000).length],
            ['Most active', active.count ? active.hour : '—'], ['Avg / hour', activeHours ? (records.length/activeHours).toFixed(1) : '0'],
          ].map(([label,value])=><article key={label} className="stat-card"><p>{label}</p><strong>{value}</strong></article>)}
        </section>

        <section className="mt-6 rounded-2xl border bg-card shadow-sm">
          <div className="flex flex-col gap-4 border-b p-4 sm:p-5">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div><h2 className="font-semibold">Records</h2><p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Database size={12}/>{filtered.length} of {records.length} shown · {syncState==='saved'?'permanently saved':syncState==='syncing'?'syncing with database…':'database temporarily offline'}</p></div>
              <div className="flex flex-wrap gap-2">
                {['all','10','100','500','1000'].map(v=><button key={v} onClick={()=>setTab(v)} className={`filter-chip ${tab===v?'active':''}`}>{v==='all'?'All records':v+'x+'}</button>)}
              </div>
            </div>
            <div className="filter-grid">
              <select value={preset} onChange={e=>setPreset(e.target.value as DatePreset)} aria-label="Date preset"><option value="all">All dates</option><option value="today">Today</option><option value="yesterday">Yesterday</option><option value="custom">Custom date</option><option value="range">Date range</option></select>
              {(preset==='custom'||preset==='range')&&<input type="date" value={dateFrom} onChange={e=>setDateFrom(e.target.value)} aria-label="Start date"/>}
              {preset==='range'&&<input type="date" value={dateTo} onChange={e=>setDateTo(e.target.value)} aria-label="End date"/>}
              <label className="compact-label">Hour <select value={hourFrom} onChange={e=>setHourFrom(e.target.value)}>{Array.from({length:24},(_,i)=><option key={i} value={i}>{pad(i)}:00</option>)}</select><span>to</span><select value={hourTo} onChange={e=>setHourTo(e.target.value)}>{Array.from({length:24},(_,i)=><option key={i} value={i}>{pad(i)}:59</option>)}</select></label>
              <select value={minValue} onChange={e=>setMinValue(e.target.value)} aria-label="X value filter"><option value="0">Any X value</option><option value="10">10x+</option><option value="100">100x+</option><option value="500">500x+</option><option value="1000">1000x+</option></select>
              <label className="search-field"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search notes…" aria-label="Search notes"/></label>
              <button className="clear-button" onClick={clearFilters}><X size={14}/>Clear</button>
            </div>
            {dayArchive.length>0&&<div className="day-archive"><span>Day archive</span>{dayArchive.slice(0,8).map(([day,counts])=><button key={day} onClick={()=>{setPreset('custom');setDateFrom(day)}}><strong>{day.split('-').reverse().join('-')}</strong><small>{counts.total} saved · {counts.x100}×100 · {counts.x500}×500 · {counts.x1000}×1000</small></button>)}</div>}
          </div>

          {filtered.length ? <Table>
            <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Time</TableHead><TableHead>X value</TableHead><TableHead className="min-w-56">Note</TableHead><TableHead>Hour range</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
            <TableBody>{filtered.map(r=>{const d=new Date(r.timestamp);return <TableRow key={r.id} className={matchingIds.has(r.id)?'matched-row':''}>
              <TableCell className="font-medium">{displayDate(d)}</TableCell>
              <TableCell className="font-mono tabular-nums">{displayTime(d)}</TableCell>
              <TableCell><div className="flex items-center gap-1.5"><select className="inline-select" value={r.value} onChange={e=>{const next={...r,value:+e.target.value};updateInline(r.id,{value:next.value});persistItem(next)}}>{[10,100,500,1000].map(v=><option key={v} value={v}>{v}x</option>)}</select>{matchingIds.has(r.id)&&<span className="match-dot" title="Matches another day"><Sparkles size={12}/></span>}</div></TableCell>
              <TableCell><input ref={el=>{noteRefs.current[r.id]=el}} className="note-input" value={r.note} onChange={e=>updateInline(r.id,{note:e.target.value})} onBlur={()=>{setNoteFocusId(null);const latest=records.find(x=>x.id===r.id);if(latest)persistItem(latest)}} onKeyDown={e=>{if(e.key==='Enter'){e.currentTarget.blur();setToast('Note saved')}}} placeholder="Enter a note…"/></TableCell>
              <TableCell><span className="range-pill">{hourRange(d)}</span></TableCell>
              <TableCell><div className="flex justify-end gap-1"><button onClick={()=>setEditing(r)} className="table-action" aria-label="Edit record"><Pencil size={15}/></button><button onClick={()=>setDeleting(r)} className="table-action danger" aria-label="Delete record"><Trash2 size={15}/></button></div></TableCell>
            </TableRow>})}</TableBody>
          </Table> : <div className="grid min-h-64 place-items-center p-8 text-center"><div><span className="mx-auto grid size-12 place-items-center rounded-2xl bg-muted text-muted-foreground"><Clock3 size={22}/></span><h3 className="mt-4 font-medium">{records.length?'No matching records':'No timestamps yet'}</h3><p className="mt-1 max-w-xs text-sm text-muted-foreground">{records.length?'Try changing or clearing your filters.':'Use the record button to capture your first moment.'}</p></div></div>}
        </section>

        <section className="mt-7 rounded-2xl border bg-card shadow-sm">
          <div className="flex flex-col gap-2 border-b p-5 sm:flex-row sm:items-center sm:justify-between"><div><p className="eyebrow">Cross-day comparison</p><h2 className="mt-1 text-lg font-semibold">Common timestamp patterns</h2><p className="mt-1 text-xs text-muted-foreground">100x, 500x, and 1000x records within ±2 minutes on different days are grouped together.</p></div><span className="match-total"><GitCompare size={15}/>{matches.length} pattern{matches.length===1?'':'s'}</span></div>
          {matches.length?<div className="match-grid">{matches.map((match,index)=><article key={`${match.time}-${index}`} className="match-card"><div className="match-time"><Sparkles size={16}/><strong>{match.time}</strong><span>±2 min</span></div><p>Repeated across {match.dates.length} days</p><div className="match-events">{match.items.slice(0,6).map(item=>{const d=new Date(item.timestamp);return <button key={item.id} onClick={()=>{setPreset('custom');setDateFrom(localDateKey(d));scrollTo({top:380,behavior:'smooth'})}}><span>{displayDate(d)}</span><b>{displayTime(d)}</b><em>{item.value}x</em></button>})}</div></article>)}</div>:<div className="pattern-empty"><GitCompare/><div><strong>No cross-day matches yet</strong><p>As high-value timestamps accumulate across days, matching times will appear here automatically.</p></div></div>}
        </section>

        <section className="mt-7">
          <div className="mb-4"><p className="eyebrow">Analysis</p><h2 className="mt-1 text-xl font-semibold tracking-tight">Patterns at a glance</h2></div>
          <div className="grid gap-4 xl:grid-cols-3">
            <article className="analysis-card xl:col-span-2"><div className="card-heading"><div><h3>Hourly activity</h3><p>Frequency of records by hour</p></div><BarChart3/></div><ChartContainer config={{count:{label:'Records',color:'#20a679'}}} className="h-64 w-full aspect-auto"><BarChart data={hourly}><CartesianGrid vertical={false}/><XAxis dataKey="hour" tickLine={false} axisLine={false} interval={2}/><YAxis allowDecimals={false} tickLine={false} axisLine={false} width={24}/><ChartTooltip content={<ChartTooltipContent/>}/><Bar dataKey="count" fill="var(--color-count)" radius={[5,5,1,1]}/></BarChart></ChartContainer></article>
            <article className="analysis-card"><div className="card-heading"><div><h3>X distribution</h3><p>Events by assigned tier</p></div><TrendingUp/></div>{records.length?<ChartContainer config={{value:{label:'Records'}}} className="h-64 w-full aspect-auto"><PieChart><Pie data={distribution} dataKey="value" nameKey="name" innerRadius={54} outerRadius={86} paddingAngle={3}>{distribution.map((_,i)=><Cell key={i} fill={COLORS[i]}/>)}</Pie><ChartTooltip content={<ChartTooltipContent nameKey="name"/>}/></PieChart></ChartContainer>:<EmptyChart/>}<div className="legend-row">{distribution.map((d,i)=><span key={d.name}><i style={{background:COLORS[i]}}/>{d.name} · {d.value}</span>)}</div></article>
            <article className="analysis-card xl:col-span-2"><div className="card-heading"><div><h3>Daily activity</h3><p>Latest 10 active dates</p></div><CalendarDays/></div>{daily.length?<ChartContainer config={{count:{label:'Records',color:'#2f7fba'}}} className="h-56 w-full aspect-auto"><BarChart data={daily}><CartesianGrid vertical={false}/><XAxis dataKey="day" tickLine={false} axisLine={false}/><YAxis allowDecimals={false} tickLine={false} axisLine={false} width={24}/><ChartTooltip content={<ChartTooltipContent/>}/><Bar dataKey="count" fill="var(--color-count)" radius={[5,5,1,1]}/></BarChart></ChartContainer>:<EmptyChart/>}</article>
            <article className="analysis-card"><div className="card-heading"><div><h3>Timing insights</h3><p>Spacing between events</p></div><Clock3/></div><div className="insight-list"><Insight label="Latest event" value={sorted[0]?displayTime(new Date(sorted[0].timestamp)):'—'}/><Insight label="Average gap" value={gapLabel(avgGap)}/><Insight label="Minimum gap" value={gaps.length?gapLabel(Math.min(...gaps)):'—'}/><Insight label="Maximum gap" value={gaps.length?gapLabel(Math.max(...gaps)):'—'}/><Insight label="Most active period" value={active.count?`${active.hour}–${pad((+active.hour.slice(0,2)+1)%24)}:00`:'—'}/></div></article>
          </div>
        </section>
      </div>

      <button onClick={recordNow} className="mobile-record" aria-label="Record timestamp"><Plus size={21}/>Record timestamp</button>
      {toast&&<div className="toast"><Check size={16}/>{toast}</div>}
      <EditDialog item={editing} onClose={()=>setEditing(null)} onSave={saveEdit}/>
      <Dialog open={!!deleting} onOpenChange={open=>!open&&setDeleting(null)}><DialogContent><DialogHeader><DialogTitle>Delete this timestamp?</DialogTitle><DialogDescription>This permanently removes the record and its note. This action cannot be undone.</DialogDescription></DialogHeader><DialogFooter><button className="secondary-button justify-center" onClick={()=>setDeleting(null)}>Cancel</button><button className="danger-button" onClick={deleteRecord}>Delete record</button></DialogFooter></DialogContent></Dialog>
    </main>
  );
}

function Insight({label,value}:{label:string,value:string}) { return <div><span>{label}</span><strong>{value}</strong></div> }
function EmptyChart() { return <div className="grid h-64 place-items-center text-sm text-muted-foreground">Record events to see this chart</div> }

function EditDialog({item,onClose,onSave}:{item:RecordItem|null;onClose:()=>void;onSave:(item:RecordItem)=>void}) {
  const [draft,setDraft]=useState<RecordItem|null>(null);
  useEffect(()=>setDraft(item),[item]);
  if(!draft) return <Dialog open={false}/>;
  const d=new Date(draft.timestamp);
  const setDateTime=(date:string,time:string)=>{
    const [y,m,day]=date.split('-').map(Number),[h,min,s]=time.split(':').map(Number);
    const next=new Date(y,m-1,day,h,min,s||0); setDraft({...draft,timestamp:next.toISOString()});
  };
  return <Dialog open={!!item} onOpenChange={open=>!open&&onClose()}><DialogContent className="sm:max-w-lg"><DialogHeader><DialogTitle>Edit timestamp</DialogTitle><DialogDescription>Adjust the exact time, category, note, or supporting details.</DialogDescription></DialogHeader>
    <div className="edit-grid">
      <label>Date<input type="date" value={localDateKey(d)} onChange={e=>setDateTime(e.target.value,displayTime(d))}/></label>
      <label>Time (24-hour)<input type="time" step="1" value={displayTime(d)} onChange={e=>setDateTime(localDateKey(d),e.target.value)}/></label>
      <label>X value<select value={draft.value} onChange={e=>setDraft({...draft,value:+e.target.value})}>{[10,100,500,1000].map(v=><option key={v} value={v}>{v}x</option>)}</select></label>
      <label className="full">Note<input value={draft.note} onChange={e=>setDraft({...draft,note:e.target.value})} placeholder="What happened?"/></label>
      <label className="full">Other information<textarea value={draft.details} onChange={e=>setDraft({...draft,details:e.target.value})} placeholder="Optional details…" rows={3}/></label>
    </div>
    <DialogFooter><button className="secondary-button justify-center" onClick={onClose}>Cancel</button><button className="primary-button" onClick={()=>onSave(draft)}>Save changes</button></DialogFooter>
  </DialogContent></Dialog>
}

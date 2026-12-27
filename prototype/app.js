'use strict';
const $=id=>document.getElementById(id);
let token='',history=[],last=null;
const num=(x,n=2)=>typeof x==='number'&&Number.isFinite(x)?x.toFixed(n):'—';
const safe=x=>String(x??'—').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fresh=x=>x&&Number.isFinite(Date.parse(x.received_at))&&Date.now()-Date.parse(x.received_at)<15000&&x.quality==='valid';
async function api(path,options={}){
    const response=await fetch(path,{...options,headers:{Authorization:'Bearer '+token,...(options.body?{'Content-Type':'application/json'}:{})},cache:'no-store'});
    if(!response.ok){const err=await response.json().catch(()=>({error:response.statusText}));throw Error(err.error||err.reason||response.statusText)}
    return response;
}
function panel(id,d){
    const live=fresh(d),ratio=d?.relative_performance;
    return '<article class="panel"><span class="status '+(live?'ok':'')+'">'+(live?'RECEIVING':d?'STALE / INVALID':'NO DATA')+'</span><h3>'+id.slice(-3)+'</h3><div class="source">'+id+' · '+safe(d?.data_origin||'no data')+'</div><strong>'+(live?num(d.power_w):'—')+' W</strong><div class="row"><div><small>VOLTAGE</small>'+(live?num(d.voltage_v):'—')+' V</div><div><small>CURRENT</small>'+(live?num(d.current_a):'—')+' A</div><div><small>TEMPERATURE</small>'+(live?num(d.panel_temp_c,1):'—')+' °C</div><div><small>ENERGY</small>'+(live?num(d.energy_wh,3):'—')+' Wh</div></div><p>Relative output: '+(live&&typeof ratio==='number'?num(ratio*100,0)+'%':'unknown')+'</p><div class="bar"><i style="width:'+(live&&Number.isFinite(ratio)?Math.max(0,Math.min(100,ratio*100)):0)+'%"></i></div></article>';
}
function draw(){
    const c=$('power-chart'),ctx=c.getContext('2d'),w=c.width,h=c.height;
    ctx.clearRect(0,0,w,h);ctx.strokeStyle='#34495d';ctx.lineWidth=1;
    for(let y=20;y<h-20;y+=52){ctx.beginPath();ctx.moveTo(40,y);ctx.lineTo(w-12,y);ctx.stroke()}
    const rows=history.filter(x=>x.panel_id===$('chart-panel').value&&x.message_type==='panel.telemetry').reverse().map(x=>JSON.parse(x.payload));
    const max=Math.max(1,...rows.filter(x=>x.quality==='valid'&&Number.isFinite(x.power_w)).map(x=>x.power_w))*1.2;
    ctx.font='12px system-ui';ctx.fillStyle='#9bb3c7';ctx.fillText(num(max,1)+' W',2,20);
    if(!rows.length){ctx.fillText('No telemetry history',w/2-70,h/2);return}
    ctx.beginPath();ctx.lineWidth=3;ctx.strokeStyle='#67d4aa';let started=false;
    rows.forEach((e,i)=>{if(e.quality!=='valid'||!Number.isFinite(e.power_w)){started=false;return}const x=40+i*(w-52)/Math.max(1,rows.length-1),y=h-30-(e.power_w/max)*(h-50);if(started)ctx.lineTo(x,y);else ctx.moveTo(x,y);started=true});ctx.stroke();
}
function render(data){
    last=data;const panels=data.panels||{},valid=Object.values(panels).filter(fresh),faults=data.faults||[],open=faults.filter(x=>x.state!=='resolved');
    $('active-panels').textContent=valid.length+' / 3';
    $('total-power').textContent=valid.length?num(valid.reduce((a,p)=>a+p.power_w,0))+' W':'—';
    $('fault-count').textContent=open.length;
    $('robot-battery').textContent=typeof data.robot?.battery_soc==='number'?num(data.robot.battery_soc,0)+'%':'—';
    $('panel-grid').innerHTML=['SG-P01','SG-P02','SG-P03'].map(id=>panel(id,panels[id])).join('');
    $('robot-state').textContent=data.robot?.state||'Unknown';
    $('robot-target').textContent=data.robot?.target_panel||'None reported';
    $('robot-position').textContent=data.robot?.position_valid?'Reported valid':'Unverified';
    $('dock-contact').textContent=data.dock?.contact_confirmed===true?'Reported yes':'Not confirmed';
    $('dock-charge').textContent=data.dock?.charger_status||'Unknown';
    $('alarm-state').textContent=data.alarm?.critical?'CRITICAL ALARM':data.alarm?.warning_escalation?'Warning escalation':'No escalated alarm';
    $('fault-list').innerHTML=faults.length?faults.slice(0,12).map(f=>'<div class="fault"><div><b>'+safe(f.panel_id)+' · '+safe(f.code)+'</b><small>'+safe(f.severity)+' · '+safe(f.state)+' · '+safe(f.origin)+'</small></div>'+(f.state==='open'?'<button data-ack="'+safe(f.fault_id)+'">Acknowledge</button>':'')+'</div>').join(''):'No recorded faults. This is not proof of health.';
    $('connection').textContent='● Local API connected';
}
async function poll(){
    if(!token)return;
    try{render(await (await api('/api/v1/status')).json());history=(await (await api('/api/v1/history?type=panel.telemetry&limit=500')).json()).events;draw()}
    catch(error){$('connection').textContent='● Offline / unauthorized';if(last)render({...last,panels:{},robot:null,dock:null});$('connection').textContent='● Offline / unauthorized';console.warn(error.message)}
}
$('connect').onclick=()=>{token=$('token').value.trim();$('token').value='';poll()};
$('chart-panel').onchange=draw;
$('fault-list').onclick=async event=>{const id=event.target.dataset?.ack;if(!id)return;try{await api('/api/v1/fault/state',{method:'POST',body:JSON.stringify({fault_id:id,state:'acknowledged'})});poll()}catch(e){alert(e.message)}};
$('maintenance-form').onsubmit=async event=>{event.preventDefault();try{await api('/api/v1/maintenance',{method:'POST',body:JSON.stringify({panel_id:$('maintenance-panel').value,description:$('maintenance-note').value})});$('maintenance-note').value='';$('maintenance-status').textContent='Maintenance report recorded.';poll()}catch(e){$('maintenance-status').textContent=e.message}};
$('csv-export').onclick=async()=>{try{const blob=await (await api('/api/v1/export.csv')).blob(),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='solarguard-history.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}catch(e){alert(e.message)}};
$('print-report').onclick=()=>window.print();
$('stop-command').onclick=()=>alert('Physical motion commands are disabled. For actual equipment use the physical emergency stop.');
setInterval(poll,3000);
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});

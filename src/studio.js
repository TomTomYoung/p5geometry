import { shapes, layouts, waves, ranges, presets, defaults, checkProject, frameAt, period } from './patterns.js';
import { findHitObject } from './system/evaluator.js';

const $=id=>document.getElementById(id);
const canvas=$('preview');
const field=key=>document.querySelector('[data-key="'+key+'"]');
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
const past=[], future=[];
let sample=Object.keys(presets)[0];
let project=checkProject(presets[sample]), selected=1;
let objects=[], time=0, request=null, previous=0, drag=null, baseline;
const current=()=>project.layers[selected];
const fields={};
function slider(group,key,label) {
    const row=document.createElement('div');
    row.textContent=label;
    row.className='slider';
    const [min,max]=ranges[key];
    for (const type of ['range','number']) {
        const el=document.createElement('input');
        Object.assign(el,{type,min,max,step:1});
        el.dataset.key=key;
        el.setAttribute('aria-label',label+(type==='number'?'の数値':''));
        row.append(el);
    }
    $(group).append(row);
    fields[key]=row;
}
for (const [group,items] of Object.entries({
    shape:{size:'大きさ',height:'高さ',sides:'辺の数'},
    layout:{count:'個数',radius:'配置半径',rows:'行数',cols:'列数',gap:'間隔'},
    style:{weight:'線幅',opacity:'不透明度'},
    spin:{spin:'回転数'},
    motion:{amplitude:'振幅',cycles:'波の回数'},
    pose:{x:'中心 X',y:'中心 Y',angle:'全体の角度',rotation:'傾き'},
})) for (const [key,label] of Object.entries(items)) slider(group,key,label);
for (const [key,options] of Object.entries({shape:shapes,layout:layouts,wave:waves})) {
    for (const [value,label] of Object.entries(options)) field(key).add(new Option(label,value));
}
for (const name of Object.keys(presets)) $('sample').add(new Option(name,name));
$('sample').add(new Option('編集中',''));
$('sample').lastChild.disabled=true;

function drawObject(ctx,{geometry:g,style:s}) {
    ctx.save();
    ctx.lineWidth=s.strokeWidth;
    ctx.lineJoin=ctx.lineCap='round';
    ctx.strokeStyle=s.strokeColor;
    ctx.globalAlpha=s.alpha;
    const points=g.points;
    if (g.type==='text') {
        const [a,b,c]=points;
        ctx.translate((a.x+c.x)/2,(a.y+c.y)/2);
        ctx.rotate(Math.atan2(b.y-a.y,b.x-a.x));
        ctx.fillStyle=s.strokeColor;
        ctx.font='bold '+g.size+'px system-ui, sans-serif';
        ctx.textAlign='center';
        ctx.textBaseline='middle';
        ctx.fillText(g.text,0,0);
    } else {
        ctx.beginPath();
        if (g.type==='circle') {
            const a=points[0], b=points[points.length/2];
            ctx.arc((a.x+b.x)/2,(a.y+b.y)/2,Math.hypot(b.x-a.x,b.y-a.y)/2,0,Math.PI*2);
        } else {
            points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));
            if (g.type!=='line') ctx.closePath();
        }
        if (s.fillEnabled && g.type!=='line') { ctx.fillStyle=s.fillColor; ctx.fill(); }
        ctx.stroke();
    }
    ctx.restore();
}
function renderFrame(target,items) {
    const ctx=target.getContext('2d');
    const scale=target.width/800;
    ctx.setTransform(scale,0,0,scale,target.width/2,target.height/2);
    ctx.fillStyle=project.background;
    ctx.fillRect(-400,-400,800,800);
    for (const obj of items) drawObject(ctx,obj);
}
function draw() {
    objects=frameAt(project,time);
    renderFrame(canvas,objects);
    $('clock').textContent=time.toFixed(2)+' 秒';
    $('time').value=time;
    $('total').textContent=objects.length+' 図形　｜　1600 × 1600';
    if (mini.matches && !floating.hidden) floating.getContext('2d').drawImage(canvas,0,0,320,320);
}

function layers() {
    const list=$('layers');
    list.replaceChildren();
    project.layers.forEach((o,i)=>{
        const button=document.createElement('button');
        const badge=document.createElement('b');
        badge.style.background=o.stroke;
        const name=document.createElement('span'), description=document.createElement('small');
        name.textContent=o.name || shapes[o.shape];
        description.textContent=(o.visible?'':'非表示　')+shapes[o.shape]+' / '+layouts[o.layout];
        name.append(description);
        button.append(badge,name);
        button.setAttribute('aria-pressed',selected===i);
        button.onclick=()=>{ selected=i; refresh(); baseline=snapshot(); };
        list.prepend(button);
    });
}
function syncControls() {
    const o=current();
    $('empty').hidden=!!o;
    $('editor').hidden=!o;
    $('copy').disabled=$('remove').disabled=!o;
    $('back').disabled=selected<=0;
    $('front').disabled=selected>=project.layers.length-1;
    if (!o) return;
    for (const input of document.querySelectorAll('[data-key]')) {
        const value=o[input.dataset.key];
        if (input.type==='checkbox') input.checked=value; else input.value=value;
    }
    const radial=o.layout==='radial', grid=o.layout==='grid';
    for (const key of ['count','radius']) fields[key].hidden=!radial;
    for (const key of ['rows','cols','gap']) fields[key].hidden=!grid;
    fields.size.firstChild.textContent=({circle:'半径',rect:'幅',text:'文字サイズ',line:'長さ',polygon:'外接半径'})[o.shape];
    fields.height.hidden=o.shape!=='rect';
    fields.sides.hidden=o.shape!=='polygon';
    $('textLine').hidden=o.shape!=='text';
    $('orientLine').hidden=!radial || o.shape==='circle';
    $('fillLine').hidden=['text','line'].includes(o.shape);
    fields.weight.hidden=o.shape==='text';
    $('strokeLabel').firstChild.textContent=o.shape==='text'?'文字色':'線色';
    fields.rotation.hidden=o.shape==='circle';
    $('motion').hidden=o.wave==='none';
    field('wave').querySelector('[value=radius]').disabled=!radial;
    field('wave').querySelector('[value=rotation]').disabled=o.shape==='circle';
}
function buttons() {
    $('undo').disabled=!past.length;
    $('redo').disabled=!future.length;
}
function refresh() {
    $('sample').value=sample;
    $('bg').value=project.background;
    layers();
    syncControls();
    buttons();
    draw();
}
function snapshot() {
    return {project:structuredClone(project),selected,sample,time};
}
function commit() {
    if (JSON.stringify(baseline.project)===JSON.stringify(project)) return;
    past.push(baseline);
    if (past.length>60) past.shift();
    future.length=0;
    baseline=snapshot();
    buttons();
}
function restore(from,to) {
    if (!from.length) return;
    pause();
    drag=null;
    to.push(snapshot());
    ({project,selected,sample,time}=from.pop());
    baseline=snapshot();
    $('status').textContent='';
    refresh();
}
function replace(next,index,name='') {
    const checked=checkProject(next);
    baseline.time=time;
    pause();
    drag=null;
    project=checked;
    selected=index;
    sample=name;
    if (name) time=0;
    $('status').textContent='';
    commit();
    baseline=snapshot();
    refresh();
}
function changeLayers(edit) {
    const next=structuredClone(project);
    const index=edit(next.layers);
    try { replace(next,index); }
    catch (e) { $('status').textContent=e.message; }
}
$('undo').onclick=()=>restore(past,future);
$('redo').onclick=()=>restore(future,past);
$('sample').onchange=e=>{
    const name=e.target.value;
    if (Object.hasOwn(presets,name)) replace(presets[name],Math.min(1,presets[name].layers.length-1),name);
};
$('add').onclick=()=>changeLayers(rows=>{
    const stroke=project.background==='#f8f5ee'?'#126a60':'#ffc682';
    rows.push({...defaults,name:'図形 '+(rows.length+1),stroke});
    return rows.length-1;
});
$('copy').onclick=()=>changeLayers(rows=>{
    rows.splice(selected+1,0,{...current(),name:(current().name+' のコピー').slice(0,80),x:current().x>375?current().x-25:current().x+25});
    return selected+1;
});
$('remove').onclick=()=>changeLayers(rows=>{
    rows.splice(selected,1);
    return Math.min(selected,rows.length-1);
});
for (const [id,dir] of [['front',1],['back',-1]]) {
    $(id).onclick=()=>changeLayers(rows=>{
        const next=selected+dir;
        [rows[next],rows[selected]]=[rows[selected],rows[next]];
        return next;
    });
}
function modified() {
    sample='';
    $('sample').value='';
    $('status').textContent='';
    draw();
}
$('editor').oninput=e=>{
    const input=e.target, key=input.dataset.key;
    if (!key) return;
    if (input.type==='number' && (!input.value || !input.validity.valid)) return;
    const value=key in ranges ? input.valueAsNumber : input.type==='checkbox'?input.checked:input.value;
    const o=current(), before={...o};
    o[key]=value;
    if ((o.layout!=='radial' && o.wave==='radius') || (o.shape==='circle' && o.wave==='rotation')) o.wave='none';
    try { checkProject(project); }
    catch (err) { project.layers[selected]=before; $('status').textContent=err.message; syncControls(); return; }
    if (key in ranges) {
        for (const el of fields[key].querySelectorAll('input')) if (el!==input) el.value=value;
    }
    if (['layout','shape','wave'].includes(key)) syncControls();
    if (['shape','name','layout','stroke','visible'].includes(key)) layers();
    modified();
};
$('editor').onchange=e=>{
    const el=e.target;
    if (el.type==='number' && (!el.value || !el.validity.valid)) {
        el.value=current()[el.dataset.key];
        $('status').textContent='範囲は '+el.min+' から '+el.max+' までの整数です。';
    }
    commit();
};
$('bg').oninput=e=>{ project.background=e.target.value; modified(); };
$('bg').onchange=commit;

function pause() {
    if (request!==null) cancelAnimationFrame(request);
    request=null;
    $('play').textContent='再生';
}
function tick(now) {
    time=(time+(now-previous)*Number($('speed').value)/1000)%period;
    previous=now;
    draw();
    request=requestAnimationFrame(tick);
}
$('play').onclick=()=>{
    if (request!==null) return pause();
    previous=performance.now();
    request=requestAnimationFrame(tick);
    $('play').textContent='一時停止';
};
$('time').oninput=e=>{ pause(); time=e.target.valueAsNumber; draw(); };
$('reset').onclick=()=>{ pause(); time=0; draw(); };
document.addEventListener('visibilitychange',()=>{ if (document.hidden) pause(); });

function position(e) {
    const rect=canvas.getBoundingClientRect();
    return {x:800*(e.clientX-rect.left)/rect.width-400,y:800*(e.clientY-rect.top)/rect.height-400};
}
canvas.onpointerdown=e=>{
    if (drag || e.button!==0) return;
    const start=position(e);
    const id=findHitObject(objects,start,(e.pointerType==='touch'?10:4)*800/canvas.clientWidth);
    const target=objects.find(o=>o.objectId===id);
    if (!target) return;
    pause();
    selected=Number(target.sourceId);
    baseline=snapshot();
    drag={start,x:current().x,y:current().y,pointer:e.pointerId};
    canvas.setPointerCapture(e.pointerId);
    syncControls();
    layers();
};
canvas.onpointermove=e=>{
    if (!drag || e.pointerId!==drag.pointer) return;
    const p=position(e);
    for (const k of ['x','y']) current()[k]=clamp(Math.round(drag[k]+p[k]-drag.start[k]),...ranges[k]);
    syncControls();
    modified();
};
canvas.onpointerup=canvas.onlostpointercapture=e=>{
    if (!drag || e.pointerId!==drag.pointer) return;
    drag=null;
    commit();
};
canvas.onpointercancel=e=>{
    if (!drag || e.pointerId!==drag.pointer) return;
    drag=null;
    ({project,selected,sample,time}=structuredClone(baseline));
    refresh();
};
function download(blob,name) {
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);
    a.download=name;
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
$('save').onclick=()=>download(new Blob([JSON.stringify({...project,time},null,2)],{type:'application/json'}),'pattern.json');
$('png').onclick=()=>canvas.toBlob(blob=>download(blob,'pattern.png'));
$('sheet').onclick=async()=>{
    const button=$('sheet');
    const data=structuredClone(project);
    const sheet=document.createElement('canvas'), cell=document.createElement('canvas');
    sheet.width=sheet.height=1600;
    cell.width=cell.height=400;
    const context=sheet.getContext('2d');
    button.disabled=true;
    try {
        for (let i=0;i<16;i++) {
            renderFrame(cell,frameAt(data,i*period/16));
            context.drawImage(cell,(i%4)*400,Math.floor(i/4)*400);
            button.textContent=(i+1)+' / 16';
            await new Promise(resolve=>requestAnimationFrame(resolve));
        }
        sheet.toBlob(blob=>download(blob,'pattern-16.png'));
    } finally {
        button.disabled=false;
        button.textContent='16コマ保存';
    }
};
$('open').onclick=()=>$('file').click();
$('file').onchange=async e=>{
    const file=e.target.files[0];
    e.target.value='';
    if (!file) return;
    try {
        const input=JSON.parse(await file.text());
        const checked=checkProject(input);
        replace(checked,checked.layers.length-1);
        time=Number.isFinite(input.time) ? clamp(input.time,0,period) : 0;
        baseline.time=time;
        draw();
    } catch (err) {
        $('status').textContent='読み込めませんでした。'+(err instanceof SyntaxError?'JSONの形式を確認してください。':err.message);
    }
};

// Keep the pattern in view while adjusting sliders below the fold.
const mini=matchMedia('(max-width:1050px)');
const floating=document.createElement('canvas');
floating.width=floating.height=320;
floating.id='mini';
floating.hidden=true;
floating.setAttribute('aria-hidden','true');
document.body.append(floating);
const observe=new IntersectionObserver(([entry])=>{
    floating.hidden=entry.isIntersecting || entry.boundingClientRect.top>0;
    if (!floating.hidden) draw();
});
observe.observe(canvas);
baseline=snapshot();
refresh();

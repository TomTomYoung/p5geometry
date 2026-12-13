// Each editable layer expands to the existing PGR scene model.
// Projects contain numbers and text only. Never evaluate user-provided code.
import { evaluateScene } from './system/evaluator.js';

const tau = 2*Math.PI;
const constant = value => ({type:'constant',value});
export const shapes = {circle:'円', rect:'長方形', line:'線分', polygon:'正多角形', text:'文字'};
export const layouts = {single:'単体', radial:'円周', grid:'格子'};
export const defaults = {
    name:'図形', shape:'circle', layout:'single', visible:true,
    x:0, y:0, size:68, height:88, sides:6, text:'星',
    count:16, radius:190, rows:5, cols:5, gap:100, rotation:0, angle:0, orient:true,
    stroke:'#8de5db', weight:2, fill:false, ink:'#538cf5', opacity:100,
    spin:0, wave:'none', amplitude:24, cycles:2,
};
const layer = (name, values) => ({...defaults, name, ...values});
const preset = (background,...layers) => ({version:1, background, layers});
export const presets = {
    '星の織り目':preset('#10203b',
        layer('外周の小さな星',{shape:'polygon',size:5,sides:4,layout:'radial',count:72,radius:333,stroke:'#ffcf85',weight:2,spin:1}),
        layer('青磁の花弁',{layout:'radial',count:24,radius:146,size:166,stroke:'#7be3de',spin:1,opacity:86,wave:'radius',amplitude:20}),
        layer('金の縁取り',{layout:'radial',count:12,radius:95,size:83,stroke:'#ffbd70',spin:-1,weight:3}),
        layer('中心の六角形',{layout:'radial',shape:'polygon',sides:6,count:6,radius:24,size:18,stroke:'#ffe0a1',spin:1})),
    '市松と波紋':preset('#ffeed1',
        layer('格子',{layout:'grid',shape:'rect',cols:7,rows:7,gap:96,size:56,height:56,rotation:45,fill:true,ink:'#195564',stroke:'#195564',wave:'rotation',amplitude:45}),
        layer('赤い輪',{layout:'grid',cols:6,rows:6,size:32,gap:96,stroke:'#d05443',weight:5,wave:'size',amplitude:16,cycles:1})),
    '万華鏡':preset('#261839',
        layer('外輪',{layout:'radial',shape:'rect',count:36,size:154,height:74,radius:227,rotation:35,stroke:'#eaa1ec',spin:-1,wave:'rotation',amplitude:70}),
        layer('内輪',{layout:'radial',shape:'polygon',sides:3,count:18,radius:100,size:84,weight:3,stroke:'#ffb797',spin:2}),
        layer('核',{size:19,ink:'#ffe7ac',stroke:'#ffe7ac',fill:true})),
    '光のダイヤル':preset('#112a28',
        layer('目盛り',{layout:'radial',shape:'line',count:60,size:55,weight:5,stroke:'#f7dcac',radius:295}),
        layer('光線',{layout:'radial',shape:'line',size:205,radius:137,count:30,stroke:'#81d1b8',weight:4,rotation:38,spin:1,wave:'rotation',amplitude:30}),
        layer('文字',{shape:'text',size:54,stroke:'#f7dcac',text:'光'})),
    '白紙':preset('#f8f5ee'),
};

// The same constraints are used for sliders and for file validation.
export const ranges = {
    x:[-400,400],y:[-400,400],size:[1,700],height:[1,700],sides:[3,20],
    count:[1,120],radius:[0,450],rows:[1,20],cols:[1,20],gap:[1,300],
    rotation:[-180,180],angle:[-180,180],weight:[1,20],opacity:[0,100],
    spin:[-5,5],amplitude:[0,240],cycles:[1,10],
};
export const waves = {none:'なし',size:'大きさ',rotation:'傾き',radius:'配置半径',x:'左右',y:'上下'};
export function checkProject(input) {
    const color = x=>typeof x==='string' && /^#[0-9a-f]{6}$/i.test(x);
    if (input?.version!==1 || !color(input.background) || !Array.isArray(input.layers) || input.layers.length>40) {
        throw Error('文様のJSON形式またはレイヤー数を確認してください。');
    }
    let total=0;
    const layers=input.layers.map((o,i)=>{
        if (!o || !['shape','layout','wave'].every(k=>typeof o[k]==='string') ||
            !Object.hasOwn(shapes,o.shape) || !Object.hasOwn(layouts,o.layout) || !Object.hasOwn(waves,o.wave) ||
            !color(o.stroke) || !color(o.ink) || !['name','text'].every(k=>typeof o[k]==='string' && o[k].length<=80) ||
            !['visible','fill','orient'].every(k=>typeof o[k]==='boolean')) throw Error((i+1)+'番目のレイヤーが不正です。');
        for (const [key,[lo,hi]] of Object.entries(ranges)) {
            if (!Number.isInteger(o[key]) || o[key]<lo || o[key]>hi) throw Error((i+1)+'番目の '+key+' は '+lo+'〜'+hi+' の整数です。');
        }
        total+=o.layout==='grid'?o.rows*o.cols:o.layout==='radial'?o.count:1;
        if (total>2400) throw Error('全レイヤーで2400図形まで配置できます。');
        return Object.fromEntries(Object.keys(defaults).map(k=>[k,o[k]]));
    });
    return preset(input.background,...layers);
}

function geometry(o,size) {
    switch(o.shape) {
        case 'circle':return {type:'circle',radius:size};
        case 'rect':return {type:'rect',width:size,height:o.height};
        case 'line':return {type:'line',points:[{x:-size/2,y:0},{x:size/2,y:0}]};
        case 'polygon':return {type:'polygon',points:Array.from({length:o.sides},(_,i)=>{
            const a=tau*i/o.sides-Math.PI/2;
            return {x:size*Math.cos(a),y:size*Math.sin(a)};
        })};
        case 'text':return {type:'text',size,text:o.text};
    }
}

export const period=8;
export function buildScene(project,time) {
    const objects=[], generators=[];
    const phase=tau*(time%period)/period;
    project.layers.forEach((o,index)=>{
        if (!o.visible) return;
        const id=String(index);
        const wave=key=>o.wave===key?Math.sin(phase*o.cycles)*o.amplitude:0;
        const pos={x:o.x+wave('x'),y:o.y+wave('y')};
        const rotate=(o.rotation+wave('rotation'))*tau/360;
        const angle=o.angle*tau/360+o.spin*phase;
        const size=Math.max(1,o.size+wave('size'));
        const geom=geometry(o,size);
        const style={strokeColor:o.stroke,strokeWidth:o.weight,fillEnabled:o.fill,fillColor:o.ink,alpha:o.opacity/100};
        const repeated=o.layout!=='single';
        objects.push({id,kind:o.shape==='text'?'text':'primitive',geometry:geom,style,templateOnly:repeated,
            transform:{translate:constant(pos),rotate:constant(repeated ? angle : angle+rotate)}});
        if (repeated) {
            const params=o.layout==='radial' ? {count:o.count,radius:Math.max(0,o.radius+wave('radius')),orient:o.orient} :
              {a:{x:o.gap,y:0},b:{x:0,y:o.gap},range:{
                  i:[-(o.cols-1)/2,(o.cols-1)/2],j:[-(o.rows-1)/2,(o.rows-1)/2]}};
            params.cellTransform={rotate:constant(rotate)};
            generators.push({id:'repeat'+id,type:o.layout,inputIds:[id],params});
        }
    });
    return {objects,generators};
}
export function frameAt(project,time) {
    // Generated instances follow the same drawing and picking order as single layers.
    return evaluateScene(buildScene(project,time),time).objects.sort((a,b)=>Number(a.sourceId)-Number(b.sourceId));
}

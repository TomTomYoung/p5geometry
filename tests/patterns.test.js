import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateScene, findHitObject, evaluateParam } from '../src/index.js';
import { checkProject, frameAt, period, presets, defaults } from '../src/patterns.js';

const point={id:'source',kind:'primitive',geometry:{type:'point'}};
const constant=value=>({type:'constant',value});
const pos=(x,y)=>({translate:constant({x,y})});
const positions=(count,angleRange)=>{
    const gen={id:'g',type:'radial',inputIds:['source'],params:{count,radius:10,angleRange}};
    return evaluateScene({objects:[{...point,templateOnly:true}],generators:[gen]},0).objects
        .map(o=>o.geometry.points[0]).map(p=>[Math.round(p.x),Math.round(p.y)].join(','));
};
test('全周は端点を重複させず、半周は両端を含める',()=>{
    assert.deepEqual(positions(4),['10,0','0,10','-10,0','0,-10']);
    assert.deepEqual(positions(3,[0,Math.PI]),['10,0','0,10','-10,0']);
    assert.equal(new Set(positions(24)).size,24);
    assert.equal(positions(1).length,1);
});
test('配置を毎回同じ入力から計算し、経路追従が累積しない',()=>{
    const scene={objects:[point,{...point,id:'path',geometry:{type:'polyline',points:[{x:0,y:0},{x:80,y:0}]}}],
        relations:[{type:'followPath',targets:{objectId:'source',pathId:'path'},params:{u:constant(.5)}}]};
    const original=structuredClone(scene);
    for(let i=0;i<3;i++) assert.equal(evaluateScene(scene,i).objects[0].geometry.points[0].x,40);
    assert.deepEqual(scene,original);
});
test('時刻参照を保持し、振幅0と周波数0を正しく評価する',()=>{
    const ref={type:'ref',targetId:'time',targetProp:'t'};
    const scene={objects:[{...point,transform:pos(ref,2)},
        {id:'s',kind:'math',type:'sin',params:{input:ref,freq:0}},
        {id:'c',kind:'math',type:'cos',params:{input:ref,amp:0}}]};
    for(const time of [0,2,3,0]) {
        const [p,s,c]=evaluateScene(scene,time).objects;
        assert.equal(p.geometry.points[0].x,time);
        assert.equal(s.value,0);
        assert.equal(Math.abs(c.value),0);
    }
});
test('繰り返し区間の補間方法と境界時刻を維持する',()=>{
    const spec={type:'keyframes',extrapolation:'repeat',interpolation:'step',
        keyframes:[{t:0,value:0},{t:1,value:10},{t:2,value:20}]};
    assert.equal(evaluateParam(spec,1),10);
    assert.equal(evaluateParam(spec,2),0);
    assert.equal(evaluateParam(spec,-.2),10);
    assert.equal(evaluateParam({...spec,interpolation:'smooth'},2.25),1.5625);
});
test('移動後の点・線分と、塗りなしの円周を選択できる',()=>{
    const shapes=[{...point,transform:pos(47,95)},
        {...point,id:'segment',geometry:{type:'line',points:[{x:0,y:50},{x:75,y:50}]}},
        {...point,id:'ring',geometry:{type:'circle',radius:20},style:{fillEnabled:false}}];
    const {objects}=evaluateScene({objects:shapes},0);
    assert.equal(findHitObject(objects,{x:47,y:95}),'source');
    assert.equal(findHitObject(objects,{x:45,y:53}),'segment');
    assert.equal(findHitObject(objects,{x:90,y:50}),null);
    assert.equal(findHitObject(objects,{x:0,y:0}),null);
    assert.equal(findHitObject(objects,{x:20,y:0}),'ring');
});
test('4作例が8秒後に一致し中間フレームは変化する',()=>{
    for(const p of Object.values(presets).slice(0,4)) {
        assert.deepEqual(checkProject(JSON.parse(JSON.stringify(p))),p);
        assert.deepEqual(frameAt(p,0),frameAt(p,period));
        assert.notDeepEqual(frameAt(p,0),frameAt(p,.4));
    }
});
test('格子の行と列を複製時に重複させず中心を揃える',()=>{
    const layer={...defaults,layout:'grid',rows:2,cols:3,gap:20};
    const frame=frameAt({layers:[layer]},0);
    assert.equal(frame.length,6);
    assert.deepEqual(frame.map(o=>o.geometry.bounds.min.x+layer.size),[-20,-20,0,0,20,20]);
});
test('無効な入力、過大な図形数を拒否する',()=>{
    for(const layer of [{...defaults,count:1.1},{...defaults,radius:-1},{...defaults,shape:'other'}]) {
        assert.throws(()=>checkProject({version:1,background:'#ffffff',layers:[layer]}));
    }
    assert.throws(()=>checkProject({version:1,background:'#ffffff',layers:Array(7).fill({...defaults,layout:'grid',rows:20,cols:20})}));
});

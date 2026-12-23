import * as THREE from 'three'; import * as K from './kit.js';
export function buildModel(){const g=new THREE.Group();const rig=K.makeRig({hips:{at:[0,.5,0]},head:{at:[0,.7,.3],parent:'hips'},'leg.L':{at:[.12,.4,.2],parent:'hips',mirror:true}});
const geo=K.sculpt([K.ell([0,.5,0],[.17,.18,.4],{bone:'hips',color:'#7a5030',k:.08}),K.cone([0,.6,.3],.11,[0,.85,.5],.08,{bone:'head',color:'#a06a3a',k:.1}),K.ell([0,.88,.6],[.07,.07,.13],{bone:'head',color:'#805030',k:.05}),K.mirror([K.cone([.1,.45,.25],.07,[.1,.03,.25],.03,{bone:'leg.L',color:'#40281a',k:.06}),K.cone([.1,.45,-.25],.07,[.1,.03,-.25],.03,{bone:'hips',color:'#40281a',k:.06})])],{cell:.012,rig});
const m=K.skinned(geo,rig,K.hide({detail:'hair',scale:.02}));g.add(rig.root,m);const f=K.fur(m,{length:.04,density:300});g.add(...f);
const e=K.eye(.02,{iris:'#c07020'});e.position.set(.065,.2,.32);e.rotation.y=1.2;rig.b.head.add(e);
const fe=new THREE.Mesh(K.feathers([...Array(9)].map((_,i)=>({at:[.3,.3,0],dir:[1,i*.12-.4,-.2],up:[0,.3,1],len:.5,wid:.09,color:'#334',tip:'#eee'}))),K.hide({detail:'smooth',side:THREE.DoubleSide}));g.add(fe);
return{group:g,update(dt,t){rig.b.head.rotation.x=Math.sin(t)*.3}}}

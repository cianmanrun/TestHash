import * as T from './three/three.module.min.js'

for(const bench of document.querySelectorAll('.bench, #sheet')){
 try{install(bench,bench.id==='sheet')}catch(e){console.warn('Classic desktop active',e.message)}
}
function install(bench,solo){
 const canvas=document.createElement('canvas')
 const gl=canvas.getContext('webgl2',{alpha:true,antialias:true})
 if(!gl)return
 const engine=new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true})
 const scene=new T.Scene(),cam=new T.OrthographicCamera(-10,10,3.34,-3.34,.1,60)
 cam.position.set(0,5,24);cam.lookAt(0,0,0)
 scene.add(new T.HemisphereLight(0xf9f6e9,0xbca794,2.03))
 const sun=new T.DirectionalLight(0xffefdd,1.69)
 sun.position.set(-5,9,6);scene.add(sun)
 const rim=new T.DirectionalLight(0xffe6c0,1.48);rim.position.set(4,5,-3);scene.add(rim)
 const cube=new T.BoxGeometry(),dark=0x322b25,black=0x191b16,sand=0xbda782,trim=0x77654d,cream=0xd6c198
 const mats=new Map()
 function group(parent,x=0,y=0,z=0){let g=new T.Group();parent.add(g);g.position.set(x,y,z);return g}
 function obj(p,geo,c,x,y,z){
  if(!mats.has(c))mats.set(c,new T.MeshLambertMaterial({color:c,flatShading:true}))
  const m=new T.Mesh(geo,mats.get(c));p.add(m);m.position.set(x,y,z);return m
 }
 function box(p,c,x,y,z,w,h,d){const m=obj(p,cube,c,x,y,z);m.scale.set(w,h,d);return m}
 function wire(p,c,r,...v){obj(p,new T.TubeGeometry(new T.CatmullRomCurve3(v.map(a=>new T.Vector3(...a))),20,r,6,false),c,0,0,0)}
 function disc(p,c,x,y,z,r,h){let m=obj(p,new T.CylinderGeometry(r,r,h,24),c,x,y,z);m.rotation.x=Math.PI/2;return m}
 function label(p,str,x,y,z,w,h,c='#e4dac0',bg='#332f23'){
  const cv=document.createElement('canvas');cv.width=128;cv.height=32
  const ctx=cv.getContext('2d');ctx.fillStyle=bg;ctx.fillRect(0,0,128,32);ctx.fillStyle=c;ctx.font='bold 24px monospace';ctx.textAlign='center';ctx.fillText(str,64,24)
  const tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;tex.magFilter=T.NearestFilter
  let a=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:tex}));a.position.set(x,y,z);p.add(a)
 }
 // Bake stationary groups once. Each pivot keeps its own coordinate system.
 function bake(p){
  const parts=p.children.filter(m=>m.isMesh&&m.material.isMeshLambertMaterial)
  if(!parts.length)return
  let xyz=[],normal=[],color=[]
  for(const m of parts){
   m.updateMatrix()
   const g=(m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone()).applyMatrix4(m.matrix)
   xyz.push(...g.attributes.position.array);normal.push(...g.attributes.normal.array)
   const {r,g:green,b}=m.material.color
   for(let i=0;i<g.attributes.position.count;i++)color.push(r,green,b)
   g.dispose();p.remove(m)
  }
  const g=new T.BufferGeometry()
  for(let [a,v] of Object.entries({position:xyz,normal,color}))g.setAttribute(a,new T.Float32BufferAttribute(v,3))
  const matte=new T.MeshLambertMaterial({vertexColors:true})
  // Fixed surface grain in object space, so texture follows each articulated joint.
  matte.onBeforeCompile=shader=>{
   shader.vertexShader='varying vec3 surface;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n surface = position;')
   shader.fragmentShader='varying vec3 surface;\n'+shader.fragmentShader.replace('#include <color_fragment>',[
    '#include <color_fragment>',
    'vec3 q=floor(surface*42.0);',
    'float grain=fract(sin(dot(q,vec3(12.9898,78.233,32.798))) * 43758.5453);',
    'diffuseColor.rgb*=0.84+grain*0.26;'
   ].join('\n'))
  }
  p.add(new T.Mesh(g,matte))
 }
 const fans=[],heads=[],eyes=[],rotations=[.38,.19,-.25,-.42],colors=[0xb96336,0x697954,0xb8803f,0x537878]
 function fan(p,x){
  const g=group(p,x,1.31,1.12)
  box(g,dark,0,0,0,1.37,1.37,.14);disc(g,black,0,0,.08,.655,.1)
  const f=group(g,0,0,.165);fans.push(f)
  for(let i=0;i<8;i++){
   const t=i*Math.PI/4
   box(f,i%2?0x504b3e:0x625a49,Math.sin(t)*.385,Math.cos(t)*.385,0,.226,.42,.047).rotation.set(.42,0,-t-.32)
  }
  disc(g,trim,0,0,.23,.19,.07);disc(g,dark,0,0,.27,.135,.025)
  for(const r of [.3,.48,.618])obj(g,new T.TorusGeometry(r,.021,5,24),0x26231c,0,0,.3)
  for(const s of [-1,1]){
   box(g,dark,0,0,.296,.05,1.65,.042).rotation.z=s*.785
   for(const d of [-1,1])disc(g,sand,s*.592,d*.592,.31,.035,.03)
  }
  bake(g);bake(f)
 }
 const floor=group(scene,0,solo?-2.12:-2.04)
 let lamp,rotorSpeed=0,spin=0,lastT=null
 function shadow(parent,x,z,w,d){
  const a=new T.Mesh(new T.CircleGeometry(1,24),new T.MeshBasicMaterial({color:0x2c170d,transparent:true,opacity:.36}))
  a.scale.set(w,d,1);a.rotation.x=-Math.PI/2;a.position.set(x,.001,z);parent.add(a)
 }
 for(let i=0;i<(solo?1:4);i++){
  const x=solo?0:[-7.41,-2.49,2.49,7.41][i],accent=colors[i],sign=i<2?-1:1
  const base=group(floor,x,0,i===1||i===2?-.44:0);base.rotation.y=solo?.47:rotations[i]*.6
  shadow(base,0,0,2.23,1.65)
  for(const s of [-1,1]){
   box(base,dark,s*1.19,.12,0,.51,.24,2.05)
   box(base,accent,s*1.19,.21,0,.53,.07,2.08)
   box(base,trim,s*1.575,1.3,0,.125,1.98,2.05)
   for(let j=0;j<11;j++)box(base,0x634e3d,s*1.65,.54+j*.148,0,.13,.072,1.96)
  }
  box(base,sand,0,1.3,0,3.15,2.1,2.16);box(base,cream,0,2.29,0,3.34,.18,2.28)
  box(base,trim,0,.46,1.1,2.83,.25,.1)
  for(let j=0;j<12;j++)box(base,black,-1.26+j*.135,.45,1.16,.069,.155,.04)
  label(base,'TH / 0'+(i+1),.88,.456,1.17,.94,.227)
  if(solo){
   lamp=new T.Mesh(cube,new T.MeshBasicMaterial({color:0x645548}))
   base.add(lamp);lamp.position.set(.72,2.137,1.111);lamp.scale.set(.11,.11,.065)
  }
  for(let j=solo?1:0;j<5;j++)box(base,j===i?0xadce6c:dark,.72+j*.156,2.137,1.1,.09,.09,.052)
  box(base,accent,-.92,2.15,1.1,.94,.095,.07)
  fan(base,-.702);fan(base,.702)
  box(base,dark,0,2.5,0,1.65,.34,1.28)
  for(let j=0;j<3;j++)wire(base,[dark,accent,trim][j],.072,[sign*1.58,.78,-.42],[sign*(1.96+j*.08),.96,-.42],[sign*(1.88+j*.08),2.59,-.39],[sign*1.2,2.87,-.5])
  const head=group(base,0,2.62,0);heads.push(head)
  box(head,sand,0,.77,0,2.91,1.6,1.94)
  box(head,cream,0,1.55,0,2.92,.095,1.95)
  box(head,trim,0,.78,.975,2.736,1.414,.13)
  box(head,dark,0,.78,1.052,2.59,1.31,.09)
  box(head,0x1c251e,0,.805,1.11,2.42,1.14,.067)
  box(head,0x35392e,0,1.27,1.151,2.25,.068,.02)
  let gaze=group(head,0,.75,1.175);eyes.push(gaze)
  for(let s of [-1,1]){
   box(gaze,0xcfffbd,s*.528,0,0,.236,.545,.056)
   box(gaze,0xf3ffdf,s*.528,.2,.035,.185,.082,.02)
   for(let j=0;j<6;j++)box(head,dark,1.459*s,.61+j*.136,-.32,.045,.077,.976)
  }
  for(let j=0;j<7;j++)box(head,trim,sign*(.2+.133*j),1.606,-.259,.072,.033,1)
  if(i===1||i===3){
   box(head,dark,0,1.69,-.54,1.84,.13,.2)
   for(let s of [-1,1])box(head,dark,.85*s,1.636,-.54,.142,.2,.2)
  }else box(head,accent,sign*1.09,1.44,1.1,.29,.1,.12)
  bake(head);bake(gaze);bake(base)
 }
 if(!solo)for(let x of [-5.06,0,5.06]){
  const pot=group(floor,x,0,1.09);shadow(pot,0,0,.62,.6)
  box(pot,0x9a5032,0,.28,0,.71,.56,.71);box(pot,0xb8673d,0,.57,0,.83,.133,.83)
  for(let j=0;j<10;j++){
   const a=j*2.4
   box(pot,[0x6a702f,0x81914b,0x576335][j%3],Math.sin(a)*.29,.851+j*.054,Math.cos(a)*.3,.227,.852,.28).rotation.z=-Math.sin(a)*.77
  }
  bake(pot)
 }
 if(!solo)for(let x of [-8.69,8.69]){
  const mug=group(floor,x,0,2.083);shadow(mug,0,0,.52,.5)
  box(mug,0xbf693e,0,.264,0,.56,.528,.55);box(mug,dark,0,.53,0,.45,.01,.45)
  obj(mug,new T.TorusGeometry(.184,.051,4,8),0xbc653a,Math.sign(x)*.34,.28,0)
  label(mug,'TH',0,.265,.28,.51,.24,'#fff4cb','#bb683b');bake(mug)
 }
 const reduced=matchMedia('(prefers-reduced-motion:reduce)')
 let active=false,frame=0,previous=-100,pointer=null
 const stations=[...bench.querySelectorAll('.station')]
 function paint(ms){
  const t=ms*.001
  if(solo){
   const dt=lastT===null?0:Math.min(.1,Math.max(0,t-lastT))
   lastT=t
   const working=bench.classList.contains('working')
   lamp.material.color.setHex(working?0xaaff7a:0x645548)
   rotorSpeed+=((working?13:0)-rotorSpeed)*(1-Math.exp(-dt*4))
   spin+=dt*rotorSpeed
   const turn=pointer?(pointer.x-.5)*.42:Math.sin(t*.61)*.054
   floor.rotation.y+=.08*(turn-floor.rotation.y)
  }
  for(let [i,h] of heads.entries()){
   const dx=pointer?(solo?(pointer.x-.50)*.29:pointer.x-(i+.5)*.25):0,dy=pointer?pointer.y-.351:0
   const interest=pointer?Math.max(0,1-Math.abs(dx)*2.94):0
   h.rotation.y+=.168*((solo?-.18:rotations[i]*.54)+Math.sin(.87*t+2*i)*.118+interest*dx*4.4-h.rotation.y)
   h.rotation.x+=.158*(.036*Math.sin(1.44*t+3*i)+interest*dy*.56-h.rotation.x)
   h.position.y=2.62+.033*Math.sin(t*1.48+i)
   eyes[i].position.x=interest*dx*1.48+.072*Math.sin(t*.97+3*i)
   eyes[i].scale.y=Math.min(1,.1+Math.abs(((t+i*1.68)%(3.8+i*.64))-.35)*10)
  }
  fans.forEach((f,i)=>f.rotation.z=(solo?spin:t*(2.05+i*.153))*(i%2?-1:1))
  engine.render(scene,cam)
 }
 function loop(ms){
  if(!active||document.hidden||reduced.matches)return
  if(ms-previous>=32){paint(ms);previous=ms}
  frame=requestAnimationFrame(loop)
 }
 function resume(){cancelAnimationFrame(frame);loop(performance.now())}
 function resize(){
  if(!bench.clientWidth||!bench.clientHeight)return
  if(solo){
   const extent=2.59*bench.clientWidth/bench.clientHeight
   Object.assign(cam,{left:-extent,right:extent,top:2.59,bottom:-2.59})
   cam.updateProjectionMatrix()
  }
  engine.setSize(bench.clientWidth*Math.min(1.6,devicePixelRatio),bench.clientHeight*Math.min(1.6,devicePixelRatio),false)
  paint(reduced.matches?0:performance.now())
 }
 canvas.id=solo?'console3D':'machines3D';canvas.setAttribute('aria-hidden','true')
 canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none'
 resize();bench.insertBefore(canvas,stations[0]||null);bench.classList.add('spatial')
 if(solo)new MutationObserver(()=>{if(reduced.matches)paint(0)}).observe(bench,{attributeFilter:['class']})
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();active=false;bench.classList.remove('spatial');canvas.hidden=true})
 canvas.addEventListener('webglcontextrestored',()=>{active=true;canvas.hidden=false;resize();bench.classList.add('spatial');resume()})
 bench.addEventListener('pointermove',e=>{const b=bench.getBoundingClientRect();pointer={x:(e.clientX-b.x)/b.width,y:(e.clientY-b.y)/b.height}})
 bench.addEventListener('pointerleave',()=>pointer=null)
 bench.addEventListener('pointerdown',e=>{
  const b=bench.getBoundingClientRect()
  pointer={x:(e.clientX-b.x)/b.width,y:(e.clientY-b.y)/b.height}
 })
 stations.forEach((a,i)=>{a.onfocus=()=>pointer={x:(i+.65)*.25,y:.1};a.onblur=()=>pointer=null})
 new ResizeObserver(resize).observe(bench)
 new IntersectionObserver(([e])=>{active=e.isIntersecting;resume()}).observe(bench)
 reduced.addEventListener('change',()=>{resize();resume()});document.addEventListener('visibilitychange',resume)
}

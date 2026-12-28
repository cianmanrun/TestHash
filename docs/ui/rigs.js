// The illustrated workbench is a navigation surface. No mining runs here.
(() => {
const canvas=document.querySelector('#benchArt');
if(!canvas)return;
const W=1000,H=334,ctx=canvas.getContext('2d');
const back=document.createElement('canvas');back.width=W;back.height=H;
let g=back.getContext('2d'),seed=7128;
const rand=()=>((seed=seed*16807%2147483647)/2147483647);
function rect(x,y,w,h,c){g.fillStyle=c;g.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))}
function line(c,w,...points){
 g.beginPath();g.strokeStyle=c;g.lineWidth=w;g.moveTo(...points[0]);for(let p of points.slice(1))g.lineTo(...p);g.stroke()
}
function polygon(c,...points){g.beginPath();g.fillStyle=c;g.moveTo(...points[0]);for(let p of points.slice(1))g.lineTo(...p);g.closePath();g.fill()}
function disc(x,y,r,c,edge=0){g.beginPath();g.arc(x,y,r,0,Math.PI*2);if(edge){g.strokeStyle=c;g.lineWidth=edge;g.stroke()}else{g.fillStyle=c;g.fill()}}
function label(x,y,t,c,size=8){g.font='bold '+size+'px monospace';g.fillStyle=c;g.fillText(t,x,y)}
function grain(x,y,w,h,amount=1){
 for(let i=0;i<w*h*.28*amount;i++)rect(x+rand()*w,y+rand()*h,rand()*2+.5,1,rand()<.5?'#28140115':'#fffdd917')
}
function wire(points,c,w=6){
 line('#241d16',w+2,...points);line(c,w,...points);line('#ffe9b343',w*.24,...points.map(([x,y])=>[x,y-1]))
}
function table(){
 for(let i=0;i<7;i++){let y=215+i*13;rect(0,y,W,13,['#98613e','#a8734b','#ae7950'][i%3]);rect(0,y,W,1,'#75482e');rect(0,y+1,W,1,'#deb58465');for(let j=0;j<90;j++)rect(rand()*W,y+rand()*12,30*rand(),1,'#54291824')}
 rect(0,303,W,31,'#70452f');rect(0,303,W,3,'#ba8661');rect(0,307,W,4,'#4a281a');rect(0,312,W,5,'#553120');grain(0,215,W,118)
}
function plant(x,y,z){
 g.save();g.translate(x,y);g.scale(z,z);
 rect(-22,-4,58,6,'#27180760');rect(-18,-33,37,34,'#794226');rect(-15,-33,30,31,'#ae6239');rect(6,-31,11,31,'#8a4b2c');rect(-19,-34,39,6,'#643920');
 for(let i=0;i<30;i++){let a=rand()*Math.PI*2,h=rand()*53+20,w=Math.cos(a)*(20+rand()*22);let c=['#344018','#4a5127','#5c692b','#6d7936','#788644'][i%5];line('#394519',4,[0,-33],[w*.5,-33-h*.7],[w,-33-h]);rect(w-6,-35-h,14,18,c);rect(w-8,-34-h,8,9,'#899747');rect(w-5,-37-h,10,3,'#9a9959');rect(w+5,-32-h,5,13,'#3d4f21')}
 rect(-22,-37,45,8,'#9f5834');rect(-22,-38,44,3,'#db8957');rect(9,-35,14,7,'#80452b');g.restore()
}
function mug(x,y){
 rect(x-2,y-1,38,4,'#321c1170');rect(x+19,y-22,12,14,'#683820');rect(x+20,y-20,9,9,'#ad7850');rect(x,y-25,24,26,'#ab5125');rect(x+2,y-24,15,24,'#c66d38');rect(x+1,y-26,21,3,'#f4b77d');rect(x+4,y-26,16,2,'#532a1b');label(x+6,y-6,'#','#fff0b7',14)
}
function books(x,y){for(let i=0;i<3;i++){let t=x+(i===1?6:0),b=y-i*6;rect(t,b,51,6,'#534c40');rect(t,b,47,4,'#ece3bf');rect(t-2,b-2,53,2,['#32455b','#b06c38','#354632'][i]);polygon('#cbbf9c',[t-2,b-2],[t+51,b-2],[t+44,b-7],[t+4,b-7])}line('#413931',3,[x+14,y-13],[x+34,y-20])}
const fans=[],lamps=[];
function fan(x,y,r,spin,phase){
 rect(x-r-2,y-r-2,r*2+4,r*2+4,'#ae9b74');rect(x-r-1,y-r-1,2*r+2,2*r+2,'#302d23');
 for(const a of [-1,1])for(const b of [-1,1]){disc(x+a*(r-4),y+b*(r-4),2.2,'#100e09');rect(x+a*(r-4)-1,y+b*(r-4)-1,2,1,'#c0af91')}
 disc(x,y,r,'#191914');disc(x,y,r-1,'#5d5846',1.8);disc(x,y,r-4,'#0d100d');
 fans.push({x,y,r:r-4,spin,phase})
}
function rig(x,y,i){
 const dir=i<2?-1:1,dx=dir*(i===1||i===2?36:52),dy=-23;
 const accent=['#c48244','#667753','#997141','#566b63'][i],shade=dir<0?'#8f7d5b':'#796b52';
 const width=158,h=[144,157,157,144][i],a=x-width/2,b=a+width,v=y-h,edge=dir<0?a:b;
 rect(a+Math.min(dx,0)-4,y-23,width+Math.abs(dx)+12,29,'#2b1a10ab');
 rect(a+7,y-3,24,8,'#302b1e');rect(b-30,y-3,24,8,'#302b1e')
 const port=edge+dx, py=v+36;
 wire([[port,py],[port+dir*11,py],[port+dir*16,py+7],[port+dir*16,y-16],[port+dir*10,y-6],[port-dir*24,y-6]],'#4b4132',6)
 polygon(shade,[edge,v],[edge+dx,v+dy],[edge+dx,y+dy],[edge,y]);
 for(let z=10;z<h-7;z+=5)line(z<50?'#6e5d41':'#554733',2,[edge+dir*5,v+z],[edge+dx-dir*3,v+dy+z])
 for(let z of [0,dx*.72,dx*.91])rect(edge+z-2,v+z/dx*dy,4,h,'#998660');
 polygon('#d4be91',[a,v],[a+dx,v+dy],[b+dx,v+dy],[b,v]);
 for(let k=0;k<19;k++){let left=a+10+k*5;line('#62563e',3,[left,v-4],[left+dx*.65,v-19]);line('#e7d3a7',1,[left+2,v-4],[left+dx*.65+2,v-19])}
 rect(a,v,width,h,'#554531');rect(a,v,width-3,h-3,'#a59372');rect(a+2,v+2,width-8,h-7,'#bcaa86');rect(a,v,width,3,'#f1dfb6');
 rect(a+2,v+4,3,h-11,'#d7c298');rect(a+6,v+8,width-14,32,'#706148');rect(a+7,v+9,width-16,29,'#d2bf9b');
 rect(a+12,v+13,65,21,'#75684c');rect(a+13,v+14,64,19,'#262e21');rect(a+15,v+16,60,15,'#3c4c30')
 label(a+19,v+27,'TH / 0'+(i+1),'#d1f29c',11);
 rect(a+84,v+14,24,18,'#998565');rect(a+86,v+16,20,13,'#372b1e')
 for(let t=0;t<6;t++)rect(a+89+t*2.7,v+17,1,4,'#bd9b4d');
 rect(a+112,v+14,32,18,'#b2a07d');rect(a+114,v+16,28,14,'#433c2c')
 lamps.push([a+119,v+21,i]);rect(a+126,v+20,4,5,'#feb04c');rect(a+134,v+20,4,5,'#7d4f33')
 rect(a+6,v+43,width-14,h-53,'#837250');rect(a+7,v+44,width-16,h-55,'#504834')
 for(let z=0;z<2;z++)fan(a+42+z*72,v+80,33,i%2?1:-1,i+z*3.2)
 const base=v+117;
 for(let k=0;k<3+(i===1||i===2?2:0);k++)rect(a+12,base+k*5,77,2,'#24251f')
 rect(a+95,base,49,13,accent);label(a+99,base+10,'TESTHASH','#ffebbf',8)
 for(let k=0;k<4;k++){rect(a+10+k*40,y-8,3,3,'#685941');rect(a+10+k*40,y-8,2,1,'#dfceaf')}
 grain(a,v,width,h)
 // Switching power supply, handle and two insulated cable bundles.
 let u=a+dx*.7+19;
 rect(u,v-37,111,22,'#62563f');rect(u,v-36,109,20,'#978263');rect(u+3,v-33,103,13,'#4b4332');
 for(let k=0;k<12;k++)rect(u+6+k*4,v-32,2,11,'#231f19')
 rect(u+60,v-31,39,8,'#271f16')
 polygon('#d3bd96',[u,v-37],[u+14*dir,v-46],[u+111+14*dir,v-46],[u+111,v-37]);
 rect(u,v-38,110,2,'#ead4ae')
 rect(u+13,v-52,4,11,'#433926');rect(u+56,v-52,4,11,'#433926');rect(u+13,v-54,47,5,'#373024');rect(u+15,v-54,43,1,'#867966')
 for(let k=0;k<3;k++){let X=u+70+k*8;wire([[X,v-26],[X,v-40-k*4],[X+6,v-47-k*4],[u+117+k*5,v-47-k*4],[u+122+k*5,v-40-k*4],[u+122+k*5,v-14],[u+119+k*5,v-9]],['#ae5224','#cdaa53','#463d31'][k],4)}
}
table()
for(let x of [0,250,500,750,1000])plant(x,229,x===500?1.18:.88)
for(let i=0;i<4;i++)rig([151,380,620,849][i],i===1||i===2?262:268,i)
books(211,286);books(741,284);mug(34,278);mug(946,279);plant(499,283,.76)
wire([[339,266],[339,280],[352,288],[435,288],[449,279],[449,266]],'#584b35',5)
wire([[568,266],[569,282],[580,286],[620,286],[632,279],[632,266]],'#3c3427',5)
g=ctx;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
function frame(t){
 g.drawImage(back,0,0)
 for(const f of fans){
  const {x,y,r,spin,phase}=f
  g.save();g.translate(x,y);g.rotate(t*.0024*spin+phase)
  for(let n=0;n<7;n++){
   g.rotate(Math.PI*2/7)
   polygon('#463f32',[3,-4],[r-5,-12],[r-1,-3],[r-3,5],[17,5],[7,3]);
   line('#776d55',1.6,[6,-3],[r-5,-11],[r-2,-6])
  }
  g.restore()
  for(let d=12;d<r;d+=5)disc(x,y,d,'#171710',1.7)
  for(let q of [-1,1])line('#1d1e18',2,[x-r*.72,y-r*.72*q],[x+r*.72,y+r*.72*q])
  disc(x,y,10,'#151710');disc(x,y,7,'#807660');disc(x,y,5,'#484437')
  rect(x-2,y-3,3,1,'#958364')
 }
 for(const [x,y,i] of lamps)rect(x,y,4,5,Math.floor(t/345+i)%4?'#b8ed70':'#586943')
}
let id,visible=false,last=-100;
function draw(t){if(!visible||document.hidden||reduced.matches||canvas.parentElement.classList.contains("spatial"))return;if(t-last>48){frame(t);last=t}id=requestAnimationFrame(draw)}
function sync(){cancelAnimationFrame(id);draw(performance.now())}
frame(0)
new MutationObserver(sync).observe(canvas.parentElement,{attributeFilter:['class']})
new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;sync()}).observe(canvas)
document.addEventListener('visibilitychange',sync);reduced.addEventListener('change',sync)
const top=document.querySelector('#mast');
g=top.getContext('2d');g.imageSmoothingEnabled=false;
// A separate, low-resolution illustration for the title window.
rect(0,0,520,156,'#3c3a2c')
for(let i=0;i<17;i++){
 rect(27+i*30,4,26,96,'#665e47')
 rect(28+i*30,5,24,90,'#85785c')
 for(let l=0;l<6;l++) rect(29+i*30,10+l*14,21,2,'#73654a')
}
rect(0,102,520,55,'#47452f')
rect(0,95,520,6,'#3d3323')
for(let i=0;i<9;i++){
 rect(75+44*i,105,40,40,'#696346')
 rect(76+44*i,106,38,38,'#373a28')
 for(let j=0;j<9;j++)rect(78+44*i,108+4*j,32,1,'#242219')
}
rect(122,6,276,8,'#423520')
rect(127,9,267,4,'#dfbc7d')
line('#2d291e',6,[49,0],[116,20],[134,24],[158,17],[168,0])
line('#393229',4,[375,0],[382,23],[405,35],[486,30])
rect(108,34,304,88,'#2d241a');rect(111,37,298,82,'#ac956f')
rect(113,39,294,78,'#333f2e')
for(let x of [117,403])for(let y of [43,112])disc(x,y,2,'#c2b387')
rect(0,143,520,13,'#644329')
rect(0,141,520,3,'#997346')
g.drawImage(canvas,21,46,218,235,-25,1,165,157)
g.drawImage(canvas,752,46,215,235,380,1,165,157)
grain(0,0,520,156)
rect(0,0,520,156,'#0b0c0960')
const strip=document.createElement('canvas')
strip.width=128;strip.height=H
g=strip.getContext('2d');table()
document.querySelector('.rigscroll').style.background='url('+strip.toDataURL()+') repeat-x center bottom / auto 100%'
})()

// Animation d'ouverture : la colonne du logo se défait, un trait par lettre, l'encre complète, le I et l'accent en final.
// Dessin validé par la Direction (version 3). L'image à l'instant t ne dépend que de t : on peut reprendre après un rechargement.
/* eslint-disable */
export const DUREE_OUVERTURE = 8.8;
export function dessinOuverture(root, q = 1, annee = 1) {
const $ = (i) => root.querySelector(`[data-o="${i}"]`), cp=$('papier').getContext('2d'),ce=$('encre').getContext('2d'),cg=$('eclat').getContext('2d');
[cp, ce, cg].forEach((c) => c.setTransform(q, 0, 0, q, 0, 0));
const cl=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),P=(t,a,d)=>cl((t-a)/d),mix=(a,b,k)=>a+(b-a)*k,PI=Math.PI,
 out=x=>1-Math.pow(1-x,4),io=x=>x<.5?4*x**3:1-Math.pow(-2*x+2,3)/2,sine=x=>.5-.5*Math.cos(PI*x),back=(x,c=1.4)=>1+(c+1)*Math.pow(x-1,3)+c*Math.pow(x-1,2);
const BLEU=[0,21,157],MOUILLE=[0,8,92],S=2.6,EP=6*S,R=EP/2,H=118,BL=612,DUREE=8.8,DK=0;
const CX=85.75,X=x=>960+(x-CX)*S,Y=y=>540+(y-140)*S;
// ---------- mise en place des lettres (squelettes) ----------
const LARG={C:92,H:82,A:106,T:90,E:66,U:82,B:70,R:72,I:0,N:88,D:88},ECART=[42,30,16,38,28,32,46,44,44,30,32,48];
const MOT=[...'CHATEAUBRIAND'];let tot=MOT.reduce((s,m)=>s+LARG[m],0)+ECART.reduce((a,b)=>a+b,0),px=(1920-tot)/2;const LX=MOT.map((m,i)=>{const x=px;px+=LARG[m]+(ECART[i]||0);return x});
// ---------- chemins échantillonnés ----------
const bez=(p0,p1,p2,p3,n)=>{const r=[];for(let i=1;i<=n;i++){const t=i/n,u=1-t;r.push([u*u*u*p0[0]+3*u*u*t*p1[0]+3*u*t*t*p2[0]+t*t*t*p3[0],u*u*u*p0[1]+3*u*u*t*p1[1]+3*u*t*t*p2[1]+t*t*t*p3[1]])}return r};
function chemin(d){const n=d.match(/[MLC]|-?[\d.]+/g);let i=0,p,r=[];while(i<n.length){const c=n[i++],v=()=>[+n[i++],+n[i++]];if(c==='M'){p=v();r.push(p)}else if(c==='L'){const q=v(),k=Math.max(2,Math.ceil(Math.hypot(q[0]-p[0],q[1]-p[1])/2));for(let j=1;j<=k;j++)r.push([mix(p[0],q[0],j/k),mix(p[1],q[1],j/k)]);p=q}else{const a=v(),b=v(),q=v();r.push(...bez(p,a,b,q,40));p=q}}return r}
function pas(pts,n){const L=[0];for(let i=1;i<pts.length;i++)L.push(L[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));const T=L[L.length-1],r=[];let j=0;for(let i=0;i<=n;i++){const s=T*i/n;while(j<L.length-2&&L[j+1]<s)j++;const k=(s-L[j])/((L[j+1]-L[j])||1);r.push([mix(pts[j][0],pts[j+1][0],k),mix(pts[j][1],pts[j+1][1],k)])}r.L=T;return r}
const N=220;
// un tracé = point de départ, longueur, direction en chaque point : on déroule la courbe au lieu de la déformer
function angles(pts){const q=pas(pts,N),a=[];for(let i=0;i<N;i++){let t=Math.atan2(q[i+1][1]-q[i][1],q[i+1][0]-q[i][0]);if(i)while(t-a[i-1]>PI)t-=2*PI;if(i)while(t-a[i-1]<-PI)t+=2*PI;a.push(t)}return{p:q[0],L:q.L,a}}
const vol='M85.75 16.4 L37.5 16.4 C28 16.4 20.4 24 20.4 33.2 C20.4 41 26 46.9 33.4 46.9 C40 46.9 45 42.6 45 37 C45 32 41.6 28.5 36.9 28.5 C33 28.5 30.3 31.4 30.3 34.9 C30.3 37.6 32.3 39.1 34.8 39.1 C37.4 39.1 39 37.6 38.8 35.6';
const vp=chemin(vol),VG=angles(vp.map(([x,y])=>[X(x),Y(y)])),VD=angles(vp.map(([x,y])=>[X(2*CX-x),Y(y)]));
const cPts=[];for(let i=0;i<=120;i++){const f=(-46-268*i/120)*PI/180,sq=v=>Math.sign(v)*Math.pow(Math.abs(v),.93);cPts.push([LX[0]+56+56*sq(Math.cos(f)),BL-H/2+(H/2)*sq(Math.sin(f))])}
const CC=angles(cPts),dx=LX[12],DD=angles(chemin(`M${dx} ${BL-H} L${dx+34} ${BL-H} C${dx+70} ${BL-H} ${dx+88} ${BL-H*.74} ${dx+88} ${BL-H/2} C${dx+88} ${BL-H*.26} ${dx+70} ${BL} ${dx+34} ${BL} L${dx} ${BL}`));
const caler=(a,b)=>{const k=Math.round((a.a[0]-b.a[0])/(2*PI))*2*PI;b.a=b.a.map(v=>v+k)};caler(VG,CC);caler(VD,DD);
// ---------- pièces droites de la colonne : [cx,cy,longueur,angle] de départ puis d'arrivée ----------
const v=(x,h,b)=>[X(x),Y((h+b)/2),(b-h)*S,PI/2],hz=(y,a,b)=>[X((a+b)/2),Y(y),(b-a)*S,0];
const Lv=(i,dx=0)=>[LX[i]+dx,BL-H/2,H,PI/2],Lh=(i,y,a,b)=>[LX[i]+(a+b)/2,BL-y,b-a,0];
// un trait par lettre : H U B R N reçoivent les cannelures, A T E A A les barres, C et D les volutes ; le I n'a rien
const FUT=[[58,57.5,219.5,.12,Lv(1),0,.4],[72,64.5,211,.06,[LX[6],BL-(H+46)/2,H-46,PI/2],.1,.2],[86,64.5,211,0,Lv(7),.16,-.12],[100,64.5,211,.06,Lv(8),.1,-.26],[114,57.5,219.5,.12,Lv(11,88),0,-.4]];
const MARCHES=[[264,34.5,137.5,0,Lh(5,36,16,90),.26,.1],[242,42.5,129,.12,Lh(10,36,16,90),.2,-.18],[230,52.5,119,.24,Lh(2,36,16,90),.14,.18]];
const BARRES=[[47,53.5,118,0,Lh(4,H/2,0,58),.12,-.12],[35,53.5,118,.1,Lh(3,H,0,90),.06,.14]];
const DEM=2.55,VDUR=1.05;
// ---------- l'encre ----------
const E=[];const encre=(d,t,dur,o={})=>{const q=chemin(d),L=pas(q,2).L,n=Math.max(4,Math.ceil(L/2.2)),p=pas(q,n);E.push({p,n,L,dur,r:R,...o,t:t+DK,coupe:(o.coupe||0)+DK})};
const fil=(x0,x1,t,d,coupe)=>encre(`M${x0} ${BL} L${x1} ${BL}`,t,d,{fil:1,coupe});
const SRC=[],src=(x,y,t)=>SRC.push([x,y,t]);let x;
// A : la barre est posée, l'encre part de ses deux bouts, vers les pieds et vers la pointe
const A=(i,t,dr)=>{const x=LX[i],a=x+16.2,b=x+89.8,y=BL-36,u=dr?.1:0,w=dr?0:.1;src(a,y,t+u);src(b,y,t+w);
 encre(`M${a} ${y} L${x+53} ${BL-H}`,t+u,.42);encre(`M${b} ${y} L${x+53} ${BL-H}`,t+w,.42);encre(`M${a} ${y} L${x} ${BL}`,t+u+.05,.3);encre(`M${b} ${y} L${x+106} ${BL}`,t+w+.05,.3)};
// vague de gauche : H A T E A U B R
x=LX[1];src(x,BL-H/2,3.62);encre(`M${x} ${BL-H/2} L${x+82} ${BL-H/2}`,3.62,.26);encre(`M${x+82} ${BL-H/2} L${x+82} ${BL-H}`,3.84,.3,{jet:.09});encre(`M${x+82} ${BL-H/2} L${x+82} ${BL}`,3.84,.28);
A(2,3.84);fil(LX[1]+82,LX[2],4.1,.12,4.36);
x=LX[3];src(x+45,BL-H,4.04);encre(`M${x+45} ${BL-H} L${x+45} ${BL}`,4.04,.44);
x=LX[4];src(x,BL-H/2,4.2);encre(`M${x} ${BL-H/2} L${x} ${BL-H} L${x+66} ${BL-H}`,4.2,.46);encre(`M${x} ${BL-H/2} L${x} ${BL} L${x+66} ${BL}`,4.24,.46);
A(5,4.4);fil(LX[4]+66,LX[5],4.68,.12,4.96);
x=LX[6];src(x,BL-46,4.6);encre(`M${x} ${BL-46} C${x} ${BL-18} ${x+14} ${BL} ${x+41} ${BL} C${x+68} ${BL} ${x+82} ${BL-18} ${x+82} ${BL-46} L${x+82} ${BL-H}`,4.6,.6,{jet:.12});
x=LX[7];src(x,BL-H,4.8);src(x,BL,4.86);encre(`M${x} ${BL-H} L${x+34} ${BL-H} C${x+72} ${BL-H} ${x+72} ${BL-H*.53} ${x+34} ${BL-H*.53} L${x} ${BL-H*.53}`,4.8,.5);encre(`M${x} ${BL} L${x+38} ${BL} C${x+81} ${BL} ${x+81} ${BL-H*.53} ${x+38} ${BL-H*.53}`,4.86,.46);
x=LX[8];src(x,BL-H,5.02);encre(`M${x} ${BL-H} L${x+35} ${BL-H} C${x+79} ${BL-H} ${x+79} ${BL-H*.46} ${x+35} ${BL-H*.46} L${x} ${BL-H*.46}`,5.02,.52);encre(`M${x+36} ${BL-H*.46} L${x+74} ${BL}`,5.4,.2);
// vague de droite : D N A
x=LX[12];src(x,BL-H,3.8);src(x,BL,3.8);encre(`M${x} ${BL} L${x} ${BL-H/2}`,3.8,.32);encre(`M${x} ${BL-H} L${x} ${BL-H/2}`,3.8,.32);
x=LX[11];src(x+88,BL,4.14);encre(`M${x+88} ${BL} L${x} ${BL-H} L${x} ${BL}`,4.14,.74);fil(LX[12],x+88,4.0,.16,4.3);
A(10,4.84,1);fil(x,LX[10]+106,4.84,.16,5.2);
// les deux fronts se rejoignent : le I jaillit
fil(LX[8]+74,LX[9],5.58,.16,6.06);fil(LX[10],LX[9],5.48,.25,6.06);
const TI=5.72;encre(`M${LX[9]} ${BL} L${LX[9]} ${BL-H}`,TI,.2,{jet:.42});
// ---------- LYCÉE ----------
const ly=[['M0 -40 L0 0 L22 0',22],['M0 -40 L16 -19 L32 -40 M16 -19 L16 0',32],['M34 -33 C24 -45 0 -42 0 -20 C0 2 24 5 34 -7',34],['M24 -40 L0 -40 L0 0 L24 0 M0 -20 L20 -20',24],['M24 -40 L0 -40 L0 0 L24 0 M0 -20 L20 -20',24]];
const LYE=30,LYT=ly.reduce((s,l)=>s+l[1],0)+4*LYE,LYY=BL-H-72;let lx=960-LYT/2;const LY=[];ly.forEach(([d,w],i)=>{d.split('M').filter(Boolean).forEach((m,j)=>LY.push({p:chemin('M'+m).map(([a,b])=>[a+lx,b+LYY]),t:5.2+i*.1+j*.12}));if(i===3)LY.acc=lx+12;lx+=w+LYE});
const TG=TI+DK+.24,DG=.62,G0=[LX[9],BL-H*1.42-14],G1=[LY.acc+3,LYY-55];
// ---------- dessin ----------
const rgb=(k,a=1)=>`rgba(${BLEU.map((c,i)=>Math.round(mix(c,MOUILLE[i],k))).join()},${a})`;
const seg=(c,x,y,l,a)=>{const u=Math.cos(a)*l/2,w=Math.sin(a)*l/2;c.beginPath();c.moveTo(x-u,y-w);c.lineTo(x+u+.01,y+w);c.stroke()};
const rond=(c,x,y,r)=>{if(r<=0)return;c.beginPath();c.arc(x,y,r,0,7);c.fill()};
function courbe(A,B,k,part,dy){const L=mix(A.L,B?B.L:0,k),h=L/N;let x=mix(A.p[0],B?B.p[0]:0,k),y=mix(A.p[1],B?B.p[1]:0,k)+dy;ce.beginPath();ce.moveTo(x,y);const m=Math.floor(N*part);for(let i=0;i<m;i++){const a=B?mix(A.a[i],B.a[i],k):A.a[i];x+=Math.cos(a)*h;y+=Math.sin(a)*h;ce.lineTo(x,y)}if(m)ce.stroke()}
function papier(t){cp.clearRect(0,0,1920,1080);const a=Math.min(P(t,2.9,.7),1-P(t,6.8,.8));if(a<=0)return;const u=H/4;cp.save();cp.lineWidth=1.5;
 for(let i=-14;i<=12;i++){const y=BL+R*0+i*u,l=1920*out(P(t,2.9+Math.abs(i)*.018,.9));cp.strokeStyle=i%4===0?`rgba(120,110,190,${.62*a})`:`rgba(110,150,210,${.42*a})`;cp.beginPath();cp.moveTo(960-l/2,y);cp.lineTo(960+l/2,y);cp.stroke()}
 cp.strokeStyle=`rgba(120,110,190,${.42*a})`;for(let i=-9;i<=9;i++){const x=960+i*H,l=600*out(P(t,3.05+Math.abs(i)*.03,.8));cp.beginPath();cp.moveTo(x,540-l/2);cp.lineTo(x,540+l/2);cp.stroke()}
 cp.globalCompositeOperation='destination-in';const g=cp.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,'#000');g.addColorStop(.55,'rgba(0,0,0,.85)');g.addColorStop(1,'rgba(0,0,0,0)');cp.translate(960,BL-H/2);cp.scale(1000,330);cp.fillStyle=g;cp.fillRect(-2,-4,4,8);cp.restore()}
function rendu(t){
 papier(t);ce.clearRect(0,0,1920,1080);cg.clearRect(0,0,1920,1080);
 ce.lineCap=ce.lineJoin='round';ce.lineWidth=EP;ce.strokeStyle=ce.fillStyle=rgb(0);
 // élan avant de se défaire : la colonne se tasse
 const tas=Math.sin(PI*P(t,2.3,.34)),bas=Y(267),ec=y=>bas+(y-bas)*(1-.05*tas),el=x=>960+(x-960)*(1+.05*tas);
 const droite=(o,q,d,k,tilt,pose)=>{const p=P(t,DEM+q[5],.95);if(!p){pose();return}const e=back(io(p),.0),arc=Math.sin(PI*p),l=mix(o[2],q[4][2],e),ang=mix(o[3],q[4][3],e)+tilt*1.25*arc*(1-p*.5);
  const re=Math.sin(PI*P(t,DEM+q[5]+.86,.28))*4;seg(ce,mix(o[0],q[4][0],sine(p)),mix(o[1],q[4][1],e)-70*arc*Math.abs(tilt)*2+re,l,ang)};
 MARCHES.forEach(m=>{const[y,a,b,d]=m,o=hz(y,a,b),k=out(P(t,.1+d,.5));if(k>0)droite(o,m,0,0,m[6],()=>seg(ce,o[0],ec(o[1]),o[2]*k*(1+.05*tas),0))});
 FUT.forEach(f=>{const[xx,h,b,d]=f,o=v(xx,h,b),k=back(P(t,.5+d,.6));if(P(t,.5+d,.6)>0)droite(o,f,0,0,f[6],()=>{const yb=ec(Y(b)),yh=ec(mix(Y(b),Y(h),k));seg(ce,el(o[0]),(yb+yh)/2,yb-yh,PI/2)})});
 BARRES.forEach(m=>{const[y,a,b,d]=m,o=hz(y,a,b),p=P(t,1.0+d,.38);if(p>0)droite(o,m,0,0,m[6],()=>seg(ce,o[0],ec(o[1])-60*(1-back(p)),o[2]*out(p)*(1+.05*tas),0))});
 const kv=sine(P(t,1.15,.95));if(kv>0){const p=P(t,DEM,VDUR+.15),e=io(p),dy=t<DEM?ec(Y(16.4))-Y(16.4):-90*Math.sin(PI*p);courbe(VG,CC,e,kv,dy);courbe(VD,DD,e,kv,dy)}
 // date : de la base de la colonne à sa place sous le nom
 const an=P(t,1.95,.3),ak=io(P(t,DEM+.15,1));if(an>0){cp.save();cp.fillStyle=rgb(0);cp.globalAlpha=an;cp.font=`600 ${mix(16*S,32*annee,ak)}px Lexend,Arial,sans-serif`;cp.textAlign='center';cp.fillText('1994',mix(X(86.2),960,ak),mix(ec(Y(258.3)),BL+94+(annee-1)*24,ak));cp.restore()}
 // sources : l'encre gonfle au bout des lettres avant de couler
 SRC.forEach(([x,y,q])=>{const p=P(t,q-.12,.5);if(p>0&&p<1)rond(ce,x,y,R*(1+.7*Math.sin(PI*p)))});
 for(const e of E){const p=(t-e.t)/e.dur;if(p<=0)continue;const f=p<1?sine(p)*e.L:e.L;let hx,hy,gx,gy;
  // jaillissement : le trait dépasse puis retombe
  const dep=e.jet?e.jet*H*Math.sin(PI*cl((t-e.t-e.dur*.72)/.42))*Math.exp(-1.2*cl((t-e.t-e.dur)/.42)):0;
  for(let i=0;i<=e.n;i++){const s=e.L*i/e.n;if(s>f)break;let[x,y]=e.p[i];const ts=e.t+e.dur*Math.acos(1-2*cl(s/e.L))/PI,age=t-ts;let r;
   if(e.fil){r=R*.62*cl(.5+age*4,0,1);const c=t-e.coupe;if(c>0)r*=cl(1-c/.3*(1.35-Math.abs(2*i/e.n-1)));if(r<.6)continue;y+=R*.38}
   else{r=e.r*(.72+.28*cl(age/.2))*(1+.3*Math.exp(-3.6*age)*Math.sin(13*age))*(1+.13*Math.exp(-2.6*age)*Math.sin(s*.075+age*7));if(age>1.7)r=e.r}
   const mo=Math.exp(-Math.max(0,age-.25)*2.1);ce.fillStyle=rgb(age>2.6?0:mo);rond(ce,x,y,r);hx=x;hy=y;
   if(!e.fil&&mo>.04&&s>9&&s<e.L-9){const u=x-r*.34,w=y-r*.36;if(gx!==undefined){cg.strokeStyle=`rgba(255,255,255,${.5*mo*cl(age*5)*cl((s-9)/14)*cl((e.L-9-s)/14)})`;cg.lineWidth=r*.3;cg.beginPath();cg.moveTo(gx,gy);cg.lineTo(u,w);cg.stroke()}gx=u;gy=w}}
  if(hx===undefined)continue;ce.fillStyle=rgb(cl(1.6-p));
  if(p<1.25)rond(ce,hx,hy,(e.fil?R*.95:R*1.22)*cl((1.25-p)*4)*cl(p*8,.4));
  if(dep>0){const n=Math.ceil(dep/3);for(let i=0;i<=n;i++)rond(ce,hx,hy-dep*i/n,R*(1-.38*Math.sin(PI*i/n*.8)))}}
 // gouttes qui tombent des boucles pleines
 [[LX[3]+45,4.5,.95],[LX[6]+41,4.95,1],[LX[11],4.92,.75],[LX[8]+74,5.72,.75]].forEach(([x,q,g])=>{const p=t-q-DK;if(p<=0||p>.95)return;const y=p<.4?26*g*sine(p/.4):26*g+1300*(p-.4)**2*g,r=p<.4?R*.85*g*sine(p/.4):R*.72*g*cl(1-(p-.62)/.3);ce.fillStyle=rgb(1);rond(ce,x,BL+R*.3+y,r)});
 // LYCÉE, tracé à la plume fine
 cp.lineCap=cp.lineJoin='round';cp.lineWidth=6.2;cp.strokeStyle=rgb(0);for(const l of LY){const p=io(P(t,l.t,.5));if(!p)continue;const m=Math.max(1,Math.round((l.p.length-1)*p));cp.beginPath();cp.moveTo(...l.p[0]);for(let i=1;i<=m;i++)cp.lineTo(...l.p[i]);cp.stroke()}
 // la goutte échappée du I devient l'accent
 if(t>TG){const p=P(t,TG,DG),a=P(t,TG+DG,.22);if(!a){const x=mix(G0[0],G1[0],p),y=mix(G0[1],G1[1],p)-150*4*p*(1-p)*.55,vx=G1[0]-G0[0],vy=G1[1]-G0[1]-330*(1-2*p),an=Math.atan2(vy,vx),l=9*Math.sin(PI*p)+4;cp.lineWidth=2*mix(R*.95,5.4,p);cp.strokeStyle=rgb(1);seg(cp,x,y,l,an)}
  else{const k=back(a,2.2);cp.lineWidth=mix(10.8,6.2,k);cp.strokeStyle=rgb(1-P(t,TG+DG,1));seg(cp,G1[0],G1[1],12*k+.1,-.72)}}
 // tension de surface : les encres proches se soudent, puis le trait redevient net
 const g=5.2*Math.min(P(t,3.35,.25),1-P(t,6.45,.7));if(g>.35){$('encre').style.filter='url(#goo)';$('fb').setAttribute('stdDeviation',g);const m=Math.max(1.6,2.3*g);$('fm').setAttribute('values',`1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 ${m} ${.5-.47*m}`)}else $('encre').style.filter='none'}

return rendu;
}

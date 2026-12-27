// ===== SIRF YAHAN APNA FIREBASE CONFIG PASTE KAREIN =====
const FIREBASE_CONFIG = {
  apiKey: "AIzaSyBS4RRKirnxJnMV00WM54C1XAu2tcJbWfI",
  authDomain: "nda-group.firebaseapp.com",
  projectId: "nda-group",
  appId: "1:937062801608:web:c53b9e3abc0611b05fc5fd"
};
// ========================================================
(()=>{
const ready=FIREBASE_CONFIG.apiKey!=='PASTE';
let F,auth,db,user=null,gid=null,info=null,members=[],banned=[],msg='Load ho raha hai…',unsub=[],timer,who=null;
const inv=new URLSearchParams(location.search).get('g');
if(inv&&/^[A-Za-z0-9]{20}$/.test(inv))try{localStorage.setItem('nda-invite',inv)}catch(e){}
const invite=()=>{try{return localStorage.getItem('nda-invite')}catch(e){return null}};
const ref=(...p)=>F.doc(db,...p);
const redraw=()=>{if(tab==='group'&&document.activeElement?.tagName!=='INPUT')draw()};

// Is phone ke ticks se din-wise progress
function myDays(){const out={},t=today();
  const put=(d,key,val)=>{(out[d]??={})[key]=val};
  D.plan.forEach((p,i)=>{if(p[0]<=t&&L.some((_,c)=>`p${i}_${c}` in S))put(p[0],'p',L.map((_,c)=>S[`p${i}_${c}`]?1:0))});
  for(const k in S){const m=k.match(/^r(\d{4}-\d\d-\d\d)_/);if(m&&m[1]<=t)put(m[1],'r',cnt(D.routine.map((_,i)=>`r${m[1]}_${i}`)))}
  return out}
const myName=()=>((S.name||'').trim()||user.displayName||'Friend').slice(0,30);
async function push(){if(!user||!gid)return;
  const data={n:myName(),days:myDays(),at:Date.now()};
  if(D.syl.some((_,i)=>`s${i}_0` in S))data.s=D.syl.filter((_,i)=>S[`s${i}_0`]).length;
  try{await F.setDoc(ref('groups',gid,'members',user.uid),data,{merge:true});return true}catch(e){console.warn(e);return false}}
window.cloudSync=()=>{clearTimeout(timer);timer=setTimeout(push,2000)};

function stop(){unsub.forEach(u=>u());unsub=[];members=[];banned=[];info=null}
async function isBanned(g){return (await F.getDoc(ref('groups',g,'banned',user.uid))).exists()}
async function open(g){stop();
  const snap=await F.getDoc(ref('groups',g));
  if(!snap.exists()){msg='Ye group link galat hai.';gid=null;return redraw()}
  if(await isBanned(g)){msg='Admin ne aapko is group se hata diya hai.';gid=null;return redraw()}
  gid=g;info=snap.data();msg='';
  if(!(await push())){msg='To join the group, first get approved: open Community and send a join request.';gid=null;return redraw()}
  await F.setDoc(ref('users',user.uid),{gid:g});
  unsub.push(F.onSnapshot(F.collection(db,'groups',g,'members'),q=>{members=q.docs.map(d=>({...d.data(),id:d.id}));redraw()},
    ()=>{stop();gid=null;msg='Admin ne aapko is group se hata diya hai.';redraw()}));
  if(info.admin===user.uid)unsub.push(F.onSnapshot(F.collection(db,'groups',g,'banned'),q=>{banned=q.docs.map(d=>({...d.data(),id:d.id}));redraw()}))}
async function onUser(u){user=u;stop();gid=null;msg=u?'Load ho raha hai…':'';redraw();
  if(u)try{
    const saved=(await F.getDoc(ref('users',u.uid))).data()?.gid;
    let g=saved||invite();
    if(saved&&invite()&&invite()!==saved&&await isBanned(saved))g=invite();
    if(g)await open(g);else msg=''
  }catch(e){msg='Group load nahi hua. Internet check karke page reload karein. ('+(e.code||e.message)+')'}
  redraw()}

const n5=a=>[0,1,2,3,4].reduce((s,i)=>s+(a?.[i]?1:0),0);
const total=m=>Object.values(m.days||{}).reduce((s,d)=>s+n5(d.p),0);
const num=x=>Math.max(0,Math.floor(+x)||0);

// 1 January 2027 se 11 April 2027 (exam) tak + usse pehle ke ticked din
const EXAM_DATES=(()=>{const a=[],d=new Date('2027-01-01T00:00:00Z'),e=new Date('2027-04-11T00:00:00Z');
  while(d<=e){a.push(d.toISOString().slice(0,10));d.setUTCDate(d.getUTCDate()+1)}return a})();
const allDays=m=>{const pre=Object.keys(m.days||{}).filter(x=>x<'2027-01-01').sort();return [...pre,...EXAM_DATES]};

function card(m,rank){
  const t=today(),d=m.days?.[t],me=m.id===user.uid,admin=info.admin===user.uid,R=D.routine.length;
  const hist=allDays(m).map(x=>{const v=m.days?.[x],label=x===t?`<b>${fmt(x)}</b>`:fmt(x),val=v?`Plan ${n5(v.p)}/5 • Routine ${num(v.r)}/${R}`:(x<=t?'—':'·');
    return `<div class="row"><span class="g" style="text-align:left">${label}</span><span>${val}</span></div>`}).join('');
  return `<div class="card ${me?'t on':''}" style="display:block">
  <div class="row"><b class="g" style="text-align:left">#${rank} ${esc(m.n)}${me?' (aap)':''}${m.id===info.admin?' 👑':''}</b><b>${total(m)}/500</b></div>
  <div class="bar"><i style="width:${Math.min(100,total(m)/5)}%"></i></div>
  <div>Aaj: <b>Plan ${n5(d?.p)}/5 • Routine ${num(d?.r)}/${R}</b></div>
  <div class="mu">Syllabus ${num(m.s)}/${D.syl.length} • ${d?'✅ aaj active':'⏳ aaj kuch tick nahi'}</div>
  <details data-who="${esc(m.id)}" ${who===m.id?'open':''}><summary>Din-wise progress (11 April tak)</summary><div style="max-height:260px;overflow-y:auto;margin-top:6px">${hist}</div></details>
  ${admin&&!me?`<p><button data-g="kick" data-id="${esc(m.id)}">❌ Group se hatayein</button></p>`:''}</div>`}

V.group=()=>{
  if(!ready)return '<div class="card">Group abhi setup nahi hua. group.js mein Firebase config dalein.</div>';
  if(!F||msg==='Load ho raha hai…')return `<div class="card">${esc(msg)}</div>`;
  if(!user)return '<div class="card"><b>Friends group</b><p class="mu">Ek baar Google se login karein. Uske baad group hamesha juda rahega.</p><button data-g="login">Google se login karein</button></div>';
  const nameBox=`<div class="card"><b>Aapka naam</b><p><input id="nm" maxlength="30" value="${esc(myName())}"></p></div>`;
  if(!gid)return (msg?`<div class="card">${esc(msg)}</div>`:'')+nameBox+'<div class="card"><p class="mu">Friend ka invite link kholein, ya naya group banayein (aap admin honge).</p><button data-g="create">➕ Naya group banayein</button> <button data-g="logout">Logout</button></div>';
  const list=[...members].sort((a,b)=>total(b)-total(a));
  return nameBox+`<div class="card"><b>Group • ${list.length} members</b><p><button data-g="share">📤 Invite link bhejein</button></p></div>`
    +list.map((m,i)=>card(m,i+1)).join('')
    +(info.admin===user.uid&&banned.length?'<h3>Hataye gaye</h3>'+banned.map(b=>`<div class="card row"><span class="g" style="text-align:left">${esc(b.n)}</span><button data-g="unban" data-id="${esc(b.id)}">Wapas aane dein</button></div>`).join(''):'')};

document.addEventListener('toggle',e=>{const id=e.target.dataset?.who;if(!id)return;if(e.target.open)who=id;else if(who===id)who=null},true);
document.addEventListener('click',async e=>{const b=e.target.closest('[data-g]');if(!b)return;const a=b.dataset.g,id=b.dataset.id;
  try{
    if(a==='login')await F.signInWithPopup(auth,new F.GoogleAuthProvider());
    if(a==='logout')await F.signOut(auth);
    if(a==='create'){const g=F.doc(F.collection(db,'groups'));await F.setDoc(g,{admin:user.uid});await open(g.id);draw()}
    if(a==='share'){const url=location.origin+location.pathname+'?g='+gid;
      if(navigator.share)navigator.share({text:'Mera NDA study group join karo (Chrome mein kholo): '+url}).catch(()=>{});
      else{await navigator.clipboard.writeText(url);alert('Link copy ho gaya.')}}
    if(a==='kick'){const m=members.find(x=>x.id===id);if(!m||!confirm(m.n+' ko group se hatayein?'))return;
      const w=F.writeBatch(db);w.set(ref('groups',gid,'banned',id),{n:m.n});w.delete(ref('groups',gid,'members',id));await w.commit()}
    if(a==='unban')await F.deleteDoc(ref('groups',gid,'banned',id));
  }catch(err){alert('Nahi ho paya: '+(err.code||err.message))}});

async function start(){if(!ready)return;
  try{
    const base='https://www.gstatic.com/firebasejs/10.12.2/firebase-';
    const load=window.FB_LOAD||(n=>import(base+n+'.js'));
    const [A,B,C]=await Promise.all(['app','auth','firestore'].map(load));
    F={...A,...B,...C};const app=F.initializeApp(FIREBASE_CONFIG);auth=F.getAuth(app);db=F.getFirestore(app);
    F.onAuthStateChanged(auth,u=>{msg='';onUser(u)})
  }catch(e){msg='Group ke liye internet chahiye. Online hokar reload karein.';redraw()}}
if(inv||location.hash==='#group')tab='group';
start();draw();
})();
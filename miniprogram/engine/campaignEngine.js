(function(root,factory){const api=factory();if(typeof module==='object')module.exports=api;if(root)root.WarChess=api;})(typeof window!=='undefined'?window:typeof globalThis!=='undefined'?globalThis:null,function(){
'use strict';
const names=['远征铁卫','兽群先锋','河谷盟军','攻城军团','遗迹守军'];
const team=a=>a===4?2:a%2; const copy=s=>JSON.parse(JSON.stringify(s));
const value={K:20000,R:600,N:300,C:320,A:120,B:120,P:80};
const formations=[
{id:'lance',name:'铁骑冲城',units:['R','R','R','N','P','P','P'],hint:'三车轮番压线，抢通路和连续换子；窄口拥堵时要留出接应位置。'},
{id:'wolves',name:'群狼奔袭',units:['N','N','N','N','N','R','P'],hint:'五马包抄，一车接应；擅长穿插，怕蹩腿和远程炮火。'},
{id:'thunder',name:'雷火连营',units:['C','C','C','N','N','P','P'],hint:'三炮双马，借地形与前兵架炮；贴身后缺少重车，要互相保护炮位。'}
];
const levels={easy:{name:'入门',ms:180,depth:2,width:8},normal:{name:'战术',ms:850,depth:5,width:14},hard:{name:'疯狂',ms:2100,depth:8,width:20},expert:{name:'统帅',ms:3500,depth:10,width:24},master:{name:'传奇',ms:5500,depth:12,width:28}};
const scenarios=[
{id:'pass',name:'双隘会师',subtitle:'第一章 · 三车夺隘',story:'山墙把战场压成两条窄隘。你的三辆重车已经抵近西隘，敌方兵群与横车扼住出口；东翼盟军同时牵制炮阵，迫使敌人分兵。',hint:'西隘直通敌兵，但出口有横车保护，不要把三车排成一串。第一辆牵制，第二辆接应；东隘松动后再横向会师。',w:15,h:16,terrain:'mountain',neutral:false},
{id:'valley',name:'三桥遗迹',subtitle:'第二章 · 宽桥强攻，窄桥牵制',story:'西桥有三条通路，适合双车并进；东桥只有一条路，被炮兵封锁。独立守军占据中桥，只反击警戒区内的入侵者，双方都可能成为它的目标。',hint:'主攻西侧宽桥，盟军牵制东侧窄桥。中桥可走但有守军；逼敌军进入虚线警戒区，会招来中立反击，别让自己的重子先踩进去。',w:15,h:16,terrain:'river',neutral:true},
{id:'fortress',name:'孤山炮垒',subtitle:'特别战役 · 骑兵破炮阵',story:'三门敌炮依托中央石垒，开局就瞄准前沿兵线。你的四匹战马已抵达西翼，盟军在东翼接应；绕过炮架，从侧后拆掉炮阵，再直取主将。',hint:'红色带是炮垒正面：中央三兵已在炮口下。青色两翼没有石墙，马可两跳接近炮位。别把车送进炮线；用侧翼攻势迫使守军分兵。',w:15,h:16,terrain:'fortress',neutral:false},
{id:'ruins',name:'林间侧援',subtitle:'第三章 · 双翼猎车',story:'敌人的重车横列在林后，长直线被树丛切断。你的四马轻骑已贴近西林缘，盟军从东侧穿插；利用林间落点跳入敌后，让重车无法同时照看两翼。',hint:'树林挡车也蹩马腿。西侧马可从3列9行跳到4列7行，再攻击5列5行的敌车；东翼也有镜像路线。先看马腿，少走中央炮线。',w:15,h:16,terrain:'forest',neutral:false}

];
const campaignMaps=[
['lake','长湖撤围','01 · 霍比特人 · 水岸突围','西岸水域压缩退路，岸上街巷提供炮架；东侧堤岸留出宽阔反击路线。','先从东岸出击，再横向支援水边；水边不能绕车。','river',[[0,3],[0,4],[0,5],[0,6],[0,7],[0,8],[1,6],[1,7],[2,7],[4,7],[6,7],[10,12],[12,12]],'ranged'],
['erebor','五军之战','02 · 霍比特人 · 孤山与河谷','两侧山脊夹着河谷，西侧渡口与东侧高地形成不同侧翼；山门前保留宽阔交战区。','山脊只在两侧，中央可以车马混战；利用单层石垒架炮，别拥堵渡口。','mountain',[[0,3],[1,3],[1,4],[2,5],[0,6],[13,3],[13,4],[12,5],[14,6],[1,7],[4,7],[10,7],[13,7]],'mixed'],
['moria','摩瑞亚断桥','03 · 魔戒 · 狭道撤击','裂隙沿西南侧斜切战场，中央断桥与东侧廊道形成两条撤击路线。','不要把所有重子挤进断桥；东廊适合骑兵迂回。','mountain',[[0,8],[1,8],[2,7],[3,7],[5,7],[6,6],[7,6],[8,5],[9,5],[0,12],[1,12],[5,12]],'cavalry'],
['isen','艾辛河渡口','04 · 魔戒 · 分兵争渡','河道沿西侧纵向流过，两个横向渡口连通西岸小阵地和东部主战场。','车抢渡口，马从东部平原包抄；不要在河边排成长队。','river',[[5,2],[5,3],[5,4],[5,5],[5,7],[5,9],[5,11],[5,12],[5,13]],'cavalry'],
['helm','圣盔谷夜战','05 · 魔戒 · 城门与侧援','西南城墙保护主将，城门留出突破口；东侧是盟军骑兵抵达的开阔斜坡。','炮借单层城墙反击，盟军从东侧压迫攻城军；守门与侧击必须同时进行。','mountain',[[0,12],[1,12],[2,12],[4,12],[5,12],[6,12],[6,13],[6,14],[0,4],[1,4],[2,5]],'siege'],
['isengard','艾辛格决堤','06 · 魔戒 · 环墙与水口','东北环墙围住敌军后方，东侧护城水道与决堤水口阻断直线增援；西部战场完全敞开。','先切断环墙外的支援，再从两个缺口包围；别逐子挤进水口。','river',[[8,2],[9,2],[10,2],[12,2],[13,2],[14,2],[8,3],[8,4],[14,3],[14,4],[13,6],[13,7],[12,7]],'ranged'],
['osgiliath','奥斯吉力亚斯桥战','07 · 魔戒 · 断垣争桥','东侧大河与西岸废墟把阵线拉成斜向，桥头之外仍有大片街区可供穿插。','炮利用单块废墟架炮，车沿桥头换线；不要误把两块废墟当成一个炮架。','river',[[10,3],[10,4],[10,5],[10,7],[10,8],[10,11],[10,12],[2,6],[4,6],[6,7],[1,12]],'ranged'],
['pelennor','白城平原会战','08 · 魔戒 · 守城与骑兵冲锋','城防集中在西南角，城外是开阔平原，没有横贯棋盘的山水。主将守城，盟军从东翼展开骑兵冲击。','西侧保持炮火支援，东侧骑兵迅速压向敌阵；别让全军退回城里。','mountain',[[0,12],[1,12],[2,12],[4,12],[5,12],[6,12],[6,13],[6,14]],'cavalry'],
['blackgate','黑门牵制战','09 · 魔戒 · 正面牵制与双翼突破','敌方门墙集中在北端，两侧前场开放；中路负责牵制，两翼绕向门后的支援线。','不要只在中路换兵；车占横线、马分头进逼，让敌人无法同时护住两翼。','mountain',[[0,2],[1,2],[2,2],[4,2],[5,2],[6,2],[8,2],[9,2],[10,2],[12,2],[13,2],[14,2]],'mixed'],
['dol','多尔哥多林战','10 · 魔戒 · 林中围城','林地集中在东北与西侧边缘，城堡外围留下交错缺口；中央是一片可争夺的空地。','骑兵用空地跳跃，炮以边缘林木架炮；向两侧调动，避免正面追逐。','forest',[[0,5],[1,5],[2,6],[0,7],[12,2],[13,2],[14,3],[12,3],[10,5],[12,6],[13,7],[8,7]],'cavalry']
];
for(const [id,name,subtitle,story,hint,terrain,rocks,roster] of campaignMaps)scenarios.push({id,name,subtitle,story:story+' 本关为原著战役启发的象棋改编，非等比例复原。',hint,w:15,h:16,terrain,neutral:false,campaign:true,rocks,roster});
function createCampaignMap(d,opts){
 const s=create('fortress',{...opts,formation:undefined,ally:opts.ally==='riders'?'riders':'guard'});s.scenario=d.id;s.mapRevision=3;
 const patterns={mixed:['R','N','N','P','P','P','P'],cavalry:['R','N','N','N','P','P','P'],ranged:['C','N','C','P','P','P','P'],siege:['R','N','C','P','P','P','P']};
 const enemies=s.board.filter(p=>p.army===1&&!['K','A','B'].includes(p.type));enemies.forEach((p,i)=>p.type=patterns[d.roster][i]);
 const reserved=new Set([...s.board.map(p=>p.x+','+p.y),...[[3,8],[4,9],[2,9],[6,9],[1,10],[5,10],[3,11]].flatMap(([x,y])=>[x+','+y,(14-x)+','+y])]);
 s.rocks=d.rocks.filter(([x,y])=>!reserved.has(x+','+y)).map(([x,y])=>({x,y,kind:d.id==='isengard'?(y>=6?'river':'mountain'):d.id==='osgiliath'?(x===10?'river':'mountain'):d.id==='lake'?(x<=2?'river':'mountain'):d.terrain}));
 s.ally=['guard','riders',...formations.map(f=>f.id)].includes(opts.ally)?opts.ally:'guard';
 if(!formations.some(f=>f.id===opts.formation))applyFormation(s,0,({lake:'wolves',erebor:'lance',moria:'wolves',isen:'lance',helm:'thunder',isengard:'thunder',osgiliath:'thunder',pelennor:'thunder',blackgate:'lance',dol:'wolves'})[d.id]);
 if(formations.some(f=>f.id===opts.formation)){s.formation=opts.formation;applyFormation(s,0,opts.formation);}
 if(formations.some(f=>f.id===s.ally))applyFormation(s,2,s.ally);
 // Screens can expose a general at setup: keep an existing forward pawn on its file.
 for(const a of [0,1,2,3])if(check(s,a)){
 const k=s.board.find(p=>p.army===a&&p.type==='K');const pawn=s.board.find(p=>p.army===a&&p.type==='P');
 for(const y of a%2===0?[12,11,13]:[2,3,1])if(pawn&&!occupied(s,k.x,y)){const old={x:pawn.x,y:pawn.y};pawn.x=k.x;pawn.y=y;if(!check(s,a))break;Object.assign(pawn,old);}
 }
 return settle(s);
}


function at(s,x,y){return s.board.find(p=>p.x===x&&p.y===y);}
function stone(s,x,y){return s.rocks.some(p=>p.x===x&&p.y===y);}
function occupied(s,x,y){return at(s,x,y)||stone(s,x,y);}
function inside(s,x,y){return x>=0&&y>=0&&x<s.w&&y<s.h;}
function palace(s,p,x,y){const a=s.armies[p.army];return Math.abs(x-a.center)<=1&&Math.abs(y-a.homeY)<=1;}
function ownHalf(s,p,y){return team(p.army)===0?y>=s.h/2:y<s.h/2;}
function between(s,p,x,y){if(p.x!==x&&p.y!==y)return -1;return [...s.board,...s.rocks].filter(q=>p.x===x?q.x===x&&q.y>Math.min(p.y,y)&&q.y<Math.max(p.y,y):q.y===y&&q.x>Math.min(p.x,x)&&q.x<Math.max(p.x,x)).length;}
function attacks(s,p,x,y){const dx=x-p.x,dy=y-p.y,ax=Math.abs(dx),ay=Math.abs(dy);if(!inside(s,x,y)||stone(s,x,y)||!ax&&!ay)return false;
 switch(p.type){case'R':return (dx===0||dy===0)&&between(s,p,x,y)===0;case'C':return (dx===0||dy===0)&&between(s,p,x,y)===1;
 case'N':return ax===2&&ay===1&&!occupied(s,p.x+Math.sign(dx),p.y)||ax===1&&ay===2&&!occupied(s,p.x,p.y+Math.sign(dy));
 case'B':return ax===2&&ay===2&&ownHalf(s,p,y)&&!occupied(s,p.x+dx/2,p.y+dy/2);
 case'A':return ax===1&&ay===1&&palace(s,p,x,y);
 case'K':return ax+ay===1&&palace(s,p,x,y)||dx===0&&at(s,x,y)?.type==='K'&&team(at(s,x,y).army)!==team(p.army)&&between(s,p,x,y)===0;
 case'P':return dx===0&&dy===(team(p.army)===0?-1:1)||!ownHalf(s,p,p.y)&&ay===0&&ax===1;default:return false;}}
function check(s,army){const k=s.board.find(p=>p.army===army&&p.type==='K');return !k||s.board.some(p=>team(p.army)!==team(army)&&attacks(s,p,k.x,k.y));}
function pseudo(s,p){const out=[];const add=(x,y)=>{if(!inside(s,x,y)||stone(s,x,y))return;const q=at(s,x,y);if(!q||(team(q.army)!==team(p.army)&&q.type!=='K'))out.push({pieceId:p.id,x,y});};
 if(p.type==='R'||p.type==='C'){for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){let screen=false;for(let x=p.x+dx,y=p.y+dy;inside(s,x,y);x+=dx,y+=dy){const q=at(s,x,y),wall=stone(s,x,y);if(p.type==='R'){if(wall)break;if(q){add(x,y);break;}add(x,y);}else if(!screen){if(q||wall)screen=true;else add(x,y);}else if(q||wall){if(q&&!wall)add(x,y);break;}}}return out;}
 if(p.type==='N'){for(const [dx,dy] of [[1,2],[-1,2],[1,-2],[-1,-2],[2,1],[2,-1],[-2,1],[-2,-1]])if(!occupied(s,p.x+(Math.abs(dx)===2?Math.sign(dx):0),p.y+(Math.abs(dy)===2?Math.sign(dy):0)))add(p.x+dx,p.y+dy);}
 else if(p.type==='B'){for(const dx of [-2,2])for(const dy of [-2,2])if(ownHalf(s,p,p.y+dy)&&!occupied(s,p.x+dx/2,p.y+dy/2))add(p.x+dx,p.y+dy);}
 else if(p.type==='A'){for(const dx of [-1,1])for(const dy of [-1,1])if(palace(s,p,p.x+dx,p.y+dy))add(p.x+dx,p.y+dy);}
 else if(p.type==='K'){for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]])if(palace(s,p,p.x+dx,p.y+dy))add(p.x+dx,p.y+dy);}
 else if(p.type==='P'){add(p.x,p.y+(team(p.army)===0?-1:1));if(!ownHalf(s,p,p.y)){add(p.x-1,p.y);add(p.x+1,p.y);}}return out;}

function position(s,m){const n={...s,board:s.board.filter(p=>p.id===m.pieceId||p.x!==m.x||p.y!==m.y).map(p=>p.id===m.pieceId?{...p,x:m.x,y:m.y}:p)};return n;}
function legal(s,army=s.turn){return s.board.filter(p=>p.army===army).flatMap(p=>pseudo(s,p).filter(m=>!check(position(s,m),army)));}
function settle(s){for(let i=0;i<=s.armies.length;i++){
 if([0,2].some(a=>!s.board.some(p=>p.army===a&&p.type==='K'))){s.result='defeat';return s;}
 if(!s.board.some(p=>team(p.army)===1&&p.type==='K')){s.result='victory';return s;}
 if(s.ply>=300){s.result='draw';return s;}
 if(s.board.some(p=>p.army===s.turn)&&legal(s).length)return s;
 if(s.board.some(p=>p.army===s.turn)){s.log.push(names[s.turn]+'无合法应手，退出战场');s.board=s.board.filter(p=>p.army!==s.turn);}
 s.turn=(s.turn+1)%s.armies.length;
 }return s;}
function move(s,m){if(m?.pass){if(s.result||s.turn!==4||check(s,4)||neutralChoices(s).length)return null;const n=copy(s);n.ply++;n.log.push('遗迹守军 · 保持中立，警戒中');n.log=n.log.slice(-60);n.turn=0;return settle(n);}if(s.turn===4&&!neutralChoices(s).some(x=>x.pieceId===m.pieceId&&x.x===m.x&&x.y===m.y))return null;if(s.result||!legal(s).some(x=>x.pieceId===m.pieceId&&x.x===m.x&&x.y===m.y))return null;const p=at(s,s.board.find(p=>p.id===m.pieceId).x,s.board.find(p=>p.id===m.pieceId).y),captured=at(s,m.x,m.y);let n=copy(position(s,m));n.ply++;n.last={from:{x:p.x,y:p.y},to:{x:m.x,y:m.y},army:p.army};n.log.push(names[p.army]+' · '+p.type+' '+(p.x+1)+','+(p.y+1)+' → '+(m.x+1)+','+(m.y+1)+(captured?' · 吃子':''));n.log=n.log.slice(-60);n.turn=(s.turn+1)%s.armies.length;n.aiTrail=[...(s.aiTrail||[]),stateKey(n)].slice(-16);return settle(n);}
function create(id='pass',opts={}){const d=scenarios.find(x=>x.id===id)||scenarios[0];if(d.campaign)return createCampaignMap(d,opts);const s={version:2,scenario:d.id,w:d.w,h:d.h,armies:Array.from({length:d.neutral?5:4},(_,a)=>({name:names[a],center:a===4?7:a<2?3:11,homeY:a===4?8:a%2===0?14:1,level:a===4?'normal':Object.prototype.hasOwnProperty.call(levels,opts.levels?.[a])?opts.levels[a]:'normal'})),board:[],rocks:[],turn:0,ply:0,log:[],result:null,last:null,ally:['riders',...formations.map(f=>f.id)].includes(opts.ally)?opts.ally:'guard'};
 if(d.terrain==='mountain'){for(const y of [7,8])for(let x=1;x<14;x++)if(![4,10].includes(x))s.rocks.push({x,y,kind:'mountain'});}
 if(d.terrain==='river'){for(const y of [7,8])for(let x=0;x<15;x++)if(![2,3,7,11,12].includes(x))s.rocks.push({x,y,kind:'river'});}
 if(d.terrain==='forest')for(const [x,y] of [[1,6],[2,6],[5,7],[5,8],[8,5],[9,5],[7,10],[10,9],[13,7],[12,7],[3,9],[11,6]])s.rocks.push({x,y,kind:'forest'});
 const armies=[['R','R','N','P','P','P','P','P'],['R','N','N','P','P','P','P','P','P'],s.ally==='riders'?['N','N','N','N','C','P','P']:['C','C','C','N','R','P','P'],['C','C','C','R','P','P','P','P']];
 for(let a=0;a<4;a++){const c=s.armies[a].center;const units=[['K',c,0],['A',c-1,0],['A',c+1,0],['B',c-2,0],['B',c+2,0]];const slots=[[-2,1],[2,1],[-1,2],[1,2],[-2,3],[0,3],[2,3],[-1,4],[1,4]];
 armies[a].forEach((type,i)=>{let [x,y]=slots[i];if(d.id==='ruins'&&a===2&&type==='P')y+=2;units.push([type,c+x,y]);});
 units.forEach(([type,x,y],i)=>s.board.push({id:a+'-'+i,type,army:a,x,y:a%2===0?s.h-1-y:y}));}
 if(d.neutral)for(const [i,type,x,y] of [[0,'K',7,8],[1,'R',7,6],[2,'N',6,9],[3,'C',8,9]])s.board.push({id:'4-'+i,type,army:4,x,y});
 if(d.id==='fortress'){
 s.rocks=[[5,6],[7,6],[9,6],[6,4],[8,4]].map(([x,y])=>({x,y,kind:'mountain'}));
 s.board=s.board.filter(p=>['K','A','B'].includes(p.type));
 const formations=[
 [['R',1,10],['R',5,10],['N',3,8],['N',4,9],['N',2,9],['N',6,9],['P',5,8],['P',7,8],['P',3,11]],
 [['R',7,2],['N',3,5],['N',11,5],['P',6,5],['P',8,5],['P',4,3],['P',10,3]],
 s.ally==='riders'?[['N',11,8],['N',10,9],['N',12,9],['N',8,9],['C',13,10],['P',9,8],['P',11,11]]:[['C',10,10],['C',12,10],['C',13,9],['N',11,8],['R',9,10],['P',9,8],['P',11,11]],
 [['C',5,4],['C',7,4],['C',9,4],['P',6,3],['P',8,3]]];
 formations.forEach((units,a)=>units.forEach(([type,x,y],i)=>s.board.push({id:a+'-fort-'+i,type,army:a,x,y})));
 }
 if(d.id!=='fortress'&&opts.mapRevision!==1){
 s.mapRevision=2;
 s.board=s.board.filter(p=>p.army===4||['K','A','B'].includes(p.type));
 let formations;
 const east=(guard,riders)=>s.ally==='riders'?riders:guard;
 if(d.id==='pass')formations=[
 [['R',4,10],['R',2,10],['R',0,9],['N',3,10],['P',3,9],['P',5,10]],
 [['R',1,6],['N',5,3],['P',4,6],['P',3,5],['P',5,5],['P',2,4],['P',4,4]],
 east([['C',11,10],['C',13,10],['C',12,11],['N',9,10],['R',10,10],['P',9,9],['P',11,9]],[['N',9,10],['N',11,10],['N',12,11],['N',13,9],['C',10,10],['P',9,9],['P',11,9]]),
 [['C',10,4],['C',12,4],['R',13,6],['P',10,6],['P',11,5],['P',12,5]]];
 if(d.id==='valley'){
 s.rocks=[];for(const y of [7,8])for(let x=0;x<15;x++)if(![2,3,4,7,11].includes(x))s.rocks.push({x,y,kind:'river'});
 formations=[
 [['R',2,9],['R',4,9],['C',3,10],['N',1,10],['P',2,11],['P',4,11]],
 [['R',3,4],['N',1,5],['P',2,6],['P',4,6],['P',3,5],['P',6,5],['P',8,5]],
 east([['C',10,10],['C',12,10],['C',13,11],['N',10,11],['R',11,10],['P',11,12],['P',13,9]],[['N',10,10],['N',12,10],['N',13,11],['N',10,12],['C',11,10],['P',11,12],['P',13,9]]),
 [['C',11,4],['C',12,3],['R',13,5],['P',11,6],['P',12,5]]];
 }
 if(d.id==='ruins'){
 s.rocks=[[4,6],[6,6],[8,6],[10,6],[5,8],[9,8],[7,5],[7,9]].map(([x,y])=>({x,y,kind:'forest'}));
 formations=[
 [['N',2,8],['N',3,9],['N',4,10],['N',1,9],['R',0,10],['P',3,11],['P',5,10]],
 [['R',4,4],['R',2,4],['N',1,5],['P',3,3],['P',5,5]],
 east([['C',10,12],['C',13,10],['C',12,11],['N',12,8],['R',14,10],['P',11,11],['P',9,10]],[['N',12,8],['N',11,9],['N',10,10],['N',13,9],['C',14,10],['P',11,11],['P',9,10]]),
 [['R',10,4],['R',12,4],['C',7,3],['P',9,5],['P',11,3]]];
 }
 formations.forEach((units,a)=>units.forEach(([type,x,y],i)=>s.board.push({id:a+'-r2-'+i,type,army:a,x,y})));
 }
 if(d.id==='pass'&&opts.mapRevision!==1&&opts.mapRevision!==2){s.mapRevision=4;s.rocks=[[1,7],[2,7],[3,7],[5,7],[6,7],[8,8],[9,8],[11,8],[12,8],[13,8]].map(([x,y])=>({x,y,kind:'mountain'}));}
 if(formations.some(f=>f.id===opts.formation)){s.formation=opts.formation;applyFormation(s,0,opts.formation);}
 if(formations.some(f=>f.id===s.ally))applyFormation(s,2,s.ally);
 return settle(s);}
function applyFormation(s,army,id){
 const f=formations.find(f=>f.id===id);
 const slots={pass:[[4,9],[2,9],[0,9],[3,10],[5,10],[2,11],[4,11]],valley:[[2,9],[4,9],[3,10],[1,9],[0,10],[2,11],[4,11]],ruins:[[2,8],[3,9],[4,10],[1,9],[0,10],[3,11],[5,10]],fortress:[[3,8],[4,9],[2,9],[6,9],[1,10],[5,10],[3,11]]}[s.scenario]||[[3,8],[4,9],[2,9],[6,9],[1,10],[5,10],[3,11]];
 s.board=s.board.filter(p=>p.army!==army||['K','A','B'].includes(p.type));
 const units=[...f.units];if(id==='thunder'){const pair=(s.scenario==='fortress'||scenarios.find(d=>d.id===s.scenario)?.campaign)?[0,3]:s.scenario==='ruins'?[1,4]:null;if(pair)[units[pair[0]],units[pair[1]]]=[units[pair[1]],units[pair[0]]];}
 slots.forEach(([x,y],i)=>s.board.push({id:army+'-formation-'+i,army,type:units[i],x:army===2?14-x:x,y}));
}
function neutralChoices(s){const all=legal(s,4);if(check(s,4))return all;return all.filter(m=>{const p=at(s,m.x,m.y);return p&&p.army!==4&&Math.abs(p.x-7)<=2&&Math.abs(p.y-8)<=2;});}

const MATE=10000000;
function stateKey(s){return s.turn+':'+s.board.map(p=>p.id+','+p.x+','+p.y).join(';');}
function evaluation(s,t){if(s.result)return s.result==='draw'?0:(s.result==='victory'?t===0:t===1)?MATE:-MATE;
 const hitCache=new Map();const hits=(a,b)=>{const key=a.id+':'+b.id;if(!hitCache.has(key))hitCache.set(key,attacks(s,a,b.x,b.y));return hitCache.get(key);};let score=0;for(const p of s.board){if(p.army===4)continue;const sign=team(p.army)===t?1:-1;let v=value[p.type];if(p.type==='P')v+=(team(p.army)===0?s.h-1-p.y:p.y)*7+(ownHalf(s,p,p.y)?0:30);if(p.type==='N'||p.type==='R'||p.type==='C')v+=Math.max(0,8-Math.abs(p.x-s.w/2))*2+(team(p.army)===0?s.h-1-p.y:p.y)*(p.type==='N'?4:2);
 const attackers=s.board.filter(e=>team(e.army)!==team(p.army)&&(e.army!==4||(Math.abs(p.x-7)<=2&&Math.abs(p.y-8)<=2))&&hits(e,p));if(attackers.length){if(p.type==='K')v-=900;else{const defended=s.board.some(f=>f.id!==p.id&&team(f.army)===team(p.army)&&hits(f,p));const cheapest=Math.min(...attackers.map(e=>value[e.type]));const distance=a=>(a-s.turn+s.armies.length)%s.armies.length;const enemyFirst=Math.min(...attackers.map(e=>distance(e.army)))<=distance(p.army);v-=defended?Math.max(0,value[p.type]-cheapest)*(enemyFirst?.8:.25):value[p.type]*(enemyFirst?.92:.18);}}
 if(s.mapRevision===2){
 if(s.scenario==='pass'&&p.type==='R'&&[4,10].includes(p.x))v+=25;
 if(s.scenario==='valley'&&p.type==='R'&&p.x>=2&&p.x<=4)v+=25;
 if(s.scenario==='ruins'&&p.type==='N')v+=pseudo(s,p).length*4;
 }
 if(s.scenario==='fortress'){
 if(p.type==='N'&&team(p.army)===0){v+=Math.max(0,10-p.y)*5;if(p.x<=4||p.x>=10)v+=18;}
 if(p.type==='C'){const targets=s.board.filter(q=>team(q.army)!==team(p.army)&&hits(p,q));v+=Math.min(60,targets.length*20);}
 }
 if(['R','N','C'].includes(p.type)){
 const kings=s.board.filter(q=>q.type==='K'&&team(q.army)!==team(p.army)&&q.army!==4);
 if(kings.length)v+=Math.max(0,20-Math.min(...kings.map(k=>Math.abs(k.x-p.x)+Math.abs(k.y-p.y))))*3;
 const targets=s.board.filter(q=>q.army!==4&&team(q.army)!==team(p.army)&&hits(p,q));
 for(const q of targets){v+=q.type==='K'?90:Math.min(35,value[q.type]/20);if(s.board.some(f=>f.army!==p.army&&team(f.army)===team(p.army)&&hits(f,q)))v+=25;}
 }
 score+=sign*v;}return score;}
function advance(s,m){if(m.pass)return settle({...s,board:s.board,log:[],turn:0,ply:s.ply+1});return settle({...position(s,m),log:[],turn:(s.turn+1)%s.armies.length,ply:s.ply+1});}
function ordered(s,moves){return moves.map(m=>{if(m.pass)return {m,rank:-1};const p=s.board.find(p=>p.id===m.pieceId),q=at(s,m.x,m.y),forward=(team(p.army)===0?p.y-m.y:m.y-p.y);const n=position(s,m);const checking=s.board.some(k=>k.type==='K'&&k.army!==4&&team(k.army)!==team(p.army)&&attacks(n,{...p,x:m.x,y:m.y},k.x,k.y));return {m,rank:(q?value[q.type]*12-value[p.type]:0)+(checking?700:0)+forward*8+(['N','R','C'].includes(p.type)?12:p.type==='K'?-20:0)};}).sort((a,b)=>b.rank-a.rank).map(x=>x.m);}
function chooseDetailed(s,level='normal',options={}){if(s.turn===4){const m=neutralChoices(s).sort((a,b)=>(value[at(s,b.x,b.y)?.type]||0)-(value[at(s,a.x,a.y)?.type]||0))[0]||{pass:true};return {move:m,depth:0,nodes:0};}
 const settings=levels[level]||levels.normal;const now=options.now||Date.now,end=now()+Math.max(0,Math.min(options.maxMs??settings.ms,settings.ms)),t=team(s.turn),cache=new Map(),STOP={};let nodes=0,completed=0;let rootMoves=legal(s);if(!rootMoves.length)return {move:null,depth:0,nodes};
 const endangered=s.armies.map((_,a)=>a).filter(a=>a!==s.turn&&team(a)===t&&s.board.some(p=>p.army===a&&p.type==='K')&&check(s,a));
 if(endangered.length){const rescue=rootMoves.filter(m=>{const n=advance(s,m);return n.result===(t===0?'victory':'defeat')||(!n.result&&endangered.every(a=>!check(n,a)));});if(rescue.length)rootMoves=rescue;}
 const root=ordered(s,rootMoves).map(m=>({m,v:evaluation(advance(s,m),t)})).sort((a,b)=>b.v-a.v);for(const item of root)if(s.aiTrail?.includes(stateKey(advance(s,item.m))))item.v-=45;root.sort((a,b)=>b.v-a.v);let best=root[0].m,bestValue=root[0].v;
 const inspect=()=>{if(now()>=end)throw STOP;};
 function search(n,depth,alpha,beta,path){inspect();nodes++;if(n.result)return evaluation(n,t)+(n.result==='draw'?0:(evaluation(n,t)>0?depth:-depth));const key=stateKey(n);if(path.has(key))return evaluation(n,t)-15;if(depth===0)return evaluation(n,t);
 const cached=cache.get(key+':'+depth);if(cached?.exact)return cached.value;
 const alphaOriginal=alpha,betaOriginal=beta;const max=team(n.turn)===t;let moves=n.turn===4?neutralChoices(n):legal(n);if(n.turn===4&&!moves.length)moves=[{pass:true}];if(!moves.length)return evaluation(settle({...n,log:[]}),t);
 const fullCount=moves.length;moves=ordered(n,moves);const inDanger=check(n,n.turn);if(!inDanger)moves=moves.slice(0,settings.width);const nextPath=new Set(path);nextPath.add(key);let v=max?-Infinity:Infinity,cut=false;
 // Neutral is deterministic and self-defensive, not an adversarial coalition.
 if(n.turn===4)moves=[chooseDetailed(n).move];
 for(const m of moves){const child=advance(n,m);const x=search(child,depth-1,alpha,beta,nextPath);v=max?Math.max(v,x):Math.min(v,x);if(max)alpha=Math.max(alpha,v);else beta=Math.min(beta,v);if(beta<=alpha){cut=true;break;}}
 cache.set(key+':'+depth,{value:v,exact:!cut&&v>alphaOriginal&&v<betaOriginal&&moves.length===(n.turn===4?1:fullCount)});return v;}
 for(let depth=1;depth<=settings.depth;depth++){let winner=best,score=-Infinity;const scores=[];try{for(const item of root){inspect();let x=search(advance(s,item.m),depth-1,score,Infinity,new Set([stateKey(s)]));if(s.aiTrail?.includes(stateKey(advance(s,item.m))))x-=35;scores.push({m:item.m,v:x});if(x>score){score=x;winner=item.m;}}best=winner;bestValue=score;completed=depth;root.splice(0,root.length,...scores.sort((a,b)=>b.v-a.v));if(Math.abs(score)>=MATE)break;}catch(e){if(e!==STOP)throw e;break;}}
 return {move:best,depth:completed,nodes,score:bestValue};}
function choose(s,level='normal'){return chooseDetailed(s,level).move;}

function valid(s){try{if((s?.formation!==undefined&&!formations.some(f=>f.id===s.formation))||!['guard','riders',...formations.map(f=>f.id)].includes(s?.ally)||(s?.mapRevision!==undefined&&!(scenarios.find(d=>d.id===s.scenario)?.campaign?s.mapRevision===3:s.scenario==='pass'?[2,4].includes(s.mapRevision):s.mapRevision===2))||s?.version!==2||!scenarios.some(d=>d.id===s.scenario&&d.w===s.w&&d.h===s.h)||!Array.isArray(s.log)||s.log.length>60||!Number.isInteger(s.ply)||s.ply<0||s.ply>300||!Array.isArray(s.board)||s.board.length>65)return false;const template=create(s.scenario,{ally:s.ally,formation:s.formation,mapRevision:s.mapRevision||1});if(JSON.stringify(s.rocks)!==JSON.stringify(template.rocks)||s.armies.length!==template.armies.length||s.turn<0||s.turn>=s.armies.length)return false;const seen=new Set();return s.board.every(p=>{const key=p.x+','+p.y;if(seen.has(key))return false;seen.add(key);return template.board.some(q=>q.id===p.id&&q.type===p.type&&q.army===p.army)&&Number.isInteger(p.x)&&Number.isInteger(p.y)&&inside(s,p.x,p.y)&&!stone(s,p.x,p.y);})&&s.armies.every((a,i)=>a.center===template.armies[i].center&&a.homeY===template.armies[i].homeY&&Object.prototype.hasOwnProperty.call(levels,a.level));}catch{return false;}}
return {levels,formations,scenarios,names,team,create,at,stone,check,legal,move,choose,valid,attacks,neutralChoices,chooseDetailed,evaluation};
});

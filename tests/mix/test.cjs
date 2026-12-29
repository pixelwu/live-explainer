// 三处新功能：传数、线连到格子、真实的桶
const fs=require("fs"),vm=require("vm"),R=require("path").join(__dirname, "../..", "engine") + "/";
vm.runInThisContext(fs.readdirSync(R).filter(f=>/^\d.*\.js$/.test(f)).sort().map(f=>fs.readFileSync(R+f,"utf8")).join("\n"));
let ok=0,bad=0;const T=(n,c,x="")=>{c?ok++:bad++;if(!c||process.argv[2]==="-v")console.log(`${c?"通过":"失败"} ${n} ${x}`)};
const go=(sc,o)=>LE.compile(Object.assign({title:"测",one:"一"},{scenes:[].concat(sc).map(s=>Object.assign({title:"甲",asks:"怎么？"},s))}),null,o),errs=f=>f.issues.filter(i=>i.lv==="error").map(i=>i.msg),near=(a,b,e=1e-6)=>Math.abs(a-b)<e;
const U=(x)=>Object.assign({is:"stock",unit:"人",per:"月",for:36,in:{新来的:1000},out:{走掉的:"10%"}},x),rd=(f,id,t)=>{const o=f.objs.get(id);return o.part.reads(o,t)},B=(f,i)=>f.beats[i];
{const f=go({stage:{用户:U()},beats:[{say:"走一年",on:{"走":"用户.now 12"},hold:3},{say:"走掉的减半再走",on:{"减半":"用户.走掉的 5%","再走":"用户.now 36"},hold:3}]});
 let v=0,r=[0];for(let i=1;i<=12;i++){v=v+1000-v*.1;r.push(v)}T("十二个月，和一格格手算一样",near(rd(f,"用户",B(f,0).t2).水位,v,1e-3),`${rd(f,"用户",B(f,0).t2).水位} ${v}`);
 T("停在一万",near(rd(f,"用户",B(f,0).t2).平衡,1e4));for(let i=13;i<=36;i++)v=v+1000-v*.05;T("改了数只影响往后",near(rd(f,"用户",B(f,1).t2).水位,v,1),`${rd(f,"用户",B(f,1).t2).水位} ${v}`);T("减半后停在两万",near(rd(f,"用户",B(f,1).t2).平衡,2e4));
 let j=0,p=0;for(let t=0;t<f.total;t+=1/60){const x=rd(f,"用户",t).水位;j=Math.max(j,Math.abs(x-p));p=x}T("水面从不跳",j<400,String(j));T("没有错误",!errs(f).length,errs(f).join())}
{const f=go({stage:{欠:U({start:12000,in:{利息:"2%"},out:{还的:200},per:"月",unit:"元"})},beats:[{say:"走",on:{"走":"欠.now 12"},hold:2}]}),r=rd(f,"欠",B(f,0).t2);T("欠债：过了坎越滚越大",r.水位>12000&&near(r.平衡,1e4),JSON.stringify(r));T("说得出过了坎",/越滚越大/.test(f.objs.get("欠").part.tell(f.objs.get("欠"),B(f,0).t2)))}
{const f=go({stage:{货:U({start:100,in:{},out:{卖掉的:30},unit:"箱"})},beats:[{say:"走",on:{"走":"货.now 6"},hold:2}]});T("流干就到零，不会变负",rd(f,"货",B(f,0).t2).水位===0)}
{const f=go({stage:{用户:U()},beats:[{say:"先走再退回重来",on:{"先走":"用户.now 10 in 0.5","退回":"用户.now 0 in 0.5","重来":["用户.走掉的 20% in 0.2","用户.now 10 in 0.5 after 0.6"]},hold:3}]});let v=0;for(let i=0;i<10;i++)v+=1000-v*.2;T("倒回去重走，按新的数算",near(rd(f,"用户",f.beats[0].t2).水位,v,1),`${rd(f,"用户",f.beats[0].t2).水位} ${v}`)}
T("百分比写成 5：报错",errs(go({stage:{用户:U()},beats:[{say:"走",on:{"走":["用户.走掉的 5","用户.now 3"]}}]})).some(m=>/写成 5%/.test(m)));
T("进出都没写：报错",errs(go({stage:{用户:U({in:{},out:{}})},beats:["看"]})).some(m=>/进、出都没写/.test(m)));
T("时间没走：提醒",go({stage:{用户:U()},beats:["看"]}).issues.some(i=>/时间一直没走/.test(i.msg)));
// 传数
const K={sketch:{rows:["用户 收入"],nodes:{用户:U(),收入:{t:"每月收入",unit:"元"}},lines:["用户.水位 -> 收入 : 每人五元"]},feeds:{"收入.n":"用户.水位 * 5"}};
{const f=go(Object.assign({beats:[{say:"走",on:{"走":"用户.now 12"},hold:3}]},K));T("传数：不报错",!errs(f).length,errs(f).join());let w=0;for(let t=0;t<f.total;t+=.1)w=Math.max(w,Math.abs(f.objs.get("收入").tr.n.at(t)-5*rd(f,"用户",t).水位));T("每一刻都等于前面算出来的",w<1e-6,String(w))}
{const f=go([Object.assign({beats:[{say:"走",on:{"走":"用户.now 12"},hold:2}]},K),{feeds:{"图.x":"用户.水位 / 10000"},stage:{图:{is:"plot",x:["几成",0,1],y:["钱",0,10],curve:"x",draw:1,dot:1}},beats:["接着看"]}]);T("上一张算的，下一张接着用",!errs(f).length&&near(f.objs.get("图").tr.x.at(f.beats[1].t1),rd(f,"用户",f.beats[1].t1).水位/1e4),errs(f).join())}
T("名字写错：说得出有哪些",errs(go(Object.assign({},K,{feeds:{"收入.n":"用户.人数 * 5"},beats:["看"]}))).some(m=>/算不出“人数”.*水位/.test(m)));
T("没点明哪个数：报错",errs(go(Object.assign({},K,{feeds:{"收入.n":"用户 * 5"},beats:["看"]}))).some(m=>/没有单独的一个数/.test(m)));
T("算式写坏：报错",errs(go(Object.assign({},K,{feeds:{"收入.n":"用户.水位 乘 5"},beats:["看"]}))).length>0);
T("绕成圈：报错",errs(go({sketch:{rows:["甲 乙"],nodes:{甲:{n:1},乙:{n:2}},lines:["甲 -> 乙"]},feeds:{"甲.n":"乙.n + 1","乙.n":"甲.n + 1"},beats:["看"]})).some(m=>/绕成圈/.test(m)));
T("接了数还去直接改：报错",errs(go(Object.assign({beats:[{say:"改",on:{"改":"收入.n 3"}}]},K))).some(m=>/不能直接改/.test(m)));
T("旋钮和传数抢同一个：报错",errs(go(Object.assign({knobs:{甲:{from:0,to:1,drives:{"收入.n":"x"}}},beats:["看"]},K))).some(m=>/两样留一样/.test(m)));
{const f=go({sketch:{rows:["单价 量 钱"],nodes:{单价:{n:3},量:{n:10},钱:{unit:"元"}},lines:["单价, 量 -> 钱"]},feeds:{"钱.n":"单价.n * 量"},beats:[{say:"涨价",on:{"涨":"单价.n 5"},hold:1}]});T("普通方框之间也能传",f.objs.get("钱").tr.n.at(f.beats[0].t2)===50&&!errs(f).length,errs(f).join());T("前面动了，后面跟着亮",f.objs.get("钱").tr.lit.at(f.beats[0].t2-.1)>.9)}
{const f=go(Object.assign({knobs:{每月新来:{from:0,to:2000,at:1000,drives:{"用户.新来的":"x"}}},beats:[{say:"走",on:{"走":"用户.now 24"},hold:2}]},K)),k=f.objs.get("每月新来"),u=f.objs.get("用户"),t=f.beats[0].t2;const a=f.objs.get("收入").tr.n.at(t);u.tr.新来的.k[0].to=2000;LE.prepare(f,new Set([u]));T("看的人一拧，下游也重算",near(f.objs.get("收入").tr.n.at(t),a*2,1),`${a} ${f.objs.get("收入").tr.n.at(t)}`)}
const G={is:"grid",cols:["线上","线下"],rows:{华东:[30,-28],华南:[-25,26]},unit:"万",sum:1};
// 每种画法交出去的数：都是数，接得上；算得对的抽几样核
{const read=(spec,on)=>{const f=go({stage:{图:spec},beats:[{say:"看这里",on:on?{"看":on}:{},hold:3}]}),o=f.objs.get("图"),t=f.beats[0].t2;return{f,r:o.part.reads(o,t),e:errs(f)}},fin=x=>Object.values(x.r).every(v=>typeof v==="number"&&!isNaN(v))&&Object.keys(x.r).length>0;
 const D=read({is:"dist",x:["差",-4,4],curves:{没用时:"normal(0, 1)"},shade:{from:1.96}});T("分布：尾巴的占比",fin(D)&&near(D.r.占比,.025,2e-4),JSON.stringify(D.r)+D.e);
 const X=read(G);T("表：行、列、总计",fin(X)&&X.r.总计===3&&X.r["华东.合计"]===2&&X.r["线下.合计"]===-2,JSON.stringify(X.r)+X.e);
 const N=read({is:"nest",unit:"元",layers:[{t:"赚的",n:3},{t:"平台抽成",n:4},{t:"房租",n:5}],core:{t:"茶和奶",n:6}});T("累加：一共",fin(N)&&N.r.一共===18&&N.r["房租.累计"]===11,JSON.stringify(N.r)+N.e);
 const C=read({is:"slices",start:["出厂价",100],cuts:{明扣:8,搭赠:"10%",返点:"5% of 出厂价"},left:"到手"},"图.done 3");T("一刀刀切：剩下和切掉",fin(C)&&near(C.r.到手,77.8)&&near(C.r["搭赠.切掉"],9.2),JSON.stringify(C.r)+C.e);
 const J=read({is:"groups",y:["分数",40,110],groups:{老办法:[62,70,75,71],自己讲:[80,84,91,77]}});T("几组：平均和 F",fin(J)&&near(J.r["老办法.平均"],69.5)&&near(J.r["自己讲.平均"],83),JSON.stringify(J.r)+J.e);
 const S=read({is:"sets",sets:{会飞:["麻雀","蝙蝠"],鸟类:["麻雀","企鹅"]},pick:"会飞&鸟类"});T("圈：涂了几个",fin(S)&&S.r.涂了几个===1&&S.r["会飞.几个"]===2,JSON.stringify(S.r)+S.e);
 const Z=read({is:"tensor",shape:[2,3,4],names:["第几句","第几个词","第几个特征"],index:[1,2,0],dims:3});T("张量：一共几个数",Z.r.一共几个数===24,JSON.stringify(Z.r)+Z.e);}
{const f=go({sketch:{rows:["表 差额"],nodes:{表:G,差额:{unit:"万"}},lines:["表.华东.合计 -> 差额"]},feeds:{"差额.n":"表.华东.合计 - 表.华南.合计"},beats:[{say:"改一格",on:{"改":"表.华东.线上 0"},hold:3}]});T("表里改一格，外面的数跟着变",near(f.objs.get("差额").tr.n.at(f.beats[0].t2),-29)&&!errs(f).length,errs(f).join()+f.objs.get("差额").tr.n.at(f.beats[0].t2))}
// 算式
for(const[s,x,v]of[["-x^2",3,-9],["2^-1",0,.5],["exp(-x^2)",1,Math.exp(-1)],["2x+1",3,7],["3(x+1)",1,6],["10-2-3",0,5],["2*x^2",3,18],["-(x+1)*2",1,-4],["min(x,2)/4",8,.5],["x/2/2",8,2]])T(`算式 ${s}`,near(LE.parseExpr(s)({x}),v),String(LE.parseExpr(s)({x})));
{let e=0;for(const s of["x)","2 +* 3","x 乘 2"])try{LE.parseExpr(s)}catch(_){e++}T("算式写坏了会说，不装懂",e===3,String(e))}
{const f=go({stage:{图:{is:"plot",x:["a",0,1],y:["b",0,1],curve:"x"}},knobs:{漏:{from:4,to:12,at:10,unit:"%",drives:{"图.x":"x/100"}},留:{from:0,to:.2,at:.1,unit:"%",drives:{"图.draw":"x"}}},beats:[{say:"拧",on:{"拧":["漏 8%","留 5%"]},hold:2}]}),k=f.objs.get("漏"),m=f.objs.get("留"),t=f.beats[0].t2;T("百分比的旋钮，两种刻度都写 8%",k.part.text(k,k.tr.v.at(t))==="8%"&&m.part.text(m,m.tr.v.at(t))==="5%"&&!errs(f).length,errs(f).join())}
// 写错字段要报错，不能悄悄吞掉
{const e=b=>errs(go({stage:{图:{is:"plot",x:["a",0,1],y:["b",0,1],curve:"x"}},beats:[b]}));
T("ask 写成一句话：报错",e({ask:"真的吗？",answer:"不是"}).length===2);T("answer 数错了：报错",e({say:"选",ask:["一","二"],answer:2}).some(m=>/0 到 1/.test(m)));T("字段名写错：猜得出",e({say:"看",holds:2}).some(m=>/是不是 hold/.test(m)));T("写对的不报",!e({say:"选",ask:["一","二"],answer:1,hold:1}).length&&!e("看").length)}
{const f=go({stage:{图:{is:"plot",x:["a",0,1],y:["b",0,1],curve:"x"}},knobs:{漏:{from:0,to:1,at:.25,step:.25,drives:{"图.x":"x"}}},beats:["看"]}),k=f.objs.get("漏");T("一格零点二五，写到两位小数",k.part.text(k,.25)==="0.25",k.part.text(k,.25))}
// 线连到格子
for(const tall of[false,true]){const f=go({sketch:{rows:["表 查","表 问"],nodes:{表:G},lines:["表.华东.线下 -> 查 : 先看","问 -> 表.华南.线上"]},beats:[{say:"先查",on:{"先":"run 表.华东.线下 查"},hold:2}]},{tall}),w=f.objs.get("表.华东.线下>查"),n=tall?"竖屏":"横屏",t=f.beats[0].t2;T(n+"：没有错误",!errs(f).length,errs(f).join());
 const P=w.part.reaches(w,t),b=LE.innerBox(f.objs.get("表"),"华东.线下",t),d=Math.hypot(Math.max(0,Math.abs(P[0][0]-b.x)-b.w/2),Math.max(0,Math.abs(P[0][1]-b.y)-b.h/2));T(n+"：线从那一格的边上出来",d<12*w.k,String(d));
 const v=f.objs.get("问>表.华南.线上"),Q=v.part.reaches(v,t),c=LE.innerBox(f.objs.get("表"),"华南.线上",t),e=Q[Q.length-1];T(n+"：线也能指进格子",Math.abs(e[0]-c.x)<c.w/2+12*v.k&&Math.abs(e[1]-c.y)<c.h/2+12*v.k);T(n+"：走的时候那一格也亮",LE.hot(f.objs.get("表"),t-.3,"华东.线下").u>.9||LE.hot(f.objs.get("表"),f.beats[0].t0+1,"华东.线下").u>.9)}
T("格子写错：报错",errs(go({sketch:{rows:["表 查"],nodes:{表:G},lines:["表.华西.线下 -> 查"]},beats:["看"]})).some(m=>/没有叫 华西.线下 的一格/.test(m)));
{const f=go({sketch:{rows:["用户 收入"],nodes:{用户:U(),收入:{}},lines:["用户.水位 -> 收入"]},beats:[{say:"走",on:{"走":"用户.now 3"}}]}),w=f.objs.get("用户.水位>收入");let e=0;for(let t=0;t<f.total;t+=.2)for(const p of w.part.reaches(w,t))if(!isFinite(p[0]+p[1]))e++;T("会动的图也接得住",!e&&!errs(f).length,errs(f).join())}
{const f=go([{stage:{甲图:{is:"plot",x:["a",0,1],y:["b",0,1],curve:"x"}},beats:["看"]},{stage:{乙图:{is:"plot",x:["a",0,1],y:["b",0,1],curve:"x"}},beats:["看"]},{sketch:{rows:["丙 丁"],lines:["丙 -> 丁"]},beats:["看"]}]),X=f.scenes.map(s=>s.place.x);T("连着换图再接线稿，不叠在一起",X[0]<X[1]-600&&X[1]<X[2]-600,X.join())}
// 弱模型爱写的三种写法，都该听懂
{const lamp=(f,id,key,t)=>LE.hot(f.objs.get(id),t,key).u>.9,at=f=>f.beats[0].t2-.1;
 const go1=(on,stage)=>go({stage:stage||{表:G},beats:[{say:"看这里",on:{"看":on},hold:2}]});
 let f=go1("light 华东");T("不写图名，只写那一样：替他补上",!errs(f).length&&lamp(f,"表","华东",at(f)),errs(f).join());
 f=go1("表.华东.线下");T("只点名、没写数：点亮，不改成 1",!errs(f).length&&f.objs.get("表").tr["华东.线下"].at(at(f))===-28&&lamp(f,"表","华东.线下",at(f)),errs(f).join());
 f=go1("表.我先走.他留着",{表:{is:"grid",pair:["我","他"],cols:["他先走","他留着"],rows:{我先走:[[3,3],[0,4]],我留着:[[4,0],[2,2]]}}});T("收益表的格子也能只点名",!errs(f).length,errs(f).join());
 f=go1("note 表 被盖住了");T("图底下能记一行字",!errs(f).length&&f.objs.get("表").tr.cap.at(at(f))==="被盖住了",errs(f).join());
 const a=LE.box(go1("light 表"),"表",0),b=LE.box(f,"表",0);T("记的字提前留好地方",b.h>a.h+20&&Math.abs(b.w-a.w)<1,`${a.h} ${b.h}`);
 f=go1("note 华东 这一行");T("记在图里的一样东西上也行",!errs(f).length&&f.objs.get("表").tr.cap.at(at(f))==="这一行",errs(f).join());
 f=go1("light 华东",{甲表:G,乙表:G});T("两张图上都有：一起亮",!errs(f).length&&lamp(f,"甲表","华东",at(f))&&lamp(f,"乙表","华东",at(f)),errs(f).join());
 f=go1("light 华西");T("哪张图上都没有：照样报错",errs(f).some(m=>/华西/.test(m)));
 f=go1("表.华东.线下 5");T("写了数的，还是改数",f.objs.get("表").tr["华东.线下"].at(at(f))===5,errs(f).join())}
// 留在原地换图：旧图退场，不叠着；同名的图滑进线稿
{const C=x=>({is:"curves",x:["量",0,10],y:["钱",0,20],lines:{原价:x}}),up=(f,id,t)=>f.objs.get(id).tr.appear.at(t);
 let f=go([{stage:{甲表:G},beats:["看华东"]},{enter:"same",stage:{线图:C("12")},beats:["看原价"]}]),t=f.beats[1].t2;
 T("换图：旧的退场，新的居中",up(f,"甲表",t)===0&&up(f,"线图",t)===1&&Math.abs(f.objs.get("线图").pos.at(t)[1]-f.scenes[0].place.y)<1&&!errs(f).length,errs(f).join());
 T("退了场的，名字不再认",!f.beats[1].acts.some(a=>(a.args||[]).some(x=>/^甲表/.test(x)&&a.verb==="light")));
 f=go([{stage:{甲表:G},beats:["看华东"]},{enter:"same",sketch:{rows:["起因 甲表"],nodes:{甲表:G},lines:["起因 -> 甲表"]},beats:["起因带动华东"]}]);t=f.beats[1].t1;
 const n=f.objs.get("甲表@2");T("换成线稿：旧表滑进新座位",up(f,"甲表",t)===0&&n.tr.appear.at(t)===1&&n.pos.k.length>1&&!errs(f).length&&!f.issues.some(i=>/挤在一起/.test(i.msg)),errs(f).join());
 f=go([{stage:{甲表:G},beats:["看华东"]},{enter:"same",stage:{甲表:G,线图:Object.assign(C("12"),{w:600,h:300})},beats:["看原价"]}]);T("又写了一遍名字的，留着",up(f,"甲表",f.beats[1].t1)===1&&up(f,"线图",f.beats[1].t1)===1);
 f=go([{sketch:{rows:["甲 乙"],lines:["甲 -> 乙"]},beats:["甲带动乙"]},{enter:"same",stage:{线图:C("12")},beats:["看原价"]}]);t=f.beats[1].t1;T("线稿换成图：线稿退场",up(f,"甲",t)===0&&up(f,"甲>乙",t)===0&&up(f,"线图",t)===1&&!errs(f).length,errs(f).join());
 f=go([{stage:{甲表:G},beats:["看华东"]},{enter:"same",stage:{线图:C("12")},beats:["看原价"]},{enter:"same",stage:{甲表:G},beats:["再看华东"]}]);t=f.beats[2].t1;T("退场后又写到：请回来",up(f,"甲表",t)===1&&up(f,"线图",t)===0,`${up(f,"甲表",t)} ${up(f,"线图",t)}`)}
{const w=(b,n)=>go({sketch:{rows:["甲 乙"],nodes:{乙:{n}},lines:["甲 -> 乙"]},beats:b}).issues.map(i=>i.msg).join();
 T("断了还写数：提醒",/前后对不上/.test(w([{say:"断开甲",on:{"断开":"cut 甲"},hold:1},{say:"剩四十",on:{"四十":"乙.n 40"}}],100)));T("一直写着 0：提醒",/一直写着 0/.test(w(["看甲"],0))&&!/一直写着 0/.test(w([{say:"看甲",on:{"看":"乙.n 5"}}],0)))}
{const mk=b=>go({sketch:{rows:["浏览器 端口 应用"],lines:["浏览器 -> 端口","端口 -> 应用"],boxes:{容器:{of:["应用"],wall:"solid",doors:{"端口>应用":"映射"}}}},beats:b}),S=f=>f.beats.map(b=>f.objs.get("端口>应用").tr.pass.at(b.t2)).map(Math.round).join();
 T("门：没提就开着",S(mk(["看应用"]))==="1");{const x=S(mk([{say:"走过去",on:{"走":"run 浏览器 端口 应用"},hold:1},{say:"开门",on:{"开":"open 端口>应用"},hold:1}]));T("门：写了 open 的，开之前关着",x==="0,1",x)}{const x=S(mk([{say:"看应用",hold:2},{say:"关上",on:{"关":"shut 端口>应用"},hold:2},{say:"开门",on:{"开":"open 端口>应用"},hold:2}]));T("门：先 shut 后 open，开场是开的",x==="1,0,1",x)}}
{const mk=b=>go({sketch:{rows:["甲 乙","丙 ."],lines:["甲 -> 乙","丙 -> 甲 : 要扣掉","丙 ~> 乙"]},beats:b}),up=(f,id,t)=>Math.round(f.objs.get(id).tr.appear.at(t)),W=["丙>甲","丙>乙","甲>乙"];
 let f=mk([{say:"先看甲",on:{"^":"hide 丙"},hold:1},{say:"多出一笔",on:{"多出":"show 丙"},hold:2},{say:"拿走它",on:{"拿走":"hide 丙"},hold:2},{say:"又回来",on:{"回来":"show 丙"},hold:2}]);
 T("方框藏了，它的线也藏；回来就都回来",f.beats.map(b=>W.map(w=>up(f,w,b.t2-.5)).join("")).join()==="001,111,001,111",f.beats.map(b=>W.map(w=>up(f,w,b.t2-.5)).join("")).join());
 let m=0;for(let t=0;t<f.beats[1].t0-.5;t+=.05)m=Math.max(m,f.objs.get("丙").tr.appear.at(t));T("一开口就藏、后面才出场的：开场压根不画",m===0,m);
 f=mk([{say:"藏两个",on:{"藏":"hide 丙 乙"},hold:2},{say:"丙回来",on:{"丙":"show 丙"},hold:2},{say:"乙回来",on:{"乙":"show 乙"},hold:2}]);T("两头都在，线才回来",f.beats.map(b=>W.map(w=>up(f,w,b.t2-.5)).join("")).join()==="000,100,111",f.beats.map(b=>W.map(w=>up(f,w,b.t2-.5)).join("")).join());
 f=mk([{say:"看甲",hold:1},{say:"把它藏了",on:{"^":"hide 丙"},hold:2},{say:"回来",on:{"回来":"show 丙"},hold:2}]);T("头一句以后才藏的，照旧先画出来",up(f,"丙",f.beats[0].t1)===1&&up(f,"丙",f.beats[1].t2-.5)===0&&!errs(f).length)}
/* 图里的部位单独出场、单独藏 */
{const at=(f,id,k,t)=>f.objs.get(id).tr[k].at(t),G={is:"grid",cols:["来的人","成交"],rows:{甲店:[100,40],乙店:[50,10]},rate:{成交率:"成交 / 来的人"},sum:true};
 let f=go({stage:{表:G},beats:[{say:"先看每家店",hold:2},{say:"再看合计",on:{"合计":"show 表.合计"},hold:4}]});T("show 表.合计：说到才加起来，表一直在",!errs(f).length&&at(f,"表","sum",f.beats[0].t2-.5)===0&&at(f,"表","sum",f.beats[1].t2-.2)===1&&at(f,"表","appear",f.beats[0].t2)===1,errs(f).join());
 f=go({stage:{表:G},beats:[{say:"藏掉标题",on:{"藏":"hide 表.平衡"}}]});T("不能单独藏的部位：报错，不许把整张图藏了",errs(f).some(m=>/不能单独藏起来.*能这么写的有.*合计/.test(m))&&at(f,"表","appear",f.beats[0].t2)===1,errs(f).join());
 f=go({stage:{表:G},beats:[{say:"看合计",on:{"看":["light 表.合计.成交","light 表.成交.乙店"]}}]});T("倒着写也认：合计.成交、成交.乙店",!errs(f).length&&["成交.合计","乙店.成交"].every(k=>f.objs.get("表").lamps.has(k)),errs(f).join());
 const S={is:"stock",unit:"辆",per:"月",for:36,in:{新投的:100,修好的:50},out:{坏掉的:"20%"}};
 f=go({sketch:{rows:["能骑 门口"],nodes:{能骑:S,门口:{n:0}},lines:["能骑 -> 门口"]},feeds:{"门口.n":"round(能骑.水位)"},beats:[{say:"走一年",on:{"走":"能骑.now 12 in 2"},hold:4},{say:"再把修好的加上，走到头",on:{"加上":"show 能骑.修好的","走到头":"能骑.now 36 in 2"},hold:4}]});
 {let v=0;for(let i=0;i<12;i++)v+=100-v*.2;const r=rd(f,"能骑",B(f,0).t2-.5).水位;T("没出场的那股水：不画也不算，桶一直在",!errs(f).length&&near(r,v,.5)&&at(f,"能骑","appear",B(f,0).t0)===1,`${r} ${v} ${errs(f)}`);T("它一来，算进去：停在七百五",near(rd(f,"能骑",B(f,1).t2-.2).平衡,750,1),rd(f,"能骑",B(f,1).t2-.2).平衡);T("feeds 里能取整",f.objs.get("门口").tr.n.at(B(f,0).t2-.5)===Math.round(r))}
 f=go({stage:{桶:{is:"stock",for:12,in:{进来:100}}},beats:[{say:"停在哪儿",on:{"^":"hide 桶.balance"}}]});T("没有停住那条线时：藏它不算错，随口说“停在”也不算错",!errs(f).length,errs(f).join());
 const V={is:"space",x:["来的人",0,2000],y:["成交",0,800],vectors:{甲店:[1000,400],乙店:[200,20]},add:{全公司:["甲店","乙店"]},label:"name"},L=(f,k,t)=>{const o=f.objs.get("箭头");return [o.tr[k+".len"].at(t)*Math.cos(o.tr[k+".turn"].at(t)*Math.PI/180),o.tr[k+".len"].at(t)*Math.sin(o.tr[k+".turn"].at(t)*Math.PI/180)].map(Math.round).join()};
 f=go({sketch:{rows:["表 箭头"],nodes:{表:{is:"grid",cols:["来的人","成交"],rows:{甲店:[1000,400],乙店:[200,20]}},箭头:V}},feeds:{"箭头.乙店.x":"表.乙店.来的人","箭头.乙店.y":"表.乙店.成交"},beats:[{say:"来的人多了",on:{"来的人":["表.乙店.来的人 1000","表.乙店.成交 140","light 箭头.来的人"]},hold:3}]});
 T("箭头的横竖能接别处的数",!errs(f).length&&L(f,"乙店",0)==="200,20"&&L(f,"乙店",f.beats[0].t2-.2)==="1000,140"&&L(f,"甲店",f.beats[0].t2)==="1000,400",errs(f).join()+L(f,"乙店",f.beats[0].t2-.2));T("轴名能点亮",f.objs.get("箭头").lamps.has("来的人"));
 f=go({stage:{箭头:V},knobs:{人数:{from:0,to:1500,at:200,drives:{"箭头.乙店.x":"x"}}},beats:[{say:"人数变成一千",on:{"一千":"人数 1000"},hold:3}]});T("旋钮能带箭头的横",!errs(f).length&&L(f,"乙店",f.beats[0].t2-.2)==="1000,20",errs(f).join()+L(f,"乙店",f.beats[0].t2-.2));
 f=go({stage:{箭头:V},beats:[{say:"只改横的",on:{"改":"箭头.乙店.x 600"},hold:3}]});T("动作只改横的一头，竖的不动",!errs(f).length&&L(f,"乙店",f.beats[0].t2-.2)==="600,20",errs(f).join());
 f=go({sketch:{rows:["甲"],nodes:{甲:V}},feeds:{"甲.乙店.x":"甲店 * 2"},beats:["看"]});T("接错了照样说得清",errs(f).length===1,errs(f).join())}
{const f=go([{sketch:{rows:["账本 结论"],lines:["账本 -> 结论"]},beats:["先看账本"]},{enter:"in 账本",stage:{表:{is:"grid",cols:["甲甲","乙乙"],rows:{丙丙:[1,2]}}},beats:["看丙丙"]},{enter:"back",beats:["回到结论"]}]),o=f.objs.get("账本");T("要钻进去的格子记着什么时候打开",Math.abs(o.openAt-f.scenes[1].t0)<1e-9,o.openAt)}
{const f=go({sketch:{rows:["坏着 门口"],nodes:{坏着:{t:"坏在街上的",icon:"cross",n:734,unit:"辆"},门口:"门口"},lines:["坏着 -> 门口"]},beats:["看门口"]}),o=f.objs.get("坏着");T("图标也能带数：给数字留了一行",o.g.num>0&&o.g.lab>60,o.g.lab)}
/* 时间拨回去重走，跟手算的一样 */
{const f=go({stage:{桶:{is:"stock",for:36,in:{新来的:100},out:{走掉的:"20%"}}},beats:[{say:"走两年",on:{"走":"桶.now 24 in 2"},hold:4},{say:"退回来，新来的翻倍",on:{"退回":["桶.now 12","桶.新来的 200"]},hold:4},{say:"再走到头",on:{"再走":"桶.now 36 in 2"},hold:4}]}),L=[0,1,2].map(i=>rd(f,"桶",f.beats[i].t2-.3).水位);
 let v=0,m=0;for(let i=0;i<24;i++){v+=100-v*.2;if(i===11)m=v}let w=m;for(let i=0;i<24;i++)w+=200-w*.2;T("时间拨回去再走：三处都和手算一致",!errs(f).length&&near(L[0],v,.05)&&near(L[1],m,.05)&&near(L[2],w,.05),L+" "+[v,m,w])}
/* 原文里的条件可以先写“还不知道” */
{const f=go({stage:{条款:{is:"passage",text:"拖欠租金满两个月，或者擅自转租的，房东可以收回房子。",chunks:{欠租:"拖欠租金满两个月",转租:"擅自转租",收房:"房东可以收回房子"},if:["欠租","转租"],join:"or",then:"收房",ok:{欠租:"?",转租:0}}},beats:[{say:"看这一条",hold:1},{say:"欠租满了",on:{"满了":"条款.欠租.ok 1"},hold:2}]}),o=f.objs.get("条款");T("ok 写问号：先不勾也不叉，讲到了再定",!errs(f).length&&o.tr["欠租.ok"].at(f.beats[0].t2-.3)===.5&&o.tr["欠租.ok"].at(f.beats[1].t2-.2)===1&&o.tr["转租.ok"].at(0)===0,errs(f).join())}
console.log(`混合 ${ok} 通过 ${bad} 失败`);process.exit(bad?1:0);

// 三处新功能：传数、线连到格子、真实的桶
const fs=require("fs"),path=require("path"),vm=require("vm"),R=path.resolve(__dirname,"../engine")+"/";
vm.runInThisContext(fs.readdirSync(R).filter(f=>/^\d.*\.js$/.test(f)).sort().map(f=>fs.readFileSync(R+f,"utf8")).join("\n"));
let ok=0,bad=0;const T=(n,c,x="")=>{c?ok++:bad++;if(!c||process.argv[2]==="-v")console.log(`${c?"通过":"失败"} ${n} ${x}`)};
const go=(sc,o)=>LE.compile(Object.assign({title:"测",one:"一"},{scenes:[].concat(sc).map(s=>Object.assign({title:"甲",asks:"怎么？"},s))}),null,o),errs=f=>f.issues.filter(i=>i.lv==="error").map(i=>i.msg),near=(a,b,e=1e-6)=>Math.abs(a-b)<e;
const U=(x)=>Object.assign({is:"stock",unit:"人",per:"月",for:36,in:{新来的:1000},out:{走掉的:"10%"}},x),rd=(f,id,t)=>{const o=f.objs.get(id);return o.part.reads(o,t)},B=(f,i)=>f.beats[i];
{const f=go({stage:{用户:U()},beats:[{say:"走一年",on:{"走":"用户.now 12"},hold:3},{say:"走掉的减半再走",on:{"减半":"用户.走掉的 5%","再走":"用户.now 36"},hold:3}]});
 let v=0,r=[0];for(let i=1;i<=12;i++){v=v+1000-v*.1;r.push(v)}T("十二个月，和一格格手算一样",near(rd(f,"用户",B(f,0).t2).水位,v,1e-3),`${rd(f,"用户",B(f,0).t2).水位} ${v}`);
 T("停在一万",near(rd(f,"用户",B(f,0).t2).平衡,1e4));for(let i=13;i<=36;i++)v=v+1000-v*.05;T("改了数只影响往后",near(rd(f,"用户",B(f,1).t2).水位,v,30),`${rd(f,"用户",B(f,1).t2).水位} ${v}`);T("减半后停在两万",near(rd(f,"用户",B(f,1).t2).平衡,2e4));
 let j=0,p=0;for(let t=0;t<f.total;t+=1/60){const x=rd(f,"用户",t).水位;j=Math.max(j,Math.abs(x-p));p=x}T("水面从不跳",j<400,String(j));T("没有错误",!errs(f).length,errs(f).join())}
{const f=go({stage:{欠:U({start:12000,in:{利息:"2%"},out:{还的:200},per:"月",unit:"元"})},beats:[{say:"走",on:{"走":"欠.now 12"},hold:2}]}),r=rd(f,"欠",B(f,0).t2);T("欠债：过了坎越滚越大",r.水位>12000&&near(r.平衡,1e4),JSON.stringify(r));T("说得出过了坎",/越滚越大/.test(f.objs.get("欠").part.tell(f.objs.get("欠"),B(f,0).t2)))}
{const f=go({stage:{货:U({start:100,in:{},out:{卖掉的:30},unit:"箱"})},beats:[{say:"走",on:{"走":"货.now 6"},hold:2}]});T("流干就到零，不会变负",rd(f,"货",B(f,0).t2).水位===0)}
{const f=go({stage:{用户:U()},beats:[{say:"先走再退回重来",on:{"先走":"用户.now 10 in 0.5","退回":"用户.now 0 in 0.5","重来":["用户.走掉的 20% in 0.2","用户.now 10 in 0.5 after 0.6"]},hold:3}]});let v=0;for(let i=0;i<10;i++)v+=1000-v*.2;T("倒回去重走，按新的数算",near(rd(f,"用户",f.beats[0].t2).水位,v,60),`${rd(f,"用户",f.beats[0].t2).水位} ${v}`)}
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
// 线连到格子
const G={is:"grid",cols:["线上","线下"],rows:{华东:[30,-28],华南:[-25,26]},unit:"万",sum:1};
for(const tall of[false,true]){const f=go({sketch:{rows:["表 查","表 问"],nodes:{表:G},lines:["表.华东.线下 -> 查 : 先看","问 -> 表.华南.线上"]},beats:[{say:"先查",on:{"先":"run 表.华东.线下 查"},hold:2}]},{tall}),w=f.objs.get("表.华东.线下>查"),n=tall?"竖屏":"横屏",t=f.beats[0].t2;T(n+"：没有错误",!errs(f).length,errs(f).join());
 const P=w.part.reaches(w,t),b=LE.innerBox(f.objs.get("表"),"华东.线下",t),d=Math.hypot(Math.max(0,Math.abs(P[0][0]-b.x)-b.w/2),Math.max(0,Math.abs(P[0][1]-b.y)-b.h/2));T(n+"：线从那一格的边上出来",d<12*w.k,String(d));
 const v=f.objs.get("问>表.华南.线上"),Q=v.part.reaches(v,t),c=LE.innerBox(f.objs.get("表"),"华南.线上",t),e=Q[Q.length-1];T(n+"：线也能指进格子",Math.abs(e[0]-c.x)<c.w/2+12*v.k&&Math.abs(e[1]-c.y)<c.h/2+12*v.k);T(n+"：走的时候那一格也亮",LE.hot(f.objs.get("表"),t-.3,"华东.线下").u>.9||LE.hot(f.objs.get("表"),f.beats[0].t0+1,"华东.线下").u>.9)}
T("格子写错：报错",errs(go({sketch:{rows:["表 查"],nodes:{表:G},lines:["表.华西.线下 -> 查"]},beats:["看"]})).some(m=>/没有叫 华西.线下 的一格/.test(m)));
{const f=go({sketch:{rows:["用户 收入"],nodes:{用户:U(),收入:{}},lines:["用户.水位 -> 收入"]},beats:[{say:"走",on:{"走":"用户.now 3"}}]}),w=f.objs.get("用户.水位>收入");let e=0;for(let t=0;t<f.total;t+=.2)for(const p of w.part.reaches(w,t))if(!isFinite(p[0]+p[1]))e++;T("会动的图也接得住",!e&&!errs(f).length,errs(f).join())}
{const f=go([{stage:{甲图:{is:"plot",x:["a",0,1],y:["b",0,1],curve:"x"}},beats:["看"]},{stage:{乙图:{is:"plot",x:["a",0,1],y:["b",0,1],curve:"x"}},beats:["看"]},{sketch:{rows:["丙 丁"],lines:["丙 -> 丁"]},beats:["看"]}]),X=f.scenes.map(s=>s.place.x);T("连着换图再接线稿，不叠在一起",X[0]<X[1]-600&&X[1]<X[2]-600,X.join())}
console.log(`混合 ${ok} 通过 ${bad} 失败`);process.exit(bad?1:0);

// 底座：旋钮、部位灯、墙、门、闸
const fs=require("fs");const R=require("path").join(__dirname, "../..", "engine") + "/";
const vm=require("vm");vm.runInThisContext(fs.readdirSync(R).filter(f=>/^\d.*\.js$/.test(f)).sort().map(f=>fs.readFileSync(R+f,"utf8")).join("\n"));
let ok=0,bad=0;const T=(n,c,x="")=>{c?ok++:bad++;if(!c||process.argv[2]==="-v")console.log(`${c?"通过":"失败"} ${n} ${x}`)};
const go=(sc,x)=>LE.compile(Object.assign({title:"测",one:"一",scenes:[].concat(sc).map(s=>Object.assign({title:"甲",asks:"怎么？"},s))},x)),errs=f=>f.issues.filter(i=>i.lv==="error").map(i=>i.msg);
const plot=(x)=>Object.assign({is:"plot",x:["忙",0,1],y:["等",0,10],curve:"x",draw:1,dot:1},x);
{const f=go({stage:{图:plot()},knobs:{程度:{from:0,to:1,at:.2,drives:{"图.x":"x^2"}}},beats:[{say:"拧到八成看看",on:{"八成":"程度 0.8"},hold:2}]}),o=f.objs.get("图"),k=f.objs.get("程度"),b=f.beats[0];
 T("旋钮一开始就把图摆到位",Math.abs(o.tr.x.at(0)-.04)<1e-9);T("拧完到位",Math.abs(o.tr.x.at(b.t2)-.64)<1e-9);let worst=0;for(let t=0;t<b.t2;t+=.05)worst=Math.max(worst,Math.abs(o.tr.x.at(t)-k.tr.v.at(t)**2));T("半路上也一直照着算式走",worst<1e-9,String(worst));T("没有错误",!errs(f).length,errs(f).join())}
{const f=go({stage:{图:plot()},knobs:{看法:{pick:["旧","新"],drives:{"图.x":[.1,.9]}}},beats:[{say:"其实是新的",on:{"新的":"看法 新"},hold:2}]});T("选项旋钮：写选项的名字",Math.abs(f.objs.get("图").tr.x.at(f.beats[0].t2)-.9)<1e-9&&!errs(f).length,errs(f).join())}
T("选项名写错：说得出有哪些",errs(go({stage:{图:plot()},knobs:{看法:{pick:["旧","新"],drives:{"图.x":[0,1]}}},beats:[{say:"新的",on:{"新的":"看法 老"}}]})).some(m=>/没有“老”.*旧、新/.test(m)));
T("带动的旋钮不存在：报错并列出有的",errs(go({stage:{图:plot()},knobs:{甲:{from:0,to:1,drives:{"图.y1":"x"}}},beats:["看"]})).some(m=>/没有这个旋钮.*draw/.test(m)));
T("带动的图不存在：报错",errs(go({stage:{图:plot()},knobs:{甲:{from:0,to:1,drives:{"表.x":"x"}}},beats:["看"]})).some(m=>/图上没有 表/.test(m)));
T("算式写坏：报错",errs(go({stage:{图:plot()},knobs:{甲:{from:0,to:1,drives:{"图.x":"zz*2"}}},beats:["看"]})).some(m=>/算不出数/.test(m)));
T("什么都没带动：报错",errs(go({stage:{图:plot()},knobs:{甲:{from:0,to:1}},beats:["看"]})).some(m=>/什么都没带动/.test(m)));
{const f=go({sketch:{rows:["每杯赚 账本"],nodes:{每杯赚:{n:2},账本:{n:0}},lines:["每杯赚 -> 账本"]},feeds:{"账本.n":"每杯赚.n * 多少人"},knobs:{多少人:{from:0,to:300,at:100}},beats:[{say:"来了两百人",on:{"两百人":"多少人 200"},hold:2}]}),o=f.objs.get("账本"),k=f.objs.get("多少人"),b=f.beats[0];
 T("只供 feeds 用的旋钮，不写 drives 也行",!errs(f).length&&o.tr.n.at(0)===200&&Math.abs(o.tr.n.at(b.t2)-400)<1e-6,errs(f).join(" "));
 for(const [q,p,v] of LE.twist(k,250))q.tr[p].put(b.t2,0,v);LE.prepare(f,new Set([k]));T("看的人拖它，账本跟着变",Math.abs(o.tr.n.at(b.t2+1)-500)<1e-6,o.tr.n.at(b.t2+1));}
{const L={title:"测",one:"一",scenes:[{title:"甲",asks:"怎么？",stage:{图:plot()},knobs:{每一组要试多少个人:{from:500,to:20000,at:1000,unit:"人",drives:{"图.x":"x/20000"}}},beats:["看"]}]},w=t=>LE.compile(L,null,{tall:t}).objs.get("每一组要试多少个人").g;
 T("竖屏上名字长的旋钮，滑槽缩短，不超过 860",w(true).w<=861&&w(true).kw>=300&&w(false).kw===560,[w(true).w,w(true).kw]);
 const g=w(true),k=LE.parts.knob,o={g,spec:L.scenes[0].knobs.每一组要试多少个人};T("缩短以后，手指落在哪还是转到哪",Math.abs(k.grab(o,-g.w/2+g.nw+g.kw/2,0)-10250)<1);}
T("没有图却写了旋钮：报错",errs(go([{stage:{图:plot()},beats:["看"]},{knobs:{甲:{from:0,to:1,drives:{"图.x":"x"}}},beats:["看"]}])).some(m=>/同一幕/.test(m)));
T("四个旋钮：提醒",go({stage:{图:plot()},knobs:Object.fromEntries("甲乙丙丁".split("").map(k=>[k,{from:0,to:1,drives:{"图.x":"x"}}])),beats:["看"]}).issues.some(i=>/最多留三个/.test(i.msg)));
{const f=go({sketch:{rows:["左 右"],nodes:{左:plot(),右:plot()}},knobs:{程度:{from:0,to:1,drives:["左.x","右.x"]}},beats:[{say:"一起拧",on:{"一起":"程度 1"},hold:2},{say:"你来",try:"程度 拖拖看"}]});T("并排两张一起变",["左","右"].every(k=>f.objs.get(k).tr.x.at(f.beats[0].t2)===1));T("try 可以指着旋钮",!errs(f).length&&f.beats[1].hint==="拖拖看",errs(f).join());
 const k=f.objs.get("程度"),l=f.objs.get("左");T("旋钮自动排在图的下面",k.base[1]>l.base[1]+l.g.h*l.k/2)}
{const f=go([{stage:{图:plot()},knobs:{甲:{from:0,to:1,drives:{"图.x":"x"}}},beats:[{say:"拧",on:{"^":"甲 0.5"}}]},{beats:[{say:"接着拧",on:{"^":"甲 1"},hold:2}]}]);T("留在同一张图上，后面几幕旋钮还能拧",f.objs.get("图").tr.x.at(f.beats[1].t2)===1&&f.camera.moves===0)}
// 部位灯：拿一块假积木试
LE.part("试",{glow:true,make:()=>({w:400,h:300,fs:30,props:{"华东.on":1,"华东.线上":3}}),draw(){},hears:s=>[["华东","华东"],["线上","线上"],["a","a"],["同名","华东"]],box:(o,k)=>["华东","线上","华东.线上","a"].includes(k)?{x:0,y:0,w:50,h:50}:null});
const S=beats=>go({stage:{表:{is:"试"}},beats}),u=(f,k,t)=>LE.hot(f.objs.get("表"),t,k).u;
{const f=S([{say:"先看华东这一行"},{say:"再看线上这一列"}]),[p,q]=f.beats;T("说到就亮",u(f,"华东",p.t1)>.95&&u(f,"线上",p.t1)<.05);T("下一句说别的，上一句的放开",u(f,"线上",q.t1)>.95&&u(f,"华东",q.t1)<.05);T("讲完灯全放开",u(f,"线上",f.scenes[0].t1-.02)<.05)}
{const f=S([{say:"max 不是 a 吗"}]),f2=S([{say:"max 在哪"}]);T("单个字母认得，不会认到单词里去",u(f,"a",f.beats[0].t1)>.9&&u(f2,"a",f2.beats[0].t1)<.05)}
{const f=S([{say:"把这格改成五",on:{"改成":"表.华东.线上 5"},hold:1}]);T("拧到哪格，哪格亮",u(f,"华东.线上",f.beats[0].t1)>.9&&f.objs.get("表").tr["华东.线上"].at(f.beats[0].t2)===5)}
{const f=S([{say:"先别看"},{say:"这才出来",on:{"出来":"show 表.华东"},hold:1}]),k=f.objs.get("表").tr["华东.on"];T("部位写了 show，之前先藏着",k.at(f.beats[0].t1)===0&&k.at(f.beats[1].t2)===1&&f.objs.get("表").tr.appear.at(f.beats[0].t1)===1)}
{const f=S([{say:"收起来",on:{"收":"hide 表.华东"},hold:1}]),k=f.objs.get("表").tr["华东.on"];T("hide 部位：之前在，之后没了",k.at(f.beats[0].t0-.5)===1&&k.at(f.beats[0].t2)===0)}
T("部位名写错：报错",errs(S([{say:"看这里",on:{"看":"light 表.华西"}}])).some(m=>/没有叫 华西 的部位/.test(m)));
{const f=go({sketch:{rows:["甲 表"],nodes:{表:{is:"试"}},lines:["甲 -> 表"]},beats:[{say:"先说华东"},{say:"再说甲方",on:{"甲方":"light 甲"}}]}),[p,q]=f.beats;T("和线稿混着摆：灯也跟着换",u(f,"华东",p.t1)>.9&&u(f,"华东",q.t1)<.05&&f.objs.get("甲").tr.lit.at(q.t1)>.9);T("放进线稿，名字自动当标题",f.objs.get("表").spec.t===undefined||f.objs.get("表").spec.t==="表")}
// 墙、门、闸
const W=(doors,beats,more)=>go({sketch:{rows:["外 口 里 库"],lines:["外 -> 口 : 敲","口 -> 里 : 进","里 -> 库 : 查"],boxes:{屋:Object.assign({of:["里","库"],wall:"solid"},doors?{doors}:{})}},beats}),lit=(f,k,t)=>f.objs.get(k).tr.lit.at(t),dead=(f,k,t)=>f.objs.get(k).tr.out.at(t)>.5;
{const f=W(null,[{say:"走进去试试",on:{"走进去":"run 外 口 里"},hold:2}]),run=f.order.find(o=>o.run),b=f.beats[0];T("没开门：走到墙就停，里面不亮",run.run.hops.length===2&&run.run.hops[1].stop===true&&f.objs.get("里").tr.ink.at(b.t2)<.05&&!errs(f).length,errs(f).join());const p=f.objs.get("run"+(f.order.indexOf(run)>=0?run.id.slice(3):"")),z=run.part.at(run,run.run.t0+run.run.each*2),fr=f.objs.get("屋");T("小点停在墙根，没穿过去",z[0]<=fr.base[0]-fr.g.w*fr.k/2+22,`${z[0].toFixed(0)} ${(fr.base[0]-fr.g.w*fr.k/2).toFixed(0)}`);T("说明是被墙挡的",f.issues.some(i=>i.lv==="info"&&/没开门/.test(i.msg)))}
{const f=W(null,[{say:"开一扇门",on:{"开":"open 口>里"},hold:1},{say:"再走一趟",on:{"再走":"run 外 口 里 库"},hold:1}]),run=f.order.find(o=>o.run);T("开了门就走得通",run.run.hops.length===3&&!run.run.hops.some(h=>h.stop)&&!errs(f).length,errs(f).join())}
{const f=W({"口>里":"8080"},[{say:"走进去",on:{"走":"run 外 口 里 库"},hold:1}]);T("写了 doors：一开始就通",f.order.find(o=>o.run).run.hops.length===3&&f.objs.get("口>里").tr.pass.at(0)===1)}
{const f=W(null,[{say:"拿掉外面",on:{"拿掉":"cut 口"},hold:3}]);T("墙隔开的，不跟着断",!dead(f,"里",f.beats[0].t2));const g=W({"口>里":""},[{say:"拿掉外面",on:{"拿掉":"cut 口"},hold:3}]);T("开了门的，跟着断",dead(g,"里",g.beats[0].t2))}
T("门开错地方：报错",errs(W({"外>库":""},["看"])).some(m=>/没有一条穿过它的线/.test(m)));
{const mk=g=>go({sketch:{rows:["甲 丙","乙 丙"],nodes:{丙:{gate:g}},lines:["甲, 乙 -> 丙 : 要"]},beats:[{say:"拿掉甲",on:{"拿掉":"cut 甲"},hold:3}]});T("与闸断一条就断",dead(mk("and"),"丙",mk("and").beats[0].t2));T("或闸还有一条就不断",!dead(mk("or"),"丙",mk("or").beats[0].t2));T("gate 写错：报错",errs(mk("xor")).some(m=>/只有两种/.test(m)))}
console.log(`底座 ${ok} 通过 ${bad} 失败`);process.exit(bad?1:0);

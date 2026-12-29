// 内核的小测试：不开浏览器。先守住这次改版答应的几件事，再守住老的
const fs=require("fs"),path=require("path");require(path.join(__dirname,"../../dist/live-explainer.js"));
let ok=0,bad=0;const T=(n,c,x="")=>{c?ok++:bad++;if(!c||process.argv[2]==="-v")console.log(`${c?"通过":"失败"} ${n} ${x}`)};
const go=(o,V,k)=>LE.compile(Object.assign({title:"测",one:"一"},o),V||new Map(),k);
const files=["examples/and-or-tree","examples/channel-stuffing","examples/positive-test","examples/critical-path","examples/parts"];
for(const n of files)for(const tall of [false,true]){const L=JSON.parse(fs.readFileSync(path.join(__dirname,"../..",n+".lesson.json"),"utf8")),f=LE.compile(L,new Map(),{tall}),nm=path.basename(n)+(tall?"（竖）":"");
  T(`${nm}：没有错误`,!f.issues.some(i=>i.lv==="error"),f.issues.map(i=>i.msg).join("；").slice(0,200));
  T(`${nm}：时间一路向前`,f.beats.every((b,i)=>b.t1>=b.t0&&b.t2>=b.t1&&(!i||b.t0>=f.beats[i-1].t2-1e-6)));
  // 一张图上，镜头一动不动
  let moved=[];for(const s of f.camera.stays){const c=f.cam.filter(c=>c.a>=s.at.t0-1e-6&&c.a<s.at.t0+s.sec);let v0=null;for(let t=s.at.t0+3.2;t<s.at.t0+s.sec-.05;t+=.1){const v=LE.view(f,t,16/9);if(!v0)v0=v;else if(Math.hypot(v[0]-v0[0],v[1]-v0[1],v[2]-v0[2])>.01){moved.push(s.at.i+1);break}}}
  T(`${nm}：讲同一张图时镜头不动`,!moved.length,moved.join("、"));
  // 每张图讲完，灯全放开；下一张开头没有上一张留下的灯
  const left=[];for(const s of f.scenes)if(s.sk)for(const o of f.order)if(o.tr.lit&&o.tr.lit.at(s.t1-.02)>.02&&s.t1-s.rest>.42)left.push(`${s.i+1}:${o.id}`);
  T(`${nm}：讲完灯全放开`,!left.length,left.slice(0,5).join("；"));
  // 新图画齐了才开口；没写 show 的都算
  const late=new Set(f.beats.flatMap(b=>b.acts).filter(a=>["show","morph"].includes(a.verb)).flatMap(a=>a.args)),early=[];for(const s of f.scenes)if(s.plan.own)for(const o of [...s.sk.N,...s.sk.W])if(!late.has(o.id)&&![o.spec.from,o.spec.to].some(x=>late.has(x))&&o.tr.appear.at(s.beats[0].t0)<.98)early.push(`${s.i+1}:${o.id}`);
  T(`${nm}：整张画齐了才开口`,!early.length,early.slice(0,5).join("；"));
  T(`${nm}：一换幕，问题就换`,f.scenes.every(s=>f.now(s.t0+.01).scene===s&&f.now(s.t1-.01).scene===s));
  // 正在讲的、讲过的，字都在画面里
  const out=[];for(const s of f.scenes)if(s.sk){const v=LE.view(f,s.t1-.1,f.fw/f.fh);for(const o of s.sk.N){const b=LE.box(f,o.id,s.t1-.1);if(o.tr.appear.at(s.t1-.1)<.5)continue;const h=v[2]*f.fh/f.fw;if(Math.abs(b.x-v[0])+b.w/2>v[2]/2+2||Math.abs(b.y-v[1])+b.h/2>h/2+2)out.push(`${s.i+1}:${o.id}`)}}
  T(`${nm}：整张都在画面里`,!out.length,out.slice(0,6).join("；"));
  // 同一张图上，东西互不压
  const hit=[];for(const s of f.scenes)if(s.sk){const N=s.sk.N;for(let i=0;i<N.length;i++)for(let j=0;j<i;j++){const a=LE.box(f,N[i].id,s.t1-.1),b=LE.box(f,N[j].id,s.t1-.1);if(Math.abs(a.x-b.x)<(a.w+b.w)/2-2&&Math.abs(a.y-b.y)<(a.h+b.h)/2-2)hit.push(`${s.i+1}:${N[i].id}×${N[j].id}`)}}
  T(`${nm}：图上东西互不压着`,!hit.length,hit.slice(0,5).join("；"));
}
const K=(sketch,beats,x)=>({scenes:[Object.assign({title:"甲",asks:"怎么？",sketch,beats},x)]});
const out=(f,id,t)=>f.objs.get(id).tr.out.at(t)>.5;
{const f=go(K({rows:["甲 乙 丙","丁 乙 戊"],lines:["甲 -> 乙 -> 丙","丁 ..> 乙","戊 ~> 乙","戊 -> 丁"]},[{say:"拿掉甲，看看后面",on:{"拿掉甲":"cut 甲"},hold:4},{say:"再接回来看看",on:{"接回来":"fix 甲"},hold:4}])),[p,q]=f.beats;
 T("断一处，下游跟着断",out(f,"乙",p.t2-.1)&&out(f,"丙",p.t2-.1));T("要靠它的也断",out(f,"戊",p.t2-.1));T("被拿掉的画叉",f.objs.get("甲").tr.gone.at(p.t2-.1)>.5&&f.objs.get("乙").tr.gone.at(p.t2-.1)<.5);T("接回来全恢复",!["甲","乙","丙","丁","戊"].some(x=>out(f,x,q.t2-.1)))}
{const f=go(K({rows:["甲 丙 丁","乙 丙 ."],nodes:{"丙":{need:"any"}},lines:["甲, 乙 -> 丙","丙 -> 丁"]},[{say:"先拿掉甲",on:{"拿掉甲":"cut 甲"},hold:3},{say:"再拿掉乙",on:{"拿掉乙":"cut 乙"},hold:4}])),[p,q]=f.beats;
 T("有一个就行：断一条不断",!out(f,"丙",p.t2-.1));T("有一个就行：全断才断",out(f,"丙",q.t2-.1)&&out(f,"丁",q.t2-.1))}
{const f=go(K({rows:["甲 乙","丙 ."],lines:["甲 ..> 乙","甲 -> 丙"]},[{say:"拿掉甲试试",on:{"拿掉甲":"cut 甲"},hold:4}]));T("虚线断了不牵连",!out(f,"乙",f.beats[0].t2-.1)&&out(f,"丙",f.beats[0].t2-.1))}
{const f=go(K({rows:["甲 乙 丙 丁"],lines:["甲 -> 乙 -> 丙 -> 丁","丁 -> 甲"]},[{say:"走一圈",on:{"$":"run 甲"}},{say:"下一句说点别的",on:{}}])),b=f.beats[0],run=f.order.find(o=>o.run);
 T("一圈走得完才讲下一句",run.run.t0+run.run.each*run.run.hops.length<=b.t2+.01&&run.run.hops.length===4,`${run.run.hops.length} 站`);T("走完灯会放开",["甲","乙","丙","丁"].every(x=>f.objs.get(x).tr.lit.at(f.scenes[0].t1-.02)<.02))}
{const f=go(K({rows:["总部 分部 门店"],lines:["总部 -> 分部 -> 门店"]},[{say:"总部先动，分部跟着动，然后走到门店",on:{"走到":"run 分部 门店"}}])),b=f.beats[0],at=(id,w)=>f.objs.get(id).tr.lit.at(b.at(b.text.indexOf(w))+.75);
 T("说到名字就亮",at("总部","总部")>.9);T("写了 run，之前说到的照样自己亮",at("分部","分部")>.5)}
{const mk=aka=>go(K({rows:["水 锅里"],nodes:{"水":aka?{aka:"水"}:{}},lines:["水 -> 锅里"]},[{say:"他的水平不错"},{say:"水倒进锅里"}])),lit=(f,i)=>f.objs.get("水").tr.lit.at(f.beats[i].t1);T("一个字的名字不乱认",lit(mk(0),0)<.05&&mk(0).issues.some(i=>/只有一个字/.test(i.msg)));T("写进 aka 的，一个字也认",lit(mk(1),1)>.9)}
{const f=go(K({rows:["甲 乙 丙"],lines:["甲 -> 乙 -> 丙"]},[{say:"甲乙丙都不用亮，只看这根线",on:{"^":"light 甲>乙"}}])),b=f.beats[0];T("开口就写了 light，这句全听剧本的",f.objs.get("丙").tr.lit.at(b.t1)<.05&&f.objs.get("甲>乙").tr.lit.at(b.t1)>.9)}
{const f=go(K({rows:["甲 乙 丙"],lines:["甲 -> 乙 -> 丙"]},[{say:"丙后来才有",on:{"后来":"show 丙"}},{say:"看看甲和乙"}])),b=f.beats[0];T("写了 show 的，说到它才露面",f.objs.get("丙").tr.appear.at(b.t0+.05)<.05&&f.objs.get("丙").tr.appear.at(b.t2)>.9);T("没写 show 的，一开幕就有铅笔印",f.objs.get("乙").tr.appear.at(b.t0+1)>.9&&f.objs.get("乙").tr.ink.at(b.t0+.1)<.1)}
{const two={scenes:[{title:"一",asks:"？",sketch:{rows:["甲 乙"],lines:["甲 -> 乙"]},beats:["甲推着乙走"]},{title:"二",asks:"？",beats:["还是甲和乙"]},{title:"三",asks:"？",enter:"in 乙",sketch:{rows:["子 丑"],lines:["子 -> 丑"]},beats:["子推着丑走"]},{title:"四",asks:"？",enter:"back",beats:["回来看甲"]}]},f=go(two);
 T("不写 enter 又没有新图：留在原地",f.scenes[1].place===f.scenes[0].place);T("in：钻进那一格，里面更小",f.scenes[2].place.k<f.scenes[0].place.k*.6&&f.scenes[2].place.deep===1);T("back：回到同一张",f.scenes[3].place===f.scenes[0].place);T("镜头只换两次",f.camera.moves===2,String(f.camera.moves))}
{const f=go({scenes:[{title:"一",asks:"？",sketch:{rows:["甲 乙 丙"],lines:["甲 -> 乙 -> 丙"]},beats:["甲乙丙"]},{title:"二",asks:"？",enter:"same",sketch:{rows:["丙","甲"],lines:["甲 -> 丙"]},beats:["甲丙"]}]});T("same 加新图：镜头不动，同名的滑过去",f.camera.moves===0&&f.objs.get("甲@2").pos.at(f.scenes[1].t0)[0]===f.objs.get("甲").pos.at(0)[0]);T("新图里没有的，退场",f.objs.get("乙").tr.appear.at(f.scenes[1].t1)<.05)}
// 老剧本里的镜头动作：不报错，当成点亮
{const f=go(K({rows:["甲 乙"],lines:["甲 -> 乙"]},[{say:"看甲这里",on:{"看甲":"cam 甲 1.3 in 2"}}]));T("旧的 cam 当成点亮，镜头不动",f.camera.moves===0&&f.objs.get("甲").tr.lit.at(f.beats[0].t1)>.9&&!f.issues.some(i=>i.lv==="error"))}
// 机器：和从前一样算得准
const S=(stage,beats,x)=>({scenes:[Object.assign({title:"甲",asks:"怎么？",stage,beats},x)]});
{const st={s:{is:"tank",means:"水",level:.3,taps:{x:{t:"甲",flow:.3},y:{t:"乙",flow:.3}}}},f=go(S(st,[{say:"甲少一点，乙多一点，还是满的",on:{"甲":"s.x.flow 0","乙":"s.y.flow 0.8"},hold:6}])),o=f.objs.get("s");T("龙头能互相补",o.sim.level(f.total-.1)>.98,o.sim.level(f.total-.1).toFixed(2))}
{const st={s:{is:"tank",means:"水",level:1,holes:{x:{t:"甲",leak:3},y:{t:"乙",leak:3}}}},f=go(S(st,[{say:"堵住一个，另一个照样漏光",on:{"^":"s.x.plug 1"},hold:14}])),o=f.objs.get("s");T("口子不能互相补",o.sim.level(f.total-.1)<.02,o.sim.level(f.total-.1).toFixed(2))}
// 体检：该说的说，不该说的不说
const warn=(o,re,lv)=>go(o).issues.some(i=>re.test(i.msg)&&(!lv||i.lv===lv));
const line={rows:["甲 乙 丙"],lines:["甲 -> 乙 : 推","乙 -> 丙 : 拉"]};
T("机器没写代表什么：报错",warn(S({f:{is:"flow",gates:{d:{t:"门",cap:3}}}},[{say:"人来了",on:{"来了":"f.rate 9"}}]),/没写 means/,"error"));
T("比喻机器单独摆台：提醒放进线稿",warn(S({f:{is:"flow",means:"小人是顾客",gates:{d:{t:"门",cap:3}}}},[{say:"人来了",on:{"来了":"f.rate 9"}}]),/放进线稿的一个节点里/));
T("放在节点里就不提醒",!warn(K({rows:["甲 门 乙"],nodes:{"门":{is:"flow",means:"小人是顾客",gates:{d:{t:"门",cap:3}}}},lines:["甲 -> 门 -> 乙"]},[{say:"甲来了，乙走了",on:{"来了":"门.rate 9"}}]),/放进线稿的一个节点里/));
T("一堆东西没有线：报错",warn(K({rows:["甲 乙 丙"]},["甲乙丙"]),/一条线都没有/,"error"));
T("只是挨个点亮：提醒",warn(K(line,["先看甲","再看乙","再看丙"]),/关系没动过/));T("走过一趟就不提醒",!warn(K(line,[{say:"从甲走到丙",on:{"走到":"run 甲 丙"}}]),/关系没动过/));
T("画了没讲：提醒",warn(K(line,[{say:"先看甲和乙",on:{"^":"run 甲 乙"}}]),/画了没讲：丙/));
T("线上没字：提醒",warn(K({rows:["甲 乙 丙 丁"],lines:["甲 -> 乙 -> 丙 -> 丁"]},[{say:"从甲走到丁",on:{"走到":"run 甲 丁"}}]),/线上一个字都没有/));
T("名词先于现象：提醒",warn(Object.assign(K(line,["这叫基本比率，看甲",{say:"从甲走到丙",on:{"走到":"run 甲 丙"}}]),{terms:["基本比率"]}),/出场太早/));
T("先演后起名：不提醒",!warn(Object.assign(K(line,[{say:"从甲走到丙",on:{"走到":"run 甲 丙"}},{say:"这叫基本比率",on:{"基本比率":"note 丙 基本比率"}}]),{terms:["基本比率"]}),/出场太早|只是报了名字/));
T("重复的话会被指出",warn(K(line,[{say:"这个病本来就少见，一百个里只有一个"},{say:"所以说这个病本来就少见，一百个里只有一个"}]),/说的差不多/));
T("一幕塞太多会被指出",warn(K(line,Array.from({length:9},(_,i)=>"第"+"甲乙丙丁戊己庚辛壬"[i]+"件不同的事情"+i)),/多半装了两个弯/));
T("讲多长都不罚",!warn({scenes:Array.from({length:40},(_,i)=>({title:"幕"+i,asks:"第"+i+"个疑问？",sketch:line,beats:["甲乙丙丁","戊己庚辛"].map((w,k)=>w+"讲第"+i+"件事的第"+k+"面")}))},/偏长|太长/));
T("没有的图标：报错并说有哪些",warn(K({rows:["甲 乙"],nodes:{"甲":{icon:"play"}},lines:["甲 -> 乙"]},["甲乙"]),/没有叫 play 的图标/,"error"));
T("写错的名字：给出最像的",warn(K({rows:["分公司 经销商"],lines:["分公司 -> 经销商"]},[{say:"看这里",on:{"这里":"cut 经销尚"}}]),/经销商/,"error"));
// 钻进一格里画的东西，要压在那一格上头：sketch、stage 都一样，钻两层也一样
{const g={"is":"grid","cols":["线上","线下"],"rows":{"华东":[3,4],"华南":[5,6]}},f=go({scenes:[{title:"总图",asks:"？",sketch:{rows:["店里 账本"],lines:["店里 -> 账本"]},beats:["店里管着账本"]},{title:"里面",asks:"？",enter:"in 账本",stage:{"表":g},beats:["看这张表"]},{title:"再里面",asks:"？",enter:"in 表",stage:{"细表":g},beats:["看这张细表"]},{title:"另一格",asks:"？",enter:"back 1",beats:["回来看店里"]}]}),z=k=>f.objs.get(k).z,top=["店里","账本"].map(z);
  T("enter: in 某格，再放 stage：没有错误",!f.issues.some(i=>i.lv==="error"),f.issues.map(i=>i.msg).join());
  T("enter: in 某格，stage 里的东西压在外面那张卡上头",z("表")>Math.max(...top)&&z("细表")>z("表"),JSON.stringify([top,z("表"),z("细表")]));}
// 旋钮只拧过一次才提醒，还要说清是哪一个；没写 knobs 的不许提
{const g={is:"curves",x:["数量",0,10],y:["价格",0,10],lines:{"想买的":"9 - 0.8*x","想卖的":"1 + 0.8*x + 税"},params:{"税":0}},K={"收多少税":{from:0,to:3,at:0,drives:["图.税"]}},L=(beats,knobs)=>go({scenes:[Object.assign({title:"一",asks:"？",stage:{"图":g},beats},knobs&&{knobs})]}).issues.filter(i=>/拧过/.test(i.msg)).map(i=>i.msg),one=v=>({say:"想卖的往上抬。",on:{"往上抬":v}});
  T("没有 knobs：改一次图里的数，不提旋钮",!L([one("图.税 2")]).length);
  T("knobs 只拧过一次：提醒，点出名字",/“收多少税”只拧过一次/.test(L([one("收多少税 2")],K)[0]||""));
  T("拧过两处、或者让他自己拧：不提",!L([one("收多少税 2"),one("收多少税 0")],K).length&&!L([{say:"你来收税。",try:"收多少税 往右拖"}],K).length);
  const f=go({scenes:[{title:"一",asks:"？",stage:{"图":g},knobs:K,beats:[one("收多少税 1")]},{title:"二",asks:"？",beats:[one("收多少税 2")]}]});T("下一幕接着讲同一张图：旋钮还在，不用重写",!f.issues.some(i=>i.lv==="error")&&Math.abs(f.objs.get("图").tr["税"].at(f.total)-2)<1e-6);}
// 收口四栏：漏了只提一句，不算错
{const L=r=>go({recap:r,scenes:[{title:"一",asks:"？",sketch:line,beats:Array.from({length:7},(_,i)=>"甲推着乙走第"+i+"步")}]}).issues.filter(i=>i.at==="收口"),four={"道理":"a","要记住的词":["b"],"成立前提与盲区":["c"],"看完就放下的例子":"d"};
  T("收口四栏齐了，不吭声",!L(four).length);
  T("栏名换个说法也认",!L({"原理":"a","行话术语":"b","什么条件下成立":"c","例子":"d"}).length);
  T("少了前提，只提醒不报错",(x=>x.length===1&&x[0].lv==="warn"&&/成立前提/.test(x[0].msg)&&!/道理/.test(x[0].msg))(L({"道理":"a","要记住的词":"b","例子":"d"})));
  T("空着的一栏当没写",/要记住的词/.test((L(Object.assign({},four,{"要记住的词":[]}))[0]||{}).msg||""));
  T("一整串的老写法不管它",!L(["记住这句"]).length);
  T("没写 recap 会提一句",L(undefined).length===1);}
// 两份说明书里的例子抄出来就能用；Carbon 版指到的参考卡都在
{const root=path.join(__dirname,"../.."),md=n=>fs.readFileSync(path.join(root,n),"utf8"),json=t=>[...t.matchAll(/```json\n([\s\S]*?)```/g)].map(m=>JSON.parse(m[1])),C=md("carbon/SKILL.md"),errs=f=>f.issues.filter(i=>i.lv==="error").map(i=>i.msg);
  T("常规版说明书里的那一幕能跑",!errs(go({scenes:[json(md("SKILL.md"))[0]]})).length);
  const f=LE.compile(json(C)[0],new Map());T("Carbon 版的完整例子能跑，连提醒都没有",!f.issues.length,f.issues.map(i=>i.msg).join("；"));
  const lost=[...C.matchAll(/`([a-z]+\.md)`/g)].map(m=>m[1]).filter(n=>!fs.existsSync(path.join(root,"references",n)));T("Carbon 版指到的参考卡都在",!lost.length,lost.join());
  T("两份说明书都写明不读源码",/不要去读 `engine\/`、`scripts\/` 的源码/.test(md("SKILL.md"))&&/不读源码/.test(C));}
console.log(`小测试：通过 ${ok}，失败 ${bad}`);process.exit(bad?1:0);

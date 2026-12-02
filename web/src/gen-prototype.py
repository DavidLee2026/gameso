import json
import os
from pathlib import Path
SRC_DIR = Path(__file__).resolve().parent
PROJECT_DIR = SRC_DIR.parent
WORLD_PATH = SRC_DIR / "world.json"
ASSETS_PATH = SRC_DIR / "assets.json"
SLASH_PATH = SRC_DIR / "slash.json"
# 默认输出候选页；PROTO_OUT 仅供验收时生成临时对照页，不覆盖任何既有文件
OUTPUT_PATH = Path(os.environ.get("PROTO_OUT") or (PROJECT_DIR / "preview" / "prototype.candidate.html"))
RENDER_MODE = os.environ.get("RENDER_MODE", "box")   # "box" 几何方块 / "sprite" 原始素材
A=json.load(open(ASSETS_PATH, encoding="utf-8"))
SLASHF=json.load(open(SLASH_PATH, encoding="utf-8"))
BG=A["bg"]; SPR=A["spr"]; SLASH=A["slash"]
_W=json.load(open(WORLD_PATH, encoding="utf-8"))
W_GROUND=_W["ground"]; W_FG=_W["fg"]; W_BG=_W["bg"]; W_SLASH=_W["slash"]

JS = r"""
(function(){
  var SPR=__SPR__;
  var ACTORS=[{id:'warrior',name:'战士'}];
  var POOL={
    attack:[
      '快速、有力量感的金属剑刃攻击，声音不要太沉闷',
      '厚重的一记劈砍，带一点金属余响',
      '短促清脆的挥剑，像割开空气',
      '沉闷的重击，打在身上那种闷响',
      '清脆的金属碰撞，剑擦过铁甲',
      '短促利落的斩击，尾巴收得干净'
    ],
    hit:[
      '短促的钝击，带一点闷响，不能刺耳',
      '被重物砸中的闷响，尾巴收得干净',
      '金属盔甲被击中的脆响，带一点余震',
      '低沉的撞击声，短，不要太亮',
      '被打中时的一声闷哼加碰撞',
      '干脆的一记重击，像拳头打在胸口'
    ],
    jump:[
      '轻快的起跳声，尾巴有一点上扬',
      '厚重的一蹬，带着鞋底摩擦地面的声音',
      '轻盈的跃起，带一点风声',
      '复古街机式的跳跃，短短一声往上走',
      '起跳时衣料带风，落点干净',
      '有力的一蹬地面，声音干脆不拖沓'
    ],
    pickup:[
      '清脆的金币声，短，亮',
      '一枚金币落进布袋的轻响',
      '连续两枚金币的清脆碰撞',
      '柔和一点的道具拾取声，不要刺耳',
      '复古街机的得分音，两音上行',
      '拾起物品时的一声轻脆，带一点回响'
    ]
  };
  var ACTIONS=[
    {id:'attack',name:'普通攻击',live:true,prompt:POOL.attack[0],pool:POOL.attack},
    {id:'hit',name:'受击',live:true,prompt:POOL.hit[0],pool:POOL.hit},
    {id:'jump',name:'跳跃',live:true,prompt:POOL.jump[0],pool:POOL.jump},
    {id:'pickup',name:'拾取',live:true,prompt:POOL.pickup[0],pool:POOL.pickup}
  ];
  var NAMES={
    attack:['快速锐利','厚重冲击','金属碰撞','复古街机'],
    hit:['短促刺痛','沉闷重击','金属震颤','复古受创'],
    jump:['轻盈起跳','厚重蹬地','风声上扬','复古弹跳'],
    pickup:['清脆金币','柔和拾取','金属轻响','复古得分']
  };
  var TAGS=['短促 · 清脆','低沉 · 有重量','明亮 · 金属感','电子 · 复古'];
  var KNOBS=[
    {k:'force',label:'力度',opts:['轻','中','重']},
    {k:'tone',label:'质感',opts:['脆','闷','金属']},
    {k:'length',label:'长短',opts:['短','中','长']}
  ];

  var S={actor:'warrior',custom:null,action:'attack',style:{force:1,tone:0,length:1},hp:100,dmg:0,lastDur:100,candCount:{},playingAction:'attack',playingBuf:null,cache:{},
         phase:'empty',cands:[],sel:null,saved:{},versions:[],err:null,timer:null,doneTimer:null,raf:null};

  var $=function(id){return document.getElementById(id)};
  function act(){for(var i=0;i<ACTIONS.length;i++) if(ACTIONS[i].id===S.action) return ACTIONS[i];}
  function live(){return act().live;}
  function el(t,c,h){var n=document.createElement(t); if(c)n.className=c; if(h!=null)n.innerHTML=h; return n;}

  function peaksSvg(pk){
    var w=232,h=18,out='',bars=pk.length;
    for(var i=0;i<bars;i++){
      var v=Math.max(0.04,Math.min(1,pk[i]*1.15)), bh=v*(h-3);
      out+='<rect x="'+(i*w/bars).toFixed(1)+'" y="'+((h-bh)/2).toFixed(1)+'" width="'+Math.max(w/bars-0.7,0.6).toFixed(1)+'" height="'+bh.toFixed(1)+'" fill="#E9EDF3"/>';
    }
    return '<svg viewBox="0 0 '+w+' '+h+'" preserveAspectRatio="none" shape-rendering="crispEdges" aria-hidden="true">'+out+'</svg>';
  }

  function build(){
    S.cands=[]; S.candCount[S.action]=true;
    for(var i=0;i<4;i++){
      var a=AE.make(i,S.style,promptText(),S.action);
      S.cands.push({no:('0'+(i+1)).slice(-2),name:NAMES[S.action][i],tag:TAGS[i],
                    buf:a.buf,wave:peaksSvg(a.peaks),dur:a.durMs,saved:false});
    }
    S.sel=null;
  }

  function render(){ renderLeft(); renderStage(); renderAsk(); renderRail(); renderPack(); }

  function renderLeft(){
    var cur=null;
    for(var i=0;i<ACTORS.length;i++) if(ACTORS[i].id===S.actor) cur=ACTORS[i];
    var av=$('whoAv');
    av.innerHTML=S.custom?'<img src="'+S.custom+'" alt="">':SPR[S.actor];
    $('whoNm').textContent=S.custom?'自定义角色':(cur?cur.name:'战士');

    var box=$('chars'); box.innerHTML='';
    box.hidden=(ACTORS.length<2 && !S.custom);
    ACTORS.forEach(function(a){
      var b=el('button','ch'+(S.actor===a.id?' is-on':''),SPR[a.id]);
      b.type='button'; b.title=a.name; b.onclick=function(){stopLoop();clearT();clearSlash();$('world').classList.remove('is-pan');$('actor').classList.remove('is-run','is-attack','is-windup');S.actor=a.id;S.custom=null;render();};
      box.appendChild(b);
    });
    if(S.custom){
      var c=el('button','ch is-on','<img src="'+S.custom+'" alt="" style="width:100%;height:100%;object-fit:contain;image-rendering:pixelated">');
      c.type='button'; box.appendChild(c);
    }

    var ab=$('acts'); ab.innerHTML='';
    ACTIONS.forEach(function(a){
      var st=S.saved[a.id]?'<span class="act-done">✓</span>'
            :((S.cands.length&&S.action===a.id)||S.candCount[a.id]?'<span class="act-todo">未保存</span>'
            :'<span class="act-todo">尚未生成</span>');
      var mark=st;
      var b=el('button','act'+(S.action===a.id?' is-on':''),a.name+mark+(a.live?'':'　·未接'));
      b.type='button'; b.onclick=function(){selectAction(a.id);};
      ab.appendChild(b);
    });
  }

  function renderStage(){
    var a=act();
    $('stageTag').textContent='像素地牢 · 战斗场景';
    var hs=''; for(var q=0;q<12;q++) hs+='<b></b>';
    $('actor').innerHTML=(S.custom?'<img src="'+S.custom+'" alt="">':SPR[S.actor])+'<span class="hero-hp">'+hs+'</span>';
    renderHeroHp();
    var segs='';
    for(var k=0;k<12;k++) segs+='<b></b>';
    $('enemy').innerHTML=SPR.enemy+'<span class="hp">'+segs+'</span>';
    renderHp();
    $('enemy').style.display=(S.action==='attack'||S.action==='hit')?'grid':'none';
  }

  function renderAsk(){
    var a=act(), on=live();
    $('askHd').textContent=!on?'这个动作还没接声音':
      (S.phase==='empty'?'你想让这次'+a.name+'听起来怎样？':'还想让它有什么变化？');
    $('askTip').textContent=!on?'这一阶段只接了战士的普通攻击，其他动作下一阶段接。':
      (S.phase==='empty'?'说听感就行。空着也能生成，会按框里这句来。':'基于当前选中的「'+(S.sel!=null?S.cands[S.sel].name:'候选')+'」调整，原版本会保留。');
    var btn=$('genBtn');
    btn.disabled=(!on)||S.phase==='generating';
    btn.textContent=!on?'暂未接入':(S.phase==='generating'?'生成中…':(S.phase==='empty'?'生成 4 个候选':'重新生成 4 个候选'));
    $('alert').hidden=(S.phase!=='error');
    if(S.phase==='error'){$('alertText').textContent=S.err||'生成失败';}
  }

  function renderRail(){
    var box=$('cands'); box.innerHTML='';
    $('candCount').textContent=!live()?'—':(S.phase==='generating'?'生成中':(S.cands.length?S.cands.length+' 个':'待生成'));

    if(!live()){
      var tip=el('p','rail-note','这个动作还没接声音，先在普通攻击里听。');
      box.appendChild(tip);
    } else if(S.phase==='generating'){
      for(var k=0;k<4;k++) box.appendChild(el('div','cand-skel','<div class="skel-line"></div>'));
    } else if(S.cands.length){
      S.cands.forEach(function(c,i){
        var d=el('div','cand'+(S.sel===i?' is-on':''));
        var playing=(S.sel===i && B.playing);
        d.innerHTML='<div><div class="cand-hd"><span class="cand-no">'+c.no+'</span>'+
          '<span class="cand-nm">'+c.name+'</span><span class="cand-tg">'+c.tag+'</span></div>'+
          '<div class="wv">'+c.wave+'</div></div>'+
          '<span class="cand-play'+(playing?' is-playing':'')+'"><i></i></span>'+
          (c.saved?'<span class="cand-badge">已保存</span>':'');
        d.onclick=function(){select(i);};
        box.appendChild(d);
      });
    } else {
      for(var j=1;j<=4;j++){
        var e=el('div','cand is-empty');
        e.innerHTML='<div><div class="cand-hd"><span class="cand-no">0'+j+'</span>'+
          '<span class="cand-nm">待生成</span></div><div class="wv"><span class="slot-line"></span></div></div>';
        box.appendChild(e);
      }
    }

    var note=$('railNote');
    note.hidden=!!S.cands.length || !live();
    note.textContent='生成后可以逐条试听，点卡片任意位置就能听。';

    $('more').hidden=!S.cands.length || S.phase==='generating';
    var sb=$('saveBtn');
    var done=!!S.saved[S.action];
    sb.disabled=(S.sel==null)||S.phase==='generating';
    sb.classList.toggle('is-done', done);
    if(!S.doneTimer) sb.textContent=done?'已保存 ✓':'保存这一版';
    var dl=$('dlBtn');
    dl.disabled=(S.sel==null)||S.phase==='generating';
  }

  function renderPack(){
    var n=Object.keys(S.saved).length;
    $('packNode').innerHTML='像素地牢 · 战斗场景　<b>'+n+' / 4</b>';
    var rows=$('vlogRows'); rows.innerHTML='';
    var vs=S.versions.slice().reverse();
    if(!vs.length){
      rows.innerHTML='<div class="vrow"><span class="vno">—</span><span class="vnm">还没有保存过</span><span class="vcur"></span></div>';
    } else {
      vs.slice(0,3).forEach(function(v,i){
        var r=el('div','vrow'+(i===0?' now':''));
        r.innerHTML='<span class="vno">v'+v.v+'</span><span class="vnm">'+v.name+'</span>'+
          '<span class="'+(i===0?'vcur':'vback')+'">'+(i===0?'当前':'回到')+'</span>';
        if(i!==0){r.lastChild.onclick=(function(vv){return function(){restore(vv);};})(v);}
        rows.appendChild(r);
      });
    }
    $('vlogAction').textContent=act().name;
    /* 四个动作都存了才出现导出，没凑齐时整个按钮不显示 */
    var ex=$('exportBtn');
    ex.hidden=(n<4);
    ex.disabled=(n<4);
  }

  function selectAction(id){
    if(id===S.action) return;                    /* 点当前动作不重置 */
    S.cache[S.action]={cands:S.cands,sel:S.sel,phase:S.phase};
    S.action=id; S.err=null;                     /* 切动作不打断战斗 */
    var memo=S.cache[id];
    if(memo && memo.cands && memo.cands.length){
      S.cands=memo.cands; S.sel=memo.sel; S.phase=memo.phase;
    } else if(S.saved[id]){
      var sv=S.saved[id];
      S.cands=[{no:'01',name:sv.name,tag:sv.tag,buf:sv.buf,wave:sv.wave,dur:sv.dur,saved:true}];
      S.sel=0; S.phase='ready';
    } else { S.cands=[]; S.sel=null; S.phase='empty'; }
    $('prompt').value=''; $('prompt').classList.remove('is-err'); $('fieldErr').hidden=true;
    render();
  }


  /* 像素数字，3x5 字模 */
  var FONT={'0':['111','101','101','101','111'],'1':['010','110','010','010','111'],
            '2':['111','001','111','100','111'],'3':['111','001','111','001','111'],
            '4':['101','101','111','001','001'],'5':['111','100','111','001','111'],
            '6':['111','100','111','101','111'],'7':['111','001','001','010','010'],
            '8':['111','101','111','101','111'],'9':['111','101','111','001','111'],
            '-':['000','000','111','000','000']};
  function digitsSvg(str,dot,color){
    var w=str.length*4-1;
    function pass(color,ox,oy){
      var out='';
      for(var i=0;i<str.length;i++){
        var m=FONT[str[i]]; if(!m) continue;
        for(var y=0;y<5;y++) for(var x=0;x<3;x++)
          if(m[y][x]==='1') out+='<rect x="'+(i*4+x+ox)+'" y="'+(y+oy)+'" width="1" height="1" fill="'+color+'"/>';
      }
      return out;
    }
    return '<svg width="'+((w+1)*dot)+'" height="'+(6*dot)+'" viewBox="0 0 '+(w+1)+' 6" shape-rendering="crispEdges">'+
           pass('rgba(8,9,11,.85)',1,1)+pass(color||'#FFE9A8',0,0)+'</svg>';
  }

  var TMR=[];
  function T(ms,fn){ TMR.push(setTimeout(fn,ms)); }
  function clearT(){ for(var i=0;i<TMR.length;i++) clearTimeout(TMR[i]); TMR.length=0; }


  function spawnSparks(){
    var fx=$('fx');
    for(var i=0;i<9;i++){
      var s=document.createElement('span'); s.className='spark';
      var ang=-Math.PI*0.9+Math.random()*Math.PI*0.7, dist=18+Math.random()*30;
      s.style.left='772px'; s.style.top='212px';
      s.style.setProperty('--dx', Math.cos(ang)*dist+'px');
      s.style.setProperty('--dy', Math.sin(ang)*dist+'px');
      s.style.animationDelay=(i*8)+'ms';
      fx.appendChild(s);
    }
  }

  /* ---------- 镜头 ---------- */
  var CAM={x:204,target:204};
  var VIEW=640, TILE=1080, GROUND=48;
  function wrap(v){ var m=((v%TILE)+TILE)%TILE; return -m; }
  function applyCamera(){
    var tiles=document.querySelectorAll('.layer .tiles');
    for(var i=0;i<tiles.length;i++){
      var layer=tiles[i].closest('.layer');
      var f=parseFloat(layer.getAttribute('data-fx'));
      tiles[i].style.transform='translateX('+wrap(CAM.x*f)+'px)';
    }
    $('entities').style.transform='translateX('+(-CAM.x)+'px)';
  }
  var RAF=0;
  function tick(){
    var d=CAM.target-CAM.x;
    if(Math.abs(d)<0.4){ CAM.x=CAM.target; applyCamera(); RAF=0; return; }
    CAM.x += d*0.22; applyCamera(); RAF=requestAnimationFrame(tick);
  }
  function ensureTick(){ if(!RAF) RAF=requestAnimationFrame(tick); }

  /* ---------- 战斗状态 ---------- */
  var B={heroX:420, foeX:700, hp:120, max:120, heroHp:120, heroMax:120, playing:false, token:0, busy:false, kills:0};
  var DMG=40;                     /* 120 血，三下打死 */
  var GAP=280;                    /* 初始间距与击杀后的生成间距；击退距离见 KNOCK_DISTANCE_PX */
  var ROUND=2000;                 /* 两次命中之间的间隔 */

  function setHero(x){
    B.heroX=x;
    $('actor').style.left=x+'px';
    CAM.target=x+72-VIEW*0.45;
    ensureTick();
  }
  function setFoe(x){
    B.foeX=x;
    $('enemy').style.left=x+'px';
  }
  /* ---------- 几何：全部用 CSS px，锚点仍是容器左边缘 ---------- */
  var BOX={
    containerWidth:144,     /* 外层容器宽，锚点在容器水平中心 */
    bodyWidth:48,           /* bodyBox 宽 */
    bodyHeight:48,          /* bodyBox 高 */
    hurtWidth:48,           /* hurtBox 宽，box 模式与 bodyBox 一致 */
    hurtHeight:48,
    attackReach:32          /* attackBox 从身体外缘往外延伸的距离 */
  };
  var BODY_OFFSET_X=(BOX.containerWidth-BOX.bodyWidth)/2;  /* 48 */
  var GROUND_OFFSET=48;      /* 容器底边距舞台底部，对应 CSS 的 bottom:48px */
  var CONTACT_Y=310;         /* 命中特效纵向落点，本轮沿用原值 */
  var FACE_RIGHT=1, FACE_LEFT=-1;
  var HERO_DMG=20;
  var KNOCK_DISTANCE_PX=164; /* 原 GAP-116，击退距离保持不变 */

  function stageH(){ return $('stage').clientHeight || 360; }
  function baseY(){ return stageH()-GROUND_OFFSET; }

  function bodyRect(containerLeft){
    var left=containerLeft+BODY_OFFSET_X;
    var bottom=baseY();
    var top=bottom-BOX.bodyHeight;
    return {left:left, top:top, right:left+BOX.bodyWidth, bottom:bottom};
  }
  function hurtRect(containerLeft){
    var b=bodyRect(containerLeft);
    var left=b.left+(BOX.bodyWidth-BOX.hurtWidth)/2;
    return {left:left, top:b.top, right:left+BOX.hurtWidth, bottom:b.top+BOX.hurtHeight};
  }
  function attackRect(containerLeft, facing){
    var b=bodyRect(containerLeft);
    if(facing===FACE_LEFT) return {left:b.left-BOX.attackReach, top:b.top, right:b.left, bottom:b.bottom};
    return {left:b.right, top:b.top, right:b.right+BOX.attackReach, bottom:b.bottom};
  }
  /* AABB：横纵重叠都必须大于 0 */
  function aabbHit(a, b){
    var ox=Math.min(a.right,b.right)-Math.max(a.left,b.left);
    var oy=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top);
    return ox>0 && oy>0;
  }
  function contactX(atk, hurt){
    return (Math.max(atk.left,hurt.left)+Math.min(atk.right,hurt.right))/2;
  }

  /* 停止位置：由几何盒反推容器左边缘 */
  function heroStopLeft(foeLeft){
    var fb=bodyRect(foeLeft);
    return fb.left-BOX.bodyWidth-BODY_OFFSET_X;
  }
  function foeStopLeft(heroLeft){
    var hb=bodyRect(heroLeft);
    return hb.right-BODY_OFFSET_X;
  }

  function renderHeroHp(){
    var box=document.querySelector('#actor .hero-hp');
    if(!box) return;
    var seg=box.children, n=seg.length;
    var lit=Math.ceil(B.heroHp/B.heroMax*n);
    for(var i=0;i<n;i++) seg[i].classList.toggle('off', i>=lit);
  }

  function renderHp(){
    var box=document.querySelector('#enemy .hp');
    if(!box) return;
    var seg=box.children, n=seg.length;
    var lit=Math.ceil(B.hp/B.max*n);
    for(var i=0;i<n;i++) seg[i].classList.toggle('off', i>=lit);
  }

  function walkTo(to, dur, done){
    var from=B.heroX, t0=performance.now(), tok=++B.token;
    $('actor').classList.add('is-walking');
    function step(now){
      if(tok!==B.token || !B.playing){ $('actor').classList.remove('is-walking'); return; }
      var p=Math.min(1,(now-t0)/dur);
      setHero(Math.round(from+(to-from)*p));
      if(p<1) requestAnimationFrame(step);
      else { $('actor').classList.remove('is-walking'); if(done) done(); }
    }
    requestAnimationFrame(step);
  }

  /* ---------- 特效 ---------- */
  function spawnDust(){
    var actor=$('actor');
    for(var i=0;i<4;i++){
      var d=document.createElement('span');
      d.className='dust';
      d.style.left=(20+Math.random()*50)+'%';
      d.style.setProperty('--dx', (-12-Math.random()*14)+'px');
      d.style.animationDelay=(i*26)+'ms';
      actor.appendChild(d);
    }
  }
  /* 刀光已移除，保留空实现，避免调用点报错 */
  function setSlash(){}
  function clearSlash(){}

  /* 命中光闪：小块像素在小怪身上闪两帧，不做刀光轨迹 */
  function spawnImpact(x,y){
    var fx=$('fx'), d=document.createElement('div');
    d.className='impact';
    d.style.left=x+'px'; d.style.top=y+'px';
    fx.appendChild(d);
    setTimeout(function(){ d.remove(); },260);
  }

  function spawnBurst(x,y){
    var fx=$('fx'), b=document.createElement('div');
    b.className='burst'; b.style.left=x+'px'; b.style.top=y+'px';
    [[-1,-1],[1,-1],[-1,1],[1,1],[-1,-0.4],[1,-0.4],[-1,0.4],[1,0.4]].forEach(function(o){
      var i=document.createElement('i');
      i.style.setProperty('--dx',(o[0]*26)+'px');
      i.style.setProperty('--dy',(o[1]*26)+'px');
      b.appendChild(i);
    });
    fx.appendChild(b);
  }
  function spawnSparks(x,y){
    var fx=$('fx');
    for(var i=0;i<9;i++){
      var s=document.createElement('span'); s.className='spark';
      var ang=-Math.PI*0.9+Math.random()*Math.PI*0.7, dist=18+Math.random()*30;
      s.style.left=x+'px'; s.style.top=y+'px';
      s.style.setProperty('--dx', Math.cos(ang)*dist+'px');
      s.style.setProperty('--dy', Math.sin(ang)*dist+'px');
      s.style.animationDelay=(i*8)+'ms';
      fx.appendChild(s);
    }
  }
  function spawnDamage(x,y){
    var fx=$('fx'), d=document.createElement('div');
    d.className='dmg';
    d.style.left=x+'px'; d.style.top=y+'px';
    d.innerHTML=digitsSvg('-'+DMG,6);
    fx.appendChild(d);
  }

  /* ---------- 一次攻击 ---------- */
  function attackCycle(){
    if(!B.playing || B.busy) return;
    if(Date.now() < (B.nextAt||0)) return;
    B.nextAt=Date.now()+2000;   /* 先占位，杜绝同一时刻进两次 */
    B.gen=(B.gen||0)+1;
    var GEN=B.gen;
    if(S.playingAction==='jump'){         /* 跳跃模式：跳过石头，不打任何东西 */
      B.busy=true;
      var rock=$('rock');
      rock.style.left=Math.round(B.heroX+240)+'px';
      walkTo(B.heroX+190, 520, function(){
        var a=$('actor');
        a.classList.add('is-jumping');
        $('stage').classList.add('is-hop');
        walkTo(B.heroX+330, 420, function(){
          a.classList.remove('is-jumping');
          $('stage').classList.remove('is-hop');
          B.nextAt=Date.now()+700;
          B.busy=false;
        });
      });
      return;
    }
    if(S.playingAction==='hit'){          /* 受击模式：只有小怪出手 */
      B.busy=true;
      counterAttack();
      B.nextAt=Date.now()+2000;
      T(1500, function(){ B.busy=false; });   /* 本轮结束，放开闸门 */
      return;
    }
    var actor=$('actor'), en=$('enemy'), st=$('stage');
    B.busy=true;
    var target=heroStopLeft(B.foeX);
    var dist=Math.abs(target-B.heroX);
    var dur=Math.max(320, Math.min(900, dist*2.6));

    walkTo(target, dur, function(){
      if(!B.playing) return;
      actor.classList.add('is-windup');
      T(140, function(){
        if(!B.playing) return;
        actor.classList.remove('is-windup');
        actor.classList.add('is-attack');
        var atk=attackRect(B.heroX, FACE_RIGHT);
        var hurt=hurtRect(B.foeX);
        var onTarget=aabbHit(atk, hurt);
        var cx=contactX(atk, hurt);

        T(110, function(){
          if(onTarget){                       /* 只有命中才结算 */
            spawnImpact(B.foeX+72, 262);
            spawnBurst(cx, CONTACT_Y);
            spawnSparks(cx, CONTACT_Y);
            spawnDamage(B.foeX+72, 196);
            en.classList.add('is-hit','is-hurt','is-flash');
            T(120, function(){ en.classList.remove('is-flash'); });
            st.classList.add('is-shake','is-hit');
            B.hp=Math.max(0,B.hp-DMG);
            renderHp();
            if(S.playingBuf) AE.play(S.playingBuf);
            knockBack();
          }
          if(onTarget && B.hp<=0){
            T(900, function(){ if(B.playing){ B.busy=false; killFoe(); } });
          } else {
            T(1320, function(){
              if(!B.playing) return;
              B.busy=false; attackCycle();
            });
          }
        });

        T(240, function(){ st.classList.remove('is-hit','is-shake'); });
        T(320, function(){ actor.classList.remove('is-attack'); });
        if(onTarget) T(1320, function(){ en.classList.remove('is-hit'); });
      });
    });
  }

  /* 击退：弹回初始距离，分两跳 */
  function knockBack(){
    var en=$('enemy');
    en.classList.add('is-knock');
    var a=B.foeX, back=KNOCK_DISTANCE_PX, half=back/2;
    T(40,  function(){ setFoe(a+half*0.55); });
    T(130, function(){ setFoe(a+half*0.55); });
    T(200, function(){ setFoe(a+half*1.45); });
    T(300, function(){ setFoe(a+back); });
    T(430, function(){ en.classList.remove('is-knock'); });
  }

  /* 怪反击：先走到战士跟前，贴上再打，打完退回原位 */
  function counterAttack(){
    if(B.striking) return;          /* 同一轮只出手一次 */
    B.striking=true;
    var en=$('enemy');
    var from=B.foeX;
    var to=foeStopLeft(B.heroX);   /* 由几何盒反推：小怪身体盒左缘贴住战士身体盒右缘 */
    var i=0, steps=6;
    en.classList.add('is-walking');
    var iv=setInterval(function(){
      if(!B.playing){ clearInterval(iv); en.classList.remove('is-walking'); B.striking=false; return; }
      i++;
      setFoe(from+(to-from)*i/steps);
      if(i>=steps){ clearInterval(iv); setFoe(to); en.classList.remove('is-walking'); strike(); }
    },60);

    function strike(){
      var actor=$('actor'), st=$('stage');
      en.classList.add('is-attack');
      var atk=attackRect(B.foeX, FACE_LEFT);   /* 小怪朝左出手，攻击盒按 facing 镜像 */
      var hurt=hurtRect(B.heroX);
      var onTarget=aabbHit(atk, hurt);
      T(110, function(){
        if(!onTarget) return;                  /* 覆盖不到主角就不结算 */
        actor.classList.add('hit');
        st.classList.add('is-shake');
        B.heroHp=Math.max(0,B.heroHp-HERO_DMG);
        renderHeroHp();
        var d=document.createElement('div');
        d.className='dmg hero';
        d.style.left=(B.heroX+72)+'px';
        d.style.top='210px';
        d.innerHTML=digitsSvg('-'+HERO_DMG,6,'#7FE0A0');
        $('fx').appendChild(d);
        setHero(B.heroX-KNOCK_DISTANCE_PX);
      });
      T(240, function(){ en.classList.remove('is-attack'); st.classList.remove('is-shake'); });
      T(400, function(){ actor.classList.remove('hit'); });
      T(700, function(){ if(B.heroHp<=0){ B.heroHp=B.heroMax; renderHeroHp(); } B.striking=false; });
    }
  }

  function killFoe(){
    B.busy=true;                 /* 换怪期间不接新回合，否则会对着空气打 */
    var en=$('enemy');
    en.classList.add('is-dead');
    T(760, function(){
      if(!B.playing) return;
      B.kills++;
      var nx=B.heroX+GAP;
      walkTo(nx, 900, function(){
        en.classList.remove('is-dead','is-hurt','is-hit','is-flash');
        en.style.visibility='visible';
        setFoe(nx+GAP);
        B.hp=B.max; renderHp();
        B.nextAt=Date.now()+900;
        B.busy=false;
        T(700, function(){ if(B.playing){ B.busy=false; attackCycle(); } });
      });
    });
  }

  function restartBattle(){
    if(S.sel==null) return;
    B.playing=false; B.token++; clearT();
    B.hp=B.max; renderHp();
    $('enemy').classList.remove('is-hurt','is-flash','is-hit','is-knock','is-dead');
    B.playing=true; B.busy=false; renderRail(); attackCycle();
  }

  function updateProps(){
    var r=$('rock'), c=$('coin');
    if(!r) return;
    var act=S.playingAction;
    $('enemy').style.visibility=(act==='attack'||act==='hit')?'visible':'hidden';
    r.style.display=(act==='jump')?'block':'none';
    c.style.display=(act==='pickup')?'block':'none';
    if(act==='jump') r.style.left=Math.round(B.foeX-40)+'px';
    if(act==='pickup') c.style.left=Math.round(B.heroX+260)+'px';
  }

  function startTicker(){
    if(B.tick) return;
    B.tick=setInterval(function(){
      if(!B.playing){ return; }
      updateProps();
      if(!B.busy) attackCycle();
    },200);
  }
  function stopTicker(){ if(B.tick){ clearInterval(B.tick); B.tick=null; } }

  function togglePlay(){
    if(B.playing){
      B.playing=false; B.token++;
      clearT();
      var a=$('actor'); a.classList.remove('is-windup','is-attack');
      $('enemy').classList.remove('is-knock','is-hit');
      $('stage').classList.remove('is-shake','is-hit');
      stopTicker();
      renderRail();
      return;
    }
    if(S.sel==null || !live()) return;
    B.playing=true;
    B.nextAt=0;
    if(!B.engaged){                 /* 开场：小怪在画面外，战士走过去才遇到 */
      B.engaged=true;
      setHero(420);
      setFoe(420+560);
      $('enemy').style.visibility='visible';
      B.hp=B.max; renderHp();
    }
    startTicker();
    renderRail();
    B.busy=false;
    attackCycle();
  }

  function select(i){
    if(S.phase==='generating') return;
    var same=(S.sel===i);
    if(same){ togglePlay(); return; }   /* 点同一条 = 播放/暂停 */
    S.sel=i;
    var c=S.cands[i];
    S.playingAction=S.action;
    S.playingBuf=c?c.buf:null;
    renderStage(); renderRail(); renderAsk();
    if(!B.playing){ togglePlay(); }
  }

  function promptText(){
    var v=$('prompt').value.trim();
    return v || act().prompt;
  }

  function generate(simulateFail){
    if(S.phase==='generating'||!live()) return;
    var p=$('prompt');
    if(!p.value.trim()) p.value=p.placeholder.replace(/……$/,'');
    p.classList.remove('is-err'); $('fieldErr').hidden=true; S.err=null;
    if(simulateFail){ S.phase='error'; S.err='服务没有响应，可能是网络问题。刚才的选择都还在。'; render(); return; }
    S.phase='generating'; render();   /* 生成不打断战斗 */
    clearTimeout(S.timer);
    S.timer=setTimeout(function(){ build(); S.phase='ready'; render(); },900);
  }

  function save(){
    if(S.sel==null) return;
    var c=S.cands[S.sel];
    var v=(S.saved[S.action]?S.saved[S.action].v:0)+1;
    S.saved[S.action]={v:v,name:c.name,tag:c.tag,buf:c.buf,wave:c.wave,dur:c.dur};
    S.versions.push({v:v,name:c.name,action:S.action,buf:c.buf,wave:c.wave,tag:c.tag,dur:c.dur});
    c.saved=true;
    var sb=$('saveBtn'); sb.textContent='已保存 ✓'; sb.disabled=true; sb.classList.add('is-done');
    clearTimeout(S.doneTimer);
    S.doneTimer=setTimeout(function(){S.doneTimer=null;renderRail();},1000);
    renderLeft(); renderRail(); renderPack();
  }

  function restore(v){
    S.action=v.action;
    S.cands=[{no:'01',name:v.name,tag:v.tag,buf:v.buf,wave:v.wave,dur:v.dur,saved:true}];
    S.sel=0; S.phase='ready'; render();
  }

  function renderKnobs(){
    var box=$('knobs'); box.innerHTML='';
    KNOBS.forEach(function(kn){
      var d=el('div','knob');
      d.appendChild(el('span','knob-k',kn.label));
      var seg=el('div','seg');
      kn.opts.forEach(function(o,idx){
        var b=el('button',S.style[kn.k]===idx?'is-on':'',o);
        b.type='button';
        b.onclick=function(){S.style[kn.k]=idx;renderKnobs();regenSoon();};
        seg.appendChild(b);
      });
      d.appendChild(seg); box.appendChild(d);
    });
  }

  function regenSoon(){
    if(!live()||!S.cands.length) return;
    build(); S.sel=null; render();
  }

  $('genBtn').onclick=function(e){ generate(e.shiftKey); };
  $('randBtn').onclick=function(){
    var pool=act().pool||[], cur=$('prompt').value, next=cur, guard=0;
    while(next===cur && pool.length>1 && guard++<20) next=pool[Math.floor(Math.random()*pool.length)];
    $('prompt').value=next;
    $('prompt').classList.remove('is-err'); $('fieldErr').hidden=true;
    $('prompt').focus();
  };
  $('saveBtn').onclick=save;
  $('dlBtn').onclick=function(){
    if(S.sel==null) return;
    var c=S.cands[S.sel];
    AE.download(c.buf,'dungeon_attack_'+c.no+'.wav');
  };
  $('stage').onclick=function(e){ if(e.target.closest('.rail')) return; togglePlay(); };
  $('retryBtn').onclick=function(){S.phase=S.cands.length?'ready':'empty';S.err=null;render();};
  $('moreLike').onclick=function(){
    if(!live()) return;
    S.phase='generating'; render();
    setTimeout(function(){ build(); S.phase='ready'; render(); restartBattle(); },600);
  };
  $('newDir').onclick=function(){
    S.style.force=Math.floor(Math.random()*3);
    S.style.tone=Math.floor(Math.random()*3);
    S.style.length=Math.floor(Math.random()*3);
    renderKnobs(); S.phase='generating'; render();
    setTimeout(function(){ build(); S.phase='ready'; render(); restartBattle(); },600);
  };
  $('uploadBtn').onclick=function(){$('file').click();};
  $('file').onchange=function(e){
    var f=e.target.files[0]; if(!f) return;
    if(!/^image\//.test(f.type)){ fieldErr('只能上传图片文件'); return; }
    if(f.size>5*1024*1024){ fieldErr('图片不要超过 5MB'); return; }
    var r=new FileReader();
    r.onload=function(){S.custom=r.result;S.actor='custom';render();};
    r.readAsDataURL(f); e.target.value='';
  };
  function fieldErr(t){
    var fe=$('fieldErr'); fe.hidden=false; fe.textContent=t;
    setTimeout(function(){fe.hidden=true;},2600);
  }

  window.__GEO={BOX:BOX, bodyRect:bodyRect, hurtRect:hurtRect, attackRect:attackRect, hit:aabbHit,
    heroStopLeft:heroStopLeft, foeStopLeft:foeStopLeft,
    setReach:function(px){ BOX.attackReach=px; },
    state:function(){ return {heroX:B.heroX, foeX:B.foeX, hp:B.hp, heroHp:B.heroHp, baseY:baseY(),
      heroBody:bodyRect(B.heroX), foeBody:bodyRect(B.foeX)}; }};

  renderKnobs(); render(); setHero(420); setFoe(980); $('enemy').style.visibility='hidden'; CAM.x=CAM.target=420+72-VIEW*0.45; applyCamera();
})();
"""

HTML = """<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>音包 · 普通攻击出声版</title>
<link rel="stylesheet" href="../styles/tokens.css">
<link rel="stylesheet" href="../styles/v3.css">
</head>
<body class="mode-__MODE__">

<header class="bar">
  <div class="bar-in">
    <div class="brand">
      <span class="mark"><svg width="15" height="11" viewBox="0 0 15 11" fill="none" aria-hidden="true">
        <path d="M1 5.5h1.4M4 2v7M7 .5v10M10 3v5M13 5.5h1.4" stroke="#E9EDF3" stroke-width="1.3" stroke-linecap="round"/>
      </svg></span>
      音包
    </div>
    <span class="bar-sep"></span>
    <span class="bar-where">普通攻击 · 出声版</span>
    <div class="bar-right">
      <span class="pack" id="packNode">像素地牢 · 战斗场景　<b>0 / 4</b></span>
      <span class="autosave">已自动保存<span class="t">14:36</span></span>
      <button class="btn" type="button" id="exportBtn" disabled aria-disabled="true">导出</button>
    </div>
  </div>
</header>

<div class="shell">

  <aside class="side">
    <h2>角色</h2>
    <div class="who">
      <span class="who-av" id="whoAv"></span>
      <span class="who-nm" id="whoNm">战士</span>
    </div>
    <div class="chars" id="chars"></div>
    <div class="upload">
      <button class="upload-btn" type="button" id="uploadBtn">＋ 上传自己的角色</button>
      <input type="file" id="file" accept="image/*" hidden>
    </div>
    <div class="acts">
      <h2>动作</h2>
      <div id="acts"></div>
    </div>
  </aside>

  <main class="work">
    <div class="stage-wrap" id="stage">
      <div class="layer bg-layer" id="layerBg" data-fx="0.35"><div class="tiles"><i>__BG__</i><i>__BG__</i><i>__BG__</i></div></div>

      <div class="layer mid-layer" id="layerMid" data-fx="1">
        <div class="ground-layer"><div class="tiles" id="groundTiles"><i>__GROUND__</i><i>__GROUND__</i><i>__GROUND__</i></div></div>
        <div class="entities" id="entities">
          <div class="enemy" id="enemy"></div>
          <div class="actor" id="actor"></div>
          <div class="fx" id="fx"></div>
          <div class="prop rock" id="rock"></div>
          <div class="prop coin" id="coin"></div>
        </div>
      </div>

      <div class="layer fg-layer" id="layerFg" data-fx="1.25"><div class="tiles"><i>__FG__</i><i>__FG__</i><i>__FG__</i></div></div>

      <span class="stage-tag" id="stageTag">普通攻击</span>
    </div>

    <div class="ask">
      <div class="ask-hd" id="askHd">你想让这次普通攻击听起来怎样？</div>
      <p class="ask-tip" id="askTip">说听感就行，不用管参数。</p>
      <textarea id="prompt" placeholder="快速、有力量感的金属剑刃攻击，声音不要太沉闷……"></textarea>
      <div class="field-err" id="fieldErr" hidden></div>
      <div class="ask-tools">
        <div class="knobs" id="knobs"></div>
        <button class="ghost" type="button" id="randBtn">随机一句</button>
      </div>
      <button class="btn btn--pri btn--block gen" type="button" id="genBtn">生成 4 个候选</button>
      <div class="alert" id="alert" hidden><span id="alertText"></span><button type="button" id="retryBtn">再试一次</button></div>
    </div>
  </main>

  <aside class="rail">
    <div class="rail-hd"><h2>音效候选</h2><span id="candCount">待生成</span></div>
    <div id="cands"></div>
    <p class="rail-note" id="railNote">生成后可以逐条试听，点卡片任意位置就能听。</p>
    <div class="more" id="more" hidden>
      <button class="btn" type="button" id="moreLike">更多类似</button>
      <button class="btn" type="button" id="newDir">换个方向</button>
    </div>
    <button class="btn btn--block save" type="button" id="saveBtn" disabled>保存这一版</button>
    <button class="btn btn--block" type="button" id="dlBtn" disabled style="margin-top:8px">下载这条 WAV</button>
    <div class="vlog">
      <div class="vlog-hd"><span>版本记录</span><span id="vlogAction">普通攻击</span></div>
      <div id="vlogRows"></div>
    </div>
  </aside>

</div>

<script src="../vendor/jsfxr.js"></script>
<script src="core.js"></script>
<script src="audio-engine.js"></script>
<script>
__JS__
</script>
</body>
</html>
"""

SPR["warrior"]='<img src="assets/warrior.png" alt="战士">'
SPR["mage"]='<img src="assets/mage.png" alt="法师">' 
SPR["enemy"]='<img src="assets/enemy.png" alt="">'
SLASH3="".join(W_SLASH)
out=(HTML.replace("__MODE__",RENDER_MODE).replace("__BG__",W_BG).replace("__GROUND__",W_GROUND).replace("__FG__",W_FG).replace("__SLASH__",SLASH3).replace("__JS__",JS.replace("__SPR__",json.dumps(SPR,ensure_ascii=False))))
open(OUTPUT_PATH,"w",encoding="utf-8").write(out)
print("written",len(out))

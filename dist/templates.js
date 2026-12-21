'use strict';
// As ilustrações usam milímetros, com a origem no centro da etiqueta.
// Só a ilustração vira PNG. Cada linha de texto continua sendo uma camada.
const Templates = (() => {
  function text(value, size, color, y, x=0, bold=true, arc='straight', radius=10) {
    return {type:'text', text:value, size, color, x, y, bold, arc, radius, hidden:false, angle:0};
  }
  function circle(c, x, y, radius, color) {
    c.beginPath();
    c.arc(x,y,radius,0,Math.PI*2);
    c.fillStyle=color;
    c.fill();
  }
  function box(c, x, y, w, h, radius, color) {
    c.beginPath();
    c.roundRect(x,y,w,h,radius);
    c.fillStyle=color;
    c.fill();
  }
  function oval(c, rx, ry, color, width) {
    c.beginPath();
    c.ellipse(0,0,rx,ry,0,0,Math.PI*2);
    c.strokeStyle=color;
    c.lineWidth=width;
    c.stroke();
  }
  function path(c, d, color, width=0) {
    const p=new Path2D(d);
    if (width) {
      c.strokeStyle=color;
      c.lineWidth=width;
      c.stroke(p);
    } else {
      c.fillStyle=color;
      c.fill(p);
    }
  }
  function sparkle(c, x, y, scale, color) {
    c.save();
    c.translate(x,y);
    c.scale(scale,scale);
    path(c,'M0 -1 Q.07 -.1 .82 0 Q.07 .1 0 1 Q-.07 .1 -.82 0 Q-.07 -.1 0 -1',color);
    c.restore();
  }
  function leaf(c, x, y, angle, size, color) {
    c.save();
    c.translate(x,y);
    c.rotate(angle);
    c.scale(size,size);
    path(c,'M0 0 Q-.56 -.53 0 -1 Q.56 -.53 0 0',color);
    c.restore();
  }
  function flower(c, x, y, size, color) {
    c.save();
    c.translate(x,y);
    for (let i=0;i<6;i++) {
      circle(c,0,-size*.61,size*.4,color);
      c.rotate(Math.PI/3);
    }
    circle(c,0,0,size*.36,'#e5a72e');
    c.restore();
  }

  // O texto principal vem por último para já aparecer selecionado em Camadas.
  const designs=[
    {
      name:'Material escolar', shape:'rect', w:62, h:26, radius:3.5,
      bg:'#eef5ff', color:'#3752bd', layers:[
        text('3º ANO  ·  TURMA A',2.9,'#3752bd',4.3,9),
        text('Lia Martins',6.4,'#1d2860',-2,9)
      ],
      draw(c) {
        circle(c,-28,0,16,'#3752bd');
        sparkle(c,-25.4,-5.6,1.7,'#fff5c9');
        sparkle(c,-17,5,1.3,'#fff5c9');
        circle(c,-24.8,1.3,.45,'#b7ddff');
        c.save();
        c.translate(-21,0);
        c.rotate(.55);
        box(c,-2.1,-8,4.2,3,1,'#ff9e94');
        box(c,-2.1,-5.5,4.2,10.5,0,'#ffc746');
        box(c,-.7,-5.5,1.4,10.5,0,'#ffe794');
        box(c,-2.15,-5.9,4.3,1.5,.15,'#fff8e7');
        path(c,'M-2.1 5 L0 9 L2.1 5 Z','#ffecce');
        path(c,'M-.9 7.3 L0 9 L.9 7.3 Z','#192652');
        c.restore();
      }
    },
    {
      name:'Despensa', shape:'circle', w:44, h:44,
      bg:'#fff6de', color:'#a75534', layers:[
        text('D E S P E N S A',2.8,'#99482a',0,0,true,'top',16.1),
        text('Val. 05/2027',3,'#99482a',0,0,false,'bottom',15.6),
        text('Arroz',8.4,'#344c32',.6)
      ],
      draw(c) {
        oval(c,20.4,20.4,'#b16b3c',.6);
        oval(c,19.3,19.3,'#b16b3c',.16);
        path(c,'M-7 7.3 H-1.6 M1.6 7.3 H7','#bf8043',.32);
        for(const side of [-1,1]) {
          sparkle(c,side*16,0,1.6,'#aa5b31');
          c.save();
          c.scale(side,1);
          path(c,'M0 -5.8 Q3.5 -6 6 -9','#486449',.35);
          leaf(c,2,-6.2,.04,3.5,'#789552');
          leaf(c,4.7,-7.8,1.39,3.8,'#75934b');
          leaf(c,4.6,-7.8,.52,4,'#38593c');
          c.restore();
        }
        circle(c,0,7.3,.67,'#99482a');
      }
    },
    {
      name:'Lembrancinha', shape:'oval', w:58, h:36,
      bg:'#fff2ed', color:'#b56d76', layers:[
        text('ANA  &  RUI',2.7,'#8e4c58',5.8),
        text('Com carinho',5.8,'#6a3047',-.75)
      ],
      draw(c) {
        oval(c,26.7,15.7,'#c9807c',.28);
        for (let i=0;i<2;i++) {
          c.rotate(Math.PI);
          path(c,'M-10 -11 Q-6 -9 0 -11 T10 -11','#688165',.32);
          leaf(c,-7,-10.5,-1.26,4.5,'#6f8e79');
          leaf(c,-5,-10.4,-2.11,3.4,'#87a78c');
          leaf(c,5,-11.6,.95,3.8,'#6f8e79');
          leaf(c,7,-11.6,1.77,4.8,'#98af8c');
          flower(c,-3.1,-10.4,2.2,'#f4b494');
          flower(c,.4,-11.5,2.67,'#cb5b6c');
          flower(c,3.5,-10.6,1.65,'#e77e87');
          sparkle(c,22,0,1.45,'#b77b3e');
        }
      }
    },
    {
      name:'Organização', shape:'rect', w:58, h:30, radius:2.5,
      bg:'#f1f9f6', color:'#124645', layers:[
        text('CAIXA  04',3.35,'#ffffff',-10.15,-15),
        text('ARQUIVO  PESSOAL',2.65,'#296360',8,0,false),
        text('Documentos',6.2,'#103e40',.9)
      ],
      draw(c) {
        box(c,-29,-15,58,9.5,0,'#124645');
        box(c,-29,-5.5,58,.85,0,'#69ccb4');
        for(let i=0;i<4;i++)box(c,11+i*3.4,-11.9,2.5,3.3,.42,'#92e3cc');
        path(c,'M-23 8 H-16 M16 8 H23','#71aaa0',.35);
      }
    },
    {
      name:'Aniversário', shape:'circle', w:46, h:46,
      bg:'#ffe1d9', color:'#c26e70', layers:[
        text('F E S T A  D A',2.8,'#813759',0,0,true,'top',17.4),
        text('5 ANOS',3.25,'#9b3e55',11.3),
        text('Cecília',7.25,'#602950',4.2)
      ],
      draw(c) {
        for(let i=0;i<48;i++) {
          c.rotate(2*Math.PI/48);
          circle(c,0,20.6,.48,'#c56962');
        }
        for(const [i,color] of ['#db5154','#f8a836','#fff9e6','#45a398'].entries()){
          c.beginPath();
          c.arc(0,-2,9.1-i*2,Math.PI,2*Math.PI);
          c.lineWidth=2.1;
          c.strokeStyle=color;
          c.stroke();
        }
        for(const side of [-1,1]) {
          circle(c,6.3*side,-2.3,2.1,'#fffdf6');
          circle(c,9.4*side,-2,1.6,'#fffdf6');
          sparkle(c,13.3*side,-7.6,2.2,'#d15a59');
          sparkle(c,10.1*side,11.4,1.8,'#ec9b33');
        }
      }
    },
    {
      name:'Geleia caseira', shape:'rect', w:54, h:38, radius:3,
      bg:'#fff9ed', color:'#a63840', layers:[
        text('GELEIA CASEIRA',2.7,'#a13739',-3.5),
        text('Feita com amor',2.8,'#80534a',10.7,0,false),
        text('Morango',7.1,'#822133',3.25)
      ],
      draw(c) {
        for (let x=-26;x<=26;x+=4)box(c,x-1,-19,2,38,0,'#d8444638');
        for (let y=-18;y<=18;y+=4)box(c,-27,y-1,54,2,0,'#d8444638');
        box(c,-23.9,-15.9,47.8,31.8,2.4,'#fff9ed');
        c.beginPath();
        c.roundRect(-23.2,-15.2,46.4,30.4,2);
        c.strokeStyle='#b5424d';
        c.lineWidth=.22;
        c.stroke();
        path(c,'M0 -7 C-7 -11 -3.5 -14 0 -12.5 C3.5 -14 7 -11 0 -7','#da3442');
        for(const a of [-1.25,0,1.25])leaf(c,0,-12,a,2.4,'#456e41');
        for(const x of [-1.5,0,1.5])circle(c,x,-10.7,.28,'#ffedb4');
        for(const x of [-.7,.7])circle(c,x,-9.4,.25,'#ffedb4');
        path(c,'M-16 -10 H-6 M6 -10 H16','#ba625b',.23);
      }
    },
    {
      name:'Biblioteca', shape:'rect', w:40, h:50, radius:2,
      bg:'#172b4c', color:'#172b4c', layers:[
        text('DA BIBLIOTECA DE',2.5,'#f6d198',-.1),
        text('João Lima',5.65,'#fff6d8',7.2)
      ],
      draw(c) {
        c.beginPath();
        c.roundRect(-18,-23,36,46,1);
        c.lineWidth=.37;
        c.strokeStyle='#eaba75';
        c.stroke();
        for (const [x,y,r] of [[-10,-9,1.2],[-8,-17,1.7],[8,-8,1.5],[3,-15,1.1],[10,-14,.75]])
          sparkle(c,x,y,r,'#ffdf97');
        path(c,'M.6 -19 A6.8 6.8 0 1 0 6.5 -9 A6.6 6.6 0 0 1 .6 -19','#ffdb91');
        path(c,'M-11 16 H-3 M3 16 H11','#eaba75',.35);
        sparkle(c,0,16,2.6,'#ffdc97');
      }
    },
    {
      name:'Horta', shape:'rect', w:52, h:24, radius:5,
      bg:'#eaf3d2', color:'#47663a', layers:[
        text('SOL PLENO',2.65,'#406836',4,7.5),
        text('Manjericão',5,'#234528',-1.8,7.5)
      ],
      draw(c) {
        circle(c,-15.8,0,8.35,'#fdfbe9');
        path(c,'M-17 5.7 Q-14 -1 -17 -5','#2a5e3d',.45);
        leaf(c,-15.7,3.5,-1.15,6.4,'#729d45');
        leaf(c,-16.4,4.4,.94,7.4,'#35703b');
        leaf(c,-15.8,.1,-.83,6.5,'#3c783c');
        leaf(c,-15.6,1,.72,6.5,'#6b9744');
        leaf(c,-16.3,-2,.23,5,'#255c3a');
      }
    }
  ];

  function illustration(design, density) {
    const canvas=surface(design.w*density,design.h*density);
    const ctx=canvas.getContext('2d');
    ctx.translate(canvas.width/2,canvas.height/2);
    ctx.scale(density,density);
    design.draw(ctx);
    return canvas;
  }
  function makeProject(d, src) {
    const p=blankProject();
    const {name,w,h,bg,shape,color,radius=0}=d;
    Object.assign(p,{name,w,h,bg,shape,color,radius,mx:5,my:5,gx:2,gy:2});
    Object.assign(p.arts[0],{file:name+'.png',src,layers:Layers.validate(d.layers)});
    p.arts[0].qty=layout(p).per;
    return p;
  }
  function preview(d) {
    const density=Math.ceil(330/Math.max(d.w,d.h));
    const label=surface(d.w*density,d.h*density);
    const project=makeProject(d,blankImage);
    paintLabel(label,layout(project),{...project,...project.arts[0]},illustration(d,density));
    label.setAttribute('aria-hidden','true');
    return label;
  }
  async function create(d, dialog) {
    if (dialog.hasAttribute('aria-busy')) return;
    const message=dialog.querySelector('[role="status"]');
    dialog.setAttribute('aria-busy','true');
    message.textContent='Criando projeto…';
    try {
      const src=illustration(d,24).toDataURL('image/png');
      const project=readSaved({matriz:3,project:makeProject(d,src)});
      if (await Library.start(project)) {
        dialog.close();
        changeTab('layers');
      } else message.textContent='Seu projeto atual continua aberto.';
    } catch {
      message.textContent='Não foi possível abrir este modelo. Tente novamente.';
    } finally {
      dialog.removeAttribute('aria-busy');
    }
  }
  function open() {
    if ($('templateGallery')) return;
    const dialog=document.createElement('dialog');
    dialog.id='templateGallery';
    dialog.setAttribute('aria-labelledby','templateTitle');
    dialog.innerHTML='<div class="title"><h2 id="templateTitle">Modelos prontos</h2>'+
      '<button aria-label="Fechar modelos" autofocus>×</button></div>'+
      '<p role="status">Escolha um modelo para criar um novo projeto. Personalize os textos em <strong>Camadas</strong>.</p>'+
      '<div class="tpl-grid"></div>';
    const close=dialog.querySelector('button'), list=dialog.querySelector('.tpl-grid');
    close.onclick=()=>{if (!dialog.hasAttribute('aria-busy')) dialog.close()};
    dialog.oncancel=e=>{if(dialog.hasAttribute('aria-busy'))e.preventDefault()};
    dialog.onclose=()=>dialog.remove();
    for(const d of designs) {
      const button=document.createElement('button');
      button.innerHTML='<span class="tpl-art"></span><strong></strong><small></small>';
      button.querySelector('strong').textContent=d.name;
      button.querySelector('small').textContent=(d.shape==='circle'?'Ø '+d.w:d.w+' × '+d.h)+' mm';
      button.onclick=()=>create(d,dialog);
      list.append(button);
    }
    document.body.append(dialog);
    dialog.showModal();
    fontsLoaded.then(()=>{
      if (!dialog.open) return;
      designs.forEach((d,i)=>list.children[i].firstChild.append(preview(d)));
    });
  }
  return {open};
})();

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


  const lettering=(font,...args)=>({...text(...args),font});
  function orbit(c,x,y,r,body,ring){
    c.save();
    c.translate(x,y);c.rotate(-.38);
    c.beginPath();c.ellipse(0,0,r*1.58,r*.37,0,0,2*Math.PI);
    c.strokeStyle=ring;c.lineWidth=r*.14;c.stroke();
    circle(c,0,0,r,body);
    c.beginPath();c.ellipse(0,0,r*1.58,r*.37,0,0,Math.PI);c.stroke();
    circle(c,-r*.36,-r*.53,r*.17,'#ffffff55');
    circle(c,-r*.04,-r*.7,r*.077,'#ffffff55');
    c.restore();
  }
  function bouquet(c,x,y,k){
    c.save();c.translate(x,y);c.scale(k,k);
    path(c,'M-11 1 Q-2 -3 11 1','#477452',.32);
    for(const sign of [1,-1]){
      leaf(c,8*sign,.1,sign*1,5,'#77955a');
      leaf(c,5*sign,-.5,sign*2.13,4,'#51927a');
    }
    flower(c,-4,-1,2.6,'#ef916d');flower(c,4,-.6,2.6,'#e6786c');flower(c,0,0,3.7,'#c93959');
    c.restore();
  }
  function frame(c,w,h,r,color,width){
    c.beginPath();c.roundRect(-w/2,-h/2,w,h,r);
    c.strokeStyle=color;c.lineWidth=width;c.stroke();
  }
  const categories=['Etiquetas','Adesivos','Escolar','Festas','Cartões','Organização'];
  const kind=['Escolar','Organização','Festas','Organização','Festas','Etiquetas','Escolar','Etiquetas'];
  designs.forEach((d,i)=>d.category=kind[i]);
  // As figurinhas deixam a área ao redor da ilustração transparente para o recorte.
  const sticker={category:'Adesivos',shape:'rect',w:54,h:50,bg:'#ffffff',color:'#78738c',sticker:1.5};
  designs.push(
    {
      ...sticker,name:'Clube do gato',
      layers:[text('CLUBE DO',2.3,'#ffdbb1',5),lettering('Fredoka','Mingau',6.2,'#fff4de',10)],
      draw(c) {
        const navy='#28284c';
        path(c,'M-17 -9 Q-22 -24 -17 -20 L-7 -14 Q0 -16 7 -14 L17 -20 Q22 -24 17 -9 C30 8 12 19 0 19 C-12 19 -30 8 -17 -9',navy);
        for(const side of [-1,1]){
          c.save();c.scale(side,1);
          path(c,'M11 -13 L17 -16.5 L16 -10 Z','#f69094');
          circle(c,7,-5.7,2.1,'#f9de94');circle(c,7.2,-5.6,1.32,navy);
          circle(c,7.7,-6,.47,'#ffffff');
          circle(c,11,-1.3,1.7,'#d87587');
          path(c,'M14 -3 L19 -4 M14 -1 L19 -.7 M0 -2 Q2 1 4 -1.3','#ffdfc3',.38);
          c.restore();
        }
        path(c,'M-1.5 -3.7 Q0 -4.5 1.5 -3.7 L0 -2 Z','#ffa8a0');
      }
    },
    {
      ...sticker,name:'Sol de bolso',
      layers:[text('TODO DIA',2.3,'#884335',7.6),lettering('Fredoka','Brilhe!',5.6,'#673727',2.5)],
      draw(c){
        c.fillStyle='#f18c36';
        c.beginPath();
        for(let i=0;i<36;i++){
          const a=i*Math.PI/18,r=i%2?16:21.5;
          c.lineTo(r*Math.cos(a),r*Math.sin(a));
        }
        c.closePath();c.fill();
        circle(c,0,0,15,'#ffdf5d');
        for(const side of [-1,1]){
          circle(c,side*4,-7.4,.9,'#713e28');
          circle(c,side*7.4,-5.2,1.9,'#f6a65f');
        }
        path(c,'M-2.2 -5 Q0 -1.9 2.2 -5','#703925',.59);
      }
    },
    {
      ...sticker,name:'Viagem espacial',
      layers:[text('AO INFINITO',2.35,'#c6daff',10.9),lettering('Limelight','VAMOS',4.45,'#ffffff',6.4,0,false)],
      draw(c){
        circle(c,0,0,18.2,'#30317a');
        orbit(c,0,-5.8,7.8,'#8f89fa','#ffe99d');
        for(const [x,y] of [[-17,-11],[14,-4],[16,6],[-14,3],[8,-15]])sparkle(c,x,y,2,'#ffdb81');
      }
    },
    {
      ...sticker,name:'De coração',
      layers:[text('PRA VOCÊ',2.5,'#fff3cb',4.4),lettering('Dancing','Amor',8.3,'#ffffff',-2)],
      draw(c){
        path(c,'M0 19 C-38 -4 -16 -28 0 -13 C16 -28 38 -4 0 19','#d54465');
        path(c,'M-16 -8 Q-13 -16 -6 -13','#ff8f91',1.3);
        sparkle(c,13,-5,2,'#ffe49b');sparkle(c,-11,4,1.3,'#ffe49b');
      }
    },
    {
      category:'Cartões',name:'Cartão de visita',shape:'rect',w:90,h:50,
      bg:'#f8f4e7',color:'#315754',layers:[
        text('DESIGN E ILUSTRAÇÃO',2.45,'#945335',-2,13),
        text('contato@exemplo.com',3.2,'#274b48',8,13,false),
        text('@seu.perfil',3.2,'#274b48',13,13,false),
        lettering('Cormorant','Mara Silva',9,'#214744',-10,13)
      ],
      draw(c){
        box(c,-45,-25,27,50,0,'#184d48');
        circle(c,-31.5,0,9.8,'#255e56');
        for(let i=0;i<10;i++){
          c.save();c.translate(-31.5,0);c.rotate(i*Math.PI/5);
          leaf(c,0,0,0,8.2,i%2?'#efc586':'#fff4ce');c.restore();
        }
        circle(c,-31.5,0,2.7,'#184d48');circle(c,-31.5,0,1.7,'#ffcb7e');
        path(c,'M-3 2 H29','#cd905f',.4);
      }
    },
    {
      category:'Cartões',name:'Agradecimento',shape:'rect',w:85,h:50,radius:2,
      bg:'#fff5ed',color:'#a94f64',layers:[
        text('POR FAZER PARTE DESSE DIA',2.8,'#943d57',6.5),
        lettering('Dancing','Muito obrigada!',9,'#963451',-2)
      ],
      draw(c){
        frame(c,79,44,1.6,'#cb8779',.35);
        bouquet(c,0,-14,1.2);bouquet(c,0,15,.85);
        for(const side of [-1,1]){sparkle(c,side*33,0,2.6,'#ad7843');sparkle(c,side*30,3,.96,'#ad7843')}
      }
    },
    {
      category:'Cartões',name:'Tag de presente',shape:'rect',w:46,h:72,radius:5,
      bg:'#e9f4ef',color:'#366f5d',layers:[
        text('DE  ·  AMANDA',2.7,'#33735e',17),text('PARA  ·  PEDRO',2.7,'#33735e',22),
        lettering('Dancing','Para você',7.7,'#173f37',6)
      ],
      draw(c){
        frame(c,40,66,3,'#57927f',.34);
        circle(c,0,-28,2.5,'#b18750');circle(c,0,-28,1.5,'#fffef7');
        box(c,-9,-13,18,10,1.3,'#bf5d52');
        box(c,-10,-15,20,3.7,.72,'#e27e62');
        box(c,-1.4,-15,2.8,12,0,'#ffd179');
        path(c,'M0 -15 Q-12 -16 -6 -20 Q-3 -22 0 -15 Q3 -22 6 -20 Q12 -16 0 -15','#e7a23d',1.4);
        for(const s of [-1,1])sparkle(c,s*13,-15,1.9,'#bd8544');
      }
    },
    {
      category:'Cartões',name:'Lugar à mesa',shape:'rect',w:90,h:40,
      bg:'#222746',color:'#92714e',layers:[
        text('M E S A   0 3',2.9,'#f8d9ab',8.2),
        lettering('Cormorant','Beatriz Alves',9,'#fff3dd',-2.5)
      ],
      draw(c){
        frame(c,84,34,0,'#cfad76',.42);frame(c,82,32,0,'#cfad76',.15);
        for(const side of [-1,1]){
          path(c,'M-31 8 H-15 M15 8 H31','#cfad76',.24);
          sparkle(c,side*33,8,1.35,'#f0cc85');
          sparkle(c,side*6,-11,.85,'#f0cc85');
        }
        sparkle(c,0,-11,2,'#f0cc85');
      }
    },
    {
      category:'Escolar',name:'Lápis e canetas',shape:'rect',w:50,h:12,radius:2,
      bg:'#fff8dc',color:'#884e26',layers:[
        text('2º B',2.5,'#fffef9',0,17),lettering('Fredoka','Nina Costa',4.1,'#884029',0,-2)
      ],
      draw(c){
        box(c,11,-6,14,12,0,'#c64d3c');
        flower(c,-19,0,3.8,'#f68162');
        circle(c,-19,0,1.24,'#fff8dc');
      }
    },
    {
      category:'Etiquetas',name:'Casa de chá',shape:'circle',w:48,h:48,
      bg:'#f6f3da', color:'#496738',layers:[
        text('INFUSÃO',2.65,'#95562a',9.6),lettering('Cormorant','Camomila',7.8,'#375536',2.3)
      ],
      draw(c){
        oval(c,21.6,21.6,'#779057',.42);oval(c,20.4,20.4,'#779057',.21);
        for(const side of [-1,1]){
          leaf(c,side*3,-8,side*1.09,8,'#749d52');
          leaf(c,side*2,-6.6,side*1.83,6,'#a0b560');
        }
        flower(c,0,-10.2,4.9,'#ffffff');circle(c,0,-10.2,1.9,'#eda938');
        sparkle(c,0,14.7,1.6,'#b58745');
      }
    },
    {
      category:'Festas',name:'Convite de festa',shape:'rect',w:80,h:110,radius:4,
      bg:'#fff6dd',color:'#85485d',layers:[
        text('VENHA FESTEJAR!',4,'#934430',-14),
        text('SÁBADO  ·  18 DE MAIO',3.6,'#704656',11),
        text('ÀS 15 HORAS',3.6,'#704656',18),
        text('Rua das Flores, 123',4,'#704656',31,0,false),
        lettering('Fredoka','Bia faz 6!',10,'#ac4349',-1)
      ],
      draw(c){
        frame(c,74,104,3,'#cf6457',.56);
        for(const [x,y,ink] of [[-16,-31,'#ef7966'],[15,-30,'#4f998c'],[0,-36,'#f9b538']]){
          path(c,'M'+x+' '+y+' Q'+(x-1)+' '+(y+8)+' '+(x/2)+' -20','#a38252',.35);
          c.beginPath();c.ellipse(x,y,8,9.7,0,0,Math.PI*2);c.fillStyle=ink;c.fill();
          circle(c,x-2.5,y-4.1,1.5,'#fff5df99');
        }
        for(const side of [-1,1]){
          sparkle(c,side*27,-39,3,'#f2ad48');
          sparkle(c,side*28,-28,1.6,'#9e4056');
        }
        bouquet(c,0,42,1.36);
      }
    },
    {
      category:'Organização',name:'Temperos',shape:'rect',w:34,h:34,radius:2,
      bg:'#d7ebdc',color:'#183d3a',layers:[
        text('T E M P E R O S',2.22,'#24594f',7.5),
        lettering('Cormorant','Alecrim',6.25,'#183d3a',.8)
      ],
      draw(c){
        frame(c,30,30,1.5,'#386e5b',.36);
        path(c,'M-7 -6 Q0 -6 6 -10','#426648',.38);
        for(let i=0;i<5;i++){
          const x=-3.7+i*1.95,y=-6-(i+1)**2*.12;
          leaf(c,x,y,.22,3,'#478565');
          leaf(c,x,y,1.76,3.4,'#669d63');
        }
      }
    }
  );

  const themes=[
    {name:'Arco-íris',bg:'#fff1e2',ink:'#7d3552',line:'#cc7254',accent:'#e59529'},
    {name:'Espaço',bg:'#1d2856',ink:'#fffbea',line:'#9d9bf8',accent:'#ffce64'},
    {name:'Jardim',bg:'#fff5ef',ink:'#863d57',line:'#de777b',accent:'#458364'},
    {name:'Fundo do mar',bg:'#def8f8',ink:'#17496d',line:'#009592',accent:'#df684c'},
    {name:'Dinossauro',bg:'#fff6d7',ink:'#134738',line:'#429061',accent:'#e47438',draw:dinosaur},
    {name:'Borboletas',bg:'#fff0fb',ink:'#632c69',line:'#a05ab6',accent:'#cc842b',draw:butterflies},
    {name:'Futebol',bg:'#073e38',ink:'#f5ffe7',line:'#62daac',accent:'#ffe354',draw:football},
    {name:'Balão de ar quente',bg:'#dff4ff',ink:'#1f4569',line:'#5298b9',accent:'#de5745',draw:balloon}
  ];
  const partyThemes=Object.freeze(themes.map(t=>t.name));

  function dinosaur(c,small){
    const dark='#165347',back='#288666',green='#5eb953';
    // Sol e folhas atrás da cauda.
    circle(c,-8.3,-6,5.8,'#ffce4b');
    if(!small)path(c,'M-14 -6 L-2.6 -6 M-13.4 -4.4 L-3.2 -4.4','#fff6d7',.5);
    for(const [x,y,a,k,col] of [[-12,10,-1,9,back],[-13,9,-.38,7,'#7da635'],[10,10,.85,9,back],[11,10,.15,6,'#83b537']]){
      leaf(c,x,y,a,k,col);
    }
    path(c,'M-17 11 Q-13 9 0 9 Q14 9 17 11 Q15 12.5 0 12.5 Q-14 12.5 -17 11','#b8ce81');
    for(const x of [-5,4])box(c,x,5,4.5,6,1.2,back);
    path(c,'M-13 2 Q-13 -3 -10 -.6 Q-10 -5 -6 -2 Q-4 -7 -2 -3 Q1 -6 2 -3 Q-1 -7 4 -7 Q1 -11 7 -11 L1 2Z','#ec7436');
    path(c,'M-18 -1 Q-14 1 -11 -.4 Q-6 -4 -2 -2.6 Q2 -1 3 -7 C4 -14 13 -14 14 -9 C20 -9 19 -3 15 -2.6 Q12 -2 9 -3 C9 2 11 6 5 8.4 Q-3 11 -10 7 Q-16 5 -18 -1',green);
    path(c,'M9 -3 Q9 0 9 3 Q9 10 -.5 9 Q4 8 5.8 3 Q7 -1 6 -4Z','#d6eb78');
    for(const x of [-9.5,.3]){
      box(c,x,4,4.6,7.8,1.3,green);
      for(const dx of [1.3,2.8])box(c,x+dx,10.6,.9,1.2,.4,'#e6f692');
    }
    for(const [x,y,r] of [[-9,2,1.3],[-5.8,.3,1.1],[-3.1,2,1.5],[-.2,.5,.8]])circle(c,x,y,r,back);
    circle(c,8.3,-8.1,1.12,dark);circle(c,8.6,-8.55,.35,'#fff');
    circle(c,15.8,-6.8,.45,dark);circle(c,7.4,-5.35,1.23,'#f8a071');
    path(c,'M10 -5.5 Q12.6 -3.2 15 -5.3',dark,.64);
  }
  function butterflies(c,small){
    const plum='#652e83',pink='#e64c87',gold='#ffb549';
    for(const sign of [-1,1]){
      c.save();c.scale(sign,1);
      path(c,'M.5 -1 C8 -4 16 -3 12 5 C11 7 10 6 9.7 8 Q9.5 11 6 10.5 Q2 14 .5 2Z',plum);
      path(c,'M1 1 C10 -4 15 0 9 5 Q4 14 1 1','#aa79e3');
      path(c,'M2 2 Q10 -1 7 3 Q5 6 2 2',gold);
      circle(c,7.6,8,1,'#fff4cd');circle(c,10.6,4.8,.7,'#fff4cd');
      path(c,'M0 1 C5 -10 19 -17 17 -8 C16 -5 19 -2 14 0 Q12 4 1 1Z',plum);
      path(c,'M1 .4 C4 -5 16 -15 15 -8 C14 -4 17 3 1 .4',pink);
      path(c,'M2 -.3 Q12 -11 12 -7 Q13 -4 2 -.3 M3 .1 Q12 -4 12 -.9 Q12 .7 3 .1','#ffbd84');
      for(const [x,y,r] of [[13,-10.4,.79],[15.9,-7.9,.69],[15.8,-4.9,.82],[14.4,-2.4,.6]])circle(c,x,y,r,'#fff2cf');
      path(c,'M0 -3 Q1.1 -9 4.2 -9',plum,.55);circle(c,4.2,-9,.82,plum);
      c.restore();
    }
    box(c,-1.09,-3.4,2.18,10,1.09,plum);circle(c,0,-3.9,1.5,plum);
    if(!small)for(const y of [-1.4,.9,3.2])circle(c,0,y,.43,'#fff2cf');
  }
  function football(c,small){
    const navy='#122641';
    for(const [x,y,w,color] of [[-16,-6,11,'#ffe354'],[-19,-1,14,'#fff'],[-15,4,11,'#62daac']])
      box(c,x,y,w,2,1,color);
    c.translate(3,0);c.rotate(.25);
    circle(c,0,0,12.8,'#62daac');circle(c,0,0,12,'#fff');
    c.beginPath();c.arc(0,0,12,0,Math.PI*2);c.clip();
    path(c,'M-12 3 Q3 12 11 -6 L14 11 L0 14 L-11 10','#b9dce5');
    path(c,'M0 -4.45 L4.23 -1.38 L2.61 3.6 L-2.61 3.6 L-4.23 -1.38Z',navy);
    for(let i=0;i<5;i++){
      path(c,'M0 -4 L0 -8.4 M-3.6 -10.2 L-7.1 -9.6 M3.6 -10.2 L7.1 -9.6',navy,small ? .68 : .49);
      path(c,'M0 -7.8 L3.85 -10 L3 -13 L-3 -13 L-3.85 -10Z',navy);
      c.rotate(Math.PI*2/5);
    }
  }
  function cloud(c,x,y,k){
    c.save();c.translate(x,y);c.scale(k,k);
    path(c,'M-6 2 Q-8 -1 -4 -1 C-3 -6 3 -5 3 -2 Q6 -2 6 0 Q9 0 7 2Z','#fff');
    c.restore();
  }
  function balloon(c,small){
    const rope='#884331',red='#e85144',gold='#ffbe41';
    circle(c,-11.5,-7.7,3.7,gold);
    cloud(c,12,-5,.92);cloud(c,-12,-2,1.05);
    path(c,'M-3 5 L-2 10 H2 L3 5',rope,.62);
    box(c,-2.45,9.4,4.9,4,1,rope);box(c,-2.8,9,5.6,1.65,.5,'#d98a3a');
    path(c,'M-3 6 C-16 -5 -8.6 -14 0 -14 C8.6 -14 16 -5 3 6Z',red);
    path(c,'M-2 6 C-12 -8 -4 -14 0 -14 C4 -14 12 -8 2 6Z','#fff3ca');
    path(c,'M-1 6 Q-4 -9 0 -14 Q4 -9 1 6Z',gold);
    path(c,'M-9 -3 Q-7 1 -5.6 -1 Q-3 2 0 .1 Q3 2 5.6 -1 Q7 1 9 -3',rope,.49);
    for(const [x,y] of [[-5.6,-.9],[0,0],[5.6,-.9]])circle(c,x,y,.8,'#12888c');
    box(c,-3.55,5.05,7.1,1.7,.7,'#12888c');
    if(!small)cloud(c,11,6,.84);
  }

  // O topo e o adesivo reservam a metade inferior ao nome e à idade.
  // Na tag a ilustração fica na coluna sob o furo, à esquerda do texto.
  function partyArt(c,t,part,photo){
    const tag=part==='tag',small=part!=='top';
    c.save();c.lineJoin='round';c.lineCap='round';
    if(!tag){
      oval(c,46.4,46.4,t.line,1);
      c.setLineDash(t.draw===football?[6,3]:[.2,3.4]);
      oval(c,43.6,43.6,t.line,1.08);c.setLineDash([]);
      for(const side of [-1,1]){
        c.save();c.scale(side,1);
        if(t.draw===dinosaur){
          leaf(c,22,26,.9,8,t.line);leaf(c,22,26,1.62,5.5,'#7da635');
          sparkle(c,30,-12,2.6,t.accent);
        }else if(t.draw===butterflies){
          sparkle(c,29,-12,2.6,t.accent);sparkle(c,27,-21,1.5,t.accent);
          c.translate(26,23);c.rotate(.55);
          path(c,'M0 .7 C-2 -5 -8 -4 -2 0 Q-5 4 0 1 Q5 4 2 0 C8 -4 2 -5 0 .7','#e64c87');
          path(c,'M0 -1 V2',t.ink,.84);
        }else if(t.draw===football){
          path(c,'M21 23 H30 M21 26.5 H26',t.accent,1.35);
          path(c,'M31 -21 L26 -12 H30 L28 -6 L35 -15 H31Z',t.accent);
        }else{
          cloud(c,25,24,.85);
          path(c,'M24 -15 Q27 -15 28 -12 Q29 -15 32 -15',t.ink,.85);
        }
        c.restore();
      }
    }
    if(!photo){
      const k=tag ? .4 : t.draw===balloon ? 1.27 : 1.38;
      c.translate(tag?-16:0,tag?1:-19);c.scale(k,k);
      t.draw(c,small);
    }
    c.restore();
  }
  function motif(c,x,y,scale,id){
    c.save();c.translate(x,y);c.scale(scale,scale);
    if(id===0){
      for(const [i,ink] of ['#d85f58','#f5b73e','#f2d486','#52aa99'].entries()){
        c.beginPath();c.arc(0,6,14-i*3,Math.PI,Math.PI*2);
        c.lineWidth=3.1;c.strokeStyle=ink;c.stroke();
      }
      for(const side of [-1,1]){
        circle(c,side*9.6,5.5,3.1,'#ffffff');
        circle(c,side*14.6,6.4,2.6,'#ffffff');
      }
    }else if(id===1)orbit(c,0,0,10.5,'#827de2','#ffd794');
    else if(id===2)bouquet(c,0,0,1.45);
    else{
      path(c,'M-9 0 L-16 -6 Q-14 0 -16 6 Z','#e98846');
      path(c,'M-5 0 Q-5 -13 6 -7 L9 -2 Z','#f0a54d');
      c.beginPath();c.ellipse(1,0,12,7,0,0,2*Math.PI);c.fillStyle='#f37c57';c.fill();
      path(c,'M-4 -6.8 Q-1 0 -4 6.8 M3 -7 Q6 0 3 7','#fff5cf',2.1);
      circle(c,9,-1.6,1.1,'#233854');circle(c,15,-4,1.4,'#78d3d7');circle(c,17,-8,1,'#5dadc2');
    }
    c.restore();
  }
  function ageLabel(age,months=false){
    if(!Number.isInteger(age)||age<1||age>120)throw Error('Use uma idade inteira de 1 a 120.');
    return age+(months?age===1?' mês':' meses':age===1?' ano':' anos');
  }
  function partyParts({name,age,theme,qty,unit='years',photo=null}){
    const t=themes[theme];
    name=name.trim();
    if(!name||name.length>28)throw Error('Digite um nome de até 28 caracteres.');
    if(!['years','months','hide'].includes(unit))throw Error('Escolha como mostrar a idade.');
    if(!Number.isInteger(theme)||!t)throw Error('Escolha o tema do kit.');
    if(!Array.isArray(qty)||qty.length!==3||!qty.every(n=>Number.isInteger(n)&&n>=0&&n<=100)||!qty.some(Boolean))
      throw Error('Escolha de 0 a 100 cópias por peça e mantenha pelo menos uma.');
    const ageText=ageLabel(age,unit==='months');
    const width=surface(1,1).getContext('2d');
    width.font='700 100px DM, Arial, sans-serif';
    const ageWidth=Math.max(1,width.measureText(ageText).width)/100;
    const ageLine=(size,maxWidth,y,x=0)=>{
      const fit=unit==='months'?+Math.min(size,maxWidth/ageWidth).toFixed(2):size;
      return {...text(ageText,fit,t.ink,y,x),hidden:unit==='hide'};
    };
    width.font='700 100px Fredoka, Arial, sans-serif';
    const natural=Math.max(1,width.measureText(name).width)/100;
    const title=(size,maxW,y,x=0)=>lettering('Fredoka',name,+Math.min(size,maxW/natural).toFixed(2),t.ink,y,x);
    const round=(label,d,amount)=>{
      const k=d/100;
      return {name:label,theme,qty:amount,w:d,h:d,bg:t.bg,shape:'circle',radius:0,color:t.line,
        portrait:photo&&{canvas:photo,x:0,y:-20*k,size:38*k},
        layers:[ageLine(8*k,29*k,25*k),title(14*k,73*k,9*k)],
        draw(c){
          c.scale(k,k);
          if(t.draw)return partyArt(c,t,d===100?'top':'sticker',photo);
          oval(c,46.4,46.4,t.line,.75);
          for(let i=0;i<62;i++)circle(c,43.2*Math.cos(2*i*Math.PI/62),43.2*Math.sin(2*i*Math.PI/62),.59,t.line);
          if(!photo)motif(c,0,-16,1.25,theme);
          for(const side of [-1,1]){
            sparkle(c,side*28,-12,3.3,t.accent);
            sparkle(c,side*20,24,1.9,t.accent);
          }
        }};
    };
    return [
      round('Topo de bolo',100,qty[0]),round('Adesivo',38,qty[1]),
      {name:'Tag de lembrança',theme,qty:qty[2],w:55,h:32,shape:'rect',radius:3.5,bg:t.bg,color:t.line,
       portrait:photo&&{canvas:photo,x:-16,y:.6,size:13.5},
       layers:[text('COM CARINHO',2.6,t.ink,-7,8),ageLine(2.95,29,7,8),title(5.8,30,.1,8)],
       draw(c){
         frame(c,51,28,2.7,t.line,.35);
         circle(c,-16,-9,1.6,t.line);circle(c,-16,-9,1,t.bg);
         if(!photo){
           if(t.draw)partyArt(c,t,'tag');
           else motif(c,-16,1,.45,theme);
         }
         sparkle(c,-16,9,1.6,t.accent);
       }}
    ];
  }
  function kitProject(parts,name,encode=true){
    const included=parts.filter(d=>d.qty>0);
    const project=makeProject(included[0],blankImage);
    project.name=('Kit de festa · '+name.trim()).slice(0,60);
    project.mixed=included.length>1;
    if(project.mixed)project.packing='auto';
    let photoSrc;
    project.arts=included.map(d=>{
      const {w,h,radius,shape,bg}=d;
      const src=encode?illustration(d,20).toDataURL('image/png'):blankImage;
      const art=makeProject(d,src).arts[0];
      // As peças compartilham o mesmo recorte, mas cada camada é independente.
      if(encode&&d.portrait){
        const {canvas,x,y,size}=d.portrait;
        photoSrc??=canvas.toDataURL('image/png');
        art.layers.unshift({type:'image',file:'Foto do kit.png',src:photoSrc,x,y,size,angle:0,hidden:false});
      }
      if(project.mixed)art.format={w,h,radius,shape,bg};
      return {...art,qty:d.qty};
    });
    return project;
  }
  function dimensions(d){
    return (d.shape==='circle'?'Ø '+d.w:d.w+' × '+d.h)+' mm';
  }
  // X e Y deslocam a foto dentro do círculo. Nos extremos ainda há imagem até a borda.
  function photoCrop(image,zoom,x,y){
    const {width,height}=image;
    const side=Math.min(width,height)*100/Math.max(100,Math.min(300,zoom));
    const start=(length,offset)=>(length-side)*(100-Math.max(-100,Math.min(100,offset)))/200;
    return {sx:start(width,x),sy:start(height,y),side};
  }
  function drawPhoto(canvas,image,zoom,x,y){
    const {sx,sy,side}=photoCrop(image,zoom,x,y);
    // 600 px cobrem 38 mm a 400 dpi. Não amplie fotos menores para preservar o aviso de baixa resolução.
    const n=Math.max(1,Math.min(600,Math.floor(side)));
    if(n!==canvas.width)canvas.width=canvas.height=n;
    const c=canvas.getContext('2d');
    c.clearRect(0,0,n,n);c.save();
    circle(c,n/2,n/2,n/2,'#fff');
    c.beginPath();c.arc(n/2,n/2,n*.484,0,Math.PI*2);c.clip();
    c.imageSmoothingQuality='high';
    c.drawImage(image,sx,sy,side,side,0,0,n,n);
    c.restore();
    return side;
  }
  function partyPhoto(field,refresh,schedule){
    const add=field('#partyPhotoAdd'),file=field('#partyPhotoFile'),remove=field('#partyPhotoRemove');
    const tools=field('#partyPhotoTools'),canvas=field('#partyPhotoPreview'),info=field('#partyPhotoStatus');
    const zoom=field('#partyPhotoZoom'),x=field('#partyPhotoX'),y=field('#partyPhotoY');
    const state={photo:null,revision:0,loading:false};
    let image,drag;
    function adjust(){
      if(!image)return;
      const side=drawPhoto(canvas,image,+zoom.value,+x.value,+y.value);
      x.disabled=image.width===side;y.disabled=image.height===side;
      for(const input of [zoom,x,y])
        input.style.setProperty('--p',100*(input.value-input.min)/(input.max-input.min)+'%');
      field('#partyPhotoScale').textContent=zoom.value+'%';
      state.revision++;
    }
    function reset(){
      zoom.value=100;x.value=y.value=0;adjust();
    }
    function choose(next){
      image=next;drag=null;
      state.photo=image?canvas:null;
      tools.hidden=remove.hidden=!image;
      add.textContent=image?'Trocar foto':'Adicionar foto';
      info.textContent=image?'A foto substitui o desenho nas peças. Só o recorte fica no projeto.':'';
      if(image)reset();
      else{
        canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height);
        state.revision++;
      }
    }
    add.onclick=()=>file.click();
    remove.onclick=()=>{choose(null);refresh();add.focus()};
    field('#partyPhotoReset').onclick=()=>{reset();refresh()};
    file.onchange=async e=>{
      e.stopPropagation();
      const selected=file.files[0];file.value='';
      if(!selected||state.loading)return;
      state.loading=add.disabled=remove.disabled=true;
      info.textContent='Abrindo foto…';refresh();
      try{
        const {im}=await readPiece(selected);
        if(file.isConnected)choose(im);
      }catch(error){
        info.textContent=(error.message||'Não foi possível abrir a foto.')+(image?' A foto anterior foi mantida.':'');
      }finally{
        state.loading=add.disabled=remove.disabled=false;
        refresh();
      }
    };
    tools.oninput=adjust;
    canvas.onpointerdown=e=>{
      if(!image||drag||e.button!==0)return;
      const {side}=photoCrop(image,+zoom.value,0,0);
      const scale=200*side/canvas.getBoundingClientRect().width;
      drag={id:e.pointerId,left:e.clientX,top:e.clientY,x:+x.value,y:+y.value,
        dx:x.disabled?0:scale/(image.width-side),dy:y.disabled?0:scale/(image.height-side)};
      canvas.setPointerCapture(e.pointerId);
    };
    canvas.onpointermove=e=>{
      if(drag?.id!==e.pointerId)return;
      x.value=drag.x+(e.clientX-drag.left)*drag.dx;
      y.value=drag.y+(e.clientY-drag.top)*drag.dy;
      adjust();schedule();
    };
    canvas.onlostpointercapture=()=>{drag=null;refresh()};
    return state;
  }
  function party(dialog){
    const fresh=!dialog;
    if(fresh)dialog=shell();
    if(!dialog||dialog.hasAttribute('aria-busy'))return;
    dialog.classList.add('tpl-party');
    dialog.querySelector('h2').textContent='Kit de festa';
    const panel=dialog.querySelector('.tpl-body');
    panel.innerHTML='<form id="partyForm">'+
      '<div class="party-inputs"><label>Nome<input id="partyName" maxlength="28" value="Helena" required autocomplete="off"></label>'+
      '<label>Idade<input id="partyAge" type="number" inputmode="numeric" value="5" min="1" max="120" required></label>'+
      '<label>Mostrar idade<select id="partyUnit"><option value="years">Em anos</option><option value="months">Em meses</option><option value="hide">Sem idade</option></select></label>'+
      '<label>Tema<select id="partyTheme"></select></label></div>'+
      '<div class="party-photo-actions"><button type="button" class="outline" id="partyPhotoAdd">Adicionar foto</button>'+
      '<input id="partyPhotoFile" type="file" hidden accept="image/png,image/jpeg,image/webp,image/avif,image/heic,image/heif">'+
      '<button type="button" class="link" id="partyPhotoRemove" hidden>Remover foto</button>'+
      '<small id="partyPhotoStatus" aria-live="polite"></small></div>'+
      '<div id="partyPhotoTools" hidden><div><canvas id="partyPhotoPreview" width="1" height="1" role="img" aria-label="Recorte da foto. Arraste ou use os controles para mover."></canvas>'+
      '<button type="button" class="link" id="partyPhotoReset">Redefinir</button></div>'+
      '<div><label>Zoom <span id="partyPhotoScale"></span><input id="partyPhotoZoom" type="range" min="100" max="300" value="100"></label>'+
      '<label>Horizontal<input id="partyPhotoX" type="range" min="-100" max="100" value="0"></label>'+
      '<label>Vertical<input id="partyPhotoY" type="range" min="-100" max="100" value="0"></label></div></div>'+
      '<div class="party-toolbar"><strong>Quantidade por peça</strong><button class="link" type="button" id="partySingle">Uma de cada</button></div>'+
      '<div id="partyParts"></div>'+
      '<p id="partyStatus" role="status"></p>'+
      '<div class="party-actions"><button type="button" class="outline" id="partyBack">Modelos</button>'+
      '<button class="primary" type="submit" id="partyCreate" disabled>Criar kit</button></div></form>';
    const field=selector=>panel.querySelector(selector);
    const name=field('#partyName'),age=field('#partyAge'),unit=field('#partyUnit'),theme=field('#partyTheme');
    const list=field('#partyParts'),form=field('#partyForm'),status=field('#partyStatus'),apply=field('#partyCreate');
    themes.forEach((t,i)=>theme.add(new Option(t.name,i)));
    const defaults=partyParts({name:'Helena',age:5,theme:0,qty:[1,6,6]});
    const cards=[];
    const qty=defaults.map((d,i)=>{
      const card=document.createElement('label');
      cards.push(card);
      card.innerHTML='<span class="tpl-art"></span><strong></strong><small></small>'+
        '<input type="number" inputmode="numeric" min="0" max="100" required>';
      card.querySelector('strong').textContent=d.name;
      card.querySelector('small').textContent=dimensions(d);
      const input=card.querySelector('input');
      input.value=d.qty;input.id='partyQty'+i;
      input.setAttribute('aria-label','Quantidade · '+d.name);
      list.append(card);return input;
    });
    let parts,last='',timer;
    const photo=partyPhoto(field,refresh,schedule);
    function refresh(){
      if(!form.isConnected)return;
      clearTimeout(timer);
      apply.disabled=true;parts=null;
      if(photo.loading)return;
      try{
        age.disabled=unit.value==='hide';
        const values={name:name.value,age:age.disabled&&(!Number.isInteger(+age.value)||+age.value<1||+age.value>120)?1:+age.value,
          unit:unit.value,theme:+theme.value,photo:photo.photo,qty:qty.map(input=>input.value===''?NaN:+input.value)};
        const current=partyParts(values);
        const grid=layout(kitProject(current,name.value,false));
        if(grid.error)throw Error(grid.error);
        const signature=JSON.stringify([values.name,values.age,values.theme,values.unit,photo.revision]);
        current.forEach((d,i)=>{
          const card=cards[i];
          if(last!==signature)card.firstChild.replaceChildren(preview(d));
          card.classList.toggle('off',d.qty===0);
        });
        last=signature;
        status.textContent=grid.total+(grid.total===1?' peça em ':' peças em ')+grid.pages+
          (grid.pages===1?' folha A4. ':' folhas A4. ')+(grid.mixed?'Encaixe automático. ':'')+'Use zero para retirar uma peça.';
        parts=current;apply.disabled=false;
      }catch(e){status.textContent=e.message}
    }
    field('#partyBack').onclick=()=>catalog(dialog,'Festas');
    field('#partySingle').onclick=()=>{qty.forEach(input=>input.value=1);refresh()};
    function schedule(){
      clearTimeout(timer);apply.disabled=true;parts=null;
      timer=setTimeout(refresh,80);
    }
    form.oninput=schedule;
    form.onchange=refresh;
    form.onsubmit=e=>{
      e.preventDefault();refresh();
      if(!parts)return;
      const themeIndex=parts[0].theme;
      create(dialog,()=>kitProject(parts,name.value),'image',()=>globalThis.GeradorUso?.acao('kit',themeIndex));
    };
    if(fresh)dialog.showModal();
    name.focus({preventScroll:true});name.select();
    fontsLoaded.then(refresh);
  }


  function illustration(design,density,withPhoto=false){
    const canvas=surface(design.w*density,design.h*density);
    const ctx=canvas.getContext('2d');
    ctx.translate(canvas.width/2,canvas.height/2);
    ctx.scale(density,density);
    ctx.save();design.draw(ctx);ctx.restore();
    if(withPhoto&&design.portrait){
      const {canvas:crop,x,y,size}=design.portrait;
      ctx.drawImage(crop,x-size/2,y-size/2,size,size);
    }
    return canvas;
  }
  function makeProject(d,src){
    const p=blankProject();
    const {name,w,h,bg,shape,color,radius=0}=d;
    Object.assign(p,{name,w,h,bg,shape,color,radius,mx:5,my:5,gx:2,gy:2});
    Object.assign(p.arts[0],{file:name+'.png',src,layers:Layers.validate(d.layers)});
    if(d.sticker)p.arts[0].sticker=d.sticker;
    p.arts[0].qty=layout(p).per;
    return p;
  }
  function preview(d){
    const density=Math.ceil(320/Math.max(d.w,d.h));
    const label=surface(d.w*density,d.h*density);
    const project=makeProject(d,blankImage),art=project.arts[0];
    // A miniatura oferece prévia rápida da silhueta, sem recalcular o corte de cada desenho.
    const item=d.sticker?{...art,sticker:0,guide:false,bg:'transparent'}:art;
    paintLabel(label,layout(project),{...project,...item},illustration(d,density,true));
    label.setAttribute('aria-hidden','true');
    return label;
  }
  async function create(dialog,build,tab,onCreated){
    if(dialog.hasAttribute('aria-busy'))return;
    const message=dialog.querySelector('[role="status"]');
    dialog.setAttribute('aria-busy','true');
    message.textContent='Criando projeto…';
    try{
      const project=readSaved({matriz:3,project:build()});
      if(await Library.start(project)){
        dialog.close();changeTab(tab);
        onCreated();
      }else message.textContent='Seu projeto atual continua aberto.';
    }catch(e){
      message.textContent=e.message||'Não foi possível abrir este modelo. Tente novamente.';
    }finally{dialog.removeAttribute('aria-busy')}
  }
  function shell(){
    if($('templateGallery'))return null;
    const dialog=document.createElement('dialog');
    dialog.id='templateGallery';
    dialog.setAttribute('aria-labelledby','templateTitle');
    dialog.innerHTML='<div class="title"><h2 id="templateTitle"></h2>'+
      '<button aria-label="Fechar modelos" autofocus>×</button></div><div class="tpl-body"></div>';
    dialog.querySelector('button').onclick=()=>{if(!dialog.hasAttribute('aria-busy'))dialog.close()};
    dialog.oncancel=e=>{if(dialog.hasAttribute('aria-busy'))e.preventDefault()};
    dialog.onclose=()=>dialog.remove();
    document.body.append(dialog);
    return dialog;
  }
  function catalog(dialog,initial){
    if(dialog.hasAttribute('aria-busy'))return;
    dialog.classList.remove('tpl-party');
    dialog.querySelector('h2').textContent='Modelos por categoria';
    const panel=dialog.querySelector('.tpl-body');
    panel.innerHTML='<div class="tpl-filters" role="group" aria-label="Categorias de modelos"></div>'+
      '<p role="status">Escolha um modelo para criar outro projeto. Você pode editar os textos em Camadas.</p>'+
      '<div class="tpl-grid"></div>';
    const list=panel.querySelector('.tpl-grid'),filters=panel.querySelector('.tpl-filters');
    const cards=new Map();
    function select(category){
      const all=category==='Todos';
      Array.from(filters.children).forEach(b=>b.setAttribute('aria-pressed',b.textContent===category));
      list.replaceChildren();
      if(all||category==='Festas'){
        const kit=document.createElement('button');
        kit.className='tpl-kit';
        kit.innerHTML='<span class="tpl-art"></span><strong>Kit de festa</strong><small>Topo, adesivos e tags</small>';
        kit.onclick=()=>party(dialog);list.append(kit);
        fontsLoaded.then(()=>{
          if(!kit.isConnected)return;
          const parts=partyParts({name:'Helena',age:5,theme:0,qty:[1,6,6]});
          for(const d of parts)kit.firstChild.append(preview(d));
        });
      }
      for(const d of designs){
        if(!all&&category!==d.category)continue;
        if(!cards.has(d)){
          const b=document.createElement('button');
          b.innerHTML='<span class="tpl-art"></span><strong></strong><small></small>';
          if(d.sticker)b.className='tpl-sticker';
          b.querySelector('strong').textContent=d.name;
          b.querySelector('small').textContent=dimensions(d);
          b.onclick=()=>create(dialog,()=>makeProject(d,illustration(d,24).toDataURL('image/png')),'layers',
            ()=>globalThis.GeradorUso?.acao('modelo',designs.indexOf(d)));
          cards.set(d,b);
          fontsLoaded.then(()=>{if(dialog.open)b.firstChild.append(preview(d))});
        }
        list.append(cards.get(d));
      }
      list.scrollTop=0;
    }
    for(const name of ['Todos',...categories]){
      const b=document.createElement('button');
      b.textContent=name;b.onclick=()=>select(name);filters.append(b);
    }
    select(categories.includes(initial)?initial:'Todos');
  }
  function open(initial){
    const dialog=shell();
    if(!dialog)return;
    catalog(dialog,initial);dialog.showModal();
  }
  // A tela inicial usa os mesmos modelos editáveis da galeria.
  function featured(){
    const names=['Geleia caseira','Casa de chá','Sol de bolso'];
    return names.map(name=>designs.find(d=>d.name===name)).filter(Boolean).map(preview);
  }
  return {open,party:()=>party(),partyThemes,partyParts,ageLabel,kitProject,photoCrop,featured};
})();

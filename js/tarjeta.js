// ── CRUD Tarjeta ──────────────────────────────────────────────────────────────
// Mismo estándar visual que "Editar/Nuevo gasto" (ver stdForm* en format-utils.js): encabezado
// X + título + eliminar (ícono), tarjeta hero con Nombre+Valor, "Fecha" con el formato de
// Agenda, y footer Guardar/Cancelar — antes este modal tenía su propio look (.mtitle/.macts).
function openTCModal(tc){
  const isE=tc!==null;
  const t=tc||{descripcion:'',tipo:'Compra',fecha:new Date().toISOString().slice(0,10),valor:0,saldo:null};
  tcTipo=t.tipo;
  const eid=isE?t.id:'';
  const cCls=t.tipo==='Compra'?' sc':'', aCls=t.tipo==='Abono'?' sa':'';
  // A diferencia de los demás campos, aquí el 0 es un saldo resultante válido y distinto de
  // "vacío" (sin definir), así que no se usa moneyInputFmt (que trata 0 como vacío).
  const saldoStr=t.saldo!=null?Math.round(t.saldo).toLocaleString('es-CO'):'';

  const headerHtml=stdFormHeaderHtml(isE?'Editar movimiento':'Nuevo movimiento',null,isE?("delTC('"+eid+"')"):null);

  const tipoHtml='<div class="trow2" style="margin-bottom:6px">'
    +'<button class="topt'+cCls+'" id="oc" onclick="setTC(\'Compra\')">'+btnIcon('arrowUp',13)+'Compra</button>'
    +'<button class="topt'+aCls+'" id="oa" onclick="setTC(\'Abono\')">'+btnIcon('arrowDown',13)+'Abono</button>'
    +'</div>';

  const heroHtml=stdFormHeroCardHtml(
    tipoHtml
    +stdFormNombreValorHtml('tc-d',t.descripcion,'Gasolina, UNE...','tc-v',Math.abs(t.valor||0),'COP · valor del movimiento','var(--acc)',isE?null:'tcDistResumen()','Descripción')
  );

  // Fecha y Saldo resultante comparten una sola tarjeta (en vez de dos bloques separados) para
  // no gastar dos márgenes/bordes en dos campos chicos — mismo criterio que el resto de las
  // modales ya compactadas (Gasto, Deducción).
  const detallesCardHtml=stdFormCardHtml(
    '<div style="padding:8px 14px 6px">'+stdFormDateFieldHtml('tc-f','Fecha',t.fecha)+'</div>'
    +'<div style="padding:6px 14px 9px;border-top:1px solid var(--brd)">'
    +'<label style="display:block;font-size:11px;font-weight:700;color:var(--mut);margin-bottom:5px;text-transform:uppercase">Saldo resultante (opcional)</label>'
    +'<input id="tc-s" type="text" inputmode="numeric" value="'+saldoStr+'" oninput="maskMoneyInput(this)" placeholder="Ej: 1.250.000" style="width:100%;background:none;border:none;color:var(--txt);font-size:15px;font-weight:700;outline:none;font-family:inherit;padding:0;box-sizing:border-box">'
    +'</div>'
  );

  const footerHtml=stdFormFooterHtml("saveTC('"+eid+"')",'Guardar');

  // Abono nuevo: se puede repartir entre las compras pendientes (ver tcDistRender).
  window._tcDist=isE?null:{sel:{}};
  openModal(headerHtml+heroHtml+detallesCardHtml+(isE?'':'<div id="tc-dist"></div>')+footerHtml);
  if(!isE) tcDistRender();
}
function setTC(tipo){
  tcTipo=tipo;
  document.getElementById('oc').className='topt'+(tipo==='Compra'?' sc':'');
  document.getElementById('oa').className='topt'+(tipo==='Abono'?' sa':'');
  tcDistRender();
}

// ── Abono repartido entre varias compras ─────────────────────────────────────────────────────
// Al registrar un Abono nuevo se eligen las compras a las que se aplica y cuánto a cada una. Se
// guarda como un abono ligado (movimientoId) por compra — los mismos que crea "Abonar" en una
// compra, así cada una muestra su abonado/pendiente como siempre — más un abono general con lo
// que sobre. Todos comparten grupoAbonoId. El saldo de la tarjeta no cambia de cálculo.
function tcComprasPendientes(t){
  const movs=t.movimientos||[];
  return movs.map(function(x,i){return {x:x,i:i};})
    .filter(function(o){return o.x.tipo==='Compra';})
    .map(function(o){
      const abonado=movs.filter(function(y){return y.tipo==='Abono'&&y.movimientoId===o.x.id;})
        .reduce(function(a,y){return a+Math.abs(y.valor||0);},0);
      return {mv:o.x,i:o.i,pendiente:Math.round((Math.abs(o.x.valor||0)-abonado)*100)/100};
    })
    .filter(function(c){return c.pendiente>0;})
    .sort(function(a,b){ // más antiguas primero
      const fa=a.mv.fecha||'', fb=b.mv.fecha||'';
      return fa<fb?-1:fa>fb?1:a.i-b.i;
    });
}
function tcDistAsignado(){
  const sel=(window._tcDist&&window._tcDist.sel)||{};
  return Object.keys(sel).reduce(function(a,k){return a+(sel[k]||0);},0);
}
function tcDistRender(){
  const box=document.getElementById('tc-dist');
  if(!box||!window._tcDist) return;
  if(tcTipo!=='Abono'){ box.innerHTML=''; return; }
  const m=getM(), t=getTC(m);
  const pend=tcComprasPendientes(t);
  if(!pend.length){
    // Antes la sección se ocultaba sin decir nada y parecía que no cargaba.
    const hayCompras=(t.movimientos||[]).some(function(x){return x.tipo==='Compra';});
    box.innerHTML='<div style="margin:0 0 10px;padding:10px 14px;background:var(--surf);border:1px solid var(--brd);border-radius:16px;font-size:12px;color:var(--mut);line-height:1.45">'
      +'<b style="color:var(--txt)">Aplicar a compras:</b> '
      +(hayCompras?'todas las compras de '+esc(t.nombre||'esta tarjeta')+' en '+esc(m.nombre)+' ya están pagadas.'
                  :esc(t.nombre||'Esta tarjeta')+' no tiene compras registradas en '+esc(m.nombre)+'.')
      +' El abono queda como abono general.</div>';
    return;
  }
  const sel=window._tcDist.sel;
  const filas=pend.map(function(c){
    const id=c.mv.id, act=sel[id]!=null;
    return '<div style="display:flex;align-items:center;gap:10px;padding:7px 12px;border-top:1px solid var(--brd)">'
      +'<div onclick="tcDistToggle(\''+id+'\')" style="display:flex;align-items:center;gap:10px;flex:1;min-width:0;cursor:pointer">'
      +'<div class="gchk'+(act?' paid':'')+'" style="flex-shrink:0">'+(act?icon('check',11):'')+'</div>'
      +'<div style="min-width:0"><div style="font-size:13px;font-weight:700;color:var(--txt);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(c.mv.descripcion||'Compra')+'</div>'
      +'<div style="font-size:10.5px;color:var(--mut)">'+(c.mv.fecha?fmtD(c.mv.fecha)+' · ':'')+'pend. '+cop(c.pendiente)+'</div></div>'
      +'</div>'
      +(act?'<input id="tcd-'+id+'" type="text" inputmode="numeric" value="'+moneyInputFmt(sel[id])+'" oninput="maskMoneyInput(this);tcDistMonto(\''+id+'\')" style="width:96px;flex-shrink:0;text-align:right;padding:6px 8px;background:var(--bg);border:1px solid var(--brd2);border-radius:9px;color:var(--txt);font-family:inherit;font-size:13px;font-weight:700">':'')
      +'</div>';
  }).join('');
  box.innerHTML='<div style="margin:0 0 10px;background:var(--surf);border:1px solid var(--brd);border-radius:16px;overflow:hidden">'
    +'<div style="display:flex;justify-content:space-between;align-items:center;padding:9px 12px 7px">'
    +'<span style="font-size:11px;font-weight:700;color:var(--mut);text-transform:uppercase">Aplicar a compras (opcional)</span>'
    +'<button type="button" class="btn-sutil" onclick="tcDistAuto()">Repartir automático</button></div>'
    +'<div style="max-height:240px;overflow-y:auto">'+filas+'</div>'
    +'<div id="tc-dist-res" style="padding:8px 12px;border-top:1px solid var(--brd);font-size:12px"></div>'
    +'</div>';
  tcDistResumen();
}
function tcDistResumen(){
  const el=document.getElementById('tc-dist-res'); if(!el) return;
  const val=moneyVal('tc-v'), asig=tcDistAsignado();
  if(!asig){ el.innerHTML='<span style="color:var(--mut)">Sin compras elegidas: queda como abono general.</span>'; return; }
  const resto=Math.round((val-asig)*100)/100;
  el.innerHTML=resto<0
    ?'<span style="color:var(--red);font-weight:700">Asignaste '+cop(-resto)+' más que el abono</span>'
    :'<span style="color:var(--mut)">Asignado <b style="color:var(--txt)">'+cop(asig)+'</b> · Abono general <b style="color:'+(resto>0?'var(--amb)':'var(--txt)')+'">'+cop(resto)+'</b></span>';
}
// Al marcar una compra se le asigna lo que falte por repartir, sin pasar su pendiente.
function tcDistToggle(id){
  const sel=window._tcDist.sel;
  if(sel[id]!=null){ delete sel[id]; tcDistRender(); return; }
  const c=tcComprasPendientes(getTC(getM())).find(function(x){return x.mv.id===id;});
  if(!c) return;
  const restante=moneyVal('tc-v')-tcDistAsignado();
  sel[id]=restante>0?Math.min(c.pendiente,restante):c.pendiente;
  tcDistRender();
}
function tcDistMonto(id){
  window._tcDist.sel[id]=moneyVal('tcd-'+id);
  tcDistResumen();
}
// Crea los abonos ligados (uno por compra con valor > 0) y el abono general con el sobrante.
function guardarAbonoRepartido(t,desc,valor,fecha,saldo,sel){
  const grupoAbonoId=uid();
  let asignado=0, compras=0;
  Object.keys(sel).forEach(function(compraId){
    const monto=sel[compraId]||0;
    if(!(monto>0)||!t.movimientos.some(function(x){return x.id===compraId;})) return;
    t.movimientos.push({id:uid(),descripcion:desc,tipo:'Abono',valor:-Math.abs(monto),fecha:fecha,saldo:null,movimientoId:compraId,grupoAbonoId:grupoAbonoId});
    asignado+=monto; compras++;
  });
  const general=Math.round((valor-asignado)*100)/100;
  if(general>=1) t.movimientos.push({id:uid(),descripcion:desc,tipo:'Abono',valor:-general,fecha:fecha,saldo:null,grupoAbonoId:grupoAbonoId});
  // El saldo resultante (opcional) queda en el último movimiento del abono.
  if(saldo!=null) t.movimientos[t.movimientos.length-1].saldo=saldo;
  return {compras:compras,general:general>=1?general:0};
}
// Reparte el valor del abono empezando por las compras más antiguas hasta que se acabe.
function tcDistAuto(){
  let restante=moneyVal('tc-v');
  if(!(restante>0)){ toast('Primero escribe el valor del abono'); return; }
  const sel={};
  tcComprasPendientes(getTC(getM())).forEach(function(c){
    if(restante<=0) return;
    const v=Math.min(c.pendiente,restante);
    sel[c.mv.id]=v; restante=Math.round((restante-v)*100)/100;
  });
  window._tcDist.sel=sel;
  tcDistRender();
}
function calcFechaSugerida(fechaPagoStr){
  // La fecha de pago se guarda con un día fijo (ej. día 15).
  // La fecha sugerida = día de pago de la Q2 (Mi perfil → Días de pago) del mes actual del gasto.
  // Ej: mes actual = Junio, pago el día 15 → sugerida = último día de Junio (30 jun)
  // porque el pago del siguiente mes (15 Jul) se debe hacer con Q2 de Junio.
  if(!fechaPagoStr) return null;
  const fp = new Date(fechaPagoStr+'T12:00:00');
  const diaFP = fp.getDate(); // día del mes en que se paga (ej. 15)

  // Get current month from the active month in the app
  const MESES_IDX = ['Enero','Febrero','Marzo','Abril','Mayo','Junio',
    'Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
  const mesActual = db && db[curM] ? MESES_IDX.indexOf(db[curM].nombre) : new Date().getMonth();
  const añoActual = db && db[curM] ? db[curM].año : new Date().getFullYear();

  // Payment date this cycle: same day, but in the NEXT month relative to current month
  // because Q2 of current month pays for next month's bill
  var mesPago = mesActual + 1; // next month (0-indexed)
  var añoPago = añoActual;
  if(mesPago > 11){ mesPago = 0; añoPago++; }

  // Fecha sugerida = día de pago de la Q2 del mes actual, según Mi perfil → Días de pago (antes
  // era siempre el último día del mes, sin importar qué día te paguen la Q2).
  const sug = getPago(añoActual, mesActual).q2;
  return new Date(sug.getFullYear(), sug.getMonth(), sug.getDate(), 12).toISOString().slice(0,10);
}

function toggleSummary(){
  summaryOpen=!summaryOpen;
  document.getElementById('summary').style.display = summaryOpen ? 'grid' : 'none';
  document.getElementById('summary-chevron').innerHTML = icon(summaryOpen ? 'chevronUp' : 'chevronDown', 13);
  Object.keys(STAT_BREAKDOWN_DOM_IDS).forEach(function(key){
    var el=document.getElementById(STAT_BREAKDOWN_DOM_IDS[key]);
    if(el) el.style.display=(summaryOpen&&statBreakdownOpen[key])?'block':'none';
  });
}
function toggleStatBreakdown(key){
  // Solo un pill del Resumen del mes puede estar expandido a la vez: al abrir uno
  // (ej. Q1), se colapsan los demás (ej. Tarjeta) en vez de acumularse todos abiertos.
  var opening=!statBreakdownOpen[key];
  Object.keys(statBreakdownOpen).forEach(function(k){ statBreakdownOpen[k]=false; });
  statBreakdownOpen[key]=opening;
  render();
}
// Igual que toggleStatBreakdown, pero además navega a la pestaña asociada al pill —
// así el pill queda "marcado" (desplegado + resaltado) y a la vez lleva a su pestaña.
function selectStat(key,tabIdx){
  var opening=!statBreakdownOpen[key];
  Object.keys(statBreakdownOpen).forEach(function(k){ statBreakdownOpen[k]=false; });
  statBreakdownOpen[key]=opening;
  curTab=tabIdx;
  if(key==='dispQ1') homeQ='q1';
  else if(key==='dispQ2') homeQ='q2';
  render();
}
// Selecciona la tarjeta tocada en el carrusel del resumen y salta directo a la pestaña Tarjeta.
function goToTarjeta(tid){
  curTC=tid;
  sw(2);
}
function goToIngresos(which){
  curIngQ=which;
  sw(1);
}
// "Logo" simple (sin imágenes externas, todo CSS/texto) para cada marca de tarjeta.
function tcBrandBadgeHtml(marca){
  if(marca==='Visa') return '<div style="font-style:italic;font-weight:800;font-size:14px;color:#fff;letter-spacing:.3px">VISA</div>';
  if(marca==='Mastercard') return '<div style="display:flex;align-items:center">'
    +'<div style="width:16px;height:16px;border-radius:50%;background:#EB001B"></div>'
    +'<div style="width:16px;height:16px;border-radius:50%;background:#F79E1B;margin-left:-7px;opacity:.85"></div></div>';
  if(marca==='Amex') return '<div style="display:inline-block;background:#2E77BC;color:#fff;font-weight:700;font-size:9px;padding:2px 5px;border-radius:3px;letter-spacing:.3px">AMEX</div>';
  return '';
}
function tcBrandColor(marca){
  if(marca==='Visa') return '#3B5FE0';
  if(marca==='Mastercard') return '#F79E1B';
  if(marca==='Amex') return '#2E77BC';
  return 'var(--acc)';
}

function toggleTCInfo(){
  tcInfoOpen=!tcInfoOpen;
  document.getElementById('scroll').innerHTML=renderTC(getM());
}

function editTCInfo(){
  const m=getM(), t=getTC(m), info=t.info||{fechaCorte:null,fechaPago:null,cupo:null,marca:null,ultimos4:null};
  const marcaActual=info.marca||'Ninguna';
  const marcaOpts=TC_MARCAS.map(function(mk){return '<option value="'+mk+'"'+(mk===marcaActual?' selected':'')+'>'+mk+'</option>';}).join('');
  openModal('<div class="mtitle">Editar tarjeta</div>'
    +'<div class="field"><label>Nombre de la tarjeta</label>'
    +'<input id="tci-nombre" value="'+esc(t.nombre)+'" placeholder="Ej: BBVA, Falabella..."></div>'
    +'<div class="field"><label>Marca (opcional)</label><select id="tci-marca">'+marcaOpts+'</select></div>'
    +'<div class="field"><label>Últimos 4 dígitos (opcional)</label>'
    +'<input id="tci-ultimos4" maxlength="4" inputmode="numeric" value="'+(info.ultimos4||'')+'" placeholder="Ej: 9537"></div>'
    +'<div class="field"><label>Cupo total</label>'
    +'<input id="tci-cupo" type="text" inputmode="numeric" value="'+moneyInputFmt(info.cupo)+'" placeholder="Ej: 5.000.000" oninput="maskMoneyInput(this)"></div>'
    +'<div class="field"><label>Fecha de corte</label>'
    +'<input id="tci-corte" type="date" value="'+(info.fechaCorte||'')+'"></div>'
    +'<div class="field"><label>Fecha de pago</label>'
    +'<input id="tci-pago" type="date" value="'+(info.fechaPago||'')+'"></div>'
    +'<p style="font-size:12px;color:var(--mut);margin-top:4px;line-height:1.5">'
    +'La <b style="color:var(--txt)">fecha sugerida</b> es tu día de pago de la Q2 (Mi perfil → Días de pago), antes de la fecha de pago de la tarjeta. Al pagar el Abono TC puedes pasar una parte o todo a la Q1 siguiente.</p>'
    +'<div class="macts">'
    +'<button class="bcnl" onclick="closeModal()">Cancelar</button>'
    +'<button class="bpri" onclick="saveTCInfo()">Guardar</button>'
    +'</div>');
}
function saveTCInfo(){
  const m=getM(); const t=getTC(m);
  if(!t.info) t.info={fechaCorte:null,fechaPago:null,cupo:null,marca:null,ultimos4:null};
  const nombre=document.getElementById('tci-nombre').value.trim();
  if(nombre) t.nombre=nombre;
  const marcaSel=document.getElementById('tci-marca');
  t.info.marca=marcaSel&&marcaSel.value!=='Ninguna'?marcaSel.value:null;
  t.info.ultimos4=(document.getElementById('tci-ultimos4').value||'').trim().replace(/\D/g,'').slice(-4)||null;
  t.info.cupo=moneyVal('tci-cupo')||null;
  t.info.fechaCorte=document.getElementById('tci-corte').value||null;
  t.info.fechaPago=document.getElementById('tci-pago').value||null;
  save();closeModal();render();toast('Tarjeta actualizada');
}

function calcTCSaldo(m, tcId){
  tcId = tcId || 'tc1';
  var t = (m.tarjetas && m.tarjetas[tcId]) || {movimientos:[]};
  var tc = t.movimientos || [];
  var compras=tc.filter(function(x){return x.tipo==='Compra';}).reduce(function(a,x){return a+Math.abs(x.valor||0);},0);
  var abonos =tc.filter(function(x){return x.tipo==='Abono';}).reduce(function(a,x){return a+Math.abs(x.valor||0);},0);
  return Math.round((compras-abonos)*100)/100;
}
// Sincroniza TODOS los grupos vinculados a cualquier tarjeta (en Q1 y en Q2, si existen en
// ambas). El "Abono TC" (el pago real) solo se crea/actualiza en Q2, porque la fecha sugerida
// de pago siempre cae ahí (ver calcFechaSugerida: siempre es el último día del mes). Si el
// mismo grupo también existe en Q1 (por ejemplo para llevar el seguimiento del saldo ahí),
// su presupuesto se sigue sincronizando, pero no genera su propio "Abono TC" — y si quedó uno
// de una versión anterior de la app (que sí los creaba en ambas quincenas), se elimina.
function syncTCGrupo(m){
  var listas={q1:m.q1_gastos||[], q2:m.q2_gastos||[]};
  var gruposPorQ={
    q1: listas.q1.filter(function(g){return g.esGrupo&&g.tcCardId;}),
    q2: listas.q2.filter(function(g){return g.esGrupo&&g.tcCardId;})
  };
  gruposPorQ.q1.forEach(function(g){
    var idx=listas.q1.findIndex(function(s){return s.parentId===g.id&&s.nombre==='Abono TC';});
    if(idx>=0) listas.q1.splice(idx,1);
  });
  ['q1','q2'].forEach(function(which){
    // Menos el resto trasladado a la Q1 siguiente que aún no se paga (ver pasarRestoAbonoTC en
    // gasto-pago.js): sigue siendo saldo de la tarjeta, pero ya no se paga en esta quincena.
    gruposPorQ[which].forEach(function(g){
      var restoFuera=(typeof tcRestoPendienteMes==='function')?tcRestoPendienteMes(m,g.tcCardId):0;
      g.presupuesto=Math.round((calcTCSaldo(m, g.tcCardId)-restoFuera)*100)/100;
    });
  });

  gruposPorQ.q2.forEach(function(g){
    var saldo=g.presupuesto;
    // Los gastos ya presupuestados dentro de ESTE MISMO grupo (su instancia en Q1 y en Q2, misma
    // tarjeta) que todavía no se han pagado van a convertirse en su propio abono al pagarse (ver
    // marcarGastoPagado, que registra un "Abono" en la tarjeta) — así que se restan del "Abono
    // TC" para no pedirle ese dinero al usuario dos veces: una vez al pagar cada gasto suelto, y
    // otra vez de más al pagar el abono grande por el saldo completo.
    var gruposMismaTarjeta=[g].concat(gruposPorQ.q1.filter(function(g1){return g1.tcCardId===g.tcCardId;}));
    var idsGrupos=gruposMismaTarjeta.map(function(x){return x.id;});
    var pendientesGrupo=['q1','q2'].reduce(function(acc,wh){
      return acc+listas[wh].filter(function(s){
        return idsGrupos.indexOf(s.parentId)>=0 && !s.esGrupo && !s.pagado_flag && !s.sinpagar && s.nombre!=='Abono TC';
      }).reduce(function(a,s){return a+Math.abs(s.presupuesto||0);},0);
    },0);
    var abonoSugerido=Math.max(0, Math.round((saldo-pendientesGrupo)*100)/100);
    var abonoGasto=listas.q2.find(function(s){return s.parentId===g.id&&s.nombre==='Abono TC';});
    if(abonoGasto){
      if(!abonoGasto.pagado_flag) abonoGasto.presupuesto=abonoSugerido;
    } else {
      listas.q2.push({
        id:uid(),nombre:'Abono TC',presupuesto:abonoSugerido,
        metodo:g.metodo||'',pagado_real:null,estado:null,pagado_flag:false,
        sinpagar:false,parentId:g.id,esGrupo:false,tcLinked:false,
        cuotas_total:0,cuota_actual:0
      });
    }
  });
}
function getTC(m, tcId){
  tcId = tcId || curTC || 'tc1';
  if(!m.tarjetas) m.tarjetas = {};
  if(!m.tarjetas[tcId]) m.tarjetas[tcId] = {id:tcId, nombre:'Tarjeta', movimientos:[], info:{fechaCorte:null,fechaPago:null,cupo:null,marca:null,ultimos4:null}};
  return m.tarjetas[tcId];
}
function listTCIds(m){
  return Object.keys(m.tarjetas||{});
}
// migrateMonth (auth.js) crea siempre una tarjeta "tc1" por defecto, incluso en un mes nuevo
// donde el usuario nunca configuró ninguna — así que listTCIds() nunca da vacío y el panel de
// Tarjeta en Inicio se mostraba siempre, aunque no se hubiera "creado" ninguna de verdad. Una
// tarjeta se considera un simple placeholder (nunca tocada) si sigue con su nombre por defecto,
// sin movimientos y sin ningún dato de info (cupo/fechas) cargado.
function tcEsPlaceholder(t){
  if(!t) return true;
  const sinMovimientos=!Array.isArray(t.movimientos)||t.movimientos.length===0;
  const info=t.info||{};
  const sinInfo=!info.cupo && !info.fechaCorte && !info.fechaPago;
  const nombrePorDefecto=!t.nombre||t.nombre==='Tarjeta';
  return sinMovimientos && sinInfo && nombrePorDefecto;
}
// Ids de tarjetas que el usuario realmente configuró (ver tcEsPlaceholder) — usado en Inicio
// para no mostrar el panel de Tarjeta cuando en realidad no se ha creado ninguna.
function listTCIdsReales(m){
  return listTCIds(m).filter(function(tid){ return !tcEsPlaceholder(m.tarjetas[tid]); });
}
function saveTC(id){
  const m=getM(); const t=getTC(m);
  const desc=document.getElementById('tc-d').value.trim();
  const val=moneyVal('tc-v');
  const fecha=document.getElementById('tc-f').value;
  const saldo=document.getElementById('tc-s').value!==''?moneyVal('tc-s'):null;
  if(!desc){showAlert('Escribe una descripción');return;}
  const valor=tcTipo==='Abono'?-Math.abs(val):Math.abs(val);
  const asignado=(!id&&tcTipo==='Abono')?tcDistAsignado():0;
  if(asignado>0){
    if(!(val>0)){showAlert('Escribe el valor del abono');return;}
    if(asignado>val+0.5){showAlert('Lo asignado a las compras ('+cop(asignado)+') supera el abono ('+cop(Math.abs(val))+').');return;}
    const r=guardarAbonoRepartido(t,desc,Math.abs(val),fecha,saldo,window._tcDist.sel);
    window._tcDist=null;
    syncTCGrupo(m);
    save();closeModal();render();
    toast('Abono aplicado a '+r.compras+' compra'+(r.compras===1?'':'s')+(r.general>0?' · '+cop(r.general)+' como abono general':''),4500);
    return;
  }
  if(id){const mv=t.movimientos.find(x=>x.id===id);if(mv){mv.descripcion=desc;mv.tipo=tcTipo;mv.valor=valor;mv.fecha=fecha;mv.saldo=saldo;}}
  else t.movimientos.push({id:uid(),descripcion:desc,tipo:tcTipo,valor,fecha,saldo});
  syncTCGrupo(m);
  save();closeModal();render();toast(id?'Movimiento actualizado':'Movimiento agregado');
}
function delTC(id){
  showConfirm('¿Eliminar este movimiento?',function(){
    const m=getM(); const t=getTC(m);
    t.movimientos=(t.movimientos||[]).filter(x=>x.id!==id);
    syncTCGrupo(m);
    save();closeModal();render();toast('Eliminado');
  });
}
function editTC(id){
  const m=getM(),t=getTC(m),mv=(t.movimientos||[]).find(x=>x.id===id);
  if(mv){tcTipo=mv.tipo;openTCModal(mv);}
}

// ── Abonar a un movimiento específico ────────────────────────────────────────────────────
// Antes un "Abono" siempre era genérico: solo restaba del saldo total de la tarjeta, sin quedar
// ligado a qué compra puntual se estaba pagando. Este abono SÍ queda enlazado (movimientoId) a
// la compra elegida, así la fila de esa compra puede mostrar "Abonado $X · Pendiente $Y" (ver
// renderTC). El saldo total de la tarjeta no cambia de cálculo — calcTCSaldo sigue sumando
// TODOS los abonos igual, con o sin enlace — el enlace es solo para el seguimiento visual.
function abrirAbonoMovimiento(compraId){
  const m=getM(),t=getTC(m);
  const compra=(t.movimientos||[]).find(function(x){return x.id===compraId;});
  if(!compra) return;
  const totalAbonado=(t.movimientos||[]).filter(function(x){return x.tipo==='Abono'&&x.movimientoId===compraId;})
    .reduce(function(a,x){return a+Math.abs(x.valor||0);},0);
  const pendiente=Math.max(Math.abs(compra.valor||0)-totalAbonado,0);
  openModal('<div class="mtitle">Abonar a "'+esc(compra.descripcion||'este movimiento')+'"</div>'
    +'<p style="font-size:12px;color:var(--mut);margin-bottom:14px">Valor original: <b style="color:var(--txt)">'+cop(Math.abs(compra.valor||0))+'</b>'
    +(totalAbonado>0?(' · Ya abonado: <b style="color:var(--grn)">'+cop(totalAbonado)+'</b>'):'')
    +'</p>'
    +'<div class="field"><label>Valor a abonar</label>'
    +'<input id="am-v" type="text" inputmode="numeric" value="'+moneyInputFmt(pendiente)+'" oninput="maskMoneyInput(this)"></div>'
    +'<div class="field"><label>Fecha</label><input id="am-f" type="date" value="'+new Date().toISOString().slice(0,10)+'"></div>'
    +'<div class="macts"><button class="bcnl" onclick="closeModal()">Cancelar</button>'
    +'<button class="bpri" onclick="guardarAbonoMovimiento(\''+compraId+'\')">Guardar</button></div>');
}
function guardarAbonoMovimiento(compraId){
  const m=getM(),t=getTC(m);
  const compra=(t.movimientos||[]).find(function(x){return x.id===compraId;});
  if(!compra){closeModal();return;}
  const val=moneyVal('am-v');
  if(!val||val<=0){showAlert('El valor debe ser mayor a 0');return;}
  const fecha=document.getElementById('am-f').value||new Date().toISOString().slice(0,10);
  t.movimientos.push({
    id:uid(),
    descripcion:'Abono a '+compra.descripcion,
    tipo:'Abono',
    valor:-Math.abs(val),
    fecha:fecha,
    saldo:null,
    movimientoId:compraId
  });
  syncTCGrupo(m);
  save();closeModal();render();toast('Abono registrado');
}
// Mismo patrón que confirmarEliminarComponenteAbono en creditos.js: quita un abono puntual (el
// saldo pendiente de la compra vuelve a subir por ese valor) sin tocar los demás abonos ligados.
function confirmarEliminarAbonoTC(abonoId){
  showConfirm('¿Eliminar este abono? El movimiento volverá a quedar pendiente por ese valor.',function(){
    const m=getM(),t=getTC(m);
    t.movimientos=(t.movimientos||[]).filter(function(x){return x.id!==abonoId;});
    syncTCGrupo(m);
    save();closeModal();render();toast('Abono eliminado');
  });
}

// ── Editar básico y bonos ─────────────────────────────────────────────────────
// Si no es null, es el valor de perfilQ2DiasFijos que el usuario eligió DENTRO de este editor
// pero todavía no guardó (ver setQ2DiasFijosEnEditor) — solo se confirma junto con el resto del
// formulario al tocar "Guardar" (saveBasico), para no cambiar el ajuste global a mitad de una
// edición que todavía se puede cancelar.
let _editBasicoQ2DiasFijosPendiente=null;
function editBasico(){
  const m=getM(), n=getNom(m);
  const mi=MESES.indexOf(m.nombre), dias=mi>=0?diasQ2(m.año,mi):15;
  const q2Fijos=_editBasicoQ2DiasFijosPendiente!=null?_editBasicoQ2DiasFijosPendiente:perfilQ2DiasFijos;
  function opcionQ2(label,sub,activo,val){
    return '<div onclick="setQ2DiasFijosEnEditor('+val+')" style="flex:1;padding:10px;border-radius:12px;cursor:pointer;border:1.5px solid '+(activo?'var(--acc)':'var(--brd2)')+';background:'+(activo?'var(--acc-d)':'transparent')+'">'
      +'<div style="font-weight:700;color:var(--txt);font-size:13px">'+label+'</div>'
      +'<div style="font-size:10.5px;color:var(--mut);margin-top:2px;line-height:1.35">'+sub+'</div>'
      +'</div>';
  }
  openModal('<div class="mtitle">Editar básico y bonos</div>'
    +'<p style="font-size:12px;color:var(--mut);line-height:1.5;margin-bottom:14px">'
    +'Ingresa los valores <b style="color:var(--txt)">totales del mes</b>. Los bonos son solo informativos.</p>'
    +'<div class="field"><label>Básico total mes</label>'
    +'<input id="b-bt" type="text" inputmode="numeric" value="'+moneyInputFmt(n.basico_total)+'" oninput="maskMoneyInput(this)"></div>'
    +'<div class="field"><label>Bonos total mes (solo informativo)</label>'
    +'<input id="b-bon" type="text" inputmode="numeric" value="'+moneyInputFmt(n.bonos_total)+'" oninput="maskMoneyInput(this)"></div>'
    +'<div class="field"><label>Auxilio de transporte</label>'
    +'<input id="b-aux" type="text" inputmode="numeric" value="'+moneyInputFmt(n.aux_transporte_total)+'" oninput="maskMoneyInput(this)">'
    +'<p style="font-size:11px;color:var(--mut);margin-top:5px;line-height:1.4">Cuenta para el neto y para la base de prima/cesantías, pero NO para las deducciones de salud/pensión.</p></div>'
    +'<div class="field"><label>¿Cómo se calcula la Quincena 2?</label>'
    +'<div style="display:flex;gap:8px">'
    +opcionQ2('Automático','Básico ÷ 30 × '+dias+' días ('+m.nombre.toLowerCase()+')',!q2Fijos,'false')
    +opcionQ2('15 días fijos','Básico ÷ 30 × 15, sin importar el mes',q2Fijos,'true')
    +'</div>'
    +'<p style="font-size:10.5px;color:var(--mut);margin-top:6px;line-height:1.4">Q1 siempre es básico ÷ 2 (15 días fijos). Este ajuste de Q2 aplica a todos los meses, no solo a '+m.nombre.toLowerCase()+'.</p></div>'
    +'<div class="macts"><button class="bcnl" onclick="cancelarEditBasico()">Cancelar</button>'
    +'<button class="bpri" onclick="saveBasico()">Guardar</button></div>');
}
// Guarda lo escrito (básico/bonos/aux) para no perderlo al re-renderizar el modal solo porque
// cambió el pill de Q2 — mismo patrón que los pickers de Crédito/Gasto (snapshotModalFields).
function setQ2DiasFijosEnEditor(val){
  var snap=snapshotModalFields();
  _editBasicoQ2DiasFijosPendiente=(val===true||val==='true');
  editBasico();
  restoreModalFields(snap);
}
function cancelarEditBasico(){
  _editBasicoQ2DiasFijosPendiente=null;
  closeModal();
}
function saveBasico(){
  const m=getM(),n=m.nomina;
  const bt =moneyVal('b-bt');
  const bon=moneyVal('b-bon');
  const aux=moneyVal('b-aux');
  n.basico_total=bt; n.bonos_total=bon; n.aux_transporte_total=aux;
  // Q1 y Q2 se calculan automáticamente con la fórmula
  n.basico_q1=basicoQ1({nombre:m.nombre,año:m.año,nomina:{basico_total:bt}});
  n.basico_q2=basicoQ2({nombre:m.nombre,año:m.año,nomina:{basico_total:bt}});
  n.bonos_q1=Math.round(bon/2); n.bonos_q2=Math.round(bon/2);
  n.aux_transporte_q1=Math.round(aux/2); n.aux_transporte_q2=Math.round(aux/2);
  // El ajuste de Quincena 2 (si se tocó en este editor) se confirma recién acá, junto con el
  // resto del formulario — ver _editBasicoQ2DiasFijosPendiente.
  if(_editBasicoQ2DiasFijosPendiente!=null){
    perfilQ2DiasFijos=_editBasicoQ2DiasFijosPendiente;
    _editBasicoQ2DiasFijosPendiente=null;
  }
  save();closeModal();render();toast('Nómina actualizada');
}


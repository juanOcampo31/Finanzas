// ── CRÉDITOS: interfaz (listas, modales de crear/editar/eliminar) ───────────
// Fase 2 de la migración a una arquitectura más modular: mitad "de interfaz" de lo que antes era
// creditos.js — arma HTML y maneja los modales. Los cálculos de amortización (PMT,
// congelamientos, saldo) viven en creditos-calculo.js; Abonos y Congelar cuota se separaron a
// sus propios archivos (creditos-abonos.js, creditos-congelar.js) por ser features chicas y
// autocontenidas dentro de este dominio.

// Pill de estado reutilizado en renderCreditos/openCreditosMenu/openCreditoDetalle — antes se
// armaba a mano 3 veces con el mismo estilo; ahora con un tercer estado ("Refinanciado") más que
// solo "Activo"/"Pagado", mejor tenerlo en un solo lugar.
function creditoEstadoPillHtml(cr,activo){
  var style=cr.refinanciado?'border:1px solid var(--brd2);color:var(--pur)'
    :activo?'border:1px solid var(--brd2);color:var(--grn)'
    :'border:1px solid var(--brd2);color:var(--mut)';
  var label=cr.refinanciado?'Refinanciado':(activo?'Activo':'Pagado');
  return '<div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.03em;padding:3px 9px;border-radius:20px;flex-shrink:0;margin-left:8px;'+style+'">'+label+'</div>';
}
// Enlace al crédito que reemplazó a este tras refinanciarlo — event.stopPropagation() porque las
// tarjetas de la lista son clicables de punta a punta (abren el detalle del crédito VIEJO).
function refinanciadoLinkHtml(cr){
  if(!cr.refinanciado||!creditos[cr.refinanciadoPorId]) return '';
  return '<div style="font-size:11px;margin-top:4px"><span onclick="event.stopPropagation();openCreditoDetalle(\''+cr.refinanciadoPorId+'\')" style="color:var(--acc);cursor:pointer;text-decoration:underline;text-underline-offset:2px">Ver crédito nuevo →</span></div>';
}
// Vista de la pestaña Créditos: hero con saldo total + 3 stats (cuotas del mes,
// activos, próximo pago — este último con el mismo pill expandible que ya existía en
// openCreditosMenu), y debajo la lista "Mis créditos" con las tarjetas de siempre
// (anillo de progreso + "Ver detalles del crédito" abre el modal openCreditoDetalle).
function renderCreditos(m){
  const ids=Object.keys(creditos);
  const ringColors=['var(--acc)','var(--pur)','var(--grn)','var(--amb)'];

  if(!ids.length){
    return '<div class="nom-resumen"><div class="nom-resumen-lbl">Saldo total que debo</div>'
      +'<div class="nom-resumen-val"><span class="nom-resumen-cur">$</span>0</div></div>'
      +'<div class="empty"><div class="eic" style="display:flex;justify-content:center;color:var(--mut)">'+icon('dollar',36)+'</div><p>Sin créditos. Toca + para crear uno.</p></div>';
  }

  const mi=MESES.indexOf(m.nombre);
  const miSafe=mi>=0?mi:0;

  var infos=ids.map(function(id,i){
    var cr=creditos[id];
    var estado=calcEstadoCredito(cr);
    var amort=estado.amort, pagadas=estado.pagadasVisual, saldoActual=estado.saldoActual, proximaIdx=estado.proximaIdx;
    var activo=proximaIdx!==-1 && !cr.refinanciado;
    var totalCuotas=amort.rows.length;
    var pct=totalCuotas>0?Math.round(pagadas/totalCuotas*100):0;
    var cuotasFaltantes=Math.max(totalCuotas-pagadas,0);
    var cuotasDelMes=amort.rows.reduce(function(a,r,i){
      if(cr.pagos&&cr.pagos[i]) return a;
      var f=new Date(r.fecha+'T12:00:00');
      return (f.getFullYear()===m.año&&f.getMonth()===miSafe)?a+r.valorCuota:a;
    },0);
    return {id:id,cr:cr,amort:amort,pagadas:pagadas,saldoActual:saldoActual,proximaIdx:proximaIdx,activo:activo,pct:pct,cuotasFaltantes:cuotasFaltantes,cuotasDelMes:cuotasDelMes,color:ringColors[i%ringColors.length]};
  });

  // La lista que se MUESTRA respeta los dos pills (credFiltro/credListaOrden) — el resto de
  // este cálculo (saldoTotal, activosCount, próximo pago...) sigue usando `infos` completo, sin
  // filtrar, porque esos totales del hero no dependen de qué se vea en la lista.
  var infosVisibles=infos.filter(function(x){
    var estadoOk=x.activo?credFiltro.activos:credFiltro.pagados;
    var tipoOk=x.cr.esMensualidad?credFiltro.mensualidades:credFiltro.creditos;
    return estadoOk&&tipoOk;
  });
  var infosOrdenados=infosVisibles.slice().sort(function(a,b){
    if(credListaOrden==='nombre') return a.cr.nombre.localeCompare(b.cr.nombre);
    if(credListaOrden==='saldo-desc') return b.saldoActual-a.saldoActual;
    if(credListaOrden==='saldo-asc') return a.saldoActual-b.saldoActual;
    if(credListaOrden==='pct-desc') return b.pct-a.pct;
    if(credListaOrden==='pct-asc') return a.pct-b.pct;
    if(a.activo!==b.activo) return a.activo?-1:1;
    if(!a.activo) return 0;
    return a.cuotasFaltantes-b.cuotasFaltantes;
  });

  var activos=infos.filter(function(x){return x.activo;});
  // Un crédito refinanciado ya transfirió su deuda al crédito nuevo — no debe sumar aquí, o el
  // saldo total/cuotas del mes quedarían duplicados (viejo + nuevo) hasta que se termine de pagar.
  var saldoTotal=infos.reduce(function(a,x){return x.cr.refinanciado?a:a+x.saldoActual;},0);
  var cuotasMes=infos.reduce(function(a,x){return x.cr.refinanciado?a:a+x.cuotasDelMes;},0);
  var activosCount=activos.length;

  var proximo=activos.reduce(function(best,x){
    var f=x.amort.rows[x.proximaIdx].fecha;
    return (!best||f<best.fecha)?{fecha:f,nombre:x.cr.nombre}:best;
  },null);
  var proximoFmt=proximo?new Date(proximo.fecha+'T12:00:00').toLocaleDateString('es-CO',{day:'2-digit',month:'short'}):'—';

  var proximoPagoList=activos.map(function(x){
    var row=x.amort.rows[x.proximaIdx];
    var dias=diasHasta(row.fecha+'T12:00:00');
    var st=diasStatus(dias);
    if(dias<0) st=Object.assign({},st,{txt:'Vencido'});
    return {id:x.id,nombre:x.cr.nombre,fecha:row.fecha,valorCuota:row.valorCuota,pct:x.pct,dias:dias,st:st};
  });
  proximoPagoList.sort(function(a,b){ return a.dias-b.dias; });
  var proximoPagoExpandHtml=proximoPagoList.map(function(p){
    var f=new Date(p.fecha+'T12:00:00').toLocaleDateString('es-CO',{day:'2-digit',month:'short'});
    return '<div class="cal-event" onclick="creditoDetalleDesdeModal=false;openCreditoDetalle(\''+p.id+'\')">'
      +'<div class="cal-ev-left">'
      +'<div class="cal-ev-dot" style="background:var(--'+(p.st.dcls==='du'?'red':p.st.dcls==='ds'?'amb':'grn')+')"></div>'
      +'<div>'
      +'<div class="cal-ev-name">'+esc(p.nombre)+'</div>'
      +'<div class="cal-ev-sub">'+f+' · '+p.pct+'% completado</div>'
      +'</div></div>'
      +'<div class="cal-ev-right">'
      +'<div class="cal-ev-amt">'+cop(p.valorCuota)+'</div>'
      +'<div class="cal-ev-status '+p.st.dcls+'">'+p.st.txt+'</div>'
      +'</div></div>';
  }).join('');

  // Mismo formato de encabezado que "Resumen del mes" en Nómina (ver nom-resumen en nomina.js) y
  // los mismos "3 totales" que ya usan Gastos y ese resumen (glist-totals) — antes este panel
  // tenía su propio juego de clases (cred-hero-*) casi idéntico, duplicado sin necesidad.
  var heroHtml='<div class="nom-resumen">'
    +'<div class="nom-resumen-lbl">Saldo total que debo</div>'
    +'<div class="nom-resumen-val"><span class="nom-resumen-cur">$</span>'+Math.round(saldoTotal).toLocaleString('es-CO')+'</div>'
    +'<div class="glist-totals t3" style="padding:6px 0 0;margin-top:6px;border-top:1px solid var(--brd)">'
    +'<div class="glist-tot"><div class="glist-tot-lbl">CUOTAS DEL MES</div><div class="glist-tot-val">'+cop(cuotasMes)+'</div></div>'
    +'<div class="glist-div"></div>'
    +'<div class="glist-tot"><div class="glist-tot-lbl">CRÉDITOS ACTIVOS</div><div class="glist-tot-val">'+activosCount+'</div></div>'
    +'<div class="glist-div"></div>'
    +'<div class="glist-tot" style="cursor:pointer" onclick="toggleCredProxPago()"><div class="glist-tot-lbl">PRÓXIMO PAGO</div><div class="glist-tot-val" style="color:var(--acc)">'+proximoFmt+'</div>'
    +(activos.length?'<div style="font-size:9px;color:var(--mut);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+activos.length+(activos.length===1?' crédito ▾':' créditos ▾')+'</div>':'')
    +'</div>'
    +'</div>'
    +'</div>'
    +(activos.length?'<div class="cal-event-list" id="credpp-expand" style="display:none;margin:10px 0 0">'+proximoPagoExpandHtml+'</div>':'');

  var listHtml=infosOrdenados.map(function(x){
    var cr=x.cr,amort=x.amort;
    var proximaFecha=x.proximaIdx!==-1?new Date(amort.rows[x.proximaIdx].fecha+'T12:00:00').toLocaleDateString('es-CO',{day:'2-digit',month:'short'}):'—';
    var proximaCuotaVal=x.proximaIdx!==-1?amort.rows[x.proximaIdx].valorCuota:0;
    var frecLbl=(cr.frecuencia==='mensual')?'Mensual':'Quincenal';
    var mensPill=cr.esMensualidad?'<span class="gtag">Mensualidad</span>':'';
    return '<div onclick="creditoDetalleDesdeModal=false;openCreditoDetalle(\''+x.id+'\')" style="cursor:pointer;background:var(--surf2);border:1px solid var(--brd2);border-radius:var(--r);padding:8px 10px;margin:0 14px 6px">'
      +'<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:4px">'
      +'<div style="display:flex;align-items:baseline;gap:6px;min-width:0;overflow:hidden">'
      +'<span style="font-size:13px;font-weight:700;color:var(--txt);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(cr.nombre)+'</span>'+mensPill
      +'<span style="font-size:11px;color:var(--mut);flex-shrink:0">'+frecLbl+'</span></div>'
      +creditoEstadoPillHtml(cr,x.activo)
      +'</div>'
      +refinanciadoLinkHtml(cr)
      +'<div style="display:flex;align-items:center;gap:12px">'
      +'<div style="position:relative;width:46px;height:46px;flex-shrink:0">'
      +'<div style="width:100%;height:100%;border-radius:50%;background:conic-gradient('+x.color+' '+(x.pct*3.6)+'deg,var(--brd) 0deg)"></div>'
      +'<div style="position:absolute;inset:5px;border-radius:50%;background:var(--surf2);display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.05">'
      +'<div style="font-size:11px;font-weight:800;color:var(--txt)">'+x.pct+'%</div>'
      +'<div style="font-size:8px;color:var(--mut)">'+x.pagadas+'/'+amort.rows.length+'</div>'
      +'</div></div>'
      +'<div style="flex:1;display:grid;grid-template-columns:1fr 1fr;gap:2px 6px;min-width:0;line-height:1.25">'
      +'<div><div style="font-size:9px;color:var(--mut);text-transform:uppercase">Saldo actual</div><div style="font-size:13px;font-weight:700;color:var(--txt)">'+cop(x.saldoActual)+'</div>'
      +'<div style="font-size:9px;color:var(--mut);margin-top:2px">Deuda inicial</div><div style="font-size:12px;color:var(--mut)">'+cop(amort.total)+'</div></div>'
      +'<div><div style="font-size:9px;color:var(--mut);text-transform:uppercase">Próximo pago</div><div style="font-size:13px;font-weight:700;color:'+x.color+'">'+proximaFecha+'</div>'
      +'<div style="font-size:9px;color:var(--mut);margin-top:2px">Valor cuota</div><div style="font-size:12px;color:var(--mut)">'+cop(proximaCuotaVal)+'</div></div>'
      +'</div>'
      +'</div>'
      +'</div>';
  }).join('') || '<div style="padding:18px 14px;text-align:center;font-size:12px;color:var(--mut)">Ningún crédito coincide con el filtro actual.</div>';

  // Mismo popup anclado para los dos (ver stdPillPopupHtml/stdPillPopupOptHtml, format-utils.js,
  // compartido con "Filtro"/"Ordenar" de Gastos): Filtro son 4 checkboxes independientes (qué
  // créditos se muestran), Ordenar es selección única (en qué orden).
  var filtroOptsHtml=CRED_FILTRO_OPTS.map(function(o){
    return stdPillPopupOptHtml(o.label,credFiltro[o.key],"toggleCredFiltroOpt('"+o.key+"')",true);
  }).join('');
  var filtroPillHtml=stdPillPopupHtml('Filtro',credFiltroDropdownOpen,'toggleCredFiltroDropdown()',filtroOptsHtml);

  var ordenOptsHtml=CRED_ORDEN_OPTS.map(function(o){
    return stdPillPopupOptHtml(o.label,o.key===credListaOrden,"seleccionarCredOrden('"+o.key+"')",false);
  }).join('');
  var ordenPillHtml=stdPillPopupHtml('Ordenar: '+credOrdenLabel(credListaOrden),credOrdenDropdownOpen,'toggleCredOrdenDropdown()',ordenOptsHtml);

  // overflow:visible (en vez del overflow:hidden normal de .glist-card, que acá no hace falta:
  // cada tarjeta de crédito ya trae su propio border-radius + margen, no depende del recorte del
  // padre): si no, el popup de orden quedaría cortado por las esquinas redondeadas de la tarjeta.
  return '<div class="home-view">'+heroHtml
    +'<div class="glist-card" style="overflow:visible">'
    +'<div class="glist-head"><span class="glist-title">Mis créditos</span>'
    +'<span class="glist-sub" style="display:flex;align-items:center;gap:8px">'+filtroPillHtml+ordenPillHtml+'</span>'
    +'</div>'
    +'<div class="cred-list">'+listHtml+'</div>'
    +'</div>'
    +'</div>';
}

function openCreditosMenu(){
  creditoDesdeGastoCtx=null; // se entra aquí por la vía normal, no desde "+ Crear crédito nuevo" de un gasto
  const ids=Object.keys(creditos);
  const ringColors=['var(--acc)','var(--pur)','var(--grn)','var(--amb)'];

  var infos=ids.map(function(id,i){
    var cr=creditos[id];
    var estado=calcEstadoCredito(cr);
    var amort=estado.amort, pagadas=estado.pagadasVisual, saldoActual=estado.saldoActual, proximaIdx=estado.proximaIdx;
    var activo=proximaIdx!==-1 && !cr.refinanciado;
    var totalCuotas=amort.rows.length;
    var pct=totalCuotas>0?Math.round(pagadas/totalCuotas*100):0;
    var cuotasFaltantes=Math.max(totalCuotas-pagadas,0);
    return {id:id,cr:cr,amort:amort,pagadas:pagadas,saldoActual:saldoActual,proximaIdx:proximaIdx,activo:activo,pct:pct,cuotasFaltantes:cuotasFaltantes,color:ringColors[i%ringColors.length]};
  });

  // Orden de la lista de créditos: activos primero (los pagados/completados al final), y
  // entre los activos, del más cerca de finalizar (menos cuotas faltantes) al más lejano.
  var infosOrdenados=infos.slice().sort(function(a,b){
    if(a.activo!==b.activo) return a.activo?-1:1;
    if(!a.activo) return 0;
    return a.cuotasFaltantes-b.cuotasFaltantes;
  });

  var activos=infos.filter(function(x){return x.activo;});
  var saldoTotal=activos.reduce(function(a,x){return a+x.saldoActual;},0);
  var proximo=activos.reduce(function(best,x){
    var f=x.amort.rows[x.proximaIdx].fecha;
    return (!best||f<best.fecha)?{fecha:f,nombre:x.cr.nombre}:best;
  },null);
  var proximoFmt=proximo?new Date(proximo.fecha+'T12:00:00').toLocaleDateString('es-CO',{day:'2-digit',month:'short'}):'—';

  // Próximo pago (pill expandible): colapsado muestra cantidad de créditos con pago
  // pendiente + la fecha más cercana; expandido lista cada crédito con su próxima cuota,
  // ordenados por cuánto falta para esa fecha (de la más cercana a la más lejana) —
  // como los "días" de una cuota vencida son negativos, quedan primero automáticamente.
  var proximoPagoList=activos.map(function(x){
    var row=x.amort.rows[x.proximaIdx];
    var dias=diasHasta(row.fecha+'T12:00:00');
    // diasStatus() asume que una fecha pasada ya fue pagada (válido para Q1/Q2 de
    // nómina), pero acá solo llegan cuotas SIN marcar como pagadas (pagos[i] false),
    // así que si la fecha ya pasó, la cuota está vencida, no pagada.
    var st=diasStatus(dias);
    if(dias<0) st=Object.assign({},st,{txt:'Vencido'});
    return {id:x.id,nombre:x.cr.nombre,fecha:row.fecha,valorCuota:row.valorCuota,pct:x.pct,dias:dias,st:st};
  });
  proximoPagoList.sort(function(a,b){ return a.dias-b.dias; });
  var proximoPagoExpandHtml=proximoPagoList.map(function(p){
    var f=new Date(p.fecha+'T12:00:00').toLocaleDateString('es-CO',{day:'2-digit',month:'short'});
    return '<div class="cal-event" onclick="creditoDetalleDesdeModal=true;closeModal();openCreditoDetalle(\''+p.id+'\')">'
      +'<div class="cal-ev-left">'
      +'<div class="cal-ev-dot" style="background:var(--'+(p.st.dcls==='du'?'red':p.st.dcls==='ds'?'amb':'grn')+')"></div>'
      +'<div>'
      +'<div class="cal-ev-name">'+esc(p.nombre)+'</div>'
      +'<div class="cal-ev-sub">'+f+' · '+p.pct+'% completado</div>'
      +'</div></div>'
      +'<div class="cal-ev-right">'
      +'<div class="cal-ev-amt">'+cop(p.valorCuota)+'</div>'
      +'<div class="cal-ev-status '+p.st.dcls+'">'+p.st.txt+'</div>'
      +'</div></div>';
  }).join('');

  var headerHtml='<div class="summary" style="border-radius:var(--r2);margin-bottom:'+(activos.length?'0':'14px')+'">'
    +'<div class="stat"><div class="slbl">Activos</div><div class="sval sb">'+activos.length+'</div></div>'
    +'<div class="stat"><div class="slbl">Saldo total</div><div class="sval">'+cop(saldoTotal)+'</div></div>'
    +'<div class="stat" style="cursor:pointer" onclick="toggleCredProxPago()"><div class="slbl">Próximo pago</div><div class="sval sb">'+proximoFmt+'</div>'+(activos.length?'<div style="font-size:9px;color:var(--mut);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+activos.length+(activos.length===1?' crédito ▾':' créditos ▾')+'</div>':'')+'</div>'
    +'</div>'
    +(activos.length?'<div class="cal-event-list" id="credpp-expand" style="display:none;margin:0 0 14px">'+proximoPagoExpandHtml+'</div>':'');

  var listHtml=infosOrdenados.length?infosOrdenados.map(function(x){
    var cr=x.cr,amort=x.amort;
    var proximaFecha=x.proximaIdx!==-1?new Date(amort.rows[x.proximaIdx].fecha+'T12:00:00').toLocaleDateString('es-CO',{day:'2-digit',month:'short'}):'—';
    var proximaCuotaVal=x.proximaIdx!==-1?amort.rows[x.proximaIdx].valorCuota:0;
    var frecLbl=(cr.frecuencia==='mensual')?'Mensual':'Quincenal';
    var mensPill=cr.esMensualidad?'<span class="gtag">Mensualidad</span>':'';
    return '<div onclick="creditoDetalleDesdeModal=true;openCreditoDetalle(\''+x.id+'\')" style="cursor:pointer;background:var(--surf2);border:1px solid var(--brd2);border-radius:var(--r);padding:11px;margin-bottom:10px">'
      +'<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:7px">'
      +'<div style="display:flex;align-items:baseline;gap:6px;min-width:0;overflow:hidden">'
      +'<span style="font-size:13px;font-weight:700;color:var(--txt);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(cr.nombre)+'</span>'+mensPill
      +'<span style="font-size:11px;color:var(--mut);flex-shrink:0">'+frecLbl+'</span></div>'
      +creditoEstadoPillHtml(cr,x.activo)
      +'</div>'
      +refinanciadoLinkHtml(cr)
      +'<div style="display:flex;align-items:center;gap:12px">'
      +'<div style="position:relative;width:46px;height:46px;flex-shrink:0">'
      +'<div style="width:100%;height:100%;border-radius:50%;background:conic-gradient('+x.color+' '+(x.pct*3.6)+'deg,var(--brd) 0deg)"></div>'
      +'<div style="position:absolute;inset:5px;border-radius:50%;background:var(--surf2);display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.05">'
      +'<div style="font-size:11px;font-weight:800;color:var(--txt)">'+x.pct+'%</div>'
      +'<div style="font-size:8px;color:var(--mut)">'+x.pagadas+'/'+amort.rows.length+'</div>'
      +'</div></div>'
      +'<div style="flex:1;display:grid;grid-template-columns:1fr 1fr;gap:2px 6px;min-width:0;line-height:1.25">'
      +'<div><div style="font-size:9px;color:var(--mut);text-transform:uppercase">Saldo actual</div><div style="font-size:13px;font-weight:700;color:var(--txt)">'+cop(x.saldoActual)+'</div>'
      +'<div style="font-size:9px;color:var(--mut);margin-top:2px">Deuda inicial</div><div style="font-size:12px;color:var(--mut)">'+cop(amort.total)+'</div></div>'
      +'<div><div style="font-size:9px;color:var(--mut);text-transform:uppercase">Próximo pago</div><div style="font-size:13px;font-weight:700;color:'+x.color+'">'+proximaFecha+'</div>'
      +'<div style="font-size:9px;color:var(--mut);margin-top:2px">Valor cuota</div><div style="font-size:12px;color:var(--mut)">'+cop(proximaCuotaVal)+'</div></div>'
      +'</div>'
      +'</div>'
      +'</div>';
  }).join(''):'<div class="empty"><div class="eic" style="display:flex;justify-content:center;color:var(--mut)">'+icon('dollar',36)+'</div><p>Sin créditos. Crea uno nuevo.</p></div>';

  openModal('<div class="mtitle">Créditos</div>'
    +(infos.length?headerHtml:'')
    +listHtml
    +'<div class="macts" style="margin-top:14px">'
    +'<button class="bcnl" onclick="closeModal()">Cerrar</button>'
    +'<button class="bpri" onclick="openNewCredito()">＋ Nuevo crédito</button>'
    +'</div>');
}

function toggleCredProxPago(){
  const el=document.getElementById('credpp-expand');
  if(!el) return;
  el.style.display=el.style.display==='none'?'block':'none';
}

// Selector opcional para marcar que este crédito es en realidad una compra diferida a
// cuotas de una tarjeta (ej. "diferido a 12 meses" en el datáfono) — solo para mostrarlo
// junto a esa tarjeta y no perder de vista que esa cuota ya está "comprometida" cada mes; no
// afecta el cálculo del saldo de la tarjeta (que sigue siendo compras-abonos como siempre).
// Fila+picker de pantalla completa (mismo estándar que "Asociar a crédito" en el formulario de
// gasto) en vez de un <select> nativo — el <select> real queda oculto solo para que
// saveNewCredito()/saveEditCredito() lo sigan leyendo tal cual.
function tarjetaVinculadaFieldHtml(selectedId){
  const m=getM();
  const ids=listTCIds(m);
  if(!ids.length) return '';
  const opts='<option value="">— Ninguna —</option>'+ids.map(function(tid){
    var t=m.tarjetas[tid];
    return '<option value="'+tid+'"'+(selectedId===tid?' selected':'')+'>'+esc(t.nombre)+'</option>';
  }).join('');
  const actual=selectedId&&m.tarjetas[selectedId]?m.tarjetas[selectedId].nombre:'Ninguna';
  return '<div style="margin:10px 0 4px"><label style="display:block;font-size:12px;color:var(--mut);margin-bottom:5px;font-weight:500">¿Es una compra diferida a cuotas de una tarjeta? (opcional)</label>'
    +'<select id="cr-tc-vinc" style="display:none">'+opts+'</select>'
    +stdFormCardHtml(stdFormRowHtml('bank','var(--pur-d)','var(--pur)','Vincular a tarjeta',actual,"crAbrirPickerTarjetaVinc('cr-tc-vinc')",false))
    +'</div>';
}
// "Frecuencia de pago" solo tiene 2 valores posibles, igual que Manual/Importar en "Nuevo
// crédito" — así que en vez del patrón fila+picker de pantalla completa (pensado para listas
// más largas, como Vincular a tarjeta) usa el mismo par de píldoras .trow2, con selección
// instantánea (sin navegar a ninguna pantalla, ver crSetFrecuencia). Usado tanto en "Nuevo
// crédito" (cr-frec) como en "Editar crédito" (cr-edit-frec).
function frecuenciaFieldHtml(selectId,frecuenciaActual){
  const esMensual=frecuenciaActual==='mensual';
  return '<div style="margin:10px 0 4px"><label style="display:block;font-size:12px;color:var(--mut);margin-bottom:5px;font-weight:500">Frecuencia de pago</label>'
    +'<select id="'+selectId+'" style="display:none"><option value="quincenal"'+(esMensual?'':' selected')+'>Quincenal</option><option value="mensual"'+(esMensual?' selected':'')+'>Mensual</option></select>'
    +'<div class="trow2">'
    +'<button type="button" class="topt'+(esMensual?'':' sc')+'" onclick="crSetFrecuencia(\''+selectId+'\',\'quincenal\')">Quincenal</button>'
    +'<button type="button" class="topt'+(esMensual?' sa':'')+'" onclick="crSetFrecuencia(\''+selectId+'\',\'mensual\')">Mensual</button>'
    +'</div></div>';
}
function crSetFrecuencia(selectId,val){
  const sel=document.getElementById(selectId);
  if(sel) sel.value=val;
  const wrap=sel?sel.nextElementSibling:null;
  if(!wrap) return;
  const btns=wrap.querySelectorAll('button');
  if(btns[0]) btns[0].className='topt'+(val==='quincenal'?' sc':'');
  if(btns[1]) btns[1].className='topt'+(val==='mensual'?' sa':'');
}
// El picker de pantalla completa de "Vincular a tarjeta" reabre el formulario que lo llamó —
// crPickerReturnToFn se fija justo antes de construir ese formulario (ver openNewCredito/
// editCredito) — y restaura TODO lo demás tecleado vía snapshotModalFields/restoreModalFields
// (ver format-utils.js), ya que openModal reemplaza el formulario entero al mostrar el picker.
let crPickerReturnToFn=null;
let crPickerSnapshot=null;
function crVolverDesdePicker(){
  if(crPickerReturnToFn) crPickerReturnToFn();
  restoreModalFields(crPickerSnapshot);
  crPickerSnapshot=null;
  updateCuotaSugerida();
}
function crAbrirPickerTarjetaVinc(selectId){
  crPickerSnapshot=snapshotModalFields();
  const m=getM();
  const ids=listTCIds(m);
  const current=document.getElementById(selectId).value;
  const itemsHtml=pickerItemRow("crElegirTarjetaVinc('"+selectId+"','')",'Ninguna',current==='')
    +ids.map(function(tid){
      return pickerItemRow("crElegirTarjetaVinc('"+selectId+"','"+tid+"')",m.tarjetas[tid].nombre,current===tid);
    }).join('');
  renderPickerModal('Vincular a tarjeta',itemsHtml,null,'crVolverDesdePicker()');
}
function crElegirTarjetaVinc(selectId,tid){
  if(crPickerSnapshot) crPickerSnapshot[selectId]=tid;
  crVolverDesdePicker();
}

function openNewCredito(modo){
  modo = modo==='importar' ? 'importar' : 'manual';
  const pillsHtml='<div class="trow2" style="margin-bottom:10px">'
    +'<button class="topt'+(modo==='manual'?' sc':'')+'" onclick="openNewCredito(\'manual\')">Manual</button>'
    +'<button class="topt'+(modo==='importar'?' sa':'')+'" onclick="openNewCredito(\'importar\')">'+btnIcon('download')+'Importar</button>'
    +'</div>';

  if(modo==='importar'){
    // El flujo de importar plan de banco es independiente del de "crear crédito desde un
    // gasto" (ese solo aplica al alta manual) — se limpia el contexto para no dejarlo colgado.
    creditoDesdeGastoCtx=null;
    openModal('<div class="mtitle">Nuevo crédito</div>'
      +pillsHtml
      +formatoPlanoCreditoHtml()
      +'<input type="file" id="cr-import-file" accept=".json" style="display:none" onchange="importCreditoPlan(this)">'
      +'<button class="bpri" style="width:100%;margin-top:10px" onclick="document.getElementById(\'cr-import-file\').click()">'+btnIcon('download')+'Elegir archivo JSON</button>'
      +'<div class="macts" style="margin-top:14px"><button class="bcnl" style="grid-column:1/-1" onclick="openCreditosMenu()">Cancelar</button></div>');
    return;
  }

  crPickerReturnToFn=function(){ openNewCredito(modo); };
  const frecActual=(crPickerSnapshot&&('cr-frec' in crPickerSnapshot))?crPickerSnapshot['cr-frec']:'quincenal';
  const tcVincActual=(crPickerSnapshot&&('cr-tc-vinc' in crPickerSnapshot))?crPickerSnapshot['cr-tc-vinc']:'';

  const hoy=new Date().toISOString().slice(0,10);
  const fechaActualNew=(crPickerSnapshot&&('cr-fecha' in crPickerSnapshot))?crPickerSnapshot['cr-fecha']:hoy;
  openModal('<div class="mtitle">Nuevo crédito</div>'
    +pillsHtml
    +stdFormHeroCardHtml(stdFormNombreValorHtml('cr-nombre','','Ej: Crédito electrodomésticos','cr-valor',0,'COP · valor del préstamo','var(--pur)','updateCuotaSugerida()'))
    +'<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">'
    +'<div class="field" style="margin:0"><label>% AVAL</label><input id="cr-aval" type="number" step="0.01" placeholder="Ej: 2" oninput="updateCuotaSugerida()"></div>'
    +'<div class="field" style="margin:0"><label>Cuotas</label><input id="cr-cuotas" type="number" placeholder="Ej: 36" oninput="updateCuotaSugerida()"></div>'
    +'</div>'
    +'<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px;align-items:end">'
    +'<div class="field" style="margin:0"><label>Tasa de interés %</label><input id="cr-tasa" type="number" step="0.01" placeholder="Ej: 2.0" oninput="updateCuotaSugerida()"></div>'
    +stdFormDateFieldHtml('cr-fecha','Fecha inicio',fechaActualNew,'updateCuotaSugerida()')
    +'</div>'
    +frecuenciaFieldHtml('cr-frec',frecActual)
    +'<div class="field" style="margin-top:8px"><label>Valor de cuota manual (opcional)</label>'
    +'<input id="cr-cuota-manual" type="text" inputmode="numeric" placeholder="Se sugiere automáticamente" oninput="maskMoneyInput(this);updateCuotaSugerida()">'
    +'<div id="cr-cuota-sugerida-txt" style="font-size:11px;color:var(--acc);margin-top:4px"></div>'
    +'</div>'
    +'<div id="cr-proyeccion" style="margin-top:10px"></div>'
    +'<div class="cbx-row" style="margin-top:2px"><input type="checkbox" id="cr-esmens"'+(creditoDesdeGastoCtx?' checked':'')+'>'
    +'<label for="cr-esmens" style="font-size:13px;color:var(--txt)">Es una mensualidad (colegio, transporte, suscripción...)</label></div>'
    +repartirCuotaFieldHtml('cr-repartir',!!(crPickerSnapshot&&crPickerSnapshot['cr-repartir']))
    +tarjetaVinculadaFieldHtml(tcVincActual||null)
    +'<div class="macts">'
    +'<button class="bcnl" onclick="creditoDesdeGastoCtx=null;closeModal()">Cancelar</button>'
    +'<button class="bpri" onclick="saveNewCredito()">Crear</button>'
    +'</div>');
}

function updateCuotaSugerida(){
  const valor=moneyVal('cr-valor');
  const pctAval=parseFloat(document.getElementById('cr-aval')?.value)||0;
  const cuotas=parseInt(document.getElementById('cr-cuotas')?.value)||0;
  const tasaPct=parseFloat(document.getElementById('cr-tasa')?.value)||0;
  const txtEl=document.getElementById('cr-cuota-sugerida-txt');
  const inputManual=document.getElementById('cr-cuota-manual');
  if(!txtEl) return;
  if(valor>0 && cuotas>0){
    const aval=Math.round(valor*(pctAval/100));
    const total=valor+aval;
    const tasa=tasaPct/100;
    const pmt=calcCuotaPMT(total,tasa,cuotas);
    const pmtRedondeado=Math.round(pmt);
    txtEl.innerHTML='AVAL: '+cop(aval)+' · Total: '+cop(total)+'<br>Cuota sugerida: '+cop(pmtRedondeado);
    if(inputManual) inputManual.placeholder=cop(pmtRedondeado)+' (sugerida)';
  } else {
    txtEl.textContent='';
    if(inputManual) inputManual.placeholder='Se sugiere automáticamente';
  }
  const fechaInicio=document.getElementById('cr-fecha')?.value;
  const frecuencia=document.getElementById('cr-frec')?.value;
  const cuotaManual=moneyVal('cr-cuota-manual')||null;
  renderProyeccionCredito('cr-proyeccion',valor,pctAval,cuotas,tasaPct,fechaInicio,frecuencia,cuotaManual);
}

// Resumen (cuotas, valor de cuota, fecha fin, total a pagar, intereses) + tabla completa del
// plan de pagos para un crédito que todavía no existe (ni en "Nuevo crédito" ni en
// "Refinanciar crédito", ver js/creditos-refinanciar.js, que también llama esta función) — se
// arma un borrador sin id para calcAmortizacionSinCache, así nunca toca la caché real de
// amortización. `cuotaManual`, si se da, se valida igual que en saveNewCredito: si no cubre el
// interés del primer período, se bloquea con un mensaje en vez de mostrar una tabla sin sentido.
function renderProyeccionCredito(targetElId,valorPrestamo,pctAval,cuotas,tasaPct,fechaInicio,frecuencia,cuotaManual){
  const el=document.getElementById(targetElId); if(!el) return;
  if(!(valorPrestamo>0)||!(cuotas>0)){ el.innerHTML=''; return; }
  const tasa=tasaPct/100;
  const aval=Math.round(valorPrestamo*((pctAval||0)/100));
  const total=valorPrestamo+aval;
  if(cuotaManual){
    const interesPrimera=Math.round(total*tasa*100)/100;
    if(cuotaManual<=interesPrimera){
      el.innerHTML='<div style="font-size:12px;color:var(--red);margin-top:6px">Esta cuota ('+cop(cuotaManual)+') no alcanza a cubrir el interés de la primera cuota ('+cop(interesPrimera)+'). El saldo aumentaría en vez de disminuir. Sube la cuota o reduce la tasa.</div>';
      return;
    }
  }
  const credBorrador={valorPrestamo:valorPrestamo,pctAval:pctAval||0,cuotas:cuotas,tasa:tasaPct,fechaInicio:fechaInicio||new Date().toISOString().slice(0,10),frecuencia:frecuencia||'quincenal',valorCuotaManual:cuotaManual||null};
  var amort;
  try{ amort=calcAmortizacionSinCache(credBorrador); }catch(e){ el.innerHTML=''; return; }
  if(!amort.rows.length){ el.innerHTML=''; return; }
  const ultimaFecha=new Date(amort.rows[amort.rows.length-1].fecha+'T12:00:00').toLocaleDateString('es-CO',{day:'2-digit',month:'short',year:'numeric'});
  const totalPagar=amort.rows.reduce(function(a,r){return a+r.valorCuota;},0);
  const intereses=Math.max(0,Math.round(totalPagar-total));
  const celdaEstilo='padding:6px 8px;border-bottom:1px solid var(--brd);white-space:nowrap';
  const filasHtml=amort.rows.map(function(r){
    const f=new Date(r.fecha+'T12:00:00').toLocaleDateString('es-CO',{day:'2-digit',month:'short'});
    return '<tr>'
      +'<td style="'+celdaEstilo+';color:var(--mut)">'+r.numero+'</td>'
      +'<td style="'+celdaEstilo+';color:var(--mut)">'+f+'</td>'
      +'<td style="'+celdaEstilo+';color:var(--txt);font-weight:600;text-align:right">'+cop(r.valorCuota)+'</td>'
      +'<td style="'+celdaEstilo+';color:var(--mut);text-align:right">'+cop(r.intereses)+'</td>'
      +'<td style="'+celdaEstilo+';color:var(--mut);text-align:right">'+cop(r.capital)+'</td>'
      +'<td style="'+celdaEstilo+';color:var(--txt);text-align:right">'+cop(r.saldo)+'</td>'
      +'</tr>';
  }).join('');
  const encabezadoEstilo='padding:6px 8px;border-bottom:1px solid var(--brd2);color:var(--mut);font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.03em;white-space:nowrap;position:sticky;top:0;background:var(--surf2)';
  const tablaHtml='<table style="width:100%;border-collapse:collapse;font-size:11px">'
    +'<thead><tr>'
    +'<th style="'+encabezadoEstilo+';text-align:left">#</th>'
    +'<th style="'+encabezadoEstilo+';text-align:left">Fecha</th>'
    +'<th style="'+encabezadoEstilo+';text-align:right">Cuota</th>'
    +'<th style="'+encabezadoEstilo+';text-align:right">Interés</th>'
    +'<th style="'+encabezadoEstilo+';text-align:right">Capital</th>'
    +'<th style="'+encabezadoEstilo+';text-align:right">Saldo</th>'
    +'</tr></thead><tbody>'+filasHtml+'</tbody></table>';
  el.innerHTML='<div style="background:var(--surf2);border:1px solid var(--brd2);border-radius:var(--r2);padding:10px;font-size:12px;color:var(--mut)">'
    +'<div style="display:flex;justify-content:space-between"><span>Cuotas</span><span style="color:var(--txt);font-weight:700">'+amort.rows.length+'</span></div>'
    +'<div style="display:flex;justify-content:space-between;margin-top:3px"><span>Valor de cuota</span><span style="color:var(--acc);font-weight:700">'+cop(Math.round(amort.valorCuota))+'</span></div>'
    +'<div style="display:flex;justify-content:space-between;margin-top:3px"><span>Termina</span><span style="color:var(--txt)">'+ultimaFecha+'</span></div>'
    +'<div style="display:flex;justify-content:space-between;margin-top:3px"><span>Total a pagar</span><span style="color:var(--txt)">'+cop(Math.round(totalPagar))+'</span></div>'
    +'<div style="display:flex;justify-content:space-between;margin-top:3px"><span>Intereses</span><span style="color:var(--txt)">'+cop(intereses)+'</span></div>'
    +'</div>'
    +'<div style="font-size:11px;font-weight:700;color:var(--mut);margin:10px 0 4px;text-transform:uppercase;letter-spacing:.04em">Plan de pagos</div>'
    +'<div style="max-height:220px;overflow-y:auto;overflow-x:auto;border:1px solid var(--brd);border-radius:var(--r2)">'+tablaHtml+'</div>';
}

function saveNewCredito(){
  const nombre=document.getElementById('cr-nombre').value.trim();
  var valorPrestamo=moneyVal('cr-valor');
  const pctAval=parseFloat(document.getElementById('cr-aval').value)||0;
  const cuotas=parseInt(document.getElementById('cr-cuotas').value)||0;
  const tasa=parseFloat(document.getElementById('cr-tasa').value)||0;
  const fechaInicio=document.getElementById('cr-fecha').value;
  const frecuencia=document.getElementById('cr-frec').value;
  const cuotaManual=moneyVal('cr-cuota-manual')||null;
  const esMensualidad=document.getElementById('cr-esmens')?.checked||false;
  const tcVincEl=document.getElementById('cr-tc-vinc');
  const tcVinculada=tcVincEl&&tcVincEl.value?tcVincEl.value:null;
  // Si no se indicó el valor total del préstamo pero sí la cuota fija, se calcula el valor
  // total a partir de la cuota (cuota × cuotas, descontando el AVAL) — así basta con conocer
  // uno de los dos para crear el crédito (ej. gastos a cuotas fijas donde solo se sabe la cuota).
  if(!valorPrestamo && cuotaManual && cuotas){
    valorPrestamo=Math.round(cuotaManual*cuotas/(1+pctAval/100));
  }
  if(!nombre){showAlert('Escribe un nombre');return;}
  if(!fechaInicio){showAlert('Elige una fecha de inicio');return;}
  if(!Number.isInteger(cuotas)||cuotas<=0){showAlert('El número de cuotas debe ser un entero mayor a 0');return;}
  if(!valorPrestamo||valorPrestamo<=0){showAlert('Completa el valor del préstamo o la cuota manual');return;}
  if(tasa<0){showAlert('La tasa de interés no puede ser negativa');return;}
  if(pctAval<0){showAlert('El % de AVAL no puede ser negativo');return;}
  // Si se indicó una cuota manual, debe alcanzar a cubrir al menos el interés de la primera
  // cuota — de lo contrario el saldo aumentaría en cada cuota en vez de bajar y el crédito
  // nunca terminaría de pagarse (esto antes no se validaba en absoluto).
  if(cuotaManual){
    const totalTest=valorPrestamo+Math.round(valorPrestamo*(pctAval/100));
    const interesPrimera=Math.round(totalTest*(tasa/100)*100)/100;
    if(cuotaManual<=interesPrimera){
      showAlert('La cuota manual ('+cop(cuotaManual)+') no alcanza a cubrir el interés de la primera cuota ('+cop(interesPrimera)+'). El saldo aumentaría en vez de disminuir. Aumenta la cuota o reduce la tasa.');
      return;
    }
  }
  const id='cr_'+Date.now();
  const nuevoCredito={
    id:id, nombre:nombre, valorPrestamo:valorPrestamo, pctAval:pctAval,
    cuotas:cuotas, tasa:tasa, fechaInicio:fechaInicio, frecuencia:frecuencia,
    valorCuotaManual:cuotaManual, esMensualidad:esMensualidad, tcVinculada:tcVinculada, pagos:[]
  };
  if(frecuencia==='mensual'&&document.getElementById('cr-repartir')?.checked) nuevoCredito.repartirCuota=true;
  // Las validaciones de arriba cubren los casos previsibles (cuotas/valor/tasa inválidos), pero
  // calcAmortizacion()/crearGastoDesdeCredito() pueden seguir lanzando ante una combinación no
  // anticipada — sin este try/catch, el crédito quedaba a medio crear (creditos[id] ya escrito)
  // sin guardar ni cerrar el modal, y sin ningún mensaje de qué pasó.
  try{
    creditos[id]=nuevoCredito;
    // Si el crédito se creó desde "+ Crear crédito nuevo" en un gasto, se le agrega ahí mismo
    // el gasto de la primera cuota ya vinculado, en vez de mandar al usuario a la sección de
    // Créditos y hacerlo volver a asociarlo manualmente.
    // En ambos casos, el resto de cuotas se agrega en los meses que ya existen (ver
    // crearGastosCreditoNuevo, catalogos.js) — antes solo aparecían al crear el mes siguiente.
    if(creditoDesdeGastoCtx){
      const ctx=creditoDesdeGastoCtx; creditoDesdeGastoCtx=null;
      crearGastoDesdeCredito(id,ctx);
      const extra=crearGastosCreditoNuevo(id);
      sincronizarApartadosCredito(id);
      save();closeModal();render();
      toast(extra?('Crédito creado · '+(extra+1)+' cuotas en tus quincenas'):'Crédito creado y gasto agregado',3000);
    } else {
      const agregados=crearGastosCreditoNuevo(id);
      sincronizarApartadosCredito(id);
      save();closeModal();openCreditosMenu();
      toast(agregados?('Crédito creado · '+agregados+(agregados===1?' cuota agregada':' cuotas agregadas')+' a tus quincenas'):'Crédito creado',3000);
    }
  }catch(err){
    delete creditos[id];
    console.error('Error creando crédito:',err);
    showAlert('No se pudo crear el crédito con esos datos. Revisa los valores e intenta de nuevo.');
  }
}

// HTML con un ejemplo del JSON aceptado, para estandarizar cómo se prepara/exporta el archivo
// antes de importarlo (formato fijo: cliente.nombre, planPagos[], totales.capital). Se muestra
// inline dentro de la pastilla "Importar" de "Nuevo crédito", no como modal aparte.
function formatoPlanoCreditoHtml(){
  const ejemplo=`{
  "cliente": { "nombre": "Nombre del titular" },
  "planPagos": [
    { "cuota": 1, "fecha": "2026-28-02", "abonoCapital": 102536, "abonoInteres": 76734,
      "seguroVida": 856, "otrosConceptos": 0, "capitalizacion": 0,
      "valorCuota": 180126, "saldoParcial": 7897464 },
    { "cuota": 2, "fecha": "2026-15-03", "abonoCapital": 103415, "abonoInteres": 66838,
      "seguroVida": 845, "otrosConceptos": 0, "capitalizacion": 0,
      "valorCuota": 171098, "saldoParcial": 7794049 }
  ],
  "totales": { "capital": 8000000 }
}`;
  const ejemploHtml=ejemplo.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  return '<p style="font-size:12px;color:var(--mut);line-height:1.6;margin-bottom:10px">'
    +'El archivo debe tener esta forma. Las filas con <b style="color:var(--txt)">cuota -1 o 0</b> (desembolso) se ignoran automáticamente. '
    +'La <b style="color:var(--txt)">fecha</b> se espera como "AAAA-DD-MM" (día antes que mes, como suelen venir estos extractos), no como fecha ISO estándar.</p>'
    +'<pre style="background:var(--bg);border:1px solid var(--brd);border-radius:var(--r2);padding:10px;font-size:11px;color:var(--txt);white-space:pre;overflow:auto;max-height:280px">'+ejemploHtml+'</pre>';
}

// ── Importar plan de pagos de un crédito (JSON exacto de un banco/entidad) ──────
// Formato esperado: {cliente:{nombre}, planPagos:[{cuota, fecha, abonoCapital, abonoInteres,
// seguroVida, otrosConceptos, capitalizacion, valorCuota, saldoParcial}], totales:{capital,...}}
// Ojo: la "fecha" del banco viene como "AAAA-DD-MM" (día antes que mes), no ISO estándar.
function convertirFechaPlanoBanco(fechaStr){
  const partes=(fechaStr||'').split('-');
  if(partes.length!==3) return null;
  const anio=partes[0], dia=partes[1], mes=partes[2];
  return anio+'-'+mes+'-'+dia;
}
function parsePlanoImportado(jsonObj){
  if(!jsonObj||!Array.isArray(jsonObj.planPagos)) return null;
  const rows=jsonObj.planPagos
    .filter(function(p){ return p.cuota>=1; }) // excluye filas de desembolso (cuota -1, 0)
    .map(function(p){
      // El seguro, otros conceptos y la capitalización se suman al bucket "intereses" para
      // que capital+intereses siga siendo igual al valor real de la cuota (mismo criterio que
      // usa el cálculo interno de esta app, que no desglosa seguro por separado).
      const intereses=Math.round(((p.abonoInteres||0)+(p.seguroVida||0)+(p.otrosConceptos||0)+(p.capitalizacion||0))*100)/100;
      return {
        numero:p.cuota,
        fecha:convertirFechaPlanoBanco(p.fecha),
        valorCuota:p.valorCuota||0,
        capital:p.abonoCapital||0,
        intereses:intereses,
        saldo:p.saldoParcial||0
      };
    })
    .sort(function(a,b){ return a.numero-b.numero; });
  if(!rows.length) return null;
  const totales=jsonObj.totales||{};
  const capitalTotal=totales.capital||rows.reduce(function(a,r){return a+r.capital;},0);
  return {
    nombreSugerido:(jsonObj.cliente&&jsonObj.cliente.nombre)?jsonObj.cliente.nombre:'',
    valorPrestamo:capitalTotal,
    cuotas:rows.length,
    fechaInicio:rows[0].fecha,
    rows:rows
  };
}
function normalizarJSONPlano(text){
  // Corrige artefactos comunes al compartir/copiar el archivo (BOM de móviles,
  // o una llave "{" duplicada al inicio) que de otro modo rompen JSON.parse
  // aunque el contenido real del plano esté correcto.
  return text.replace(/^﻿/,'').replace(/^(\s*\{\s*){2,}/,'{').trim();
}
function importCreditoPlan(input){
  const file=input.files[0];
  if(!file) return;
  const reader=new FileReader();
  reader.onload=function(e){
    try{
      const parsed=JSON.parse(normalizarJSONPlano(e.target.result));
      const plano=parsePlanoImportado(parsed);
      if(!plano){ showAlert('El archivo no tiene el formato esperado (falta "planPagos").'); input.value=''; return; }
      window._importedPlano=plano;
      openModal('<div class="mtitle">Importar plan de pagos</div>'
        +'<p style="font-size:13px;color:var(--mut);line-height:1.5;margin-bottom:14px">'
        +'Se encontraron <b style="color:var(--txt)">'+plano.rows.length+' cuotas</b>, capital '+cop(plano.valorPrestamo)+'.<br>'
        +'Los montos de cada cuota (capital, interés, saldo) se usarán exactamente como vienen en el archivo, sin recalcularlos.</p>'
        +'<div class="field"><label>Nombre del crédito</label>'
        +'<input id="cip-nombre" value="'+esc(plano.nombreSugerido||'')+'" placeholder="Ej: Crédito Bancolombia"></div>'
        +'<div class="macts"><button class="bcnl" onclick="openNewCredito(\'importar\')">Cancelar</button>'
        +'<button class="bpri" onclick="confirmImportCreditoPlan()">Importar</button></div>');
    }catch(err){
      showAlert('Error al leer el archivo: '+err.message);
    }
    input.value='';
  };
  reader.readAsText(file);
}
function confirmImportCreditoPlan(){
  const plano=window._importedPlano;
  if(!plano) return;
  const nombre=(document.getElementById('cip-nombre').value||'').trim();
  if(!nombre){ showAlert('Escribe un nombre'); return; }
  const id='cr_'+Date.now();
  try{
    creditos[id]={
      id:id, nombre:nombre, valorPrestamo:plano.valorPrestamo, pctAval:0,
      cuotas:plano.cuotas, tasa:0, fechaInicio:plano.fechaInicio, frecuencia:'quincenal',
      valorCuotaManual:null, pagos:[], planImportado:plano.rows
    };
    const agregados=crearGastosCreditoNuevo(id);
    save();closeModal();openCreditosMenu();
    toast(agregados?('Plan importado · '+agregados+(agregados===1?' cuota agregada':' cuotas agregadas')+' a tus quincenas'):'Plan de pagos importado ✓',3000);
    window._importedPlano=null;
  }catch(err){
    delete creditos[id];
    console.error('Error importando plan de crédito:',err);
    showAlert('No se pudo importar el plan de pagos. Revisa que el archivo tenga el formato esperado.');
  }
}

let creditoOcultarPagadas=true;
// Píldora "Acciones" del detalle de un crédito (Abonar/Congelar/Refinanciar/Editar) — mismo
// popup anclado que Filtro/Ordenar (stdPillPopupHtml). Una sola variable de estado alcanza
// porque solo hay un detalle de crédito abierto a la vez.
let creditoAccionesOpen=false;
function toggleCreditoAccionesDropdown(id){ creditoAccionesOpen=!creditoAccionesOpen; openCreditoDetalle(id); }
// Fila de una acción dentro del popup — a diferencia de stdPillPopupOptHtml (pensada para
// seleccionar una opción, con check/casilla), estas filas disparan una acción y llevan su propio
// ícono en vez de una marca de selección.
function creditoAccionOptHtml(iconName,label,onclickAttr){
  return '<div onclick="'+onclickAttr+'" style="padding:10px 14px;font-size:12px;white-space:nowrap;cursor:pointer;color:var(--txt);font-weight:500;display:flex;align-items:center;gap:8px">'+icon(iconName,13)+label+'</div>';
}
// Pills de la lista "Mis créditos" (ver renderCreditos): a diferencia de creditoOcultarPagadas
// (que oculta CUOTAS ya pagadas dentro del detalle de UN crédito), estos controlan la lista
// completa — qué créditos se muestran (Filtro) y en qué orden (Ordenar). Ambos usan el mismo
// popup anclado (stdPillPopupHtml/stdPillPopupOptHtml, format-utils.js), compartido con
// Gastos (ver render-gastos.js) — abrir uno cierra el otro.
let credFiltro={activos:true,pagados:true,mensualidades:true,creditos:true}; // checkboxes independientes
let credListaOrden='activo';       // 'activo' (de siempre) | 'nombre' | 'saldo-desc' | 'saldo-asc' | 'pct-desc' | 'pct-asc'
let credFiltroDropdownOpen=false;
let credOrdenDropdownOpen=false;
const CRED_FILTRO_OPTS=[
  {key:'activos',label:'Mostrar activos'},
  {key:'pagados',label:'Mostrar pagados'},
  {key:'mensualidades',label:'Mensualidades'},
  {key:'creditos',label:'Créditos'}
];
const CRED_ORDEN_OPTS=[
  {key:'activo',label:'Activos primero'},
  {key:'nombre',label:'Nombre A-Z'},
  {key:'saldo-desc',label:'Mayor saldo'},
  {key:'saldo-asc',label:'Menor saldo'},
  {key:'pct-desc',label:'Mayor % pagado'},
  {key:'pct-asc',label:'Menor % pagado'}
];
function credOrdenLabel(key){
  var opt=CRED_ORDEN_OPTS.find(function(o){return o.key===key;});
  return opt?opt.label:CRED_ORDEN_OPTS[0].label;
}
function toggleCredFiltroDropdown(){ credFiltroDropdownOpen=!credFiltroDropdownOpen; credOrdenDropdownOpen=false; render(); }
function toggleCredOrdenDropdown(){ credOrdenDropdownOpen=!credOrdenDropdownOpen; credFiltroDropdownOpen=false; render(); }
// A diferencia de Ordenar (selección única, se cierra solo al elegir), Filtro es de checkboxes
// independientes — tocar una opción la prende/apaga sin cerrar el popup, para poder marcar
// varias seguidas (ej. "Mostrar pagados" + "Mensualidades") sin reabrirlo cada vez.
function toggleCredFiltroOpt(key){ credFiltro[key]=!credFiltro[key]; render(); }
function seleccionarCredOrden(key){ credListaOrden=key; credOrdenDropdownOpen=false; render(); }
let _pendingEditCredito=null; // {id, apply()} — cambios de saveEditCredito pendientes de confirmar cuando hay abonos registrados
let _pendingEditCreditoCuotaManual=null; // {id, continuar(limpiarCuotaManual)} — ver aviso de "cuota manual fija" en saveEditCredito
// true cuando se entró al detalle del crédito desde el modal "Créditos" (openCreditosMenu,
// atajo del dashboard); false cuando se entró desde la pestaña Créditos/tarjeta (vista de
// fondo, no modal). El botón "Volver" del detalle lo usa para decidir si debe reabrir ese
// modal o simplemente cerrarse y dejar ver la pestaña que ya estaba detrás — antes siempre
// reabría el modal, así que volver desde la pestaña mostraba un modal de créditos encima.
let creditoDetalleDesdeModal=false;
// Comparte la misma decisión con el botón "Volver" del pie del detalle y el "‹ Créditos" fijo
// del encabezado de la ventana (index.html, #wbg .wback) — antes este último tenía su propio
// onclick="closeWindow();openCreditosMenu()" hardcodeado, así que siempre forzaba el modal
// aunque se hubiera entrado al detalle desde la pestaña Créditos/tarjeta.
function volverDesdeCreditoDetalle(){
  closeWindow();
  if(creditoDetalleDesdeModal) openCreditosMenu(); else render();
}

function openCreditoDetalle(id){
  const cr=creditos[id]; if(!cr) return;
  const estado=calcEstadoCredito(cr);
  const amort=estado.amort, pagadas=estado.pagadasVisual, saldoActual=estado.saldoActual;
  const pagos=cr.pagos||[];
  const ocultar=creditoOcultarPagadas;

  var activoCr=estado.proximaIdx!==-1 && !cr.refinanciado;
  var proximaFechaHdr=activoCr?new Date(amort.rows[estado.proximaIdx].fecha+'T12:00:00').toLocaleDateString('es-CO',{day:'2-digit',month:'short'}):'—';
  var proximaCuotaValHdr=activoCr?amort.rows[estado.proximaIdx].valorCuota:0;

  var proximaIdx=estado.proximaIdx;
  if(proximaIdx===-1) proximaIdx=amort.rows.length-1;

  var totalCuotas=amort.rows.length;
  var cuotasPendientes=Math.max(totalCuotas-pagadas,0);
  var pctProgreso=totalCuotas>0?Math.round(pagadas/totalCuotas*100):0;
  var fechaFinFmt=amort.rows.length?new Date(amort.rows[amort.rows.length-1].fecha+'T12:00:00').toLocaleDateString('es-CO',{day:'2-digit',month:'short',year:'numeric'}):'';

  const esImportadoCr=!!(cr.planImportado&&cr.planImportado.length);

  // Abonos manuales que se aplicaron ANTES de la primera cuota (idx===-1) no quedan "sobre"
  // ninguna fila — se anclan visualmente a la fila 0 (ver eventosAbono más abajo).
  var abonosAntesDeTodo=(cr.abonos||[]).filter(function(ab){return ab.idx===-1;});
  var abonoAntesDeTodo=abonosAntesDeTodo.reduce(function(a,x){return a+x.monto;},0);

  // Cada "evento" agrupa 1+ componentes que ocurrieron en el mismo punto (misma cuota o antes
  // de la primera). Si hay más de un componente, se listan por separado con su propio botón de
  // eliminar para que el usuario pueda indicar CUÁL de los abonos quiere devolver.
  // Panel de abono: mismo ancho y padding horizontal que la fila de la cuota (no un texto
  // pequeño metido dentro de la columna de info), para que se lea como parte del mismo bloque.
  function abonoDetailsHtml(ev){
    var color=ev.color||'var(--grn)';
    var compsHtml=ev.componentes.map(function(c){
      return '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px;padding-top:4px;border-top:1px solid var(--brd)">'
        +'<span>'+c.etiqueta+'</span>'
        +'<span style="display:flex;align-items:center;gap:6px">'
        +'<span style="color:'+color+';font-weight:600">'+cop(c.monto)+'</span>'
        +'<button onclick="confirmarEliminarComponenteAbono(\''+id+'\','+ev.idx+','+(c.abId?"'"+c.abId+"'":'null')+')" style="background:none;border:1px solid rgba(224,123,123,.4);border-radius:var(--r2);padding:3px 7px;font-size:9px;color:var(--red);cursor:pointer">Eliminar</button>'
        +'</span></div>';
    }).join('');
    return '<details style="padding:9px 12px;border-bottom:1px solid var(--brd);background:rgba(0,0,0,.12)" onclick="event.stopPropagation()">'
      +'<summary style="font-size:11px;color:'+color+';font-weight:600;cursor:pointer">'+btnIcon('dollar',12)+ev.etiqueta+'</summary>'
      +'<div style="margin-top:6px;padding:8px 10px;background:var(--surf2);border-radius:var(--r2);font-size:11px;color:var(--mut)">'
      +'<div style="display:flex;justify-content:space-between"><span>Total abonado</span><span style="color:'+color+';font-weight:600">'+cop(ev.monto)+'</span></div>'
      +'<div style="display:flex;justify-content:space-between;margin-top:2px"><span>Saldo antes</span><span>'+cop(ev.saldoAntes)+'</span></div>'
      +'<div style="display:flex;justify-content:space-between;margin-top:2px"><span>Saldo después</span><span style="color:var(--txt);font-weight:600">'+cop(ev.saldoDespues)+'</span></div>'
      +compsHtml
      +'</div></details>';
  }

  var rowsHtml=amort.rows.map(function(r,i){
    var pagado=!!pagos[i];
    if(ocultar && pagado) return '';
    var esProxima=(i===proximaIdx);
    var fechaFmt=new Date(r.fecha+'T12:00:00').toLocaleDateString('es-CO',{day:'2-digit',month:'short',year:'numeric'});

    var eventosAbono=[];
    if(i===0 && abonoAntesDeTodo>0){
      eventosAbono.push({
        idx:-1, monto:abonoAntesDeTodo, saldoAntes:amort.total,
        saldoDespues:Math.max(0,Math.round((amort.total-abonoAntesDeTodo)*100)/100),
        etiqueta:'Abono a capital aplicado antes de la primera cuota',
        componentes:abonosAntesDeTodo.map(function(ab,n){
          return {abId:ab.id, monto:ab.monto, etiqueta:'Abono manual #'+(n+1)+' ('+ab.fecha+')'};
        })
      });
    }
    // Excedente (Caso 1): esta cuota se pagó por más del valor fijo de la cuota — el exceso ya
    // se aplicó a capital dentro de r.valorCuota/r.saldo (ver calcAmortizacionSinCache).
    var det=cr.pagoDetalle&&cr.pagoDetalle[i];
    var excedenteAqui=(!esImportadoCr && pagado && det && det.montoPagado!=null && amort.valorCuota && (det.montoPagado-amort.valorCuota)>1)
      ? (det.montoPagado-amort.valorCuota) : 0;
    // Abono(s) manual(es) (Caso 2) aplicados justo después de esta cuota — puede haber más de uno.
    var abonosManualesAqui=(cr.abonos||[]).filter(function(ab){return ab.idx===i;});
    var abonoManualAqui=abonosManualesAqui.reduce(function(a,x){return a+x.monto;},0);
    // Excedente y abono(s) manual(es) se agrupan en un solo desplegable (si una cuota tuviera
    // varios, poco común, se suman para el resumen pero cada uno se lista y elimina por separado).
    if(excedenteAqui>0 || abonoManualAqui>0){
      var saldoAntesCombo;
      if(excedenteAqui>0){
        var saldoPrevioFila=i>0?amort.rows[i-1].saldo:amort.total;
        saldoAntesCombo=Math.max(0,Math.round((saldoPrevioFila-(amort.valorCuota-r.intereses))*100)/100);
      } else {
        saldoAntesCombo=Math.round((r.saldo+abonoManualAqui)*100)/100;
      }
      var componentes=[];
      if(excedenteAqui>0){
        componentes.push({abId:null, monto:excedenteAqui, etiqueta:'Excedente del pago de esta cuota'});
      }
      abonosManualesAqui.forEach(function(ab,n){
        componentes.push({abId:ab.id, monto:ab.monto, etiqueta:'Abono manual #'+(n+1)+' ('+ab.fecha+')'});
      });
      eventosAbono.push({
        idx:i,
        monto:excedenteAqui+abonoManualAqui,
        saldoAntes:saldoAntesCombo,
        saldoDespues:r.saldo,
        etiqueta:'Abono a capital',
        color:'var(--amb)',
        componentes:componentes
      });
    }
    var abonoPanelesHtml=eventosAbono.map(abonoDetailsHtml).join('');

    // Insignia "❄ +N" cuando esta cuota tiene un congelamiento aplicado (ver openCongelarModal)
    // — tocarla ofrece deshacerlo, igual que un abono a capital se puede eliminar.
    var congeladaAqui=(cr.congelamientos||[]).find(function(c){return c.idx===i;});
    var congeladaBadge=congeladaAqui
      ?'<span onclick="event.stopPropagation();confirmarQuitarCongelamiento(\''+id+'\',\''+congeladaAqui.id+'\')" style="font-size:10.5px;font-weight:600;color:var(--acc);margin-left:6px;vertical-align:middle;cursor:pointer;display:inline-flex;align-items:center;gap:3px">'+icon('snowflake',9)+' +'+congeladaAqui.periodos+'</span>'
      :'';

    return '<div id="cr-row-'+i+'" style="display:flex;align-items:center;gap:9px;padding:5px 12px;border-bottom:1px solid var(--brd);'+(esProxima?'box-shadow:inset 3px 0 0 var(--acc)':'')+'">'
      +'<div onclick="toggleCuotaPago(\''+id+'\','+i+')" style="width:22px;height:22px;border-radius:50%;border:2px solid '+(pagado?'var(--grn)':'var(--mut)')+';display:flex;align-items:center;justify-content:center;cursor:pointer;background:'+(pagado?'var(--grn)':'transparent')+';flex-shrink:0">'+(pagado?'<span style="color:#fff;display:flex">'+icon('check',12)+'</span>':'<span style="font-size:10px;color:var(--mut)">'+r.numero+'</span>')+'</div>'
      +'<div style="flex:1;min-width:0">'
      +'<div style="font-size:12px;font-weight:600;color:var(--txt)">Cuota '+r.numero+' de '+totalCuotas+congeladaBadge+'</div>'
      +'<div style="font-size:10px;color:var(--mut);margin-top:1px">'+fechaFmt+' · saldo '+cop(r.saldo)+'</div>'
      +'<div style="font-size:10px;margin-top:1px"><span style="color:var(--mut)">Capital '+cop(r.capital)+' · Interés '+cop(r.intereses)+'</span></div>'
      +'</div>'
      +'<div style="text-align:right;flex-shrink:0;display:flex;align-items:center;gap:6px">'
      +'<div style="font-size:13px;font-weight:700;color:var(--txt)">'+cop(r.valorCuota)+'</div>'
      +'</div>'
      +'</div>'
      +abonoPanelesHtml;
  }).join('');

  if(ocultar && !rowsHtml){
    rowsHtml='<div style="padding:24px;text-align:center;color:var(--grn);font-size:13px;display:flex;align-items:center;justify-content:center;gap:6px">'+icon('check',14)+'Todas las cuotas están pagadas</div>';
  }

  const puedeAbonar=activoCr && !esImportadoCr;
  // Congelar solo tiene sentido con un plan calculado por esta app (no uno importado del banco,
  // donde las fechas ya vienen dadas) y con una cuota siguiente que empujar (ver
  // openCongelarModal/generarFechasCredito).
  const mActual=getM();
  const tcVincNombre=(cr.tcVinculada && mActual.tarjetas && mActual.tarjetas[cr.tcVinculada])?mActual.tarjetas[cr.tcVinculada].nombre:null;
  const tcVincBadge=tcVincNombre?'<div style="font-size:11px;color:var(--mut);margin-bottom:6px">Vinculado a tarjeta: <b style="color:var(--txt)">'+esc(tcVincNombre)+'</b></div>':'';
  var frecLbl=(cr.frecuencia==='mensual')?'Mensual':'Quincenal';
  var mensPill=cr.esMensualidad?'<span class="gtag">Mensualidad</span>':'';
  var creditoHeaderHtml='<div style="background:var(--surf2);border:1px solid var(--brd2);border-radius:var(--r);padding:11px;margin-bottom:8px">'
    +'<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:7px">'
    +'<div style="display:flex;align-items:baseline;gap:6px;min-width:0;overflow:hidden">'
    +'<span style="font-size:15px;font-weight:700;color:var(--txt);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(cr.nombre)+'</span>'+mensPill
    +'<span style="font-size:11px;color:var(--mut);flex-shrink:0">'+frecLbl+'</span></div>'
    +creditoEstadoPillHtml(cr,activoCr)
    +'</div>'
    +refinanciadoLinkHtml(cr)
    +'<div style="display:flex;align-items:center;gap:12px">'
    +'<div style="position:relative;width:66px;height:66px;flex-shrink:0">'
    +'<div style="width:100%;height:100%;border-radius:50%;background:conic-gradient(var(--acc) '+(pctProgreso*3.6)+'deg,var(--brd) 0deg)"></div>'
    +'<div style="position:absolute;inset:6px;border-radius:50%;background:var(--surf2);display:flex;flex-direction:column;align-items:center;justify-content:center">'
    +'<div style="font-size:14px;font-weight:800;color:var(--txt)">'+pctProgreso+'%</div>'
    +'<div style="font-size:9px;color:var(--mut)">'+pagadas+'/'+totalCuotas+'</div>'
    +'</div></div>'
    +'<div style="flex:1;display:grid;grid-template-columns:1fr 1fr;gap:2px 6px;min-width:0;line-height:1.25">'
    +'<div><div style="font-size:9px;color:var(--mut);text-transform:uppercase">Saldo actual</div><div style="font-size:13px;font-weight:700;color:var(--txt)">'+cop(saldoActual)+'</div>'
    +'<div style="font-size:9px;color:var(--mut);margin-top:4px">Valor total del crédito</div><div style="font-size:12px;color:var(--mut)">'+cop(amort.total)+'</div></div>'
    +'<div><div style="font-size:9px;color:var(--mut);text-transform:uppercase">'+(activoCr?'Próximo pago':'Cuota')+'</div><div style="font-size:13px;font-weight:700;color:var(--acc)">'+proximaFechaHdr+'</div>'
    +'<div style="font-size:9px;color:var(--mut);margin-top:4px">Cuota del mes</div><div style="font-size:12px;color:var(--mut)">'+cop(proximaCuotaValHdr)+'</div></div>'
    +'</div>'
    +'</div>'
    +'</div>';
  var accionesOptsHtml=''
    +(puedeAbonar?creditoAccionOptHtml('dollar','Abonar a capital','creditoAccionesOpen=false;openAbonoModal(\''+id+'\')'):'')
    +(puedeAbonar?creditoAccionOptHtml('snowflake','Congelar cuota','creditoAccionesOpen=false;openCongelarModal(\''+id+'\')'):'')
    +((activoCr&&!cr.refinanciado)?creditoAccionOptHtml('refresh','Refinanciar','creditoAccionesOpen=false;abrirRefinanciarCredito(\''+id+'\')'):'')
    +creditoAccionOptHtml('edit','Editar crédito','creditoAccionesOpen=false;editCredito(\''+id+'\')')
    +creditoAccionOptHtml('print','Imprimir comprobante','creditoAccionesOpen=false;imprimirComprobanteCredito(\''+id+'\')');
  var accionesPillHtml=stdPillPopupHtml('Acciones',creditoAccionesOpen,'toggleCreditoAccionesDropdown(\''+id+'\')',accionesOptsHtml);
  openWindow(tcVincBadge
    +creditoHeaderHtml
    +'<div style="margin-bottom:7px">'
    +'<div style="display:flex;justify-content:space-between;font-size:11px;color:var(--mut);margin-bottom:3px">'
    +'<span>'+(cuotasPendientes>0?cuotasPendientes+' cuotas pendientes':'Crédito pagado')+'</span>'
    +(cuotasPendientes>0?'<span>Termina '+fechaFinFmt+'</span>':'')
    +'</div>'
    +'<div style="height:5px;background:var(--brd);border-radius:4px;overflow:hidden">'
    +'<div style="height:100%;width:'+pctProgreso+'%;background:var(--acc2);border-radius:4px"></div>'
    +'</div>'
    +'</div>'
    +'<div style="display:flex;justify-content:flex-end;flex-wrap:wrap;gap:8px;margin-bottom:4px;position:relative">'
    +'<button onclick="toggleOcultarPagadas(\''+id+'\')" style="background:none;border:1px solid var(--brd2);border-radius:20px;padding:2px 8px;font-size:10px;color:var(--mut);cursor:pointer">'
    +(ocultar?'Mostrar pagadas':'Ocultar pagadas')+'</button>'
    +accionesPillHtml
    +'</div>'
    +'<div id="cr-list" style="max-height:380px;overflow-y:auto;border:1px solid var(--brd);border-radius:var(--r2)">'+rowsHtml+'</div>'
    +'<div class="macts" style="margin-top:10px">'
    +'<button class="bcnl" onclick="volverDesdeCreditoDetalle()">Volver</button>'
    +'<button class="bpri" style="background:var(--red);color:#fff" onclick="confirmDeleteCredito(\''+id+'\')">Eliminar</button>'
    +'</div>');

  setTimeout(function(){
    var el=document.getElementById('cr-row-'+proximaIdx);
    if(el) el.scrollIntoView({block:'center'});
  },50);
}

// Comprobante imprimible de un crédito (estilo planilla: datos generales + tabla de plan de
// pagos completa), pensado para refinanciaciones ("quiero algo que no se pueda modificar") — una
// vez impreso/guardado como PDF desde el diálogo nativo del navegador, es una foto fija del
// crédito en ese momento, aparte de la app. Se arma en #printArea (ver index.html/style.css,
// @media print) y se dispara window.print(); no usa ninguna librería nueva.
function imprimirComprobanteCredito(id){
  const cr=creditos[id]; if(!cr) return;
  const amort=calcAmortizacion(cr);
  const frecLbl=(cr.frecuencia==='mensual')?'Mensual':'Quincenal';
  const fmtFecha=function(f){ return new Date(f+'T12:00:00').toLocaleDateString('es-CO',{day:'2-digit',month:'short',year:'2-digit'}); };
  const pagadasCount=(cr.pagos||[]).filter(Boolean).length;

  const celda='border:1px solid #000;padding:1px 5px;font-size:10px';
  // Lista de campos en vez de pares fijos: así el AVAL (si no aplica) simplemente no entra a la
  // lista, sin dejar huecos ni celdas vacías — y "Cuota Sugerida" ya no se muestra (se pidió
  // quitarla, el dato que importa para el comprobante es "Valor Cuota", el que de verdad se paga).
  var camposInfo=[{label:'Valor del Préstamo',val:'<span style="color:#00c">'+cop(cr.valorPrestamo)+'</span>'}];
  if(amort.aval>0){
    camposInfo.push({label:'% AVAL',val:(cr.pctAval||0)+'%'});
    camposInfo.push({label:'AVAL',val:cop(amort.aval)});
  }
  camposInfo.push({label:'Cuotas',val:cr.cuotas||amort.rows.length});
  camposInfo.push({label:'Tasa de interés',val:(cr.tasa||0)+'%'});
  camposInfo.push({label:'TOTAL',val:cop(amort.total)});
  camposInfo.push({label:'Valor Cuota',val:cop(amort.valorCuota)});
  camposInfo.push({label:'Inicio Crédito',val:fmtFecha(cr.fechaInicio)});
  camposInfo.push({label:'Frecuencia',val:frecLbl});
  var infoFilas='';
  for(var ci=0;ci<camposInfo.length;ci+=2){
    var campoA=camposInfo[ci], campoB=camposInfo[ci+1];
    infoFilas+='<tr>'
      +'<td style="'+celda+';font-weight:bold">'+campoA.label+'</td><td style="'+celda+';text-align:right">'+campoA.val+'</td>'
      +(campoB
        ?('<td style="'+celda+';font-weight:bold">'+campoB.label+'</td><td style="'+celda+';text-align:right">'+campoB.val+'</td>')
        :'<td style="'+celda+'" colspan="2"></td>')
      +'</tr>';
  }
  const infoHtml='<table style="width:100%;border-collapse:collapse;margin-top:0">'+infoFilas+'</table>';

  const celdaTabla='border:1px solid #000;padding:1px 4px;font-size:9.5px;line-height:1.2';
  // Abonos a capital (ver openAbonoModal/js/creditos-abonos.js) agrupados por la cuota después de
  // la cual se aplicaron (idx===-1 = antes de la cuota 1) — se intercalan como una fila extra
  // justo debajo de esa cuota, en vez de aparecer en una sección aparte.
  const abonosPorIdx={};
  (cr.abonos||[]).forEach(function(ab){ (abonosPorIdx[ab.idx]=abonosPorIdx[ab.idx]||[]).push(ab); });
  const abonoRowHtml=function(ab,saldoDespues){
    return '<tr style="background:#eee;font-style:italic">'
      +'<td style="'+celdaTabla+';text-align:center">—</td>'
      +'<td style="'+celdaTabla+'">'+fmtFecha(ab.fecha)+' (Abono Adic)</td>'
      +'<td style="'+celdaTabla+';text-align:right">'+cop(ab.monto)+'</td>'
      +'<td style="'+celdaTabla+';text-align:right">'+cop(ab.monto)+'</td>'
      +'<td style="'+celdaTabla+';text-align:right">—</td>'
      +'<td style="'+celdaTabla+';text-align:right">'+cop(saldoDespues)+'</td>'
      +'<td style="'+celdaTabla+'"></td>'
      +'</tr>';
  };
  let filasHtml='';
  if(abonosPorIdx[-1]){
    var cursorIni=amort.total;
    abonosPorIdx[-1].forEach(function(ab){
      cursorIni=Math.max(0,Math.round((cursorIni-ab.monto)*100)/100);
      filasHtml+=abonoRowHtml(ab,cursorIni);
    });
  }
  amort.rows.forEach(function(r,i){
    const pagada=!!(cr.pagos&&cr.pagos[i]);
    const marca=pagada
      ?'<span style="color:#080;font-weight:bold">&#10003;</span>'
      :'<span style="display:inline-block;width:7px;height:7px;border:1px solid #000"></span>';
    // r.saldo YA incluye el efecto de un abono aplicado DESPUÉS de esta cuota (ver
    // calcAmortizacionSinCache) — para que el saldo de la cuota no se vea "afectado" por el
    // abono (y confunda, mostrando el mismo número en las dos filas), se le suma de vuelta el
    // abono acá, y el saldo real (ya rebajado) solo aparece en la fila del abono, debajo.
    const totalAquí=abonosPorIdx[i]?abonosPorIdx[i].reduce(function(a,ab){return a+ab.monto;},0):0;
    const saldoCuota=Math.round((r.saldo+totalAquí)*100)/100;
    filasHtml+='<tr>'
      +'<td style="'+celdaTabla+';text-align:center">'+r.numero+'</td>'
      +'<td style="'+celdaTabla+'">'+fmtFecha(r.fecha)+'</td>'
      +'<td style="'+celdaTabla+';text-align:right">'+cop(r.valorCuota)+'</td>'
      +'<td style="'+celdaTabla+';text-align:right">'+cop(r.capital)+'</td>'
      +'<td style="'+celdaTabla+';text-align:right">'+cop(r.intereses)+'</td>'
      +'<td style="'+celdaTabla+';text-align:right">'+cop(saldoCuota)+'</td>'
      +'<td style="'+celdaTabla+';text-align:center">'+marca+'</td>'
      +'</tr>';
    if(abonosPorIdx[i]){
      var cursor=saldoCuota;
      abonosPorIdx[i].forEach(function(ab){
        cursor=Math.max(0,Math.round((cursor-ab.monto)*100)/100);
        filasHtml+=abonoRowHtml(ab,cursor);
      });
    }
  });
  const totalAbonosGeneral=(cr.abonos||[]).reduce(function(a,ab){return a+ab.monto;},0);
  const totalCuota=amort.rows.reduce(function(a,r){return a+r.valorCuota;},0)+totalAbonosGeneral;
  const totalCapital=amort.rows.reduce(function(a,r){return a+r.capital;},0)+totalAbonosGeneral;
  const totalIntereses=amort.rows.reduce(function(a,r){return a+r.intereses;},0);
  const encCeldas='border:1px solid #000;padding:2px 4px;font-size:9px;font-weight:bold;background:#ccc;text-transform:uppercase';
  const planHtml='<table style="width:100%;border-collapse:collapse;margin-top:8px">'
    +'<thead><tr>'
    +'<th style="'+encCeldas+'">Cuota</th><th style="'+encCeldas+'">Fecha Pago</th><th style="'+encCeldas+'">Valor Cuota</th>'
    +'<th style="'+encCeldas+'">Capital</th><th style="'+encCeldas+'">Intereses</th><th style="'+encCeldas+'">Saldo</th><th style="'+encCeldas+'">Pago</th>'
    +'</tr></thead><tbody>'+filasHtml
    +'<tr style="font-weight:bold">'
    +'<td style="'+celdaTabla+'" colspan="2">Total</td>'
    +'<td style="'+celdaTabla+';text-align:right">'+cop(totalCuota)+'</td>'
    +'<td style="'+celdaTabla+';text-align:right">'+cop(totalCapital)+'</td>'
    +'<td style="'+celdaTabla+';text-align:right">'+cop(totalIntereses)+'</td>'
    +'<td style="'+celdaTabla+'"></td>'
    +'<td style="'+celdaTabla+';text-align:center">'+pagadasCount+'</td>'
    +'</tr></tbody></table>';

  document.getElementById('printArea').innerHTML=
    '<div style="font-family:Arial,Helvetica,sans-serif;color:#000;background:#fff;max-width:720px;margin:0 auto;border:2px solid #000">'
    +'<div style="text-align:center;font-size:17px;font-weight:bold;padding:4px;border-bottom:2px solid #000">Préstamo '+esc(cr.nombre)+'</div>'
    +'<div style="padding:4px">'+infoHtml+planHtml+'</div>'
    +'</div>';
  window.print();
}

// Editor completo del crédito — antes solo se podía renombrar (editNombreCredito), y
// corregir cualquier otro dato (valor, tasa, cuotas, fecha...) obligaba a borrar y recrear el
// crédito, perdiendo el historial de pagos (cr.pagos[]) y dejando gastos huérfanos.
function editCredito(id){
  const cr=creditos[id]; if(!cr) return;
  const pagadas=(cr.pagos||[]).filter(Boolean).length;
  const warnPagos=pagadas>0
    ?'<div style="font-size:12px;color:var(--amb);background:var(--amb-d);border-radius:var(--r2);padding:8px 10px;margin-bottom:12px;line-height:1.5">Este crédito ya tiene <b>'+pagadas+' cuota(s) pagada(s)</b>. Si cambias el valor, la tasa, el plazo o la fecha de inicio, la tabla de amortización se recalcula desde cero — las cuotas marcadas como pagadas siguen en su mismo número, pero podrían no coincidir exactamente con lo que ya pagaste. Revisa el detalle después de guardar.</div>'
    :'';
  crPickerReturnToFn=function(){ editCredito(id); };
  const frecActual=(crPickerSnapshot&&('cr-edit-frec' in crPickerSnapshot))?crPickerSnapshot['cr-edit-frec']:(cr.frecuencia||'quincenal');
  const tcVincActual=(crPickerSnapshot&&('cr-tc-vinc' in crPickerSnapshot))?crPickerSnapshot['cr-tc-vinc']:(cr.tcVinculada||'');
  const fechaActualEdit=(crPickerSnapshot&&('cr-edit-fecha' in crPickerSnapshot))?crPickerSnapshot['cr-edit-fecha']:cr.fechaInicio;
  openModal('<div class="mtitle">Editar crédito</div>'
    +warnPagos
    +stdFormHeroCardHtml(stdFormNombreValorHtml('cr-edit-nombre',cr.nombre,'','cr-edit-valor',cr.valorPrestamo,'COP · valor del préstamo','var(--pur)','updateCuotaSugeridaEdit()'))
    +'<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">'
    +'<div class="field" style="margin:0"><label>% AVAL</label><input id="cr-edit-aval" type="number" step="0.01" value="'+(cr.pctAval||0)+'" oninput="updateCuotaSugeridaEdit()"></div>'
    +'<div class="field" style="margin:0"><label>Cuotas</label><input id="cr-edit-cuotas" type="number" value="'+cr.cuotas+'" oninput="updateCuotaSugeridaEdit()"></div>'
    +'</div>'
    +'<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px;align-items:end">'
    +'<div class="field" style="margin:0"><label>Tasa de interés %</label><input id="cr-edit-tasa" type="number" step="0.01" value="'+(cr.tasa||0)+'" oninput="updateCuotaSugeridaEdit()"></div>'
    +stdFormDateFieldHtml('cr-edit-fecha','Fecha inicio',fechaActualEdit)
    +'</div>'
    +frecuenciaFieldHtml('cr-edit-frec',frecActual)
    +'<div class="field" style="margin-top:8px"><label>Valor de cuota manual (opcional)</label>'
    +'<input id="cr-edit-cuota-manual" type="text" inputmode="numeric" value="'+(cr.valorCuotaManual?moneyInputFmt(cr.valorCuotaManual):'')+'" placeholder="Se sugiere automáticamente" oninput="maskMoneyInput(this)">'
    +'<div id="cr-edit-cuota-sugerida-txt" style="font-size:11px;color:var(--acc);margin-top:4px"></div>'
    +'</div>'
    +'<div class="cbx-row" style="margin-top:2px"><input type="checkbox" id="cr-edit-esmens"'+(cr.esMensualidad?' checked':'')+'>'
    +'<label for="cr-edit-esmens" style="font-size:13px;color:var(--txt)">Es una mensualidad (colegio, transporte, suscripción...)</label></div>'
    +repartirCuotaFieldHtml('cr-edit-repartir',(crPickerSnapshot&&('cr-edit-repartir' in crPickerSnapshot))?crPickerSnapshot['cr-edit-repartir']:!!cr.repartirCuota)
    +tarjetaVinculadaFieldHtml(tcVincActual||null)
    +'<div class="macts">'
    +'<button class="bcnl" onclick="openCreditoDetalle(\''+id+'\')">Cancelar</button>'
    +'<button class="bpri" onclick="saveEditCredito(\''+id+'\')">Guardar</button>'
    +'</div>');
  // A diferencia del formulario de crédito NUEVO (que arranca vacío y solo muestra la cuota
  // sugerida cuando el usuario empieza a escribir), acá los campos ya traen los valores
  // actuales del crédito — se calcula de una vez para que el placeholder no aparezca vacío.
  updateCuotaSugeridaEdit();
}
// Espejo de updateCuotaSugerida() (creación) para el formulario de edición — mismos campos,
// con el prefijo "cr-edit-" en vez de "cr-".
function updateCuotaSugeridaEdit(){
  const valor=moneyVal('cr-edit-valor');
  const pctAval=parseFloat(document.getElementById('cr-edit-aval')?.value)||0;
  const cuotas=parseInt(document.getElementById('cr-edit-cuotas')?.value)||0;
  const tasaPct=parseFloat(document.getElementById('cr-edit-tasa')?.value)||0;
  const txtEl=document.getElementById('cr-edit-cuota-sugerida-txt');
  const inputManual=document.getElementById('cr-edit-cuota-manual');
  if(!txtEl) return;
  if(valor>0 && cuotas>0){
    const aval=Math.round(valor*(pctAval/100));
    const total=valor+aval;
    const tasa=tasaPct/100;
    const pmt=calcCuotaPMT(total,tasa,cuotas);
    const pmtRedondeado=Math.round(pmt);
    txtEl.innerHTML='AVAL: '+cop(aval)+' · Total: '+cop(total)+'<br>Cuota sugerida: '+cop(pmtRedondeado);
    if(inputManual) inputManual.placeholder=cop(pmtRedondeado)+' (sugerida)';
  } else {
    txtEl.textContent='';
    if(inputManual) inputManual.placeholder='Se sugiere automáticamente';
  }
}
function saveEditCredito(id){
  const cr=creditos[id]; if(!cr) return;
  const nombre=document.getElementById('cr-edit-nombre').value.trim();
  const valorPrestamo=moneyVal('cr-edit-valor');
  const pctAval=parseFloat(document.getElementById('cr-edit-aval').value)||0;
  const cuotas=parseInt(document.getElementById('cr-edit-cuotas').value)||0;
  const tasa=parseFloat(document.getElementById('cr-edit-tasa').value)||0;
  const fechaInicio=document.getElementById('cr-edit-fecha').value;
  const frecuencia=document.getElementById('cr-edit-frec').value;
  const cuotaManual=moneyVal('cr-edit-cuota-manual')||null;
  const esMensualidad=document.getElementById('cr-edit-esmens')?.checked||false;
  const tcVincEl=document.getElementById('cr-tc-vinc');
  const tcVinculada=tcVincEl&&tcVincEl.value?tcVincEl.value:null;
  const repartirCuota=frecuencia==='mensual'&&!!document.getElementById('cr-edit-repartir')?.checked;

  if(!nombre){showAlert('Escribe un nombre');return;}
  if(!Number.isInteger(cuotas)||cuotas<=0){showAlert('El número de cuotas debe ser un entero mayor a 0');return;}
  if(!valorPrestamo||valorPrestamo<=0){showAlert('El valor del préstamo debe ser mayor a 0');return;}
  if(tasa<0){showAlert('La tasa de interés no puede ser negativa');return;}
  if(pctAval<0){showAlert('El % de AVAL no puede ser negativo');return;}
  if(!fechaInicio){showAlert('Elige una fecha de inicio');return;}

  const pagadas=(cr.pagos||[]).filter(Boolean).length;
  if(cuotas<pagadas){showAlert('Ya tienes '+pagadas+' cuota(s) marcadas como pagadas — no puedes bajar el número de cuotas por debajo de esa cantidad. Desmarca cuotas pagadas primero si de verdad quieres reducir el plazo.');return;}

  if(cuotaManual){
    const totalTest=valorPrestamo+Math.round(valorPrestamo*(pctAval/100));
    const interesPrimera=Math.round(totalTest*(tasa/100)*100)/100;
    if(cuotaManual<=interesPrimera){
      showAlert('La cuota manual ('+cop(cuotaManual)+') no alcanza a cubrir el interés de la primera cuota ('+cop(interesPrimera)+'). El saldo aumentaría en vez de disminuir. Aumenta la cuota o reduce la tasa.');
      return;
    }
  }

  const nombreViejo=cr.nombre;
  // Snapshot para poder revertir si algo de abajo lanza — a diferencia de crear un crédito
  // nuevo (donde basta con borrar creditos[id]), acá cr YA es un objeto en uso; sin revertir,
  // un error a mitad de camino dejaba el crédito con campos nuevos pero sin invalidar/guardar,
  // en un estado a medias que solo se notaba al ver números raros más adelante.
  function aplicarCambiosEdicion(opts){
    opts=opts||{};
    const snapshot={nombre:cr.nombre,valorPrestamo:cr.valorPrestamo,pctAval:cr.pctAval,cuotas:cr.cuotas,
      tasa:cr.tasa,fechaInicio:cr.fechaInicio,frecuencia:cr.frecuencia,valorCuotaManual:cr.valorCuotaManual,
      esMensualidad:cr.esMensualidad,tcVinculada:cr.tcVinculada,repartirCuota:cr.repartirCuota};
    try{
      cr.nombre=nombre; cr.valorPrestamo=valorPrestamo; cr.pctAval=pctAval;
      cr.cuotas=cuotas; cr.tasa=tasa; cr.fechaInicio=fechaInicio; cr.frecuencia=frecuencia;
      // opts.limpiarCuotaManual=true: el usuario eligió "recalcular automático" en el aviso de
      // cuota manual fija (ver más abajo) — se ignora el valor que haya quedado en el campo y se
      // deja que calcAmortizacionSinCache vuelva a calcularla con la fórmula PMT normal.
      cr.valorCuotaManual=opts.limpiarCuotaManual?null:cuotaManual;
      cr.esMensualidad=esMensualidad; cr.tcVinculada=tcVinculada;
      if(repartirCuota) cr.repartirCuota=true; else delete cr.repartirCuota;
      invalidarAmortCache(id); // los campos que definen la tabla de amortización cambiaron

      // calcAmortizacion ya recalcula las cuotas FUTURAS con los nuevos datos y deja las YA
      // PAGADAS tal cual (usa el monto realmente pagado, no el teórico — ver
      // calcAmortizacionSinCache), pero eso solo afecta lo que se MUESTRA en el detalle del
      // crédito: los gastos que ya existían para esas cuotas futuras se quedaban con el valor
      // viejo. Se sincronizan acá, cuota por cuota, dejando intacta la que ya esté pagada.
      var amortNueva=calcAmortizacion(cr);
      Object.keys(db).forEach(function(k){
        var mesC=db[k];
        [mesC.q1_gastos||[], mesC.q2_gastos||[]].forEach(function(list){
          (list||[]).forEach(function(g){
            if(g.creditoId!==id || !g.numCuota || gastoEstado(g)==='pagado') return;
            var row=amortNueva.rows[g.numCuota-1];
            if(row) g.presupuesto=row.valorCuota;
          });
        });
      });

      // Igual que antes al renombrar: actualizar el nombre en los gastos ya generados que lo referencian
      if(nombreViejo!==nombre){
        Object.keys(db).forEach(function(k){
          var mes=db[k];
          [mes.q1_gastos||[], mes.q2_gastos||[]].forEach(function(list){
            list.forEach(function(g){
              if(g.creditoId===id && g.nombre===prefijoCredito(cr)+nombreViejo){
                g.nombre=prefijoCredito(cr)+nombre;
              }
            });
          });
        });
      }
      // Con fechas, frecuencia o plazo nuevos, las cuotas sin pagar pasan a la quincena que les
      // toca ahora (antes se quedaban en la quincena vieja).
      var reub=null;
      if(snapshot.fechaInicio!==fechaInicio||snapshot.frecuencia!==frecuencia||snapshot.cuotas!==cuotas){
        reub=reubicarCuotasCredito(id);
      }
      sincronizarApartadosCredito(id); // valor de las cuotas o la opción de repartir pudieron cambiar
      save();render();openCreditoDetalle(id);
      toast('Crédito actualizado'+((reub&&(reub.movidas||reub.agregadas||reub.quitadas))?' · cuotas reubicadas en sus quincenas':''),4000);
    }catch(err){
      Object.assign(cr,snapshot);
      invalidarAmortCache(id);
      console.error('Error editando crédito:',err);
      showAlert('No se pudo guardar el cambio con esos datos. Se dejó el crédito como estaba.');
    }
  }

  // Los abonos a capital (cr.abonos) están anclados a la estructura de cuotas anterior — si el
  // usuario cambia valor/tasa/plazo/fecha, esos índices dejan de tener sentido. Se avisa y se
  // limpia el historial de abonos antes de aplicar los cambios (los pagos ya marcados no se pierden).
  function procederConValidacionAbonos(limpiarCuotaManual){
    if(cr.abonos && cr.abonos.length){
      _pendingEditCredito={id:id, apply:function(){ aplicarCambiosEdicion({limpiarCuotaManual:limpiarCuotaManual}); }};
      openModal('<div class="mtitle">¿Editar crédito?</div>'
        +'<p style="font-size:13px;color:var(--mut);margin-bottom:16px">Este crédito tiene <b>'+cr.abonos.length+' abono(s) a capital</b> registrados. Editar los datos del crédito elimina el historial de esos abonos (el saldo de las cuotas ya pagadas no se pierde, pero el registro del abono sí). ¿Continuar?</p>'
        +'<div class="macts">'
        +'<button class="bcnl" onclick="editCredito(\''+id+'\')">Cancelar</button>'
        +'<button class="bpri" style="background:var(--red);color:#fff" onclick="confirmarEditCreditoConAbonos(\''+id+'\')">Continuar</button>'
        +'</div>');
      return;
    }
    aplicarCambiosEdicion({limpiarCuotaManual:limpiarCuotaManual});
  }

  // Si el crédito tenía una CUOTA MANUAL fija y el usuario no la tocó (sigue igual en el
  // formulario) pero sí cambió valor/tasa/plazo/fecha, esa cuota fija se quedaría desalineada
  // con los nuevos datos — la fórmula PMT la ignora por completo mientras exista (ver
  // calcAmortizacionSinCache), así que ninguna cuota futura reflejaría el cambio salvo la última
  // (que siempre se ajusta sola para cerrar el saldo). Se avisa y se deja elegir en vez de
  // decidir en silencio por el usuario.
  const datosFormaCambiaron=valorPrestamo!==cr.valorPrestamo||tasa!==cr.tasa||cuotas!==cr.cuotas||frecuencia!==cr.frecuencia||fechaInicio!==cr.fechaInicio;
  const cuotaManualSinTocar=cr.valorCuotaManual&&cuotaManual===cr.valorCuotaManual;
  if(datosFormaCambiaron&&cuotaManualSinTocar){
    _pendingEditCreditoCuotaManual={id:id, continuar:procederConValidacionAbonos};
    openModal('<div class="mtitle">Cuota manual fija</div>'
      +'<p style="font-size:13px;color:var(--mut);line-height:1.5;margin-bottom:16px">Este crédito tiene una <b>cuota manual fija de '+cop(cr.valorCuotaManual)+'</b>. Cambiaste el valor, la tasa, el plazo o la fecha del crédito — ¿mantienes esa cuota fija (las demás no cambiarán) o dejas que la app la recalcule automáticamente con los nuevos datos?</p>'
      +'<div style="display:flex;flex-direction:column;gap:10px">'
      +'<button class="bcnl" onclick="procederEdicionCuotaManual(\''+id+'\',false)">Recalcular automáticamente</button>'
      +'<button class="bcnl" onclick="procederEdicionCuotaManual(\''+id+'\',true)">Mantener la cuota fija</button>'
      +'</div>'
      +'<div class="macts" style="margin-top:14px"><button class="bcnl" style="grid-column:1/-1" onclick="editCredito(\''+id+'\')">Cancelar</button></div>');
    return;
  }
  procederConValidacionAbonos(false);
}
function procederEdicionCuotaManual(id,mantener){
  if(!_pendingEditCreditoCuotaManual||_pendingEditCreditoCuotaManual.id!==id) return;
  const continuar=_pendingEditCreditoCuotaManual.continuar;
  _pendingEditCreditoCuotaManual=null;
  continuar(!mantener);
}

function confirmarEditCreditoConAbonos(id){
  const cr=creditos[id]; if(!cr) return;
  if(!_pendingEditCredito || _pendingEditCredito.id!==id) return;
  cr.abonos=[];
  _pendingEditCredito.apply();
  _pendingEditCredito=null;
}

function toggleOcultarPagadas(id){
  creditoOcultarPagadas=!creditoOcultarPagadas;
  openCreditoDetalle(id);
}


function toggleCuotaPago(id,idx){
  const cr=creditos[id]; if(!cr) return;
  if(!cr.pagos) cr.pagos=[];
  const marcandoComoPagada=!cr.pagos[idx];
  // Misma regla que toggleP/confirmarPago: no se puede pagar una cuota si queda una
  // anterior sin pagar (antes solo se validaba desde la lista de gastos, no desde aquí).
  if(marcandoComoPagada){
    var pendNum=cuotaAnteriorPendiente(cr,idx);
    if(pendNum!=null){ avisoCuotaFueraDeOrden(id,pendNum,idx+1); return; }
  }
  cr.pagos[idx]=marcandoComoPagada;
  if(marcandoComoPagada){
    if(!cr.pagoDetalle) cr.pagoDetalle={};
    var amort=calcAmortizacion(cr);
    cr.pagoDetalle[idx]={montoPagado:amort.rows[idx]?amort.rows[idx].valorCuota:0};
  } else if(cr.pagoDetalle){
    delete cr.pagoDetalle[idx];
    invalidarAmortCache(id); // por si el pago tenía un monto real distinto al teórico (abono)
  }
  // Sincronizar el gasto correspondiente en Q1/Q2 si existe en algún mes
  const numCuota=idx+1;
  Object.keys(db).forEach(function(k){
    var mes=db[k];
    [mes.q1_gastos||[], mes.q2_gastos||[]].forEach(function(list){
      var g=list.find(function(x){return x.creditoId===id&&x.numCuota===numCuota;});
      if(g){ setGastoEstado(g,cr.pagos[idx]?'pagado':null); }
    });
  });
  save();
  render(); // actualizar Q1/Q2 de fondo si el gasto cambió
  openCreditoDetalle(id);
}

// Gastos SIN PAGAR de las cuotas de un crédito, en todos los meses — son los que se borran al
// eliminar el crédito (ver deleteCredito).
function gastosPendientesCredito(id){
  const out=[];
  Object.keys(db).forEach(function(k){
    var mes=db[k];
    (mes.q1_gastos||[]).concat(mes.q2_gastos||[]).forEach(function(g){
      if(g.creditoId===id && !g.pagado_flag) out.push(g);
    });
  });
  return out;
}
function confirmDeleteCredito(id){
  const cr=creditos[id]; if(!cr) return;
  const pend=gastosPendientesCredito(id).length;
  const txtPend=pend
    ?('Se borrarán también <b style="color:var(--txt)">'+pend+(pend===1?' cuota pendiente':' cuotas pendientes')+'</b> de tus quincenas. ')
    :'';
  openModal('<div class="mtitle">¿Eliminar '+esc(cr.nombre)+'?</div>'
    +'<p style="font-size:13px;color:var(--mut);line-height:1.5;margin-bottom:16px">Esta acción no se puede deshacer. '+txtPend
    +'Las cuotas que ya pagaste se conservan como historial (sin número de cuota ni progreso), igual que las deducciones de nómina.</p>'
    +'<div class="macts">'
    +'<button class="bcnl" onclick="openCreditoDetalle(\''+id+'\')">Cancelar</button>'
    +'<button class="bpri" style="background:var(--red);color:#fff" onclick="deleteCredito(\''+id+'\')">Eliminar</button>'
    +'</div>');
}

// Al eliminar un crédito: los gastos de cuotas SIN PAGAR se borran de todos los meses (antes
// quedaban sueltos restando del disponible por una deuda que ya no existe en la app); los ya
// pagados se conservan como historial y, igual que las deducciones de nómina, se desvinculan
// (sin creditoId ni número de cuota) en vez de quedar apuntando a un crédito que ya no existe.
function deleteCredito(id){
  var borrados=0;
  Object.keys(db).forEach(function(k){
    var mes=db[k];
    ['q1_gastos','q2_gastos'].forEach(function(key){
      var lista=mes[key]||[];
      var quedan=lista.filter(function(g){
        if(g.creditoId!==id) return true;
        if(g.pagado_flag){ g.creditoId=null; g.numCuota=null; delete g.apartadoMonto; return true; }
        // Recordatorio de la Agenda enlazado: queda sin gasto (igual que agBorrarSoloGasto).
        if(g.agendaId && Array.isArray(mes.agenda)){
          var it=mes.agenda.find(function(x){return x.id===g.agendaId;});
          if(it && it.gastoId===g.id) it.gastoId=null;
        }
        borrados++;
        return false;
      });
      if(quedan.length!==lista.length) mes[key]=quedan;
    });
    var nom=mes.nomina;
    if(nom){
      ['ded_q1','ded_q2'].forEach(function(key){
        (nom[key]||[]).forEach(function(d){
          if(d.creditoId===id){ d.creditoId=null; d.numCuota=null; }
        });
      });
    }
  });
  delete creditos[id];
  invalidarAmortCache(id);
  sincronizarApartadosCredito(id); // sin crédito: quita sus "Apartar cuota"
  save();closeModal();closeWindow();openCreditosMenu();render();
  toast(borrados?('Crédito eliminado · '+borrados+(borrados===1?' cuota pendiente borrada':' cuotas pendientes borradas')):'Crédito eliminado',3000);
}


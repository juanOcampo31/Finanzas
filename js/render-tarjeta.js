// ── Tarjeta: interfaz ─────────────────────────────────────────────────────────
// Fase 2 de la migración a una arquitectura más modular: separado de render.js — todo lo
// relacionado con la pestaña Tarjeta (movimientos, resumen, alta de tarjeta) vive acá.
//
// Chip compacto "✓ $X" de una compra de tarjeta con abonos ligados (ver abonadoChip en renderTC):
// tocarlo despliega/oculta su detalle (abonoTCDetalleHtml) sin reconstruir toda la lista de
// movimientos, mismo patrón que toggleGG.
function toggleTCAbono(movId){
  tcAbonoOpen[movId]=!tcAbonoOpen[movId];
  const w=document.getElementById('tcab-'+movId);
  if(w) w.style.display=tcAbonoOpen[movId]?'block':'none';
}
function renderTC(m) {
  if(!m.tarjetas) m.tarjetas={};
  const tcIds=listTCIds(m);
  if(tcIds.length===0){
    // Crear primera tarjeta automáticamente
    getTC(m,'tc1'); save();
    return renderTC(getM());
  }
  if(!curTC || !m.tarjetas[curTC]) curTC=tcIds[0];

  const t=getTC(m,curTC);
  const tc=t.movimientos||[];
  const info=t.info||{fechaCorte:null,fechaPago:null,cupo:null};
  const sugerida=calcFechaSugerida(info.fechaPago);
  const tcOpen=tcInfoOpen;

  function fmtInfoDate(s){
    if(!s) return '<span style="color:var(--mut);font-style:italic">No definida</span>';
    const d=new Date(s+'T12:00:00');
    return d.toLocaleDateString('es-CO',{day:'numeric',month:'long',year:'numeric'});
  }

  // ── Selector de tarjetas (píldoras, compartido con el picker de Inicio) —
  // va dentro del mismo panel tc-mini, igual que en Inicio.
  var cardPills=buildTcPickerHtml(m,tcIds,curTC,true);
  const tcMiniHtml=buildTcMiniHtml(m,curTC,null,cardPills);

  const compras=tc.filter(function(x){return x.tipo==='Compra';}).reduce(function(a,x){return a+Math.abs(x.valor||0);},0);
  const abonos =tc.filter(function(x){return x.tipo==='Abono';}).reduce(function(a,x){return a+Math.abs(x.valor||0);},0);
  const saldo=compras-abonos;

  const cupoDisp=info.cupo?info.cupo-saldo:null;
  const cupoRows=info.cupo
    ?'<div class="nrow"><span class="nlbl">Cupo total</span><span class="nval g">'+cop(info.cupo)+'</span></div>'
     +'<div class="nrow" style="background:rgba(0,0,0,.15)"><span class="nlbl">Cupo disponible</span>'
     +'<span class="nval" style="color:var(--'+(cupoDisp>=0?'grn':'red')+')">'+cop(cupoDisp)+'</span></div>'
    :'';
  const fechaRows=''
    +'<div class="nrow"><span class="nlbl">Fecha de corte</span><span class="nval">'+fmtInfoDate(info.fechaCorte)+'</span></div>'
    +'<div class="nrow"><span class="nlbl">Fecha de pago</span><span class="nval">'+fmtInfoDate(info.fechaPago)+'</span></div>'
    +'<div class="nrow" style="background:rgba(0,0,0,.15)"><span class="nlbl">Fecha sugerida de pago</span>'
    +'<span class="nval" style="color:var(--acc)">'+(sugerida?fmtInfoDate(sugerida):'<span style="color:var(--mut);font-style:italic">Define fecha de pago</span>')+'</span></div>';
  const infoBody=tcOpen?(cupoRows+fechaRows
    +'<div class="trow" style="justify-content:space-between;border-top:1px solid var(--brd)">'
    +'<button class="btn-sutil" onclick="editTCInfo()" style="display:inline-flex;align-items:center;gap:5px">'+icon('edit',12)+'Editar información</button>'
    +'<button class="nedit" style="padding:4px 12px;font-size:12px;color:var(--red)" onclick="confirmDeleteCard(\''+curTC+'\')">Eliminar tarjeta</button>'
    +'</div>'):'';

  const headerCard='<div class="card" style="padding:12px 14px;margin-bottom:10px">'
    +'<div style="display:flex;align-items:center;justify-content:space-between">'
    +'<span style="font-size:12px;font-weight:700;color:var(--mut)">Información de la tarjeta</span>'
    +'<button onclick="toggleTCInfo()" style="background:none;border:none;color:var(--mut);cursor:pointer;padding:2px 8px;flex-shrink:0;display:flex;align-items:center">'+icon('dots',18)+'</button>'
    +'</div>'
    +(tcOpen?'<div style="margin-top:8px;border-top:1px solid var(--brd);padding-top:6px">'+infoBody+'</div>':'')
    +'</div>';

  // Créditos marcados como "compra diferida a cuotas" de esta tarjeta (cr.tcVinculada===curTC)
  // — solo informativo/de seguimiento: no afecta el saldo de la tarjeta (que sigue siendo
  // compras−abonos como siempre), pero antes no había ningún lugar donde ver, junto a la
  // tarjeta, qué cuotas fijas diferidas están corriendo sobre ella.
  var creditosVinculados=Object.keys(creditos).filter(function(cid){return creditos[cid].tcVinculada===curTC;});
  var creditosVinculadosHtml='';
  if(creditosVinculados.length){
    var filas=creditosVinculados.map(function(cid){
      var cr=creditos[cid];
      var estado=calcEstadoCredito(cr);
      return '<div onclick="creditoDetalleDesdeModal=false;openCreditoDetalle(\''+cid+'\')" style="display:flex;justify-content:space-between;align-items:center;padding:5px 12px;border-bottom:1px solid var(--brd);cursor:pointer">'
        +'<div><div style="font-size:12px;font-weight:600;color:var(--txt)">'+esc(cr.nombre)+'</div>'
        +'<div style="font-size:10px;color:var(--mut);margin-top:1px">'+estado.pagadasVisual+'/'+estado.amort.rows.length+' cuotas pagadas</div></div>'
        +'<div style="font-size:13px;font-weight:700;color:var(--txt)">'+cop(estado.saldoActual)+'</div>'
        +'</div>';
    }).join('');
    creditosVinculadosHtml='<div style="display:flex;justify-content:space-between;align-items:center;padding:2px 4px 8px"><span style="font-size:15px;font-weight:700;color:var(--txt)">Compras diferidas a cuotas</span></div>'
      +'<div class="card" style="margin-bottom:10px">'+filas+'</div>';
  }

  if(!tc.length) return tcMiniHtml+headerCard+creditosVinculadosHtml+'<div class="empty"><div class="eic" style="display:flex;justify-content:center;color:var(--mut)">'+icon('card',36)+'</div><p>Sin movimientos. Toca + para agregar.</p></div>';

  // Cada movimiento es su propia fila (antes se agrupaban por descripción — un "Gasolina" del
  // 3 y otro del 20 quedaban plegados bajo una sola fila "Gasolina", había que expandirla para
  // ver/editar cada uno) — EXCEPTO los abonos ligados a una compra puntual (movimientoId, ver
  // abrirAbonoMovimiento en tarjeta.js): esos no aparecen como fila propia en la lista general,
  // se resumen en el chip "✓ $X" de su compra (ver abonadoChip) — tocarlo despliega este detalle
  // (total abonado, saldo antes/después, cada abono individual con su botón de eliminar), igual
  // que "Abono a capital" en el detalle de un crédito (ver abonoDetailsHtml en creditos.js), pero
  // con el estado de abierto/cerrado en tcAbonoOpen para no perderlo entre renders (ver toggleTCAbono).
  function abonoTCDetalleHtml(compra,ligados){
    var color='var(--grn)';
    var totalAbonado=ligados.reduce(function(a,y){return a+Math.abs(y.valor||0);},0);
    var saldoAntes=Math.abs(compra.valor||0);
    // Sin Math.max(0,...): si los abonos superan el valor de la compra, el saldo después queda
    // negativo a propósito (un crédito a favor sobre ese movimiento puntual) en vez de quedar
    // oculto en $0 — el excedente de todas formas ya cuenta en el saldo total de la tarjeta.
    var saldoDespues=Math.round((saldoAntes-totalAbonado)*100)/100;
    var saldoDespuesColor=saldoDespues<0?'var(--red)':'var(--txt)';
    var saldoDespuesTxt=saldoDespues<0?('-'+cop(Math.abs(saldoDespues))):cop(saldoDespues);
    var compsHtml=ligados.slice().sort(function(a,b){return a.fecha>b.fecha?-1:a.fecha<b.fecha?1:0;}).map(function(y){
      return '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px;padding-top:4px;border-top:1px solid var(--brd)">'
        +'<span>'+esc(y.descripcion||'Abono')+' ('+fmtD(y.fecha)+')</span>'
        +'<span style="display:flex;align-items:center;gap:6px">'
        +'<span style="color:'+color+';font-weight:600">'+cop(Math.abs(y.valor||0))+'</span>'
        +'<button onclick="event.stopPropagation();confirmarEliminarAbonoTC(\''+y.id+'\')" style="background:none;border:1px solid rgba(224,123,123,.4);border-radius:var(--r2);padding:3px 7px;font-size:9px;color:var(--red);cursor:pointer">Eliminar</button>'
        +'</span></div>';
    }).join('');
    return '<div style="padding:8px 10px;background:var(--surf2);border-radius:var(--r2);font-size:11px;color:var(--mut)">'
      +'<div style="display:flex;justify-content:space-between"><span>Total abonado</span><span style="color:'+color+';font-weight:600">'+cop(totalAbonado)+'</span></div>'
      +'<div style="display:flex;justify-content:space-between;margin-top:2px"><span>Saldo antes</span><span>'+cop(saldoAntes)+'</span></div>'
      +'<div style="display:flex;justify-content:space-between;margin-top:2px"><span>Saldo después</span><span style="color:'+saldoDespuesColor+';font-weight:600">'+saldoDespuesTxt+'</span></div>'
      +compsHtml
      +'</div>';
  }

  var abonosPorCompra={};
  tc.forEach(function(x){
    if(x.tipo==='Abono'&&x.movimientoId){
      if(!abonosPorCompra[x.movimientoId]) abonosPorCompra[x.movimientoId]=[];
      abonosPorCompra[x.movimientoId].push(x);
    }
  });
  var idsAgrupados={};
  Object.keys(abonosPorCompra).forEach(function(compraId){
    // Si la compra padre ya no existe (se borró), sus abonos quedan huérfanos — se muestran
    // sueltos como cualquier otro movimiento, en vez de perderse de la lista.
    if(tc.some(function(y){return y.id===compraId;})){
      abonosPorCompra[compraId].forEach(function(a){ idsAgrupados[a.id]=true; });
    } else {
      delete abonosPorCompra[compraId];
    }
  });
  var topMovs=tc.filter(function(x){ return !idsAgrupados[x.id]; });
  var sorted=[...topMovs].sort(function(a,b){return a.fecha>b.fecha?-1:a.fecha<b.fecha?1:0;});
  var grupoRows=sorted.map(function(x){
    // Saldo que viene del mes anterior (ver agregarRefRestoTC en gasto-pago.js): solo
    // referencia, no suma al saldo de este mes. "Pendiente" hasta pagar su Resto, luego "Pagado".
    if(x.tipo==='SaldoAnterior'){
      return '<div class="tc-group"><div class="tc-group-head" style="cursor:default">'
        +'<div class="tcic" style="background:var(--surf2);color:'+(x.pagado?'var(--grn)':'var(--amb)')+'">'+icon(x.pagado?'check':'refresh',13)+'</div>'
        +'<div style="flex:1;min-width:0">'
        +'<div class="tcdesc">'+esc(x.descripcion||'Saldo pendiente')+'</div>'
        +'<div class="tcdate">'+(x.pagado?'Pagado en la Q1':'Pendiente · se paga en la Q1')+'</div>'
        +'</div>'
        +'<div style="text-align:right">'+(x.pagado
          ?'<div class="tcval" style="color:var(--mut);text-decoration:line-through;font-size:11px">'+cop(Math.abs(x.valor||0))+'</div><div class="tcval a">Pagado</div>'
          :'<div class="tcval" style="color:var(--amb)">'+cop(Math.abs(x.valor||0))+'</div>')
        +'</div>'
        +'</div></div>';
    }
    var ab=x.tipo==='Abono';
    var ligados=(!ab&&abonosPorCompra[x.id])?abonosPorCompra[x.id]:null;
    var totalAbonado=ligados?ligados.reduce(function(a,y){return a+Math.abs(y.valor||0);},0):0;
    // Sin Math.max(0,...): si lo abonado supera el valor de la compra, saldoMov queda negativo
    // a propósito (crédito a favor sobre ESA compra) en vez de esconderse en $0 — ver
    // abonoTCDetailsHtml, mismo criterio.
    var saldoMov=ligados?Math.round((Math.abs(x.valor||0)-totalAbonado)*100)/100:Math.abs(x.valor||0);

    var extraInfo='', abonarBtn='', abonadoChip='';
    if(!ab){
      if(saldoMov>0){
        abonarBtn='<button onclick="event.stopPropagation();abrirAbonoMovimiento(\''+x.id+'\')" class="btn-sutil">Abonar</button>';
      }
      if(ligados&&totalAbonado>0){
        abonadoChip='<span class="tc-abonado-chip" onclick="event.stopPropagation();toggleTCAbono(\''+x.id+'\')">'+icon('check',9)+cop(totalAbonado)+'</span>';
      }
    } else if(x.movimientoId){
      var compraOrigen=tc.find(function(y){return y.id===x.movimientoId;});
      if(compraOrigen) extraInfo='<div style="font-size:10px;color:var(--mut);margin-top:1px">→ '+esc(compraOrigen.descripcion||'')+'</div>';
    }
    // Con abonos ligados, el valor mostrado en la fila es el SALDO de esa compra (lo que queda
    // por pagar, o negativo si se abonó de más), no el valor original — el original se deja
    // tachado, chiquito, como referencia. Ya pagada exacto, se reemplaza por "Pagado".
    var valorOriginalHtml=(ligados&&totalAbonado>0)?'<div style="font-size:10px;color:var(--mut);text-decoration:line-through">'+cop(Math.abs(x.valor||0))+'</div>':'';
    var tcValHtml;
    if(ligados&&saldoMov<0){
      tcValHtml='<div class="tcval a">-'+cop(Math.abs(saldoMov))+' a favor</div>';
    } else if(ligados&&saldoMov===0){
      tcValHtml='<div class="tcval a">Pagado</div>';
    } else {
      tcValHtml='<div class="tcval '+(ab?'a':'c')+'">'+(ab?'-':'+')+cop(saldoMov)+'</div>';
    }
    return '<div class="tc-group">'
      +'<div class="tc-group-head" onclick="editTC(\''+x.id+'\')" style="cursor:pointer">'
      +'<div class="tcic '+(ab?'a':'c')+'">'+icon(ab?'arrowDown':'arrowUp',14)+'</div>'
      +'<div style="flex:1;min-width:0">'
      +'<div class="tcdesc">'+esc(x.descripcion||'Sin descripción')+'</div>'
      +'<div class="tcdate" style="display:flex;align-items:center;gap:6px">'+fmtD(x.fecha)+abonadoChip+'</div>'
      +extraInfo
      +'</div>'
      +'<div style="text-align:right;display:flex;align-items:center;gap:8px">'
      +abonarBtn
      +'<div>'+valorOriginalHtml+tcValHtml+'</div>'
      +'</div>'
      +'</div>'
      +(ligados&&ligados.length?('<div id="tcab-'+x.id+'" style="display:'+(tcAbonoOpen[x.id]?'block':'none')+';padding:0 14px 10px">'+abonoTCDetalleHtml(x,ligados)+'</div>'):'')
      +'</div>';
  }).join('');

  const periodoTotal=compras+abonos;
  const comprasDeg=periodoTotal>0?(compras/periodoTotal)*360:0;
  const icSwap='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>';
  const resumenRow='<div style="display:flex;align-items:center;gap:12px;padding:14px;border-top:1px solid var(--brd)">'
    +'<div style="width:34px;height:34px;border-radius:10px;background:var(--surf2);color:var(--mut);display:flex;align-items:center;justify-content:center;flex-shrink:0">'+icSwap+'</div>'
    +'<div style="flex:1;min-width:0">'
    +'<div style="font-size:11px;color:var(--mut);margin-bottom:3px">Resumen del periodo</div>'
    +'<div style="font-size:13px"><span style="color:var(--mut)">Compras</span> <span style="font-weight:600;color:var(--txt)">'+cop(compras)+'</span>'
    +'<span style="color:var(--mut);margin:0 5px">|</span><span style="color:var(--mut)">Abonos</span> <span style="font-weight:600;color:var(--grn)">- '+cop(abonos)+'</span></div>'
    +'</div>'
    +(periodoTotal>0?('<div style="position:relative;width:44px;height:44px;flex-shrink:0">'
      +'<div style="width:100%;height:100%;border-radius:50%;background:conic-gradient(var(--mut) '+comprasDeg+'deg,var(--grn) 0deg)"></div>'
      +'<div style="position:absolute;inset:8px;border-radius:50%;background:var(--surf)"></div>'
      +'</div>'):'')
    +'</div>';

  return tcMiniHtml+headerCard+creditosVinculadosHtml
    +'<div style="display:flex;justify-content:space-between;align-items:center;padding:2px 4px 8px">'
    +'<span style="font-size:15px;font-weight:700;color:var(--txt)">Movimientos</span>'
    +'<button class="btn-sutil" onclick="abrirReporteTC()" style="display:inline-flex;align-items:center;gap:5px">'+icon('clipboard',12)+'Reporte</button>'
    +'</div>'
    +'<div class="card">'
    +grupoRows
    +resumenRow
    +'</div>';
}

// ── Reporte del mes ─────────────────────────────────────────────────────────────────────────
// Todas las compras y abonos de la tarjeta en el mes (incluidos los abonos ligados a una compra,
// que en la lista normal van plegados), en orden de fecha (del más antiguo al más reciente) y con
// el saldo acumulado. "Saldo pendiente de <mes>" (SaldoAnterior) no entra: es solo referencia.
function movimientosReporteTC(m,tcId){
  const t=getTC(m,tcId);
  return (t.movimientos||[])
    .map(function(x,i){return {x:x,i:i};})
    .filter(function(o){return o.x.tipo==='Compra'||o.x.tipo==='Abono';})
    .sort(function(a,b){
      const fa=a.x.fecha||'', fb=b.x.fecha||'';
      return fa<fb?-1:fa>fb?1:a.i-b.i; // misma fecha: en el orden en que se registraron
    })
    .map(function(o){return o.x;});
}
function datosReporteTC(m,tcId){
  const movs=movimientosReporteTC(m,tcId);
  let compras=0, abonos=0;
  movs.forEach(function(x){ const v=Math.abs(x.valor||0); if(x.tipo==='Abono') abonos+=v; else compras+=v; });
  return {t:getTC(m,tcId), movs:movs, compras:compras, abonos:abonos, saldo:compras-abonos};
}
// Tabla Fecha | Descripción | Compras | Abonos, con el total de cada columna al pie. `pdf`: misma
// tabla con colores fijos (fondo blanco) para imprimir / guardar como PDF.
function tablaReporteTCHtml(d,pdf){
  const c=pdf?{txt:'#1a1a1a',mut:'#666',brd:'#ddd',grn:'#1f8a4c',head:'#f2f4f7'}
             :{txt:'var(--txt)',mut:'var(--mut)',brd:'var(--brd)',grn:'var(--grn)',head:'var(--surf2)'};
  const td='padding:3px 6px;line-height:1.25;border-top:1px solid '+c.brd+';';
  const num='text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums;';
  const filas=d.movs.map(function(x){
    const ab=x.tipo==='Abono', v=cop(Math.abs(x.valor||0));
    return '<tr>'
      +'<td style="'+td+'white-space:nowrap;color:'+c.mut+';font-weight:700">'+(x.fecha?fmtD(x.fecha):'—')+'</td>'
      +'<td style="'+td+'color:'+c.txt+';word-break:break-word">'+esc(x.descripcion||(ab?'Abono':'Compra'))+'</td>'
      +'<td style="'+td+num+'color:'+c.txt+';font-weight:600">'+(ab?'':v)+'</td>'
      +'<td style="'+td+num+'color:'+c.grn+';font-weight:600">'+(ab?v:'')+'</td>'
      +'</tr>';
  }).join('');
  const th='padding:4px 6px;font-size:10px;text-transform:uppercase;letter-spacing:.03em;color:'+c.mut+';background:'+c.head+';';
  const tf='padding:5px 6px;border-top:2px solid '+c.brd+';font-weight:800;';
  return '<table style="width:100%;border-collapse:collapse;font-size:12px">'
    +'<thead><tr><th style="'+th+'text-align:left">Fecha</th><th style="'+th+'text-align:left">Descripción</th><th style="'+th+'text-align:right">Compras</th><th style="'+th+'text-align:right">Abonos</th></tr></thead>'
    +'<tbody>'+filas+'</tbody>'
    +'<tfoot><tr><td colspan="2" style="'+tf+'color:'+c.txt+'">Total</td>'
    +'<td style="'+tf+num+'color:'+c.txt+'">'+cop(d.compras)+'</td>'
    +'<td style="'+tf+num+'color:'+c.grn+'">'+cop(d.abonos)+'</td></tr></tfoot>'
    +'</table>';
}
function saldoReporteTCTxt(d){ return (d.saldo<0?'-':'')+cop(Math.abs(d.saldo)); }
function abrirReporteTC(){
  const m=getM(), d=datosReporteTC(m,curTC);
  const n=d.movs.length;
  openModal(stdFormHeaderHtml('Reporte de la tarjeta')
    +'<p style="font-size:12.5px;color:var(--mut);margin:0 0 10px;text-align:center">'+esc(d.t.nombre||'Tarjeta')+' · '+esc(m.nombre)+' '+(m.año||'')+' · '+n+' movimiento'+(n===1?'':'s')+'</p>'
    +(n
      ?'<div style="margin:0 0 10px;background:var(--surf);border:1px solid var(--brd);border-radius:16px;overflow:hidden">'+tablaReporteTCHtml(d,false)+'</div>'
       +'<div style="display:flex;justify-content:space-between;align-items:center;margin:0 0 12px;padding:9px 14px;background:var(--surf);border:1px solid var(--brd);border-radius:16px;font-size:13.5px">'
       +'<span style="color:var(--mut);font-weight:700">Saldo del mes <span style="font-weight:500;font-size:11px">(compras − abonos)</span></span>'
       +'<span style="font-weight:800;color:'+(d.saldo>0?'var(--red)':'var(--grn)')+'">'+saldoReporteTCTxt(d)+'</span></div>'
      :'<p style="text-align:center;color:var(--mut);font-size:13px;margin:16px 0">Sin compras ni abonos este mes.</p>')
    +'<div style="display:flex;flex-direction:column;gap:8px">'
    +(n?'<button class="bpri" style="width:100%;padding:12px 0;border-radius:14px;font-size:14px;display:flex;align-items:center;justify-content:center;gap:6px" onclick="exportarReporteTCPdf()">'+icon('download',14)+'Exportar a PDF</button>'
       +'<button class="btn-sutil" style="width:100%;padding:10px 0;border-radius:14px;font-size:13px;display:flex;align-items:center;justify-content:center;gap:6px" onclick="copiarReporteTC()">'+icon('clipboard',13)+'Copiar como texto</button>':'')
    +'<button type="button" onclick="closeModal()" style="width:100%;text-align:center;background:none;border:none;color:var(--mut);font-size:13px;font-weight:700;cursor:pointer;padding:2px">Cerrar</button>'
    +'</div>');
}
// PDF sin librerías, igual que el comprobante de crédito (imprimirComprobanteCredito): se arma
// el reporte en #printArea (style.css, @media print oculta el resto de la app) y window.print()
// abre el diálogo del sistema, donde se elige "Guardar como PDF". El título del documento se
// cambia mientras tanto porque el navegador lo usa como nombre sugerido del archivo.
function exportarReporteTCPdf(){
  const m=getM(), d=datosReporteTC(m,curTC);
  const nombre=(d.t.nombre||'Tarjeta')+' '+m.nombre+' '+(m.año||'');
  document.getElementById('printArea').innerHTML='<div style="font-family:Arial,Helvetica,sans-serif;color:#1a1a1a">'
    +'<div style="font-size:20px;font-weight:800;margin-bottom:2px">Reporte de la tarjeta</div>'
    +'<div style="font-size:13px;color:#666;margin-bottom:14px">'+esc(nombre)+' · '+d.movs.length+' movimientos · generado el '+new Date().toLocaleDateString('es-CO')+'</div>'
    +tablaReporteTCHtml(d,true)
    +'<div style="display:flex;justify-content:space-between;margin-top:14px;padding:10px 8px;border:1px solid #ddd;border-radius:8px;font-size:14px">'
    +'<span style="font-weight:700">Saldo del mes (compras − abonos)</span><span style="font-weight:800">'+saldoReporteTCTxt(d)+'</span></div>'
    +'</div>';
  const tituloAntes=document.title;
  document.title='Reporte '+nombre;
  const restaurarTitulo=function(){ document.title=tituloAntes; window.removeEventListener('afterprint',restaurarTitulo); };
  window.addEventListener('afterprint',function(){ setTimeout(restaurarTitulo,1000); },{once:true});
  setTimeout(function(){
    try{ window.print(); }catch(e){ restaurarTitulo(); toast('Este navegador no permite imprimir'); }
  },50);
}
// Texto plano del reporte (para pegarlo en WhatsApp, correo, notas…).
function textoReporteTC(m,tcId){
  const t=getTC(m,tcId);
  let saldo=0, compras=0, abonos=0;
  const lineas=movimientosReporteTC(m,tcId).map(function(x){
    const ab=x.tipo==='Abono', v=Math.abs(x.valor||0);
    if(ab){ saldo-=v; abonos+=v; } else { saldo+=v; compras+=v; }
    return (x.fecha?fmtD(x.fecha):'—')+' · '+(x.descripcion||(ab?'Abono':'Compra'))+' · '+(ab?'-':'+')+cop(v)+' · Saldo '+cop(saldo);
  });
  return 'Tarjeta '+(t.nombre||'')+' — '+m.nombre+' '+(m.año||'')+'\n\n'
    +lineas.join('\n')
    +'\n\nCompras: '+cop(compras)+'\nAbonos: -'+cop(abonos)+'\nSaldo del mes: '+(saldo<0?'-':'')+cop(Math.abs(saldo));
}
function copiarReporteTC(){
  const txt=textoReporteTC(getM(),curTC);
  if(navigator.clipboard&&navigator.clipboard.writeText){
    navigator.clipboard.writeText(txt).then(function(){ toast('Reporte copiado'); }).catch(function(){ toast('No se pudo copiar'); });
  } else toast('No se pudo copiar');
}
function selectTC(tid){
  curTC=tid;
  render();
}

// Marcas disponibles para el "logo" simple mostrado en el carrusel de tarjetas del resumen.
const TC_MARCAS=['Ninguna','Visa','Mastercard','Amex'];
// Marca elegida mientras el formulario "Nueva tarjeta" está abierto — vive fuera del propio
// <select> (que ya no existe: ver abrirPickerMarcaNewCard) para sobrevivir a la ida y vuelta del
// picker de pantalla completa, mismo patrón que agFormFormaPago en Agenda.
let tcNewCardMarca=null;
let tcNewCardSnapshot=null;
function abrirNuevaTarjeta(){
  tcNewCardMarca=null;
  tcNewCardSnapshot=null;
  openNewCard();
}
// Mismo estándar visual que "Editar/Nuevo gasto" (encabezado X + título, filas de detalle con
// ícono/picker de pantalla completa, footer Guardar/Cancelar) — ver stdForm* en format-utils.js.
function openNewCard(){
  const marcaActual=tcNewCardMarca||'Ninguna';
  const headerHtml=stdFormHeaderHtml('Nueva tarjeta');
  const detallesCardHtml=stdFormCardHtml(stdFormRowHtml('card','var(--acc-d)','var(--acc)','Marca',marcaActual,'abrirPickerMarcaNewCard()',false));
  const footerHtml=stdFormFooterHtml('saveNewCard()','Crear');
  openModal(headerHtml
    +stdFormHeroCardHtml('<div class="field" style="margin:0"><label>Nombre de la tarjeta</label>'
      +'<input id="newcard-nombre" value="'+esc((tcNewCardSnapshot&&tcNewCardSnapshot.nombre)||'')+'" placeholder="Ej: BBVA, Falabella, Visa..."></div>')
    +detallesCardHtml
    +'<div class="field"><label>Últimos 4 dígitos (opcional)</label>'
    +'<input id="newcard-ultimos4" maxlength="4" inputmode="numeric" value="'+esc((tcNewCardSnapshot&&tcNewCardSnapshot.ultimos4)||'')+'" placeholder="Ej: 9537"></div>'
    +footerHtml);
  tcNewCardSnapshot=null;
}
function abrirPickerMarcaNewCard(){
  tcNewCardSnapshot={
    nombre:document.getElementById('newcard-nombre')?document.getElementById('newcard-nombre').value:'',
    ultimos4:document.getElementById('newcard-ultimos4')?document.getElementById('newcard-ultimos4').value:''
  };
  const current=tcNewCardMarca||'Ninguna';
  const itemsHtml=TC_MARCAS.map(function(mk){return pickerItemRow("elegirMarcaNewCard('"+mk+"')",mk,mk===current);}).join('');
  renderPickerModal('Marca',itemsHtml,null,'openNewCard()');
}
function elegirMarcaNewCard(mk){
  tcNewCardMarca=mk;
  openNewCard();
}
function saveNewCard(){
  const nombre=document.getElementById('newcard-nombre').value.trim();
  if(!nombre){showAlert('Escribe un nombre');return;}
  const marca=tcNewCardMarca&&tcNewCardMarca!=='Ninguna'?tcNewCardMarca:null;
  const ultimos4=(document.getElementById('newcard-ultimos4').value||'').trim().replace(/\D/g,'').slice(-4)||null;
  const m=getM();
  const tid='tc'+(Object.keys(m.tarjetas||{}).length+1)+'_'+Date.now();
  if(!m.tarjetas) m.tarjetas={};
  m.tarjetas[tid]={id:tid,nombre:nombre,movimientos:[],info:{fechaCorte:null,fechaPago:null,cupo:null,marca:marca,ultimos4:ultimos4}};
  curTC=tid;
  save();closeModal();render();toast('Tarjeta creada');
}
function confirmDeleteCard(tid){
  const m=getM();
  const ids=listTCIds(m);
  if(ids.length<=1){
    showAlert('Debe quedar al menos una tarjeta.');
    return;
  }
  const card=m.tarjetas[tid];
  openModal('<div class="mtitle">¿Eliminar '+esc(card.nombre)+'?</div>'
    +'<p style="font-size:13px;color:var(--mut);line-height:1.5;margin-bottom:16px">'
    +'Se eliminarán los movimientos de esta tarjeta. Los gastos vinculados quedarán sin tarjeta asociada. Esta acción <b style="color:var(--red)">no se puede deshacer</b>.</p>'
    +'<div class="macts">'
    +'<button class="bcnl" onclick="closeModal()">Cancelar</button>'
    +'<button class="bpri" style="background:var(--red);color:#fff" onclick="deleteCard(\''+tid+'\')">Eliminar</button>'
    +'</div>');
}
function deleteCard(tid){
  const m=getM();
  delete m.tarjetas[tid];
  // Unlink gastos pointing to this card
  [m.q1_gastos||[],m.q2_gastos||[]].forEach(function(list){
    list.forEach(function(g){ if(g.tcCardId===tid){ g.tcCardId=null; } });
  });
  const ids=listTCIds(m);
  curTC=ids[0]||null;
  save();closeModal();render();toast('Tarjeta eliminada');
}


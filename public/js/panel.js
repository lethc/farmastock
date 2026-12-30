import { api, esc, moneda, fechaHora, hoyISO } from './api.js'
import { envase } from './envase.js'
import { alCambiarStock, iniciarPagina } from './layout.js'
import { abrirMovimiento, chapaVencimiento, mostrarError, nivel, nombreHTML, pintar, plural } from './piezas.js'

const usuario = iniciarPagina()
const $ = (id) => document.getElementById(id)

let porReponer = []

function formatearTiempo(segundos) {
    if (segundos === null || segundos === undefined) return 'Sin datos'
    return segundos >= 60 ? `${Math.floor(segundos / 60)} min ${segundos % 60} s` : `${segundos} s`
}

const destacado = (titulo, valor, datos) => `<section class="hoy" aria-label="${titulo}">
    <h2>${titulo}</h2><p class="hoy-total">${valor}</p>
    <dl>${datos.map(([etiqueta, dato]) => `<div><dt>${etiqueta}</dt><dd>${dato}</dd></div>`).join('')}</dl></section>`

// Agrupados por proveedor: así se llama una sola vez a cada uno
function seccionReponer(productos, titulo) {
    const grupos = new Map()
    for (const p of productos) {
        const proveedor = p.proveedor?.nombre || 'Sin proveedor'
        grupos.set(proveedor, [...(grupos.get(proveedor) || []), p])
    }
    const listas = [...grupos].map(([proveedor, lista]) => `<h3>${esc(proveedor)}</h3>
        <ul class="faltan">${lista.map((p) => `<li>${envase(p)}${nombreHTML(p)}${nivel(p)}
            <button type="button" class="boton suave" data-entrada="${p._id}" data-foco="${p._id}" aria-label="Registrar entrada de ${esc(p.nombre)}">Entrada</button></li>`).join('')}</ul>`).join('')
    return `<section class="hoja reponer">
        <h2>${productos.length ? titulo || `${plural(productos.length, 'producto', 'productos')} por reponer` : 'Nada por reponer'}</h2>
        <p class="sub">${productos.length ? titulo ? 'Lo más urgente va primero.' : 'Agrupados por proveedor, para llamar una sola vez a cada uno.' : 'Todo está sobre su stock mínimo.'}</p>
        ${listas}</section>`
}

// El estante se divide en tramos de días; lo que está más a la izquierda es lo más urgente
const TRAMOS = [
    ['Vencidos', (dias) => dias < 0], ['Hasta 10 días', (dias) => dias >= 0 && dias <= 10],
    ['De 11 a 20 días', (dias) => dias > 10 && dias <= 20], ['Más de 20 días', (dias) => dias > 20]
]
function seccionVencimientos(productos) {
    const dias = (p) => (new Date(p.fechaVencimiento) - Date.now()) / 86400000
    const tramos = TRAMOS.map(([titulo, entra]) => {
        const lista = productos.filter((p) => entra(dias(p)))
        return `<div class="tramo ${lista.length ? '' : 'libre'}"><h3>${titulo}</h3>${lista.length
            ? `<ul>${lista.map((p) => `<li>${nombreHTML(p, plural(p.stock, 'unidad', 'unidades'))}${chapaVencimiento(p)}${envase(p)}</li>`).join('')}</ul>`
            : '<p>Ninguno</p>'}</div>`
    }).join('')
    return `<section class="hoja vencen"><h2>Vencimientos</h2>
        <p class="sub">${productos.length ? 'Lo vencido ya no se puede vender: retíralo y ajusta su stock.' : 'No hay productos vencidos ni por vencer.'}</p>
        ${productos.length ? `<div class="estante">${tramos}</div>` : ''}</section>`
}

const seccionTop = (productos) => `<section class="hoja top"><h2>Más vendidos</h2><p class="sub">Últimos 30 días</p>
    ${productos.length ? `<ol>${productos.map((p) => `<li>${envase(p)}${nombreHTML(p, plural(p.unidades, 'unidad', 'unidades'))}<b>${moneda(p.monto)}</b></li>`).join('')}</ol>`
        : '<p class="vacio">Aún no hay ventas en el período.</p>'}</section>`

async function panelAdmin() {
    const [r, reponer, vencimientos] = await Promise.all([api('/reportes/resumen'), api('/productos/bajo-stock'), api('/productos/por-vencer')])
    porReponer = reponer
    return destacado('Vendido hoy', moneda(r.ventasHoy.total), [
        ['Ventas', r.ventasHoy.cantidad],
        ['Ticket promedio', moneda(r.ventasHoy.ticketPromedio)],
        ['Tiempo por venta (30 días)', formatearTiempo(r.tiempoPromedioVentaSeg)]
    ]) + seccionReponer(reponer) + seccionVencimientos(vencimientos) + seccionTop(r.topProductos)
}

async function panelAlmacen() {
    const [reponer, vencimientos] = await Promise.all([api('/productos/bajo-stock'), api('/productos/por-vencer')])
    porReponer = reponer
    const vencidos = vencimientos.filter((p) => new Date(p.fechaVencimiento) < new Date()).length
    return destacado('Por reponer', plural(reponer.length, 'producto', 'productos'), [
        ['Agotados', reponer.filter((p) => p.stock === 0).length],
        ['Vencidos', vencidos],
        ['Por vencer', vencimientos.length - vencidos]
    ]) + seccionReponer(reponer, 'Qué pedir a cada proveedor') + seccionVencimientos(vencimientos)
}

// El vendedor ve solo sus propias ventas de hoy
async function panelVendedor() {
    const ventas = await api('/ventas', { params: { desde: hoyISO(), estado: 'completada' } })
    const total = ventas.reduce((suma, v) => suma + v.total, 0)
    const lista = ventas.slice(0, 8).map((v) => `<li>
        <span class="nombre"><strong>${esc(v.items[0].nombre)}${v.items.length > 1 ? ` y ${v.items.length - 1} más` : ''}</strong>
        <small>${fechaHora(v.createdAt)}</small></span><b>${moneda(v.total)}</b></li>`).join('')
    return destacado('Vendiste hoy', moneda(total), [
        ['Ventas', ventas.length],
        ['Ticket promedio', moneda(ventas.length ? total / ventas.length : 0)]
    ]) + `<section class="hoja top"><h2>Tus últimas ventas</h2>${lista ? `<ol>${lista}</ol><p><a href="/ventas.html">Ver todas</a></p>`
        : '<p class="vacio">Todavía no registras ventas hoy.</p>'}</section>`
}

const PANELES = { admin: panelAdmin, almacen: panelAlmacen, vendedor: panelVendedor }

async function cargar() {
    try {
        const html = await PANELES[usuario.rol]()
        mostrarError($('error'), '')
        pintar($('panel'), html)
    } catch (error) {
        mostrarError($('error'), error.message)
    }
}

$('panel').addEventListener('click', (e) => {
    const boton = e.target.closest('[data-entrada]')
    if (boton) abrirMovimiento(porReponer.find((p) => p._id === boton.dataset.entrada), 'entrada', cargar)
})

if (usuario) {
    $('panel').classList.add(usuario.rol)
    $('btnVender').hidden = usuario.rol === 'almacen'
    $('fecha').textContent = new Date().toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' })
    cargar()
    alCambiarStock(cargar)
}

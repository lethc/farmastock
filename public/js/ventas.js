import { api, esc, moneda, fechaHora, hoyISO } from './api.js'
import { envase } from './envase.js'
import { iniciarPagina } from './layout.js'
import { abrirDialogo, cabeceraDialogo, chapa, confirmar, mostrarError, nombreHTML, partirNombre, pintar, plural, toast } from './piezas.js'

const usuario = iniciarPagina()
const $ = (id) => document.getElementById(id)

let ventas = []
let productos = new Map() // id -> producto, para dibujar los envases

const nombreCliente = (v) => (v.cliente ? `${v.cliente.apellido}, ${v.cliente.nombre}` : 'Sin cliente')
const unidades = (v) => v.items.reduce((suma, i) => suma + i.cantidad, 0)
const dibujo = (item) => envase(productos.get(item.producto) || { nombre: item.nombre })

function fila(v) {
    const [primero, ...resto] = v.items
    return `<li class="${v.estado === 'anulada' ? 'anulada' : ''}">
        <span class="nombre"><button type="button" class="abrir" data-id="${v._id}" data-foco="${v._id}" aria-label="Ver la venta ${esc(v.numero)}">${esc(v.numero)}</button><small>${fechaHora(v.createdAt)}</small></span>
        <span class="llevo"><span class="envases" aria-hidden="true">${v.items.slice(0, 3).map(dibujo).join('')}</span>
            <span class="nombre"><strong>${esc(partirNombre(primero.nombre)[0])}${resto.length ? ` y ${resto.length} más` : ''}</strong><small>${plural(unidades(v), 'unidad', 'unidades')}</small></span></span>
        <span class="vendedor">${esc(v.vendedor?.nombre || '')}</span>
        <span class="cliente">${esc(nombreCliente(v))}</span>
        <span class="precio">${v.estado === 'anulada' ? chapa('Anulada', 'mal') : ''}<b>${moneda(v.total)}</b></span></li>`
}

async function cargar() {
    try {
        ventas = await api('/ventas', { params: { desde: $('desde').value, hasta: $('hasta').value, estado: $('estado').value } })
        mostrarError($('error'), '')
        pintar($('filas'), ventas.map(fila).join('') || '<li class="vacio">No hay ventas en este período. Prueba con más días.</li>')
        const completadas = ventas.filter((v) => v.estado === 'completada')
        $('resumen').textContent = `${plural(completadas.length, 'venta completada', 'ventas completadas')} por ${moneda(completadas.reduce((s, v) => s + v.total, 0))}`
    } catch (error) {
        mostrarError($('error'), error.message)
    }
}

function haceDias(dias) {
    const d = new Date()
    d.setDate(d.getDate() - dias)
    return hoyISO(d)
}

$('periodos').addEventListener('click', (e) => {
    const boton = e.target.closest('button')
    if (!boton) return
    for (const b of $('periodos').children) b.setAttribute('aria-pressed', b === boton)
    const { dias } = boton.dataset
    $('fechas').hidden = dias !== ''
    if (dias === '') return $('desde').focus()
    $('desde').value = haceDias(Number(dias))
    $('hasta').value = ''
    cargar()
})
for (const id of ['desde', 'hasta', 'estado']) $(id).addEventListener('change', cargar)

// ---------- Detalle ----------
$('filas').addEventListener('click', (e) => {
    const boton = e.target.closest('[data-id]')
    if (boton) abrirVenta(ventas.find((v) => v._id === boton.dataset.id))
})

function abrirVenta(v) {
    const anulada = v.estado === 'anulada'
    const dialogo = abrirDialogo(`${cabeceraDialogo(`Venta ${v.numero}`, `<p>${fechaHora(v.createdAt)}</p>${anulada ? `<p class="chapas">${chapa('Anulada', 'mal')}</p>` : ''}`)}
        <ul class="detalle">${v.items.map((i) => `<li>${dibujo(i)}${nombreHTML(i, `${i.cantidad} x ${moneda(i.precioUnitario)}`)}<b>${moneda(i.subtotal)}</b></li>`).join('')}</ul>
        <div class="total"><span>Total</span><strong>${moneda(v.total)}</strong></div>
        <dl class="datos">
            <div><dt>Vendedor</dt><dd>${esc(v.vendedor?.nombre || 'Sin datos')}</dd></div>
            <div><dt>Cliente</dt><dd>${esc(nombreCliente(v))}</dd></div>
        </dl>
        <div class="error" role="alert" hidden></div>
        ${usuario.rol === 'admin' && !anulada ? '<button type="button" class="enlace peligro" data-anular>Anular esta venta</button>' : ''}`, 'lado')

    // Solo el administrador anula, y solo ventas que sigan completadas
    dialogo.querySelector('[data-anular]')?.addEventListener('click', async () => {
        const seguro = await confirmar({
            titulo: `¿Anular la venta ${v.numero}?`,
            texto: `${unidades(v) === 1 ? 'La unidad volverá' : `Las ${unidades(v)} unidades volverán`} al inventario. No se puede deshacer.`,
            boton: 'Anular venta'
        })
        if (!seguro) return
        try {
            await api(`/ventas/${v._id}/anular`, { metodo: 'PATCH' })
            dialogo.close()
            toast(`Venta ${v.numero} anulada`, 'bien')
            await cargar()
        } catch (error) {
            mostrarError(dialogo.querySelector('.error'), error.message)
        }
    })
}

if (usuario) {
    $('desde').value = hoyISO()
    // Los dibujos son un complemento: si fallan, el historial se ve igual
    api('/productos').then((lista) => { productos = new Map(lista.map((p) => [p._id, p])) }).catch(() => {}).then(cargar)
}

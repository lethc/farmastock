import { api, esc, moneda, estadoVencimiento } from './api.js'
import { colorDe, envase } from './envase.js'
import { alCambiarStock, iniciarPagina } from './layout.js'
import { icono, mostrarError, nombreHTML, partirNombre, pintar, plural, sinTildes, toast } from './piezas.js'

const usuario = iniciarPagina()
const $ = (id) => document.getElementById(id)

const LIMITE_API = 500 // la API devuelve como máximo esta cantidad de productos
const LIMITE_VISIBLE = 60
const esMovil = matchMedia('(max-width: 900px)')
const sinAnimacion = matchMedia('(prefers-reduced-motion: reduce)')

// Estado de la venta en curso
const carrito = new Map() // id de producto -> { producto, cantidad }
let cliente = null // { _id, nombre, apellido, dni } o null
let iniciadaEn = null // momento en que se agregó el primer producto (mide el tiempo de atención)
let productos = []
let catalogoCompleto = true // con más productos que LIMITE_API hay que buscar también en el servidor
let categoriaElegida = ''
let clientesEncontrados = []

const lineas = () => [...carrito.values()]
const total = () => lineas().reduce((suma, l) => suma + l.producto.precio * l.cantidad, 0)
const unidades = () => lineas().reduce((suma, l) => suma + l.cantidad, 0)

// ---------- Productos ----------
const vencido = (p) => Boolean(estadoVencimiento(p)?.vencido)
const puedeVender = (p) => p.stock > 0 && !vencido(p)

function encontrados() {
    const texto = sinTildes($('busqueda').value.trim())
    return productos.filter((p) => (!categoriaElegida || p.categoria?._id === categoriaElegida) &&
        sinTildes(`${p.nombre} ${p.descripcion || ''}`).includes(texto))
}

function disponibilidad(p) {
    if (p.stock === 0) return ['Agotado', 'bajo']
    if (vencido(p)) return ['Vencido', 'bajo']
    return p.stock <= p.stockMinimo ? [`Quedan ${p.stock}`, 'bajo'] : [`${p.stock} u.`, '']
}

function tarjeta(p) {
    const [nombre, presentacion] = partirNombre(p.nombre)
    const [quedan, clase] = disponibilidad(p)
    const cantidad = carrito.get(p._id)?.cantidad
    return `<li><button type="button" class="producto ${cantidad ? 'puesto' : ''}" data-id="${p._id}" data-foco="${p._id}" ${puedeVender(p) ? '' : 'disabled'}>
        <span class="repisa" style="--c:${colorDe(p.categoria)}">${envase(p)}${cantidad ? `<span class="cuenta">${cantidad}<span class="sr"> en la venta</span></span>` : ''}</span>
        <strong>${esc(nombre)}</strong><small>${esc(presentacion)}</small>
        <span class="producto-pie"><b>${moneda(p.precio)}</b><span class="quedan ${clase}">${quedan}</span></span>
        ${p.requiereReceta ? '<span class="chapa info">Pide receta</span>' : ''}</button></li>`
}

function pintarProductos() {
    const lista = encontrados()
    pintar($('resultados'), lista.length
        ? lista.slice(0, LIMITE_VISIBLE).map(tarjeta).join('')
        : '<li class="vacio">No hay productos que coincidan. Revisa el nombre o vuelve a «Todo».</li>')
    $('hayMas').hidden = lista.length <= LIMITE_VISIBLE
}

async function cargarProductos() {
    try {
        const q = catalogoCompleto ? undefined : $('busqueda').value.trim()
        productos = await api('/productos', { params: { q } })
        if (!q) catalogoCompleto = productos.length < LIMITE_API
        // Las líneas de la venta usan el precio y el stock más recientes
        for (const p of productos) if (carrito.has(p._id)) carrito.get(p._id).producto = p
        for (const id of carrito.keys()) refrescarLinea(id)
        mostrarError($('error'), '')
        pintarProductos()
        pintarTotales()
    } catch (error) {
        mostrarError($('error'), error.message)
    }
}

async function cargarCategorias() {
    try {
        const categorias = (await api('/categorias')).filter((c) => c.activa)
        $('categorias').innerHTML = '<button type="button" data-categoria="" aria-pressed="true">Todo</button>' + categorias.map((c) =>
            `<button type="button" data-categoria="${c._id}" aria-pressed="false"><i style="--c:${colorDe(c)}"></i>${esc(c.nombre)}</button>`).join('')
    } catch { /* sin categorías se puede seguir vendiendo desde el buscador */ }
}

$('categorias').addEventListener('click', (e) => {
    const boton = e.target.closest('button')
    if (!boton) return
    categoriaElegida = boton.dataset.categoria
    for (const b of $('categorias').children) b.setAttribute('aria-pressed', b === boton)
    pintarProductos()
})

let espera
$('busqueda').addEventListener('input', () => {
    pintarProductos()
    if (catalogoCompleto) return
    clearTimeout(espera)
    espera = setTimeout(cargarProductos, 250)
})
$('busqueda').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    // Con el buscador vacío no se agrega nada, para no vender algo por un Enter de más
    const primero = $('busqueda').value.trim() && encontrados().find(puedeVender)
    if (!primero) return
    agregar(primero)
    $('busqueda').select()
})
$('resultados').addEventListener('click', (e) => {
    const boton = e.target.closest('button[data-id]')
    if (boton) agregar(productos.find((p) => p._id === boton.dataset.id))
})

// ---------- Venta ----------
function agregar(producto) {
    const linea = carrito.get(producto._id)
    if (linea && linea.cantidad >= producto.stock) return toast(`Solo hay ${producto.stock} unidades de ${producto.nombre}`)
    mostrarError($('mensaje'), '')
    mostrarComprobante(false)
    iniciadaEn ??= new Date()
    if (linea) linea.cantidad++
    else carrito.set(producto._id, { producto, cantidad: 1 })
    llevarALaVenta(producto)
    linea ? refrescarLinea(producto._id) : pintarCarrito()
    pintarTotales()
    pintarProductos()
}

// El envase viaja de la repisa a la venta, para que se note a dónde fue
function llevarALaVenta(producto) {
    const origen = $('resultados').querySelector(`[data-id="${producto._id}"] .envase`)
    $('barraVenta').hidden = false
    const destino = (esMovil.matches ? $('barraVenta') : $('tituloVenta')).getBoundingClientRect()
    if (!origen || sinAnimacion.matches) return
    const desde = origen.getBoundingClientRect()
    const copia = origen.cloneNode(true)
    copia.classList.add('vuela')
    Object.assign(copia.style, { left: `${desde.x}px`, top: `${desde.y}px`, width: `${desde.width}px` })
    document.body.append(copia)
    const x = destino.x + destino.width / 2 - desde.x - desde.width / 2
    const y = destino.y - desde.y
    copia.animate([
        { transform: 'none' },
        { transform: `translate(${x * 0.55}px, ${Math.min(y, 0) - 50}px) scale(.9)`, offset: 0.5 },
        { transform: `translate(${x}px, ${y}px) scale(.35)`, opacity: 0.2 }
    ], { duration: 450, easing: 'cubic-bezier(.3,0,.3,1)' }).finished.finally(() => copia.remove())
}

const iconoMenos = (cantidad) => icono(cantidad === 1 ? 'cerrar' : 'menos')

function pintarCarrito() {
    $('carrito').innerHTML = carrito.size ? `<ul>${lineas().map(({ producto: p, cantidad }) => `<li data-linea="${p._id}">
        ${envase(p)}${nombreHTML(p, p.requiereReceta ? 'Verifica la receta' : undefined)}<b>${moneda(p.precio * cantidad)}</b>
        <span class="cantidad">
            <button type="button" data-paso="-1" aria-label="Una unidad menos de ${esc(p.nombre)}">${iconoMenos(cantidad)}</button>
            <input type="number" min="1" max="${p.stock}" value="${cantidad}" inputmode="numeric" aria-label="Cantidad de ${esc(p.nombre)}">
            <button type="button" data-paso="1" ${cantidad >= p.stock ? 'disabled' : ''} aria-label="Una unidad más de ${esc(p.nombre)}">${icono('mas')}</button>
        </span></li>`).join('')}</ul>`
        : '<div class="lineas-vacias"><img src="/img/caja.svg" width="84" height="76" alt=""><p>Toca un producto o escribe su nombre y pulsa Enter.</p></div>'
}

// Cambia solo los números de la línea: así no se pierde el foco ni un clic a medio hacer
function refrescarLinea(id) {
    const elemento = $('carrito').querySelector(`[data-linea="${id}"]`)
    const linea = carrito.get(id)
    if (!elemento || !linea) return
    const { producto, cantidad } = linea
    elemento.querySelector('b').textContent = moneda(producto.precio * cantidad)
    const campo = elemento.querySelector('input')
    campo.value = cantidad
    campo.max = producto.stock
    elemento.querySelector('[data-paso="-1"]').innerHTML = iconoMenos(cantidad)
    elemento.querySelector('[data-paso="1"]').disabled = cantidad >= producto.stock
}

function pintarTotales() {
    const cuantas = unidades()
    $('total').textContent = moneda(total())
    $('btnRegistrar').disabled = !cuantas
    $('btnLimpiar').hidden = !cuantas
    $('barraVenta').hidden = !cuantas || $('venta').classList.contains('abierta')
    $('btnVerVenta').innerHTML = `<span>Ver venta (${cuantas})</span><span>${moneda(total())}</span>`
}

function cambiarCantidad(id, nueva) {
    const linea = carrito.get(id)
    if (!linea) return
    if (!Number.isInteger(nueva) || nueva < 1) nueva = 1
    if (nueva > linea.producto.stock) {
        nueva = Math.max(1, linea.producto.stock)
        toast(`Solo hay ${linea.producto.stock} unidades de ${linea.producto.nombre}`)
    }
    linea.cantidad = nueva
    refrescarLinea(id)
    pintarTotales()
    pintarProductos()
}

$('carrito').addEventListener('click', (e) => {
    const boton = e.target.closest('[data-paso]')
    if (!boton) return
    const id = boton.closest('[data-linea]').dataset.linea
    const nueva = carrito.get(id).cantidad + Number(boton.dataset.paso)
    if (nueva >= 1) {
        cambiarCantidad(id, nueva)
        if (boton.disabled) boton.parentElement.querySelector('input').focus()
        return
    }
    carrito.delete(id)
    if (!carrito.size) iniciadaEn = null
    pintarCarrito()
    pintarTotales()
    pintarProductos()
    $('tituloVenta').focus()
})
$('carrito').addEventListener('change', (e) => {
    cambiarCantidad(e.target.closest('[data-linea]').dataset.linea, Number(e.target.value))
})

function vaciar() {
    carrito.clear()
    cliente = null
    iniciadaEn = null
    $('buscaCliente').value = ''
    $('clienteElegido').textContent = ''
    mostrarError($('mensaje'), '')
    pintarCarrito()
    pintarTotales()
    pintarProductos()
}
$('btnLimpiar').addEventListener('click', () => {
    vaciar()
    $('tituloVenta').focus()
})

// ---------- En el celular la venta se abre desde abajo ----------
function abrirVenta() {
    $('venta').classList.add('abierta')
    $('lateral').inert = $('mostrador').inert = true
    pintarTotales()
    $('tituloVenta').focus()
}
function cerrarVenta() {
    if (!$('venta').classList.contains('abierta')) return
    $('venta').classList.remove('abierta')
    $('lateral').inert = $('mostrador').inert = false
    mostrarComprobante(false)
    pintarTotales()
    if ($('barraVenta').hidden) $('contenido').focus({ preventScroll: true })
    else $('btnVerVenta').focus()
}
$('btnVerVenta').addEventListener('click', abrirVenta)
$('venta').addEventListener('click', (e) => { if (e.target.closest('[data-cerrar-venta]')) cerrarVenta() })
esMovil.addEventListener('change', cerrarVenta)
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') cerrarVenta()
    if (e.key === '/' && !e.target.matches('input') && !$('mostrador').inert) {
        e.preventDefault()
        $('busqueda').focus()
    }
})

// ---------- Cliente (opcional) ----------
const etiquetaCliente = (c) => `${c.apellido}, ${c.nombre}${c.dni ? ` (${c.dni})` : ''}`
let esperaCliente
$('buscaCliente').addEventListener('input', () => {
    const texto = $('buscaCliente').value.trim()
    // Si el texto coincide con una opción de la lista, ese cliente queda seleccionado
    cliente = clientesEncontrados.find((c) => etiquetaCliente(c) === texto) || null
    $('clienteElegido').textContent = cliente ? `Cliente: ${etiquetaCliente(cliente)}` : ''
    clearTimeout(esperaCliente)
    if (cliente || texto.length < 2) return
    esperaCliente = setTimeout(async () => {
        try {
            clientesEncontrados = await api('/clientes', { params: { q: texto } })
            $('listaClientes').innerHTML = clientesEncontrados.map((c) => `<option value="${esc(etiquetaCliente(c))}"></option>`).join('')
            $('clienteElegido').textContent = clientesEncontrados.length
                ? 'Elige un cliente de la lista, o se registrará sin cliente.'
                : 'No está registrado: la venta quedará sin cliente.'
        } catch { /* la búsqueda de clientes es opcional: se ignora el error */ }
    }, 250)
})

// ---------- Registrar la venta ----------
function mostrarComprobante(visible) {
    $('comprobante').hidden = !visible
    $('armado').hidden = visible
}
$('comprobante').addEventListener('click', (e) => {
    if (!e.target.closest('[data-nueva]')) return
    if (esMovil.matches) return cerrarVenta()
    mostrarComprobante(false)
    $('busqueda').focus()
})

$('btnRegistrar').addEventListener('click', async () => {
    mostrarError($('mensaje'), '')
    $('btnRegistrar').disabled = true
    try {
        const venta = await api('/ventas', {
            metodo: 'POST',
            cuerpo: {
                items: lineas().map((l) => ({ producto: l.producto._id, cantidad: l.cantidad })),
                cliente: cliente?._id,
                iniciadaEn: iniciadaEn?.toISOString()
            }
        })
        const segundos = Math.max(1, Math.round((Date.now() - iniciadaEn) / 1000))
        const cuantas = venta.items.reduce((suma, i) => suma + i.cantidad, 0)
        $('comprobante').innerHTML = `<span class="sello">${icono('listo')}</span><h2 tabindex="-1">Venta registrada</h2>
            <p class="hoy-total">${moneda(venta.total)}</p>
            <p>${plural(cuantas, 'unidad', 'unidades')}, atendida en ${segundos} s. El stock ya se descontó.</p>
            <p>N.° ${esc(venta.numero)}</p>
            <button type="button" class="boton grande" data-nueva>Nueva venta</button>`
        $('busqueda').value = ''
        vaciar()
        mostrarComprobante(true)
        // En el mostrador se sigue escribiendo; en el celular se muestra el comprobante
        if (esMovil.matches) $('comprobante').querySelector('h2').focus()
        else $('busqueda').focus()
    } catch (error) {
        mostrarError($('mensaje'), error.message)
        $('btnRegistrar').disabled = !carrito.size
    }
    await cargarProductos() // los stocks cambiaron, o pudieron cambiar
})

if (usuario) {
    pintarCarrito()
    pintarTotales()
    cargarCategorias()
    cargarProductos()
    // Con teclado se empieza a escribir de inmediato; en el celular no se abre el teclado solo
    if (!esMovil.matches) $('busqueda').focus()
    // Si otro vendedor vende un producto, se actualiza lo que se ve
    alCambiarStock(cargarProductos)
}

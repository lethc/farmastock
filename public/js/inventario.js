import { api, esc, moneda, fechaHora, fechaVence, estadoVencimiento } from './api.js'
import { envase, forma } from './envase.js'
import { alCambiarStock, iniciarPagina } from './layout.js'
import {
    abrirDialogo, abrirMovimiento, cabeceraDialogo, chapa, chapaVencimiento, confirmar, icono,
    mostrarError, nivel, partirNombre, pintar, plural, sinTildes, toast
} from './piezas.js'

const usuario = iniciarPagina()
const $ = (id) => document.getElementById(id)

const esAdmin = usuario?.rol === 'admin'
const puedeEntrada = esAdmin || usuario?.rol === 'almacen' // también ven el kardex

let productos = []
let categorias = []
let proveedores = []

// ---------- Lista ----------
const ESTADOS = {
    todos: ['Todos', () => true],
    reponer: ['Por reponer', (p) => p.stock <= p.stockMinimo],
    vencer: ['Por vencer o vencidos', (p) => Boolean(estadoVencimiento(p))],
    receta: ['Con receta', (p) => p.requiereReceta]
}
let estado = 'todos'

function fila(p) {
    const [nombre, presentacion] = partirNombre(p.nombre)
    return `<li>${envase(p)}
        <span class="nombre"><button type="button" class="abrir" data-accion="ficha" data-id="${p._id}" data-foco="ficha-${p._id}">${esc(nombre)}</button><small>${esc(presentacion)}</small></span>
        <span class="categoria">${esc(p.categoria?.nombre || 'Sin categoría')}${p.requiereReceta ? chapa('Receta', 'info') : ''}</span>
        ${nivel(p)}
        <span class="vence">${chapaVencimiento(p) || fechaVence(p.fechaVencimiento)}</span>
        <b class="precio">${moneda(p.precio)}</b>
        ${puedeEntrada ? `<button type="button" class="boton suave" data-accion="entrada" data-id="${p._id}" data-foco="entrada-${p._id}" aria-label="Registrar entrada de ${esc(p.nombre)}">Entrada</button>` : ''}
        <button type="button" class="redondo" data-accion="ficha" data-id="${p._id}" data-foco="mas-${p._id}" aria-label="Ver ${esc(p.nombre)}">${icono('puntos')}</button></li>`
}

function pintarLista() {
    const texto = sinTildes($('filtroTexto').value.trim())
    const categoria = $('filtroCategoria').value
    const lista = productos.filter((p) => ESTADOS[estado][1](p) &&
        (!categoria || p.categoria?._id === categoria) && sinTildes(p.nombre).includes(texto))
    pintar($('filas'), lista.map(fila).join('') ||
        `<li class="vacio">${productos.length ? 'Ningún producto coincide. Prueba con otro nombre o vuelve a «Todos».' : 'Todavía no hay productos.'}</li>`)
    pintar($('estados'), Object.entries(ESTADOS).map(([clave, [titulo, cumple]]) =>
        `<button type="button" data-estado="${clave}" data-foco="${clave}" aria-pressed="${clave === estado}">${titulo} <span>${productos.filter(cumple).length}</span></button>`).join(''))
    $('resumen').textContent = lista.length === productos.length
        ? plural(productos.length, 'producto', 'productos') : `${lista.length} de ${productos.length} productos`
}

async function cargar() {
    try {
        productos = await api('/productos')
        mostrarError($('error'), '')
        pintarLista()
    } catch (error) {
        mostrarError($('error'), error.message)
    }
}

$('filtroTexto').addEventListener('input', pintarLista)
$('filtroCategoria').addEventListener('input', pintarLista)
$('estados').addEventListener('click', (e) => {
    const boton = e.target.closest('[data-estado]')
    if (!boton) return
    estado = boton.dataset.estado
    pintarLista()
})
$('filas').addEventListener('click', (e) => {
    const boton = e.target.closest('[data-accion]')
    if (!boton) return
    const producto = productos.find((p) => p._id === boton.dataset.id)
    if (boton.dataset.accion === 'entrada') abrirMovimiento(producto, 'entrada', cargar)
    else abrirFicha(producto)
})

// ---------- Ficha del producto ----------
function abrirFicha(p) {
    const [nombre, presentacion] = partirNombre(p.nombre)
    const dialogo = abrirDialogo(`${cabeceraDialogo(nombre, `<p>${esc(presentacion)}</p>
        <p class="chapas">${p.requiereReceta ? chapa('Pide receta', 'info') : ''}${chapaVencimiento(p)}</p>`, envase(p, 'grande'))}
        ${nivel(p)}
        ${p.descripcion ? `<p class="descripcion">${esc(p.descripcion)}</p>` : ''}
        <dl class="datos">
            <div><dt>Precio</dt><dd>${moneda(p.precio)}</dd></div>
            <div><dt>Vence</dt><dd>${fechaVence(p.fechaVencimiento)}</dd></div>
            <div><dt>Categoría</dt><dd>${esc(p.categoria?.nombre || 'Sin categoría')}</dd></div>
            <div><dt>Proveedor</dt><dd>${esc(p.proveedor?.nombre || 'Sin proveedor')}</dd></div>
        </dl>
        ${puedeEntrada ? `<div class="acciones">
            <button type="button" class="boton" data-hacer="entrada">Registrar entrada</button>
            ${esAdmin ? '<button type="button" class="boton suave" data-hacer="ajuste">Ajustar stock</button><button type="button" class="boton suave" data-hacer="editar">Editar</button>' : ''}
        </div><h3>Kardex</h3><div class="kardex"><p class="sub">Cargando…</p></div>` : ''}
        ${esAdmin ? '<button type="button" class="enlace peligro" data-hacer="baja">Dar de baja este producto</button>' : ''}`, 'lado')
    if (puedeEntrada) cargarKardex(p, dialogo.querySelector('.kardex'))

    dialogo.addEventListener('click', (e) => {
        const accion = e.target.closest('[data-hacer]')?.dataset.hacer
        if (!accion) return
        if (accion === 'baja') return darDeBaja(p, dialogo)
        dialogo.close()
        if (accion === 'editar') abrirProducto(p)
        else abrirMovimiento(p, accion, cargar)
    })
}

const TIPOS = { entrada: 'Entrada', salida: 'Salida', ajuste: 'Ajuste' }

async function cargarKardex(producto, contenedor) {
    try {
        const { movimientos } = await api(`/inventario/kardex/${producto._id}`)
        contenedor.innerHTML = movimientos.length ? `<ol>${movimientos.map((m) => `<li>
            <b class="${m.cantidad < 0 ? 'baja' : ''}">${m.cantidad > 0 ? '+' : ''}${m.cantidad}</b>
            <span><strong>${esc(m.motivo || TIPOS[m.tipo])}</strong><small>${TIPOS[m.tipo]}, ${fechaHora(m.createdAt)}${m.usuario?.nombre ? `, ${esc(m.usuario.nombre)}` : ''}</small></span>
            <span class="saldo">quedan ${m.stockResultante}</span></li>`).join('')}</ol>` : '<p class="sub">Sin movimientos todavía.</p>'
    } catch (error) {
        contenedor.innerHTML = `<p class="error">${esc(error.message)}</p>`
    }
}

async function darDeBaja(p, ficha) {
    const seguro = await confirmar({
        titulo: `¿Dar de baja ${partirNombre(p.nombre)[0]}?`,
        texto: 'Dejará de mostrarse y no se podrá vender. Su historial se conserva.',
        boton: 'Dar de baja'
    })
    if (!seguro) return
    ficha.close()
    try {
        await api(`/productos/${p._id}`, { metodo: 'DELETE' })
        toast(`${p.nombre}: dado de baja`, 'bien')
        await cargar()
    } catch (error) {
        mostrarError($('error'), error.message)
    }
}

// ---------- Alta y edición (administrador) ----------
const opciones = (lista, elegida) => `<option value="">Ninguno</option>${lista.map((o) =>
    `<option value="${o._id}" ${o._id === elegida ? 'selected' : ''}>${esc(o.nombre)}</option>`).join('')}`

// El stock no se edita aquí: cambia solo con entradas, ajustes y ventas (queda en el kardex)
function abrirProducto(p) {
    const dialogo = abrirDialogo(`<form>
        ${cabeceraDialogo(p ? 'Editar producto' : 'Nuevo producto')}
        <label class="campo">Nombre y presentación <input type="text" name="nombre" value="${esc(p?.nombre)}" required autofocus placeholder="Paracetamol 500 mg x 20 tabletas"></label>
        <label class="campo">Descripción (opcional) <input type="text" name="descripcion" value="${esc(p?.descripcion)}"></label>
        <div class="dos">
            <label class="campo">Precio (S/) <input type="number" name="precio" min="0" step="0.01" inputmode="decimal" value="${p?.precio ?? ''}" required></label>
            <label class="campo">Vencimiento (opcional) <input type="date" name="fechaVencimiento" value="${p?.fechaVencimiento?.slice(0, 10) || ''}"></label>
            ${p ? '' : '<label class="campo">Stock inicial <input type="number" name="stock" min="0" step="1" inputmode="numeric" value="0"></label>'}
            <label class="campo">Stock mínimo <input type="number" name="stockMinimo" min="0" step="1" inputmode="numeric" value="${p?.stockMinimo ?? 5}" required></label>
            <label class="campo">Categoría <select name="categoria">${opciones(categorias, p?.categoria?._id)}</select></label>
            <label class="campo">Proveedor <select name="proveedor">${opciones(proveedores, p?.proveedor?._id)}</select></label>
        </div>
        <fieldset class="elegir"><legend>Envase</legend>${['caja', 'frasco', 'sobre'].map((f) =>
        `<label><input type="radio" name="envase" value="${f}"><span class="dibujo"></span>${f[0].toUpperCase()}${f.slice(1)}</label>`).join('')}</fieldset>
        <label class="marcar"><input type="checkbox" name="requiereReceta" ${p?.requiereReceta ? 'checked' : ''}> Requiere receta médica</label>
        <div class="error" role="alert" hidden></div>
        <button class="boton grande">${p ? 'Guardar cambios' : 'Crear producto'}</button>
    </form>`, 'lado')
    const formulario = dialogo.querySelector('form')
    const campos = formulario.elements

    // El envase se propone según el nombre hasta que se elige uno a mano
    let elegidoAMano = Boolean(p?.envase)
    const dibujar = () => {
        const categoria = categorias.find((c) => c._id === campos.categoria.value)
        if (!elegidoAMano) campos.envase.value = forma({ nombre: campos.nombre.value })
        formulario.querySelectorAll('.elegir label').forEach((opcion) => {
            opcion.querySelector('.dibujo').innerHTML = envase({ envase: opcion.querySelector('input').value, categoria })
        })
    }
    if (elegidoAMano) campos.envase.value = p.envase
    dibujar()
    campos.nombre.addEventListener('input', dibujar)
    campos.categoria.addEventListener('input', dibujar)
    formulario.querySelector('.elegir').addEventListener('input', () => { elegidoAMano = true })

    formulario.addEventListener('submit', async (e) => {
        e.preventDefault()
        const boton = formulario.querySelector('.grande')
        const cuerpo = {
            nombre: campos.nombre.value.trim(),
            descripcion: campos.descripcion.value.trim(),
            precio: Number(campos.precio.value),
            stockMinimo: Number(campos.stockMinimo.value),
            fechaVencimiento: campos.fechaVencimiento.value || null,
            categoria: campos.categoria.value || null,
            proveedor: campos.proveedor.value || null,
            envase: campos.envase.value,
            requiereReceta: campos.requiereReceta.checked
        }
        if (!p) cuerpo.stock = Number(campos.stock.value || 0)
        boton.disabled = true
        try {
            await api(p ? `/productos/${p._id}` : '/productos', { metodo: p ? 'PUT' : 'POST', cuerpo })
            dialogo.close()
            toast(`${cuerpo.nombre}: ${p ? 'cambios guardados' : 'producto creado'}`, 'bien')
            await cargar()
        } catch (error) {
            mostrarError(dialogo.querySelector('.error'), error.message)
            boton.disabled = false
        }
    })
}

async function cargarOpciones() {
    try {
        [categorias, proveedores] = await Promise.all([api('/categorias'), esAdmin ? api('/proveedores') : []])
        $('filtroCategoria').insertAdjacentHTML('beforeend', categorias.map((c) => `<option value="${c._id}">${esc(c.nombre)}</option>`).join(''))
    } catch (error) {
        mostrarError($('error'), error.message)
    }
}

if (usuario) {
    document.querySelector('.lista').classList.toggle('sin-entrada', !puedeEntrada)
    $('btnNuevo').hidden = !esAdmin
    $('btnNuevo').addEventListener('click', () => abrirProducto(null))
    cargarOpciones()
    cargar()
    alCambiarStock(cargar)
}

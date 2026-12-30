// Pantalla genérica de mantenimiento: cada entidad se describe con un objeto y el mismo código
// dibuja la tabla, el formulario y las llamadas a la API.
import { api, esc } from './api.js'
import { aspecto, COLORES, envase, SIMBOLOS } from './envase.js'
import { iniciarPagina, NOMBRE_ROL } from './layout.js'
import { abrirDialogo, cabeceraDialogo, chapa, confirmar, icono, mostrarError, pintar, plural, toast } from './piezas.js'

const usuario = iniciarPagina()
const $ = (id) => document.getElementById(id)

const ENTIDADES = {
    clientes: {
        titulo: 'Clientes', uno: 'cliente', nuevo: 'Nuevo cliente', ruta: '/clientes', roles: ['admin', 'vendedor'], borrar: ['admin'],
        campos: [
            { n: 'nombre', l: 'Nombre', req: true }, { n: 'apellido', l: 'Apellido', req: true },
            { n: 'dni', l: 'DNI' }, { n: 'telefono', l: 'Teléfono' },
            { n: 'email', l: 'Email', tipo: 'email' }, { n: 'direccion', l: 'Dirección' }
        ],
        columnas: ['apellido', 'nombre', 'dni', 'telefono', 'email']
    },
    categorias: {
        titulo: 'Categorías', uno: 'categoría', nuevo: 'Nueva categoría', ruta: '/categorias', roles: ['admin'], borrar: ['admin'],
        campos: [
            { n: 'nombre', l: 'Nombre', req: true }, { n: 'descripcion', l: 'Descripción' },
            { n: 'color', l: 'Color', tipo: 'color' }, { n: 'simbolo', l: 'Símbolo', tipo: 'simbolo' },
            { n: 'activa', l: 'Activa', tipo: 'bool', defecto: true }
        ],
        columnas: ['nombre', 'descripcion', 'activa'], dibujo: true
    },
    proveedores: {
        titulo: 'Proveedores', uno: 'proveedor', nuevo: 'Nuevo proveedor', ruta: '/proveedores', roles: ['admin'], borrar: ['admin'],
        campos: [
            { n: 'nombre', l: 'Nombre', req: true }, { n: 'ruc', l: 'RUC' }, { n: 'telefono', l: 'Teléfono' },
            { n: 'email', l: 'Email', tipo: 'email' }, { n: 'direccion', l: 'Dirección' }
        ],
        columnas: ['nombre', 'ruc', 'telefono', 'email']
    },
    usuarios: {
        titulo: 'Usuarios', uno: 'usuario', nuevo: 'Nuevo usuario', ruta: '/usuarios', rutaAlta: '/auth/register', roles: ['admin'], borrar: [],
        campos: [
            { n: 'nombre', l: 'Nombre', req: true },
            { n: 'email', l: 'Email', tipo: 'email', req: true, soloAlta: true },
            { n: 'password', l: 'Contraseña (mínimo 8 caracteres)', tipo: 'password', soloAlta: true, req: true },
            { n: 'password', l: 'Nueva contraseña (vacío = no cambiar)', tipo: 'password', soloEdicion: true },
            { n: 'rol', l: 'Rol', tipo: 'select', opciones: NOMBRE_ROL, defecto: 'vendedor' },
            { n: 'activo', l: 'Cuenta activa', tipo: 'bool', defecto: true }
        ],
        columnas: ['nombre', 'email', 'rol', 'activo']
    }
}

const disponibles = Object.entries(ENTIDADES).filter(([, e]) => e.roles.includes(usuario?.rol))
let clave = disponibles[0]?.[0]
let filas = []

const entidad = () => ENTIDADES[clave]
const etiquetaColumna = (n) => entidad().campos.find((c) => c.n === n)?.l.replace(/ \(.*\)/, '') || n
const nombreDe = (doc) => [doc.nombre, doc.apellido].filter(Boolean).join(' ')

// ---------- Tabla ----------
function celda(doc, columna) {
    const valor = doc[columna]
    if (typeof valor === 'boolean') return chapa(valor ? 'Sí' : 'No', valor ? 'info' : 'mal')
    if (columna === 'rol') return esc(NOMBRE_ROL[valor] || valor)
    return esc(valor || '—')
}

function fila(doc) {
    const e = entidad()
    const nombre = esc(nombreDe(doc))
    return `<tr>${e.dibujo ? `<td class="celda-dibujo">${envase({ envase: 'caja', categoria: doc })}</td>` : ''}
        ${e.columnas.map((c) => `<td data-titulo="${esc(etiquetaColumna(c))}">${celda(doc, c)}</td>`).join('')}
        <td class="acciones">
            <button type="button" class="boton suave" data-editar="${doc._id}" data-foco="${doc._id}" aria-label="Editar ${nombre}">Editar</button>
            ${e.borrar.includes(usuario.rol) ? `<button type="button" class="enlace peligro" data-borrar="${doc._id}" aria-label="Eliminar ${nombre}">Eliminar</button>` : ''}
        </td></tr>`
}

function pintarPestanas() {
    const e = entidad()
    pintar($('pestanas'), disponibles.map(([k, { titulo }]) =>
        `<button type="button" data-clave="${k}" data-foco="${k}" aria-pressed="${k === clave}">${titulo}</button>`).join(''))
    $('pestanas').hidden = disponibles.length < 2
    $('btnNuevo').innerHTML = `${icono('mas')}${e.nuevo}`
    $('cabecera').innerHTML = `<tr>${e.dibujo ? '<th><span class="sr">Dibujo</span></th>' : ''}${e.columnas.map((c) => `<th>${esc(etiquetaColumna(c))}</th>`).join('')}<th><span class="sr">Acciones</span></th></tr>`
}

async function cargar() {
    const pedida = clave
    try {
        const recibidas = await api(entidad().ruta, { params: { q: $('buscar').value.trim() } })
        if (pedida !== clave) return // se cambió de pestaña mientras llegaba la respuesta
        filas = recibidas
        mostrarError($('error'), '')
        pintar($('filas'), filas.map(fila).join('') || `<tr><td colspan="9" class="vacio">${$('buscar').value.trim() ? 'Nada coincide con la búsqueda.' : 'Todavía no hay registros.'}</td></tr>`)
        $('resumen').textContent = plural(filas.length, 'registro', 'registros')
    } catch (error) {
        mostrarError($('error'), error.message)
    }
}

// ---------- Formulario ----------
function elegir(c, opciones, valor, dibujar) {
    return `<fieldset class="elegir ${c.tipo}"><legend>${esc(c.l)}</legend>${Object.entries(opciones).map(([clave, [nombre, dato]]) =>
        `<label title="${nombre}"><input type="radio" name="${c.n}" value="${clave}" aria-label="${nombre}" ${clave === valor ? 'checked' : ''}><span class="dibujo">${dibujar(dato)}</span></label>`).join('')}</fieldset>`
}

function campoHTML(c, valor) {
    if (c.tipo === 'bool') {
        return `<label class="marcar"><input type="checkbox" name="${c.n}" ${valor ? 'checked' : ''}> ${esc(c.l)}</label>`
    }
    if (c.tipo === 'select') {
        return `<label class="campo">${esc(c.l)}<select name="${c.n}">${Object.entries(c.opciones).map(([o, nombre]) => `<option value="${o}" ${o === valor ? 'selected' : ''}>${esc(nombre)}</option>`).join('')}</select></label>`
    }
    if (c.tipo === 'color') return elegir(c, COLORES, valor, (color) => `<i style="--c:${color}"></i>`)
    if (c.tipo === 'simbolo') return elegir(c, SIMBOLOS, valor, (trazo) => `<svg class="simbolo" viewBox="-12 -12 24 24" aria-hidden="true">${trazo}</svg>`)
    return `<label class="campo">${esc(c.l)}<input name="${c.n}" type="${c.tipo || 'text'}" value="${esc(c.tipo === 'password' ? '' : valor ?? '')}" ${c.req ? 'required' : ''} ${c.tipo === 'password' ? 'minlength="8" autocomplete="new-password"' : 'autocomplete="off"'}></label>`
}

function abrirFormulario(doc) {
    const e = entidad()
    const campos = e.campos.filter((c) => !(doc ? c.soloAlta : c.soloEdicion))
    // Una categoría sin color o símbolo propone los que ya se están mostrando
    const actual = e.dibujo ? { ...doc, ...aspecto(doc || { nombre: '' }) } : doc || {}
    const dialogo = abrirDialogo(`<form>
        ${cabeceraDialogo(doc ? `Editar ${e.uno}` : e.nuevo, '', e.dibujo ? '<span class="muestra"></span>' : '')}
        ${campos.map((c) => campoHTML(c, doc || e.dibujo ? actual[c.n] ?? c.defecto : c.defecto)).join('')}
        <div class="error" role="alert" hidden></div>
        <button class="boton grande">Guardar</button>
    </form>`)
    const formulario = dialogo.querySelector('form')
    const leer = () => Object.fromEntries(campos.map((c) => {
        const entrada = formulario.elements[c.n]
        return [c.n, c.tipo === 'bool' ? entrada.checked : entrada.value]
    }))
    if (e.dibujo) {
        const dibujar = () => { dialogo.querySelector('.muestra').innerHTML = envase({ envase: 'caja', categoria: leer() }) }
        dibujar()
        formulario.addEventListener('input', dibujar)
    }

    formulario.addEventListener('submit', async (ev) => {
        ev.preventDefault()
        const cuerpo = leer()
        if (doc && cuerpo.password === '') delete cuerpo.password
        const boton = formulario.querySelector('.grande')
        boton.disabled = true
        try {
            if (doc) await api(`${e.ruta}/${doc._id}`, { metodo: 'PUT', cuerpo })
            else await api(e.rutaAlta || e.ruta, { metodo: 'POST', cuerpo })
            dialogo.close()
            toast(`${nombreDe(cuerpo)}: guardado`, 'bien')
            await cargar()
        } catch (error) {
            mostrarError(dialogo.querySelector('.error'), error.message)
            boton.disabled = false
        }
    })
}

async function borrar(doc) {
    const seguro = await confirmar({ titulo: `¿Eliminar ${nombreDe(doc)}?`, texto: 'Esta acción no se puede deshacer.', boton: 'Eliminar' })
    if (!seguro) return
    try {
        await api(`${entidad().ruta}/${doc._id}`, { metodo: 'DELETE' })
        toast(`${nombreDe(doc)}: eliminado`, 'bien')
        await cargar()
    } catch (error) {
        mostrarError($('error'), error.message)
    }
}

$('btnNuevo').addEventListener('click', () => abrirFormulario(null))
$('pestanas').addEventListener('click', (ev) => {
    const boton = ev.target.closest('[data-clave]')
    if (!boton) return
    clave = boton.dataset.clave
    $('buscar').value = ''
    $('filas').innerHTML = ''
    pintarPestanas()
    cargar()
})
$('filas').addEventListener('click', (ev) => {
    const boton = ev.target.closest('button')
    if (!boton) return
    const doc = filas.find((f) => f._id === (boton.dataset.editar || boton.dataset.borrar))
    if (boton.dataset.editar) abrirFormulario(doc)
    else borrar(doc)
})

let espera
$('buscar').addEventListener('input', () => {
    clearTimeout(espera)
    espera = setTimeout(cargar, 250)
})

if (usuario) {
    // El vendedor solo mantiene clientes: la página se llama igual que en su menú
    if (disponibles.length === 1) {
        document.querySelector('h1').textContent = entidad().titulo
        document.title = `${entidad().titulo} · FarmaStock`
    }
    pintarPestanas()
    cargar()
}

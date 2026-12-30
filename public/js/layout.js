// Menú lateral, control de acceso por rol, avisos y conexión Socket.IO.
// Cada página llama a iniciarPagina() antes de hacer cualquier otra cosa.
import { api, getToken, getUsuario, cerrarSesion, esc } from './api.js'
import { icono, toast } from './piezas.js'

const MENU = [
    { href: '/panel.html', texto: 'Panel', corto: 'Panel', icono: 'panel', roles: ['admin', 'vendedor', 'almacen'] },
    { href: '/pos.html', texto: 'Punto de venta', corto: 'Vender', icono: 'venta', roles: ['admin', 'vendedor'] },
    { href: '/inventario.html', texto: 'Inventario', corto: 'Inventario', icono: 'inventario', roles: ['admin', 'vendedor', 'almacen'] },
    { href: '/ventas.html', texto: 'Ventas', corto: 'Ventas', icono: 'historial', roles: ['admin', 'vendedor'] },
    { href: '/mantenimiento.html', texto: 'Mantenimiento', corto: 'Más', icono: 'mantenimiento', roles: ['admin', 'vendedor'],
        vendedor: { texto: 'Clientes', corto: 'Clientes', icono: 'clientes' } } // lo único que mantiene
]

export const NOMBRE_ROL = { admin: 'Administrador', vendedor: 'Vendedor', almacen: 'Almacén' }

export let socket = null

// Devuelve el usuario de la sesión, o redirige al login si no hay sesión o el rol no tiene acceso.
export function iniciarPagina() {
    const usuario = getUsuario()
    if (!getToken() || !usuario) {
        cerrarSesion()
        return null
    }

    const permitido = MENU.find((m) => window.location.pathname === m.href)
    if (permitido && !permitido.roles.includes(usuario.rol)) {
        window.location.href = '/panel.html'
        return null
    }

    const iniciales = usuario.nombre.split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase()
    const enlaces = MENU.filter((m) => m.roles.includes(usuario.rol)).map((m) => ({ ...m, ...m[usuario.rol] })).map((m) => `
        <a href="${m.href}" aria-label="${m.texto}" ${window.location.pathname === m.href ? 'aria-current="page"' : ''}>
            ${icono(m.icono)}<span class="largo">${m.texto}</span><span class="corto">${m.corto}</span></a>`).join('')
    document.getElementById('lateral').innerHTML = `
        <a class="marca" href="/panel.html"><img src="/img/logo.svg" width="166" height="36" alt="FarmaStock"></a>
        <nav class="menu" aria-label="Principal">${enlaces}</nav>
        <div class="usuario">
            <span class="avatar" aria-hidden="true">${esc(iniciales)}</span>
            <span class="usuario-datos"><strong>${esc(usuario.nombre)}</strong><span>${esc(NOMBRE_ROL[usuario.rol] || usuario.rol)}</span></span>
            <button type="button" class="redondo" id="btnSalir" aria-label="Cerrar sesión" title="Cerrar sesión">${icono('salir')}</button>
        </div>`
    document.getElementById('btnSalir').addEventListener('click', cerrarSesion)

    conectarSocket()
    if (usuario.rol !== 'vendedor') contarPorReponer()
    return usuario
}

// Ejecuta la función una sola vez aunque lleguen varios cambios de stock seguidos
export function alCambiarStock(funcion) {
    let espera
    socket?.on('stock:actualizado', () => {
        clearTimeout(espera)
        espera = setTimeout(funcion, 400)
    })
}

// Número de productos por reponer, junto a "Inventario"
function contarPorReponer() {
    const enlace = document.querySelector('.menu a[href="/inventario.html"]')
    const contar = async () => {
        try {
            const { length } = await api('/productos/bajo-stock')
            enlace.querySelector('b')?.remove()
            enlace.setAttribute('aria-label', length ? `Inventario, ${length} por reponer` : 'Inventario')
            if (length) enlace.insertAdjacentHTML('beforeend', `<b title="Por reponer">${length}</b>`)
        } catch { /* es solo un contador: la página muestra sus propios errores */ }
    }
    contar()
    alCambiarStock(contar)
}

function conectarSocket() {
    // /socket.io/socket.io.js define "io" globalmente; cada página lo incluye antes del módulo
    if (typeof io === 'undefined') return
    socket = io({ auth: { token: getToken() } })
    socket.on('connect_error', (error) => {
        // Token inválido o cuenta desactivada: se vuelve al login
        if (error.message === 'No autorizado') cerrarSesion()
    })
    socket.on('stock:bajo', (p) => {
        toast(`Reponer: ${p.nombre}. Quedan ${p.stock}, el mínimo es ${p.stockMinimo}.`)
    })
}

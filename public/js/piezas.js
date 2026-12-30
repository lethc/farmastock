// Piezas de interfaz que se repiten en varias páginas.
import { api, esc, estadoVencimiento } from './api.js'
import { envase } from './envase.js'

export const icono = (nombre) => `<svg class="i" aria-hidden="true"><use href="/img/iconos.svg#${nombre}"/></svg>`
export const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`
export const sinTildes = (texto) => String(texto ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export function mostrarError(elemento, texto) {
    elemento.textContent = texto || ''
    elemento.hidden = !texto
}

// Reemplaza el contenido sin perder el foco del teclado: se recupera por la clave data-foco.
export function pintar(contenedor, html) {
    const clave = contenedor.contains(document.activeElement) ? document.activeElement.dataset.foco : null
    contenedor.innerHTML = html
    if (clave) contenedor.querySelector(`[data-foco="${CSS.escape(clave)}"]`)?.focus({ preventScroll: true })
}

// "Paracetamol 500 mg x 20 tabletas" -> ["Paracetamol", "500 mg x 20 tabletas"]
export function partirNombre(nombre) {
    const partes = String(nombre).match(/^(.+?)\s+(?=(?:FPS\s*)?\d|x\s+\d)(.+)$/i)
    return partes ? [partes[1], partes[2].replace(/^x\s+/i, '')] : [String(nombre), '']
}

export function nombreHTML(producto, detalle) {
    const [nombre, presentacion] = partirNombre(producto.nombre)
    return `<span class="nombre"><strong>${esc(nombre)}</strong><small>${esc(detalle ?? presentacion)}</small></span>`
}

// Barra de stock: llega hasta tres veces el mínimo y la marca vertical señala el mínimo.
export function nivel({ stock, stockMinimo }) {
    const bajo = stock <= stockMinimo
    const clase = bajo ? 'bajo' : stock <= stockMinimo * 1.5 ? 'cerca' : ''
    const ancho = stockMinimo ? Math.min(100, stock / (stockMinimo * 3) * 100) : stock ? 100 : 0
    const cantidad = stock === 0 ? '<strong>Agotado</strong>' : `${bajo ? 'Quedan ' : ''}<strong>${stock}</strong>`
    return `<span class="nivel ${clase}">
        <span class="nivel-barra ${stockMinimo ? '' : 'sin-minimo'}" aria-hidden="true"><i style="width:${ancho.toFixed(1)}%"></i></span>
        <span class="nivel-texto"><span>${cantidad}</span> <span class="minimo">mínimo ${stockMinimo}</span></span>
    </span>`
}

export const chapa = (texto, clase) => `<span class="chapa ${clase}">${esc(texto)}</span>`

export function chapaVencimiento(producto) {
    const estado = estadoVencimiento(producto)
    if (!estado) return ''
    const dias = Math.ceil((new Date(producto.fechaVencimiento) - Date.now()) / 86400000)
    if (estado.vencido) return chapa(dias === 0 ? 'Venció hoy' : `Venció hace ${plural(-dias, 'día', 'días')}`, 'mal')
    return chapa(`Vence en ${plural(dias, 'día', 'días')}`, 'aviso')
}

// Aviso breve arriba de la pantalla
export function toast(mensaje, tipo = 'alerta') {
    let contenedor = document.getElementById('avisos')
    if (!contenedor) {
        contenedor = document.createElement('div')
        contenedor.id = 'avisos'
        contenedor.setAttribute('role', 'status')
        document.body.append(contenedor)
    }
    const aviso = document.createElement('p')
    aviso.className = tipo
    aviso.textContent = mensaje
    contenedor.append(aviso)
    setTimeout(() => aviso.remove(), tipo === 'alerta' ? 7000 : 4000)
}

// ---------- Diálogos ----------
// Se crean al abrirse y se quitan al cerrarse. Con clase "lado" salen como ficha al costado.
let abiertos = 0
export function abrirDialogo(html, clase = '') {
    const titulo = `dialogoTitulo${++abiertos}`
    const dialogo = document.createElement('dialog')
    dialogo.className = clase
    dialogo.setAttribute('aria-labelledby', titulo)
    dialogo.innerHTML = html.replace('id="dialogoTitulo"', `id="${titulo}"`)
    dialogo.addEventListener('click', (e) => {
        // Tocar fuera cierra solo si no hay un formulario a medio llenar
        if (e.target.closest('[data-cerrar]') || (e.target === dialogo && !dialogo.querySelector('form'))) dialogo.close()
    })
    dialogo.addEventListener('close', () => dialogo.remove())
    document.body.append(dialogo)
    dialogo.showModal()
    return dialogo
}

export const cabeceraDialogo = (titulo, detalle = '', dibujo = '') => `<div class="dlg-cabeza">${dibujo}
    <div><h2 id="dialogoTitulo">${esc(titulo)}</h2>${detalle}</div>
    <button type="button" class="redondo" data-cerrar aria-label="Cerrar">${icono('cerrar')}</button></div>`

export function confirmar({ titulo, texto, boton }) {
    return new Promise((resolver) => {
        const dialogo = abrirDialogo(`<h2 id="dialogoTitulo">${esc(titulo)}</h2><p class="sub">${esc(texto)}</p>
            <div class="dlg-pie"><button type="button" class="boton suave" data-cerrar autofocus>Cancelar</button>
            <button type="button" class="boton peligro" data-si>${esc(boton)}</button></div>`, 'pregunta')
        let respuesta = false
        dialogo.querySelector('[data-si]').addEventListener('click', () => { respuesta = true; dialogo.close() })
        dialogo.addEventListener('close', () => resolver(respuesta))
    })
}

// Entrada de mercadería o ajuste por conteo. Muestra cómo quedará el stock antes de guardar.
export function abrirMovimiento(producto, tipo, alGuardar) {
    const ajuste = tipo === 'ajuste'
    const accion = ajuste ? 'Guardar ajuste' : 'Registrar entrada'
    const dialogo = abrirDialogo(`<form>
        ${cabeceraDialogo(ajuste ? 'Ajustar stock' : 'Registrar entrada', `<p>${esc(producto.nombre)}</p>`, envase(producto))}
        <label class="campo">${ajuste ? '¿Cuántas unidades contaste?' : '¿Cuántas unidades llegaron?'}
            <input type="number" name="cantidad" min="${ajuste ? 0 : 1}" step="1" inputmode="numeric" required autofocus></label>
        <label class="campo">${ajuste ? 'Motivo' : 'Motivo o referencia (opcional)'}
            <input type="text" name="motivo" ${ajuste ? 'required' : ''} placeholder="${ajuste ? 'Conteo físico, merma, rotura' : 'Pedido a proveedor'}"></label>
        <p class="queda" aria-live="polite"></p>
        <div class="error" role="alert" hidden></div>
        <button class="boton grande">${accion}</button>
    </form>`)
    const formulario = dialogo.querySelector('form')
    const { cantidad, motivo } = formulario.elements
    const queda = dialogo.querySelector('.queda')
    const calcular = () => {
        const final = cantidad.value === '' ? producto.stock : (ajuste ? 0 : producto.stock) + Number(cantidad.value)
        const comparado = final <= producto.stockMinimo ? `Está en el mínimo o por debajo (${producto.stockMinimo}).` : `Supera el mínimo de ${producto.stockMinimo}.`
        queda.textContent = `${cantidad.value === '' ? 'Ahora hay' : 'Quedarán'} ${final}. ${comparado}`
    }
    calcular()
    cantidad.addEventListener('input', calcular)
    formulario.addEventListener('submit', async (e) => {
        e.preventDefault()
        const boton = formulario.querySelector('.grande')
        boton.disabled = true
        try {
            const actualizado = await api(`/inventario/${tipo}`, {
                metodo: 'POST',
                cuerpo: {
                    producto: producto._id,
                    [ajuste ? 'stockReal' : 'cantidad']: Number(cantidad.value),
                    motivo: motivo.value.trim() || undefined
                }
            })
            dialogo.close()
            toast(`${producto.nombre}: ahora hay ${actualizado.stock}`, 'bien')
            await alGuardar()
        } catch (error) {
            mostrarError(dialogo.querySelector('.error'), error.message)
            boton.disabled = false
        }
    })
}

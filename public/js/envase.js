// Dibuja cada producto como un envase: la caja del logo, un frasco o un sobre, con el color y el
// símbolo de su categoría. Los nombres coinciden con los "enum" de categoryModel y productModel.

export const COLORES = {
    azul: ['Azul', '#3f5cc2'], morado: ['Morado', '#7a4bb0'], magenta: ['Magenta', '#ab4480'],
    celeste: ['Celeste', '#277796'], verde: ['Verde', '#027f70'], gris: ['Gris', '#566b80'],
    marron: ['Marrón', '#8a5a2b'], oliva: ['Oliva', '#66752a']
}

export const SIMBOLOS = {
    pastilla: ['Pastilla', '<circle r="7.5"/><path class="linea" d="M-7.500 0h15"/>'],
    capsula: ['Cápsula', '<rect x="-9" y="-4.5" width="18" height="9" rx="4.5"/><path class="linea" d="M0-4.500v9"/>'],
    hoja: ['Hoja', '<path d="M-7.500 6.500C-9-3-1-8 8-7.500 8.500 2 3 8-4 6.500z"/>'],
    gota: ['Gota', '<path d="M0-9C4-3 6.500 0 6.500 3a6.500 6.500 0 0 1-13 0C-6.500 0-4-3 0-9z"/>'],
    cruz: ['Cruz', '<path d="M-3-8.500h6V-3h5.500v6H3v5.500h-6V3h-5.500v-6H-3z"/>'],
    burbujas: ['Burbujas', '<circle cx="-3" cy="2" r="5.5"/><circle cx="5" cy="-4" r="3.5"/><circle cx="6" cy="6" r="2"/>'],
    corazon: ['Corazón', '<path d="M0 8C-13-1-8-9-3.500-8-1.500-7.500 0-5 0-5s1.500-2.500 3.500-3C8-9 13-1 0 8z"/>'],
    estrella: ['Estrella', '<path d="M0-9l2.700 5.600 6.100.8-4.500 4.200 1.100 6.100L0 4.800l-5.400 2.900 1.100-6.100-4.500-4.200 6.100-.8z"/>']
}

// Cada forma: su dibujo y dónde va el símbolo (en la caja, inclinado como el frente)
const FORMAS = {
    caja: ['<path class="t" d="M7 21 27 12l31 8-19 10z"/><path class="f" d="M6 25l32 9v32L6 57z"/><path class="l" d="M42 34l17-9v31L42 66z"/>', 'matrix(1 .28 0 1 22 45.5)'],
    frasco: ['<rect class="l" x="20" y="8" width="24" height="11" rx="2.5"/><path class="f" d="M22 22h20c7 2 10 6 10 12v26a6 6 0 0 1-6 6H18a6 6 0 0 1-6-6V34c0-6 3-10 10-12z"/>', 'translate(32 45)'],
    sobre: ['<path class="t" d="M11 10h42v8H11z"/><path class="f" d="M11 21h42v37H11z"/><path class="l" d="M11 61h42v5H11z"/>', 'translate(32 39.5)']
}

// Las categorías y los productos creados antes de estos campos no los tienen: se deducen del nombre
// para que se vean bien sin tocar la base.
const CONOCIDAS = [
    [/analg|dolor|fiebre/i, 'azul', 'pastilla'], [/antibi/i, 'morado', 'capsula'],
    [/vitamin|suplement/i, 'magenta', 'hoja'], [/gastro|digest/i, 'celeste', 'gota'],
    [/auxilio|cura/i, 'verde', 'cruz'], [/personal|higiene/i, 'gris', 'burbujas']
]

export function aspecto(categoria) {
    if (!categoria) return { color: 'gris', simbolo: 'pastilla' }
    const nombre = categoria.nombre || ''
    const conocida = CONOCIDAS.find(([patron]) => patron.test(nombre))
    const indice = [...nombre].reduce((suma, letra) => suma + letra.codePointAt(0), 0)
    const alguno = (opciones) => Object.keys(opciones)[indice % Object.keys(opciones).length]
    return {
        color: COLORES[categoria.color] ? categoria.color : conocida?.[1] || alguno(COLORES),
        simbolo: SIMBOLOS[categoria.simbolo] ? categoria.simbolo : conocida?.[2] || alguno(SIMBOLOS)
    }
}

export function forma(producto) {
    if (FORMAS[producto?.envase]) return producto.envase
    const nombre = producto?.nombre || ''
    if (/\bsobres?\b|gasas/i.test(nombre)) return 'sobre'
    return /\bml\b|frasco|jarabe/i.test(nombre) ? 'frasco' : 'caja'
}

export const colorDe = (categoria) => COLORES[aspecto(categoria).color][1]

export function envase(producto, clase = '') {
    const [dibujo, lugar] = FORMAS[forma(producto)]
    const { color, simbolo } = aspecto(producto?.categoria)
    return `<svg class="envase ${clase}" style="--c:${COLORES[color][1]}" viewBox="0 0 64 70" aria-hidden="true">${dibujo}<g class="m" transform="${lugar}">${SIMBOLOS[simbolo][1]}</g></svg>`
}

// Estante decorativo del inicio y del ingreso
const ESTANTE = [
    ['azul pastilla caja', 'verde cruz frasco', 'magenta hoja sobre', 'morado capsula caja'],
    ['celeste gota caja', 'magenta hoja frasco', 'verde cruz caja', 'celeste gota sobre'],
    ['gris burbujas frasco', 'morado capsula caja', 'azul pastilla caja', 'verde cruz sobre']
]
export const estante = () => ESTANTE.map((fila) => `<div>${fila.map((texto) => {
    const [color, simbolo, tipo] = texto.split(' ')
    return envase({ envase: tipo, categoria: { color, simbolo } })
}).join('')}</div>`).join('')

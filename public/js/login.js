import { api, guardarSesion, getToken } from './api.js'
import { estante } from './envase.js'
import { mostrarError } from './piezas.js'

const formulario = document.getElementById('formLogin')
const mensaje = document.getElementById('mensaje')
const boton = document.getElementById('btnIngresar')

if (getToken()) window.location.replace('/panel.html')
document.getElementById('estantes').innerHTML = estante()

formulario.addEventListener('submit', async (evento) => {
    evento.preventDefault()
    mostrarError(mensaje, '')
    boton.disabled = true
    try {
        const { token, usuario } = await api('/auth/login', {
            metodo: 'POST',
            cuerpo: {
                email: document.getElementById('email').value,
                password: document.getElementById('password').value
            }
        })
        guardarSesion(token, usuario)
        window.location.href = '/panel.html'
    } catch (error) {
        mostrarError(mensaje, error.message)
        boton.disabled = false
    }
})

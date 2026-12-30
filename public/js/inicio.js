// Página de inicio: si ya hay sesión se va directo al panel
import { getToken } from './api.js'
import { estante } from './envase.js'

if (getToken()) window.location.replace('/panel.html')
document.getElementById('estantes').innerHTML = estante()

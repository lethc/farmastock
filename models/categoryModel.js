const mongoose = require('mongoose')

const categorySchema = new mongoose.Schema({
    nombre: { type: String, required: [true, 'El nombre es obligatorio'], trim: true, unique: true },
    descripcion: { type: String, trim: true },
    // Cómo se dibujan sus productos (ver public/js/envase.js). Son opcionales: sin ellos, la interfaz elige.
    color: { type: String, enum: { values: ['azul', 'morado', 'magenta', 'celeste', 'verde', 'gris', 'marron', 'oliva'], message: 'Color no válido' } },
    simbolo: { type: String, enum: { values: ['pastilla', 'capsula', 'hoja', 'gota', 'cruz', 'burbujas', 'corazon', 'estrella'], message: 'Símbolo no válido' } },
    activa: { type: Boolean, default: true }
})

const Category = mongoose.model('Category', categorySchema, 'categorias')

module.exports = Category

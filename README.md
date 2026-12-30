# FarmaStock — gestión de inventario y venta

<img src="capturas/logo.png" alt="FarmaStock" width="430">

Software web para una botica: inventario centralizado, registro de ventas con descuento automático de stock, alertas de reposición en tiempo real y una pantalla de venta rápida. Implementa la propuesta de [PROPUESTA_NOVA_SALUD.md](PROPUESTA_NOVA_SALUD.md): Nova Salud es la botica del caso práctico, y por eso los usuarios y la base de datos de ejemplo llevan su nombre.

**Stack:** Node.js + Express 5 · MongoDB + Mongoose · JWT + bcrypt · Socket.IO · HTML/JS en `public/` y EJS.

## Puesta en marcha

Requisitos: Node.js y MongoDB en ejecución (por defecto `mongodb://127.0.0.1:27017`).

```bash
npm install
cp .env.example .env     # y completar JWT_SECRET (el comando para generarlo está en el archivo)
npm run seed             # datos de ejemplo (usuarios, productos, clientes...)
npm start                # http://localhost:3000
```

Usuarios de ejemplo (creados por `npm run seed`; la contraseña es `SEED_PASSWORD` o `NovaSalud2026!` si no se define):

| Rol | Email |
|---|---|
| Administrador | `admin@novasalud.pe` |
| Vendedor | `vendedor@novasalud.pe` |
| Almacén | `almacen@novasalud.pe` |

Son cuentas de desarrollo: cámbialas o desactívalas antes de usar el sistema con datos reales. `node seed.js --reset` borra la base y vuelve a cargar los datos de ejemplo.

## Pruebas

```bash
MONGO_URI_TEST=mongodb://127.0.0.1:27017/nova_salud_test npm test
```

Las pruebas **borran** la base indicada en `MONGO_URI_TEST` (por defecto `nova_salud_test`); no la apuntes a datos reales. Cubren login, roles, ventas, stock insuficiente, ventas simultáneas de la última unidad, alertas Socket.IO, anulaciones, kardex y reportes.

## Pantallas

| Ruta | Quién | Para qué |
|---|---|---|
| `/login.html` | todos | Iniciar sesión |
| `/panel.html` | todos | Admin: ventas del día, productos por reponer, vencimientos y más vendidos. Almacén: qué reponer y qué vence. Vendedor: sus ventas de hoy |
| `/pos.html` | admin, vendedor | Punto de venta: tocar un producto o escribir su nombre, armar la venta y registrarla |
| `/inventario.html` | todos (acciones según rol) | Stock frente a su mínimo, entradas y una ficha por producto con kardex, ajustes y edición |
| `/ventas.html` | admin, vendedor | Historial, detalle y anulación (solo admin) |
| `/mantenimiento.html` | admin (y clientes para vendedor) | Clientes, categorías, proveedores y usuarios |

## Capturas

Tomadas con los datos de ejemplo de `npm run seed` y algunas ventas de prueba.

![Ingreso](capturas/ingreso.png)

### Administrador

Ve todo. Su panel reúne las ventas del día, lo que falta reponer agrupado por proveedor y lo que está por vencer:

![Panel del administrador](capturas/administrador_panel.png)

La ficha de un producto tiene su kardex, las entradas, los ajustes y la edición:

![Ficha de un producto](capturas/administrador_producto.png)

El historial muestra las ventas de todos. Solo el administrador puede anularlas:

![Historial de ventas](capturas/administrador_ventas.png)

En Mantenimiento se elige el color y el símbolo con los que se dibuja cada categoría:

![Editar una categoría](capturas/administrador_categoria.png)

### Vendedor

Su panel muestra solo sus propias ventas:

![Panel del vendedor](capturas/vendedor_panel.png)

En el punto de venta toca un producto, o escribe su nombre y pulsa Enter:

![Punto de venta](capturas/vendedor_punto_de_venta.png)

También registra y edita clientes:

![Clientes](capturas/vendedor_clientes.png)

### Almacén

Solo ve Panel e Inventario. El panel le dice qué pedir a cada proveedor:

![Panel de almacén](capturas/almacen_panel.png)

En la barra de stock, la marca vertical es el mínimo:

![Inventario de almacén](capturas/almacen_inventario.png)

Al registrar una entrada ve cómo quedará el stock antes de guardar:

![Registrar una entrada](capturas/almacen_entrada.png)

### En el celular

El menú pasa abajo y la venta en curso queda siempre a la vista:

![Vendedor, almacén y administrador en el celular](capturas/celular.png)

## API

Todas las rutas, salvo `POST /auth/login`, exigen `Authorization: Bearer <token>`. Los errores salen como `{ "error": "mensaje" }`.

| Método y ruta | Descripción | Roles |
|---|---|---|
| `POST /auth/login` | Devuelve `{ token, usuario }` | público |
| `POST /auth/register` | Crea un usuario | admin |
| `GET /auth/me` | Usuario de la sesión | todos |
| `GET /usuarios`, `PUT /usuarios/:id` | Gestión de usuarios | admin |
| `GET /productos` (`?q=`, `?categoria=`) | Lista de productos activos | todos |
| `GET /productos/bajo-stock` | `stock <= stockMinimo` | admin, almacén |
| `GET /productos/por-vencer` (`?dias=30`) | Vencidos o por vencer | admin, almacén |
| `GET /productos/:id` | Detalle | todos |
| `POST / PUT / DELETE /productos` | Alta, edición, baja lógica | admin |
| `/categorias` | CRUD (lectura para todos) | admin escribe |
| `/proveedores` | CRUD | admin, almacén leen; admin escribe |
| `/clientes` | CRUD (borrar solo admin) | admin, vendedor |
| `POST /ventas` | Registra venta y descuenta stock | admin, vendedor |
| `GET /ventas` (`?desde=&hasta=&estado=`) | Historial (el vendedor ve solo las suyas) | admin, vendedor |
| `GET /ventas/:id` | Detalle | admin, vendedor |
| `PATCH /ventas/:id/anular` | Anula y devuelve el stock | admin |
| `POST /inventario/entrada` | Ingreso de mercadería | admin, almacén |
| `POST /inventario/ajuste` | Ajuste por conteo físico (motivo obligatorio) | admin |
| `GET /inventario/kardex/:productoId` | Movimientos de un producto | admin, almacén |
| `GET /reportes/resumen` | Indicadores del panel | admin |

Ejemplo de venta:

```json
POST /ventas
{ "items": [{ "producto": "<id>", "cantidad": 2 }], "cliente": "<id opcional>", "iniciadaEn": "2026-01-01T10:00:00Z" }
```

El precio siempre se toma de la base de datos. `iniciadaEn` (opcional) es el momento en que se empezó a armar la venta; el panel lo usa para calcular el tiempo promedio de atención.

## Tiempo real (Socket.IO)

El cliente se conecta con `io({ auth: { token } })`. Sin token válido la conexión se rechaza.

| Evento | Lo reciben | Cuándo |
|---|---|---|
| `stock:bajo` `{ id, nombre, stock, stockMinimo }` | admin, almacén | una venta o ajuste deja un producto en o bajo su mínimo |
| `stock:actualizado` `[{ id, stock }]` | todos | cambió el stock de uno o más productos |

## Decisiones de diseño

- **Sin sobreventa:** el stock se descuenta con `findOneAndUpdate({ stock: { $gte: cantidad } })`, que es atómico. Si una venta falla a mitad, los descuentos ya hechos se revierten. Se evitaron las transacciones de MongoDB porque exigen un conjunto de réplicas.
- **El stock no se edita directamente:** solo cambia con ventas, entradas y ajustes, y cada cambio queda en el kardex (`movimientos_stock`) con su saldo resultante. En el kardex `cantidad` lleva signo: positiva suma, negativa resta.
- **Cada producto se dibuja como un envase:** `envase` (caja, frasco o sobre) está en el producto, y `color` y `simbolo` en la categoría. Son opcionales: si faltan, `public/js/envase.js` los deduce del nombre, así que los registros anteriores no necesitan migración.
- **Seguridad:** secreto JWT en `.env`, contraseñas con bcrypt, `helmet`, límite de intentos de login, el mismo mensaje ante cualquier fallo de credenciales y roles verificados en el servidor. Cada petición confirma en la base que la cuenta sigue activa, así que desactivar un usuario corta su acceso de inmediato.
- **Capas:** `router → controller → service → model`, igual que el repo base `my-nodejs`.
- **Zona horaria:** "hoy" en el panel y en los filtros de fecha usa la hora del servidor.

## Autor

Eduardo Tinta ([@lethc](https://github.com/lethc)) — Trabajo final del curso Fullstack Developer Software, SENATI.

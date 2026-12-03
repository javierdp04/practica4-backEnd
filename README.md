# API GraphQL - Cine

API GraphQL para gestionar películas, salas, sesiones y reservas de butacas de un cine. Hecha con Apollo Server, TypeScript y MongoDB.

## Requisitos

- Node.js 20 o superior
- MongoDB (local o en Atlas)

## Configuración del `.env`

Copia el archivo de ejemplo y rellena los valores:

```bash
cp .env.example .env
```

```
MONGO_URI=mongodb://localhost:27017
PORT=4000
```

- `MONGO_URI`: cadena de conexión a MongoDB.
- `PORT`: puerto del servidor.

## Levantar MongoDB

En local, con MongoDB instalado:

```bash
mongod
```

También se puede usar MongoDB Atlas poniendo su cadena de conexión en `MONGO_URI`.

## Instalar dependencias

```bash
npm install
```

## Arrancar el servidor

```bash
npm run dev
```

El servidor queda en `http://localhost:<PORT>/` y se puede probar desde Apollo Sandbox abriendo esa URL en el navegador.

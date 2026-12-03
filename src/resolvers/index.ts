import { ObjectId, ReturnDocument } from "mongodb";
import { getPeliculasCollection, getReservasCollection, getSalasCollection, getSesionesCollection } from "../config/database.js"
import { GraphQLError  } from "graphql";
import type { PeliculaT, ReservasT, SalaT, SesionesT } from "../types/types.js";

const comprobarId = (id : string) => {
    if (!ObjectId.isValid(id)) {
        throw new GraphQLError("Id no válido", { extensions: { code: "BAD_USER_INPUT" } });
    }
    return new ObjectId(id);
}

const getOcupadas = async (sesionId : ObjectId) => {
    const reservas = await getReservasCollection().find({sesionId : sesionId, estado : "confirmada"}).toArray();
    return reservas.flatMap(r => r.butacas);
}

export const resolvers = {
    Query : {
        peliculas : async (_:unknown, args : {genero?: string}) => {
            const collection = getPeliculasCollection();
            const filtro = args.genero ? {genero : args.genero} : {};
            return await collection.find(filtro).toArray();
        },
        pelicula : (_:unknown, args : {id : string}) => {
            const collection = getPeliculasCollection();
            const id = comprobarId(args.id);
            return collection.findOne({_id : id});
        },
        sesiones: async (_: unknown, args: { peliculaId?: string; desde?: string; hasta?: string; pagina?: number; limite?: number }) => {
            const filtro: any = {};

            if (args.peliculaId) {
                filtro.peliculaId = comprobarId(args.peliculaId);
            }

            if (args.desde || args.hasta) {
                filtro.inicio = {};
                if (args.desde) filtro.inicio.$gte = args.desde;
                if (args.hasta) filtro.inicio.$lte = args.hasta;
            }

            const pagina = args.pagina ?? 1;
            const limite = Math.min(args.limite ?? 10, 50);

            if (pagina < 1 || limite < 1) {
                throw new GraphQLError("La pagina y el limite tienen que ser mayores que 0", { extensions: { code: "BAD_USER_INPUT" } });
            }

            const coleccion = getSesionesCollection();
            const totalElementos = await coleccion.countDocuments(filtro);
            const datos = await coleccion
                .find(filtro)
                .sort({ inicio: 1 })
                .skip((pagina - 1) * limite)
                .limit(limite)
                .toArray();

            return {
                datos,
                pagina,
                limite,
                totalElementos,
                totalPaginas: Math.ceil(totalElementos / limite),
            };
        },
        sesion: (_:unknown, args :{id:string}) => {
            const collection = getSesionesCollection();
            const id = comprobarId(args.id);
            return collection.findOne({_id : id});
        },
        reservasCliente: async (_:unknown, args:{cliente: string}) => {
            const reservasCollection = getReservasCollection();
            const cliente = args.cliente.toLowerCase();
            return await reservasCollection.find({cliente:cliente}).toArray();
        }
    },
    Pelicula : {
        id: (parent: PeliculaT) => parent._id.toString(),
        sesiones: async (parent: PeliculaT) => {
            return await getSesionesCollection().find({peliculaId : parent._id}).sort({inicio : 1}).toArray();
        }
    },
    Sala : {
        id: (parent: SalaT) => parent._id.toString(),
        aforo: (parent: SalaT) => parent.filas * parent.butacasPorFila
    },
    Sesion : {
        id: (parent: SesionesT) => parent._id.toString(),
        pelicula: (parent: SesionesT) => getPeliculasCollection().findOne({_id : parent.peliculaId}),
        sala: (parent: SesionesT) => getSalasCollection().findOne({_id : parent.salaId}),
        fin: async (parent: SesionesT) => {
            const pelicula = await getPeliculasCollection().findOne({_id : parent.peliculaId});
            if (!pelicula) {
                throw new GraphQLError("No se ha encontrado la pelicula de la sesion", { extensions: { code: "NOT_FOUND" } });
            }
            const inicio = new Date(parent.inicio).getTime();
            const minutos = pelicula.duracionMin + 15;
            return new Date(inicio + minutos * 60 * 1000).toISOString();
        },
        ocupadas: (parent: SesionesT) => getOcupadas(parent._id),
        butacasLibres: async (parent: SesionesT) => {
            const sala = await getSalasCollection().findOne({_id : parent.salaId});
            if(!sala) {
                throw new GraphQLError("No se ha encontrado la sala de la sesion", { extensions: { code: "NOT_FOUND" } });
            }
            const ocupadas = await getOcupadas(parent._id);
            return sala.filas * sala.butacasPorFila - ocupadas.length;
        }
    },
    Reserva : {
        id: (parent: ReservasT) => parent._id.toString(),
        sesion: (parent: ReservasT) => getSesionesCollection().findOne({_id : parent.sesionId})
    },
    Mutation : {
        crearPelicula : async(_:unknown, args : {titulo:string, duracionMin:number, edadMinima:number, genero:string}) => {
            const collection = getPeliculasCollection();
            const { titulo, duracionMin, edadMinima, genero } = args;
            if(duracionMin<=0 || ![0, 7, 12, 16, 18].includes(edadMinima)){
                throw new GraphQLError("Los inputs no son correctos");
            }
            const tituloEnBD = await collection.findOne({titulo:titulo});
            if(tituloEnBD){
                throw new GraphQLError("El titulo no es valido")
            }
            const nuevaPeli : PeliculaT = {
                _id: new ObjectId,
                titulo,
                duracionMin,
                edadMinima,
                genero
            }
            await collection.insertOne(nuevaPeli);
            return nuevaPeli;
        },
        crearSala : async (_:unknown, args : {nombre:string, filas:number, butacasPorFila : number}) => {
            const { nombre, filas, butacasPorFila} = args;
            if(filas<=0 || butacasPorFila <=0) {
                throw new GraphQLError("El input no es correcto");
            }
            const collection = getSalasCollection();
            const nuevaSala : SalaT = {
                _id: new ObjectId(),
                nombre,
                filas,
                butacasPorFila
            }
            await collection.insertOne(nuevaSala);
            return nuevaSala;
        },
        crearSesion : async (_:unknown, args: {peliculaId:string, salaId:string, inicio:string,precio:number}) => {
            const { peliculaId, salaId, inicio, precio} = args;
            const collection = getSesionesCollection();
            const peliculasCollection = getPeliculasCollection();
            const salasCollection = getSalasCollection();
            if(precio <= 0) {
                throw new GraphQLError("El precio tiene que ser mayor que 0");
            }
            const inicioNueva = new Date(inicio).getTime();
            if(inicioNueva < Date.now()) {
                throw new GraphQLError("No se puede crear una sesion en el pasado");
            }

            const pelicula = await peliculasCollection.findOne({_id : comprobarId(peliculaId)});
            const sala = await salasCollection.findOne({_id : comprobarId(salaId)});
            if(!pelicula || !sala) {
                throw new GraphQLError("La pelicula no existe");
            }

            const finNueva = inicioNueva + (pelicula.duracionMin + 15) * 60 * 1000;

            const sesionesSala = await collection.find({salaId : sala._id}).toArray();
            for (const s of sesionesSala) {
                const peli = await getPeliculasCollection().findOne({_id : s.peliculaId});
                if(!peli) continue;
                const inicioS = new Date(s.inicio).getTime();
                const finS = inicioS + (peli.duracionMin + 15) * 60 * 1000;
                if(inicioNueva < finS && inicioS < finNueva) {
                    throw new GraphQLError(`La sesion choca con la sesion ${s._id.toString()} que empieza a las ${s.inicio}`);
                }
            }

            const nuevaSesion : SesionesT = {
                _id: new ObjectId(),
                peliculaId: pelicula._id,
                salaId: sala._id,
                inicio,
                precio,
                estado: "programada"
            }
            await collection.insertOne(nuevaSesion);
            return nuevaSesion;
        },
        cancelarSesion : async (_:unknown, args: {id:string}) => {
            const id = comprobarId(args.id);
            const sesionCollection = getSesionesCollection();
            const sesionEnBD = await sesionCollection.findOne({_id:id});
            if(!sesionEnBD){
                throw new GraphQLError("La sesion no existe")
            }
            if(sesionEnBD.estado === "cancelada"){
                throw new GraphQLError("La sesion ya esta cancelada");
            }
            await getReservasCollection().updateMany(
                {sesionId: id},
                {$set : { estado : "cancelada"}}
            )
            return sesionCollection.findOneAndUpdate(
                {_id:id},
                {$set: {estado:"cancelada"}},
                {returnDocument: "after"}
            )
        },
        reservar : async (_:unknown, args: {sesionId:string, cliente:string, butacas:{fila:number, numero:number}[]}) => {
            const { butacas } = args;
            const cliente = args.cliente.toLowerCase();

            const sesion = await getSesionesCollection().findOne({_id : comprobarId(args.sesionId)});
            if(!sesion){
                throw new GraphQLError("La sesion no existe");
            }
            if(sesion.estado === "cancelada"){
                throw new GraphQLError("La sesion esta cancelada");
            }
            if(new Date(sesion.inicio).getTime() <= Date.now()){
                throw new GraphQLError("La sesion ya ha empezado");
            }

            if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cliente)){
                throw new GraphQLError("El email del cliente no es valido");
            }

            if(butacas.length < 1 || butacas.length > 6){
                throw new GraphQLError("Hay que reservar entre 1 y 6 butacas");
            }
            const pedidas = butacas.map(b => `${b.fila}-${b.numero}`);
            if(new Set(pedidas).size !== pedidas.length){
                throw new GraphQLError("Hay butacas repetidas en la reserva");
            }

            const sala = await getSalasCollection().findOne({_id : sesion.salaId});
            if(!sala){
                throw new GraphQLError("La sala no existe");
            }
            for(const b of butacas){
                if(b.fila < 1 || b.fila > sala.filas || b.numero < 1 || b.numero > sala.butacasPorFila){
                    throw new GraphQLError(`La butaca F${b.fila}-${b.numero} no existe en la sala`);
                }
            }

            const ocupadas = (await getOcupadas(sesion._id)).map(b => `${b.fila}-${b.numero}`);
            const yaOcupadas = pedidas.filter(b => ocupadas.includes(b));
            if(yaOcupadas.length > 0){
                const lista = yaOcupadas.map(b => "F" + b).join(", ");
                throw new GraphQLError(`Las butacas ${lista} ya estan ocupadas`);
            }

            const reservasCliente = await getReservasCollection().find({sesionId : sesion._id, cliente : cliente, estado : "confirmada"}).toArray();
            let total = butacas.length;
            for(const r of reservasCliente){
                total += r.butacas.length;
            }
            if(total > 10){
                throw new GraphQLError("Un cliente no puede tener mas de 10 butacas en la misma sesion");
            }

            let importe = sesion.precio * butacas.length;
            if(butacas.length >= 4){
                importe = Math.floor(importe * 0.9);
            }

            const nuevaReserva : ReservasT = {
                _id: new ObjectId(),
                sesionId: sesion._id,
                cliente,
                butacas: butacas.map(b => ({fila: b.fila, numero: b.numero})),
                importe,
                estado: "confirmada",
                creadaEn: new Date().toISOString()
            }
            await getReservasCollection().insertOne(nuevaReserva);
            return nuevaReserva;
        },
        cancelarReserva : async (_:unknown, args:{id:string}) => {
            const id = comprobarId(args.id);
            const reservasCollection = getReservasCollection();
            const reservaEnBD = await reservasCollection.findOne({_id:id});
            if(!reservaEnBD){
                throw new GraphQLError("La reserva no existe");
            }
            if(reservaEnBD.estado === "cancelada"){
                throw new GraphQLError("La reserva ya esta cancelada");
            }
            const sesion = await getSesionesCollection().findOne({_id : reservaEnBD.sesionId});
            if(!sesion){
                throw new GraphQLError("La sesion de la reserva no existe");
            }
            const unaHoraAntes = new Date(sesion.inicio).getTime() - 60 * 60 * 1000;
            if(Date.now() > unaHoraAntes){
                throw new GraphQLError("Solo se puede cancelar una reserva hasta 1 hora antes de la sesion");
            }
            return reservasCollection.findOneAndUpdate(
                {_id:id},
                {$set: {estado:"cancelada"}},
                {returnDocument: "after"}
            )
        }
    }
}

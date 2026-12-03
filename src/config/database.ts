import { Collection, MongoClient } from "mongodb";
import type { PeliculaT, ReservasT, SalaT, SesionesT } from "../types/types.js";

const MONGO_URI = process.env["MONGO_URI"] || "";
const client = new MongoClient(MONGO_URI);

let peliculasCollection : Collection<PeliculaT>;
let sesionesCollection : Collection<SesionesT>;
let reservasCollection : Collection<ReservasT>;
let salasCollection : Collection<SalaT>;

export const connectDB = async () => {
    try{
        await client.connect();
        const db = client.db("backEndClases")

        peliculasCollection = db.collection<PeliculaT>("peliculas");
        await peliculasCollection.createIndex({titulo:1}, {unique:true});
        sesionesCollection = db.collection<SesionesT>("sesiones");
        reservasCollection = db.collection<ReservasT>("reservas");
        salasCollection = db.collection<SalaT>("salas");

        console.log("Conectado a la base de datos");
    }catch(err) {
        console.log("Hubo un problema conectandose a la base de datos");
        process.exit(1);
    }
}

export const getPeliculasCollection = () => {
    return peliculasCollection;
}

export const getSesionesCollection = () => {
    return sesionesCollection;
}

export const getReservasCollection = () => {
    return reservasCollection;
}

export const getSalasCollection = () => {
    return salasCollection;
}
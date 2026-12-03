import type { ObjectId } from "mongodb"

export type PeliculaT = {
    _id : ObjectId,
    titulo : string,
    duracionMin : number,
    edadMinima: number,
    genero: string
}
export type SalaT = {
    _id : ObjectId,
    nombre:string,
    filas:number,
    butacasPorFila:number
}

export type SesionesT = {
    _id:ObjectId,
    peliculaId:ObjectId,
    salaId:ObjectId,
    inicio:string,
    precio:number,
    estado:string,
}

type ButacaT = {
    fila:number,
    numero:number
}

export type ReservasT = {
    _id:ObjectId,
    sesionId:ObjectId,
    cliente:string,
    butacas:ButacaT[],
    importe:number,
    estado:string,
    creadaEn:string
}
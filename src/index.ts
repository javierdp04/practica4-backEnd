import { ApolloServer } from "@apollo/server";
import { startStandaloneServer } from "@apollo/server/standalone";
import { typeDefs  }from "./schema/index.js";
import { resolvers } from "./resolvers/index.js";
import { connectDB } from "./config/database.js";

const server = new ApolloServer({typeDefs, resolvers});
const PORT = Number(process.env["PORT"]) || 0;

const startServer = async () => {
    await connectDB();
    const { url } = await startStandaloneServer(server, {
        listen : {port : PORT}
    });
    console.log(`Servidor iniciado en URL: ${url}`);
}

startServer();
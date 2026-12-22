// Local development only. On Vercel, vercel.json does this routing instead.
import express from "express";
import { fileURLToPath } from "node:url";
import api from "./api/index.js";

const publicDir = fileURLToPath(new URL("./public", import.meta.url));
const page = (name) => (req, res) => res.sendFile(`${name}.html`, { root: publicDir });

const app = express();
app.use(express.static(publicDir));
app.get("/compare", page("compare"));
app.get("/rules", page("rules"));
app.get("/scenario/:id", page("scenario"));
app.use(api);

const port = process.env.PORT ?? 3000;
app.listen(port, () => console.log(`CloudWise is running at http://localhost:${port}`));

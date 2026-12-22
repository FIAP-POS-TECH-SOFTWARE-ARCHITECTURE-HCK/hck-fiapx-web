import { defineEventHandler, setResponseHeaders } from "h3";
import { cabecalhosSeguranca } from "../utils/cabecalhos";

export default defineEventHandler((event) => {
	setResponseHeaders(event, cabecalhosSeguranca({ hsts: useRuntimeConfig(event).hsts }));
});

import { defineEventHandler } from "h3";
import { chamarApi, queryPaginacao, repassar } from "../../../utils/cliente-api";

export default defineEventHandler(async (event) =>
	repassar(event, await chamarApi(event, "video", "/api/videos", { query: queryPaginacao(event) })),
);

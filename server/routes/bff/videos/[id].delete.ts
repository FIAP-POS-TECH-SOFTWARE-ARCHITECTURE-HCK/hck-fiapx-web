import { defineEventHandler } from "h3";
import { chamarApi, repassar } from "../../../utils/cliente-api";
import { caminhoVideo } from "../../../utils/rota-video";

export default defineEventHandler(async (event) =>
	repassar(event, await chamarApi(event, "video", caminhoVideo(event), { method: "DELETE" })),
);

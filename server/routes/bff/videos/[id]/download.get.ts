import { defineEventHandler } from "h3";
import { chamarApi, repassar } from "../../../../utils/cliente-api";
import { caminhoVideo } from "../../../../utils/rota-video";

/** URL pré-assinada do zip (válida por 5 minutos). */
export default defineEventHandler(async (event) => repassar(event, await chamarApi(event, "video", caminhoVideo(event, "/download"))));

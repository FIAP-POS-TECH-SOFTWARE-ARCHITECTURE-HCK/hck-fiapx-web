import { defineEventHandler } from "h3";
import { chamarApi, repassar } from "../../../utils/cliente-api";

export default defineEventHandler(async (event) => repassar(event, await chamarApi(event, "auth", "/api/auth/me")));

<script setup lang="ts">
import { ErroApi } from "~/utils/erros";
import { destinoSeguro, esquemaEntrar, validar, type ErrosFormulario } from "~/utils/validacao";

useHead({ title: "Entrar · FIAP X" });

const rota = useRoute();
const api = useApi();
const { carregar } = useSessao();

const form = reactive({ email: "", senha: "" });
const erros = ref<ErrosFormulario>({});
const erroGeral = ref("");
const enviando = ref(false);
const expirou = computed(() => rota.query.expirou === "1");

async function entrar() {
	erroGeral.value = "";
	const resultado = validar(esquemaEntrar, form);
	if (!resultado.ok) {
		erros.value = resultado.erros;
		return;
	}
	erros.value = {};
	enviando.value = true;
	try {
		await api.post("/bff/auth/entrar", resultado.dados, { redirecionarSemSessao: false });
		await carregar();
		await navigateTo(destinoSeguro(rota.query.voltar));
	} catch (erro) {
		erroGeral.value = erro instanceof ErroApi ? erro.message : "Algo deu errado. Tente de novo.";
	} finally {
		enviando.value = false;
	}
}
</script>

<template>
	<section class="mx-auto max-w-md">
		<h1 class="mb-4 text-2xl font-semibold">Entrar</h1>
		<Aviso v-if="expirou" class="mb-4">Sua sessão expirou. Entre de novo para continuar.</Aviso>
		<form class="flex flex-col gap-4" novalidate @submit.prevent="entrar">
			<CampoTexto id="email" v-model="form.email" rotulo="E-mail" tipo="email" preenchimento="email" :erro="erros.email" />
			<CampoTexto
				id="senha"
				v-model="form.senha"
				rotulo="Senha"
				tipo="password"
				preenchimento="current-password"
				:erro="erros.senha"
			/>
			<Aviso v-if="erroGeral" tipo="erro">{{ erroGeral }}</Aviso>
			<button type="submit" class="rounded bg-blue-700 px-4 py-2 font-medium text-white disabled:opacity-60" :disabled="enviando">
				{{ enviando ? "Entrando..." : "Entrar" }}
			</button>
		</form>
		<p class="mt-4">Ainda não tem conta? <NuxtLink to="/cadastro" class="text-blue-700 underline">Cadastre-se</NuxtLink></p>
	</section>
</template>

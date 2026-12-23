<script setup lang="ts">
import { ErroApi } from "~/utils/erros";
import { esquemaCadastro, validar, type ErrosFormulario } from "~/utils/validacao";

useHead({ title: "Cadastro · FIAP X" });

const api = useApi();
const { carregar } = useSessao();

const form = reactive({ nome: "", email: "", senha: "" });
const erros = ref<ErrosFormulario>({});
const erroGeral = ref("");
const enviando = ref(false);

async function cadastrar() {
	erroGeral.value = "";
	const resultado = validar(esquemaCadastro, form);
	if (!resultado.ok) {
		erros.value = resultado.erros;
		return;
	}
	erros.value = {};
	enviando.value = true;
	try {
		await api.post("/bff/auth/cadastro", resultado.dados, { redirecionarSemSessao: false });
		await api.post(
			"/bff/auth/entrar",
			{ email: resultado.dados.email, senha: resultado.dados.senha },
			{ redirecionarSemSessao: false },
		);
		await carregar();
		await navigateTo("/videos");
	} catch (erro) {
		erroGeral.value = erro instanceof ErroApi ? erro.message : "Algo deu errado. Tente de novo.";
	} finally {
		enviando.value = false;
	}
}
</script>

<template>
	<section class="mx-auto max-w-md">
		<h1 class="mb-4 text-2xl font-semibold">Criar conta</h1>
		<form class="flex flex-col gap-4" novalidate @submit.prevent="cadastrar">
			<CampoTexto id="nome" v-model="form.nome" rotulo="Nome" preenchimento="name" :erro="erros.nome" />
			<CampoTexto id="email" v-model="form.email" rotulo="E-mail" tipo="email" preenchimento="email" :erro="erros.email" />
			<CampoTexto
				id="senha"
				v-model="form.senha"
				rotulo="Senha"
				tipo="password"
				preenchimento="new-password"
				dica="Pelo menos 8 caracteres."
				:erro="erros.senha"
			/>
			<Aviso v-if="erroGeral" tipo="erro">{{ erroGeral }}</Aviso>
			<button type="submit" class="rounded bg-blue-700 px-4 py-2 font-medium text-white disabled:opacity-60" :disabled="enviando">
				{{ enviando ? "Criando conta..." : "Criar conta" }}
			</button>
		</form>
		<p class="mt-4">Já tem conta? <NuxtLink to="/entrar" class="text-blue-700 underline">Entrar</NuxtLink></p>
	</section>
</template>

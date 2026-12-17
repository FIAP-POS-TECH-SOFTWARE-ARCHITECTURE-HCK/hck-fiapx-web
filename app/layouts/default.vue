<script setup lang="ts">
const { usuario, sair } = useSessao();
</script>

<template>
	<div class="min-h-screen bg-slate-50 text-slate-900">
		<a href="#conteudo" class="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:bg-white focus:p-2">
			Pular para o conteúdo
		</a>
		<header class="border-b border-slate-200 bg-white">
			<div class="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3">
				<NuxtLink to="/" class="text-xl font-bold text-blue-700">FIAP X</NuxtLink>
				<nav v-if="usuario" aria-label="Principal" class="flex flex-wrap items-center gap-4">
					<NuxtLink to="/videos" class="underline-offset-4 hover:underline">Meus vídeos</NuxtLink>
					<NuxtLink to="/conta" class="underline-offset-4 hover:underline">Conta</NuxtLink>
					<button type="button" class="rounded border border-slate-300 px-3 py-1" @click="sair">Sair</button>
				</nav>
			</div>
		</header>
		<main id="conteudo" class="mx-auto max-w-4xl px-4 py-6">
			<slot />
		</main>
	</div>
</template>

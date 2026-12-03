<template>
	<!-- A brand's site header above the chat (config brand.home / brand.nav). Only rendered
	     when the server wrote data-brand-site on <html>; the look comes from the theme. -->
	<header :class="['bee-site-header', {slim, open}]">
		<a v-if="site.home" class="bee-site-brand" :href="site.home" :aria-label="name">
			<img :src="brandImg('logo.svg')" alt="" />
		</a>
		<span v-else class="bee-site-brand">
			<img :src="brandImg('logo.svg')" :alt="name" />
		</span>
		<button
			type="button"
			class="bee-site-burger"
			:aria-expanded="open"
			aria-controls="bee-site-nav"
			aria-label="Menu"
			@click="open = !open"
		>
			<svg
				viewBox="0 0 24 24"
				width="22"
				height="22"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
				stroke-linecap="round"
				aria-hidden="true"
			>
				<path d="M4 7h16M4 12h16M4 17h16" />
			</svg>
		</button>
		<nav id="bee-site-nav" class="bee-site-nav" aria-label="Site">
			<template v-for="item in site.nav" :key="item.label">
				<a
					v-if="item.href"
					:href="item.href"
					:class="{current: item.current, accent: item.accent}"
					:aria-current="item.current ? 'page' : undefined"
					@click="open = false"
					>{{ item.label }}</a
				>
				<span v-else class="current" aria-current="page"
					><i class="bee-site-dot" aria-hidden="true"></i>{{ item.label }}</span
				>
			</template>
		</nav>
	</header>
</template>

<script lang="ts">
import {computed, defineComponent, onBeforeUnmount, onMounted, PropType, ref, watch} from "vue";
import {useRoute} from "vue-router";
import {brandImg, brandName, BrandSite} from "../js/helpers/brand";

export default defineComponent({
	name: "BeeSiteHeader",
	props: {
		site: {type: Object as PropType<BrandSite>, required: true},
	},
	setup() {
		const route = useRoute();
		const open = ref(false);

		// Slimmer once you are in the chat: the Connect page is the "website" page
		const slim = computed(() => route.name !== "Connect");
		const name = brandName() || "BeeRoom";

		watch(
			() => route.fullPath,
			() => {
				open.value = false;
			}
		);

		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") {
				open.value = false;
			}
		};

		onMounted(() => document.addEventListener("keydown", onKey));
		onBeforeUnmount(() => document.removeEventListener("keydown", onKey));

		return {open, slim, name, brandImg};
	},
});
</script>

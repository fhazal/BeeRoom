<template>
	<!-- A brand's site header above the chat (config brand.home / brand.nav). Only rendered
	     when the server wrote data-brand-site on <html>; the look comes from the theme. -->
	<header :class="['bee-site-header', {slim, open}]">
		<a v-if="site.home" class="bee-site-brand" :href="site.home" :aria-label="name">
			<span v-if="slim" class="bee-site-mark"
				><img :src="brandImg('logo.svg')" alt=""
			/></span>
			<img v-else :src="brandImg('logo.svg')" alt="" />
		</a>
		<span v-else class="bee-site-brand">
			<span v-if="slim" class="bee-site-mark"
				><img :src="brandImg('logo.svg')" :alt="name"
			/></span>
			<img v-else :src="brandImg('logo.svg')" :alt="name" />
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
			<div class="bee-site-dock">
				<template v-for="item in links" :key="item.label">
					<i v-if="item.divider" class="bee-site-sep" aria-hidden="true"></i>
					<a
						v-if="item.href"
						:href="item.href"
						:class="{current: item.current}"
						:aria-current="item.current ? 'page' : undefined"
						@click="open = false"
					>
						<svg v-if="icons[item.icon]" class="bee-site-icon" v-bind="iconAttrs">
							<path v-for="d in icons[item.icon]" :key="d" :d="d" />
						</svg>
						<span>{{ item.label }}</span>
					</a>
					<span
						v-else
						:class="{current: item.current}"
						:aria-current="item.current ? 'page' : undefined"
					>
						<svg v-if="icons[item.icon]" class="bee-site-icon" v-bind="iconAttrs">
							<path v-for="d in icons[item.icon]" :key="d" :d="d" />
						</svg>
						<span>{{ item.label }}</span>
					</span>
				</template>
			</div>
			<a
				v-for="item in actions"
				:key="item.label"
				class="accent"
				:href="item.href"
				@click="open = false"
			>
				<span>{{ item.label }}</span>
				<svg v-if="icons[item.icon]" class="bee-site-icon" v-bind="iconAttrs">
					<path v-for="d in icons[item.icon]" :key="d" :d="d" />
				</svg>
			</a>
		</nav>
	</header>
</template>

<script lang="ts">
import {computed, defineComponent, onBeforeUnmount, onMounted, PropType, ref, watch} from "vue";
import {useRoute} from "vue-router";
import {brandImg, brandName, BrandSite} from "../js/helpers/brand";
import brandIcons from "../js/helpers/brandIcons";

export default defineComponent({
	name: "BeeSiteHeader",
	props: {
		site: {type: Object as PropType<BrandSite>, required: true},
	},
	setup(props) {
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

		// The normal links go in the dock; accent links (Download) stand outside it as a button
		const links = computed(() => props.site.nav.filter((item) => !(item.accent && item.href)));
		const actions = computed(() => props.site.nav.filter((item) => item.accent && item.href));
		const iconAttrs = {
			viewBox: "0 0 24 24",
			width: 17,
			height: 17,
			fill: "none",
			stroke: "currentColor",
			"stroke-width": 2,
			"stroke-linecap": "round",
			"stroke-linejoin": "round",
			"aria-hidden": "true",
		};

		return {open, slim, name, brandImg, links, actions, icons: brandIcons, iconAttrs};
	},
});
</script>

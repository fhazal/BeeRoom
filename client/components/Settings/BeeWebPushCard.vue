<template>
	<div class="bee-push">
		<div class="bee-push-card bee-push-hero">
			<div class="bee-push-line">
				<div class="bee-push-t">
					<b>Notify me on this phone</b>
					<small>Even when {{ appName }} is closed</small>
				</div>
				<button
					type="button"
					role="switch"
					:aria-checked="on ? 'true' : 'false'"
					aria-label="Notify me on this phone"
					:class="['bee-push-switch', {on}]"
					:disabled="!view.canToggle || state.busy"
					@click="toggle"
				/>
			</div>
			<p v-if="on" class="bee-push-ok">
				<span aria-hidden="true">●</span>
				<template v-if="network.bee?.account">
					On for {{ network.bee.account }} on this phone
				</template>
				<template v-else>On for this phone · sign in to change it</template>
			</p>
			<p v-if="view.blocker === 'ios'" class="bee-push-note">
				<b>iPhone:</b> tap <b>Share › Add to Home Screen</b>, open {{ appName }} from there,
				then turn this on.
			</p>
			<p v-else-if="view.blocker === 'nohttps'" class="bee-push-note">
				Phone notifications need a secure (https) connection.
			</p>
			<p v-else-if="view.blocker === 'unsupported'" class="bee-push-note">
				This browser can't show notifications while {{ appName }} is closed.
			</p>
			<p v-else-if="view.blocker === 'blocked'" class="bee-push-note">
				Notifications are blocked for this site. Allow them in your browser's site settings,
				then turn this on.
			</p>
			<p v-if="state.error" class="bee-push-error" role="alert">{{ state.error }}</p>
		</div>

		<div v-if="view.guest" class="bee-push-card bee-push-hero">
			<div class="bee-push-t">
				<b>Sign in to your nick first</b>
				<small>Pings go to your NickServ account, so they find you on any device</small>
			</div>
			<button type="button" class="bee-push-btn" @click="signIn">Sign in</button>
		</div>

		<template v-if="view.manage">
			<h2>Ping me for</h2>
			<div class="bee-push-card">
				<div v-for="item in pingItems" :key="item.key" class="bee-push-line">
					<div class="bee-push-t">
						{{ item.label }}
						<small v-if="item.note">{{ item.note }}</small>
					</div>
					<button
						type="button"
						role="switch"
						:aria-checked="item.on ? 'true' : 'false'"
						:aria-label="item.label"
						:class="['bee-push-switch', {on: item.on}]"
						:disabled="!state.settings"
						@click="setPing(item.key, !item.on)"
					/>
				</div>
			</div>

			<h2>Devices</h2>
			<div class="bee-push-card">
				<div v-for="device in devices" :key="device.endpoint" class="bee-push-line">
					<div class="bee-push-t">
						{{ device.name }}
						<small>{{ device.detail }}</small>
					</div>
					<button
						type="button"
						class="bee-push-remove"
						:disabled="state.busy"
						@click="remove(device.endpoint)"
					>
						Remove
					</button>
				</div>
				<p v-if="state.listed && !devices.length" class="bee-push-note">No devices yet.</p>
			</div>
		</template>
	</div>
</template>

<style>
#settings .bee-push {
	display: flex;
	flex-direction: column;
	gap: 12px;
	max-width: 520px;
	margin-bottom: 8px;
}

#settings .bee-push h2 {
	margin: 6px 0 0;
}

#settings .bee-push-card {
	background: var(--bee-panel, transparent);
	border: 1px solid var(--bee-line, var(--window-border-color, #ddd));
	border-radius: 14px;
	padding: 6px 13px;
	color: var(--bee-text, inherit);
}

#settings .bee-push-hero {
	border-left: 4px solid var(--bee-yellow, var(--button-color));
	border-radius: 4px 14px 14px 4px;
	background: linear-gradient(
		90deg,
		var(--bee-tint, transparent),
		var(--bee-panel, transparent) 60%
	);
	padding: 12px 13px;
}

#settings .bee-push-line {
	display: flex;
	align-items: center;
	gap: 10px;
	padding: 8px 0;
}

#settings .bee-push-line + .bee-push-line {
	border-top: 1px solid var(--bee-line, var(--window-border-color, #ddd));
}

#settings .bee-push-t {
	flex: 1;
	min-width: 0;
	overflow-wrap: anywhere;
}

#settings .bee-push-t small {
	display: block;
	color: var(--bee-muted, inherit);
	font-size: 12px;
}

#settings .bee-push-switch {
	position: relative;
	flex: none;
	width: 42px;
	height: 24px;
	padding: 0;
	border: 0;
	border-radius: 12px;
	background: var(--bee-line, #ccc);
	cursor: pointer;
}

#settings .bee-push-switch::after {
	content: "";
	position: absolute;
	top: 3px;
	left: 3px;
	width: 18px;
	height: 18px;
	border-radius: 50%;
	background: #fff;
	box-shadow: 0 1px 2px #0005;
	transition: left 0.15s;
}

#settings .bee-push-switch.on {
	background: var(--bee-yellow, var(--button-color));
}

#settings .bee-push-switch.on::after {
	left: 21px;
	background: var(--bee-on-yellow, #000);
}

#settings .bee-push-switch:disabled {
	opacity: 0.5;
	cursor: not-allowed;
}

#settings .bee-push-note,
#settings .bee-push-ok,
#settings .bee-push-error {
	margin: 4px 0 2px;
	font-size: 12px;
	color: var(--bee-muted, inherit);
}

#settings .bee-push-hero .bee-push-note {
	color: var(--bee-text, inherit);
}

#settings .bee-push-ok {
	color: var(--bee-green, green);
	font-weight: 600;
}

#settings .bee-push-error {
	color: var(--bee-red, #c00);
}

#settings .bee-push-btn {
	margin-top: 10px;
	padding: 9px 14px;
	border: 0;
	border-radius: 10px;
	background: var(--bee-yellow, var(--button-color));
	color: var(--bee-on-yellow, #000);
	font-weight: 700;
	cursor: pointer;
}

#settings .bee-push-remove {
	flex: none;
	padding: 6px 10px;
	border: 1px solid var(--bee-line, var(--window-border-color, #ddd));
	border-radius: 10px;
	background: transparent;
	color: var(--bee-honey-text, var(--link-color));
	font-weight: 600;
	font-size: 12.5px;
	cursor: pointer;
}

#settings .bee-push-remove:disabled {
	opacity: 0.5;
	cursor: not-allowed;
}
</style>

<script lang="ts">
import {computed, defineComponent, onMounted, PropType, watch} from "vue";
import {brandName} from "../../js/helpers/brand";
import {beeAgo, beeOsName, beeWebPushView} from "../../js/helpers/beeWebPush";
import {
	beeWebPushEnv,
	beeWebPushIsOn,
	beeWebPushLoad,
	beeWebPushRemove,
	beeWebPushSet,
	beeWebPushSignIn,
	beeWebPushState,
	beeWebPushTurnOff,
	beeWebPushTurnOn,
} from "../../js/beeWebPush";
import type {ClientNetwork} from "../../js/types";
import type {BeeWebPushSettingKey} from "../../../shared/types/beeWebPush";

// BeeRoom: Settings > Notifications card for phone notifications through the IRC
// server (draft/webpush). Replaces the old Lounge push block on such networks.
export default defineComponent({
	name: "BeeWebPushCard",
	props: {
		network: {type: Object as PropType<ClientNetwork>, required: true},
	},
	setup(props) {
		const state = beeWebPushState;
		const appName = brandName() || "BeeRoom";

		const view = computed(() => beeWebPushView(beeWebPushEnv(props.network)));
		const on = computed(() => beeWebPushIsOn());

		const pingItems = computed(() => {
			const s = state.settings;
			const items: {key: BeeWebPushSettingKey; label: string; note: string; on: boolean}[] = [
				{key: "mentions", label: "My nick is said", note: "", on: !!s?.mentions},
				{key: "private", label: "Private messages", note: "", on: !!s?.private},
				{
					key: "text",
					label: "Show the message text",
					note: "off: only “… mentioned you”",
					on: !!s?.text,
				},
			];
			return items;
		});

		const devices = computed(() => {
			const now = Date.now() / 1000;
			const os = beeOsName(navigator.userAgent, beeWebPushEnv(props.network).ios);

			// this browser first
			return [...state.devices]
				.sort(
					(a, b) =>
						Number(b.endpoint === state.endpoint) -
						Number(a.endpoint === state.endpoint)
				)
				.map((d) => {
					const mine = d.endpoint === state.endpoint;
					let detail = "";

					if (mine) {
						detail = [d.label, os].filter(Boolean).join(" · ");
					} else if (d.lastUsed) {
						detail = `used ${beeAgo(d.lastUsed, now)}`;
					} else if (d.created) {
						detail = `added ${beeAgo(d.created, now)}`;
					}

					return {endpoint: d.endpoint, name: mine ? "This phone" : d.label, detail};
				});
		});

		const load = () => {
			void beeWebPushLoad(props.network);
		};

		onMounted(load);
		watch(
			() => [props.network.uuid, props.network.bee?.account, props.network.bee?.webpush],
			load
		);

		const toggle = async () => {
			if (on.value) {
				await beeWebPushTurnOff(props.network);
			} else {
				state.error = await beeWebPushTurnOn(props.network);
			}
		};

		const setPing = (key: BeeWebPushSettingKey, value: boolean) => {
			void beeWebPushSet(props.network, key, value);
		};

		const remove = (endpoint: string) => {
			void beeWebPushRemove(props.network, endpoint);
		};

		const signIn = () => {
			void beeWebPushSignIn(props.network);
		};

		return {state, appName, view, on, pingItems, devices, toggle, setPing, remove, signIn};
	},
});
</script>

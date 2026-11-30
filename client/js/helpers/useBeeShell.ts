// BeeRoom shell state: which network the per-network sidebar shows, and the
// window used last on each network, so picking a network in the rail goes
// back to where you were. Shared by the rail and the sidebar (module level).
import {computed, effectScope, ref, watch} from "vue";
import {store} from "../store";
import {switchToChannel} from "../router";
import constants from "../constants";
import type {ClientNetwork} from "../types";
import {beePickWindow} from "./beeShell";

const shownUuid = ref<string | null>(null);
const lastWindow = new Map<string, number>();
let following = false;

// Follow the open window for the whole app life, not one component's
const follow = () => {
	if (following) {
		return;
	}

	following = true;
	effectScope(true).run(() => {
		watch(
			() => store.state.activeChannel,
			(active) => {
				if (!active) {
					return;
				}

				shownUuid.value = active.network.uuid;
				lastWindow.set(active.network.uuid, active.channel.id);
			},
			{immediate: true}
		);
	});
};

export const useBeeShell = () => {
	follow();

	const shownNetwork = computed<ClientNetwork | undefined>(
		() =>
			store.state.networks.find((n) => n.uuid === shownUuid.value) ||
			store.state.activeChannel?.network ||
			store.state.networks[0]
	);

	// A server locked to one network has nothing to switch: no rail then
	const showRail = computed(
		() => !(store.state.serverConfiguration?.lockNetwork && store.state.networks.length <= 1)
	);

	// Wide screens open the network's last window at once. On a phone the
	// sidebar stays open and only shows that network's rooms, because opening
	// a window there closes the sidebar.
	const showNetwork = (network: ClientNetwork) => {
		shownUuid.value = network.uuid;

		if (window.innerWidth <= constants.mobileViewportPixels) {
			return;
		}

		const target = beePickWindow(network, lastWindow.get(network.uuid));

		if (target && store.state.activeChannel?.channel !== target) {
			switchToChannel(target);
		}
	};

	return {shownNetwork, showNetwork, showRail};
};

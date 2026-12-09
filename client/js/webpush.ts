import socket from "./socket";
import {store} from "./store";
import {beeSameKey} from "./helpers/beeWebPush";

export default {togglePushSubscription};

socket.once("push:issubscribed", function (hasSubscriptionOnServer) {
	if (!isAllowedServiceWorkersHost()) {
		store.commit("pushNotificationState", "nohttps");
		return;
	}

	if (!("serviceWorker" in navigator)) {
		return;
	}

	navigator.serviceWorker
		.register("service-worker.js")
		.then((registration) => {
			store.commit("hasServiceWorker");

			if (!registration.pushManager) {
				return;
			}

			return registration.pushManager.getSubscription().then((subscription) => {
				// BeeRoom: a subscription made with an IRC network's key (phone
				// notifications, beeWebPush.ts) is not ours to judge or remove
				if (subscription && !isLoungeSubscription(subscription)) {
					store.commit("pushNotificationState", "supported");
					return;
				}

				// If client has push registration but the server knows nothing about it,
				// this subscription is broken and client has to register again
				if (subscription && hasSubscriptionOnServer === false) {
					void subscription.unsubscribe().then((successful) => {
						store.commit(
							"pushNotificationState",
							successful ? "supported" : "unsupported"
						);
					});
				} else {
					store.commit(
						"pushNotificationState",
						subscription ? "subscribed" : "supported"
					);
				}
			});
		})
		.catch((err) => {
			store.commit("pushNotificationState", "unsupported");
			console.error(err); // eslint-disable-line no-console
		});
});

function togglePushSubscription() {
	store.commit("pushNotificationState", "loading");

	navigator.serviceWorker.ready
		.then((registration) =>
			registration.pushManager.getSubscription().then((existingSubscription) => {
				// BeeRoom: the browser's one subscription belongs to an IRC network's
				// phone notifications; replace it with ours
				if (existingSubscription && !isLoungeSubscription(existingSubscription)) {
					return existingSubscription.unsubscribe().then(() => subscribe(registration));
				}

				if (existingSubscription) {
					socket.emit("push:unregister");

					return existingSubscription.unsubscribe().then((successful) => {
						store.commit(
							"pushNotificationState",
							successful ? "supported" : "unsupported"
						);
					});
				}

				return subscribe(registration);
			})
		)
		.catch((err) => {
			store.commit("pushNotificationState", "unsupported");
			store.commit("refreshDesktopNotificationState");
			console.error(err); // eslint-disable-line no-console
		});
}

function subscribe(registration: ServiceWorkerRegistration) {
	return registration.pushManager
		.subscribe({
			applicationServerKey: store.state.serverConfiguration?.applicationServerKey,
			userVisibleOnly: true,
		})
		.then((subscription) => {
			socket.emit("push:register", subscription.toJSON());
			store.commit("pushNotificationState", "subscribed");
			store.commit("refreshDesktopNotificationState");
		});
}

// Made with The Lounge's own key? A public server has no Lounge push at all, and a
// browser that doesn't tell the key counts as ours (the old behaviour).
function isLoungeSubscription(subscription: PushSubscription) {
	if (store.state.serverConfiguration?.public) {
		return false;
	}

	return (
		beeSameKey(
			subscription.options?.applicationServerKey,
			store.state.serverConfiguration?.applicationServerKey
		) !== false
	);
}

function isAllowedServiceWorkersHost() {
	return (
		location.protocol === "https:" ||
		location.hostname === "localhost" ||
		location.hostname === "127.0.0.1"
	);
}

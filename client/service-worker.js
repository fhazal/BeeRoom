// @ts-nocheck
// The Lounge - https://github.com/thelounge/thelounge
/* global clients, importScripts, beePushNotice */
"use strict";

const cacheName = "__HASH__";
const excludedPathsFromCache = /^(?:socket\.io|storage|uploads|cdn-cgi)\//;
// BeeRoom: the brand's notification icons, kept across versions (see "bee-brand")
const beeMetaCache = "bee-meta";

// BeeRoom: beePushNotice() and friends for pushes sent by the IRC server
importScripts("sw-webpush.js?v=__HASH__");

self.addEventListener("install", function () {
	self.skipWaiting();
});

self.addEventListener("activate", function (event) {
	event.waitUntil(
		caches
			.keys()
			.then((names) =>
				Promise.all(
					names
						.filter((name) => name !== cacheName && name !== beeMetaCache)
						.map((name) => caches.delete(name))
				)
			)
	);

	event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", function (event) {
	if (event.request.method !== "GET") {
		return;
	}

	const url = event.request.url;
	const scope = self.registration.scope;

	// Skip cross-origin requests
	if (!url.startsWith(scope)) {
		return;
	}

	const path = url.substring(scope.length);

	// Skip ignored paths
	if (excludedPathsFromCache.test(path)) {
		return;
	}

	event.respondWith(networkOrCache(event));
});

async function putInCache(request, response) {
	const cache = await caches.open(cacheName);
	await cache.put(request, response);
}

async function cleanRedirect(response) {
	// Not all browsers support the Response.body stream, so fall back
	// to reading the entire body into memory as a blob.
	const bodyPromise = "body" in response ? Promise.resolve(response.body) : response.blob();

	const body = await bodyPromise;

	// new Response() is happy when passed either a stream or a Blob.
	return new Response(body, {
		headers: response.headers,
		status: response.status,
		statusText: response.statusText,
	});
}

async function networkOrCache(event) {
	try {
		let response = await fetch(event.request, {
			cache: "no-cache",
			redirect: "follow",
		});

		if (response.redirected) {
			response = await cleanRedirect(response.clone());
		}

		if (response.ok) {
			if (cacheName !== "dev") {
				event.waitUntil(putInCache(event.request, response));
			}

			return response.clone();
		}

		throw new Error(`Request failed with HTTP ${response.status}`);
	} catch (e) {
		// eslint-disable-next-line no-console
		console.error(e.message, event.request.url);

		if (event.clientId) {
			const client = await clients.get(event.clientId);

			if (client) {
				client.postMessage({
					type: "fetch-error",
					message: e.message,
				});
			}
		}

		const cache = await caches.open(cacheName);
		const matching = await cache.match(event.request);

		return matching || Promise.reject("request-not-in-cache");
	}
}

self.addEventListener("message", function (event) {
	if (event.data && event.data.type === "bee-brand") {
		event.waitUntil(saveBeeBrand(event.data));
		return;
	}

	showNotification(event, event.data);
});

self.addEventListener("push", function (event) {
	if (!event.data) {
		return;
	}

	const text = event.data.text();

	// BeeRoom: the IRC server sends the IRC line itself (draft/webpush)
	const notice = beePushNotice(text);

	if (notice) {
		showBeePush(event, notice);
		return;
	}

	let payload;

	try {
		payload = JSON.parse(text);
	} catch (e) {
		return;
	}

	showNotification(event, payload);
});

// BeeRoom: the page tells us its brand's icons; a push can come while no page is open
async function saveBeeBrand(data) {
	const icons = {
		icon: typeof data.icon === "string" ? data.icon : "",
		badge: typeof data.badge === "string" ? data.badge : "",
	};
	const cache = await caches.open(beeMetaCache);
	await cache.put("bee-brand.json", new Response(JSON.stringify(icons)));
}

async function beeBrandIcons() {
	const icons = {
		icon: "img/icon-alerted-grey-bg-192x192px.png",
		badge: "img/icon-alerted-black-transparent-bg-72x72px.png",
	};

	try {
		const cache = await caches.open(beeMetaCache);
		const saved = await cache.match("bee-brand.json");

		if (saved) {
			const data = await saved.json();
			icons.icon = data.icon || icons.icon;
			icons.badge = data.badge || icons.badge;
		}
	} catch (e) {
		// no cache: the default icons
	}

	return icons;
}

function showBeePush(event, notice) {
	event.waitUntil(
		beeBrandIcons().then((icons) =>
			self.registration.getNotifications({tag: notice.tag}).then((notifications) => {
				for (const notification of notifications) {
					notification.close();
				}

				return self.registration.showNotification(notice.title, {
					tag: notice.tag,
					badge: icons.badge,
					icon: icons.icon,
					body: notice.body,
					timestamp: notice.timestamp,
					data: {beeChat: notice.chat},
				});
			})
		)
	);
}

function showNotification(event, payload) {
	if (payload.type !== "notification") {
		return;
	}

	// get current notification, close it, and draw new
	event.waitUntil(
		self.registration
			.getNotifications({
				tag: `chan-${payload.chanId}`,
			})
			.then((notifications) => {
				for (const notification of notifications) {
					notification.close();
				}

				return self.registration.showNotification(payload.title, {
					tag: `chan-${payload.chanId}`,
					badge: payload.badge || "img/icon-alerted-black-transparent-bg-72x72px.png",
					icon: payload.icon || "img/icon-alerted-grey-bg-192x192px.png",
					body: payload.body,
					timestamp: payload.timestamp,
				});
			})
	);
}

self.addEventListener("notificationclick", function (event) {
	event.notification.close();

	// BeeRoom: a push from the IRC server opens that chat (once connected)
	const beeChat = event.notification.data && event.notification.data.beeChat;

	if (typeof beeChat === "string" && beeChat) {
		event.waitUntil(
			clients
				.matchAll({
					includeUncontrolled: true,
					type: "window",
				})
				.then((clientList) => {
					if (clientList.length === 0) {
						if (clients.openWindow) {
							return clients.openWindow(`./?bee-open=${encodeURIComponent(beeChat)}`);
						}

						return;
					}

					const client = findSuitableClient(clientList);

					client.postMessage({type: "bee-open", chat: beeChat});

					if ("focus" in client) {
						return client.focus();
					}
				})
		);

		return;
	}

	event.waitUntil(
		clients
			.matchAll({
				includeUncontrolled: true,
				type: "window",
			})
			.then((clientList) => {
				if (clientList.length === 0) {
					if (clients.openWindow) {
						return clients.openWindow(`.#/${event.notification.tag}`);
					}

					return;
				}

				const client = findSuitableClient(clientList);

				client.postMessage({
					type: "open",
					channel: event.notification.tag,
				});

				if ("focus" in client) {
					client.focus();
				}
			})
	);
});

function findSuitableClient(clientList) {
	for (let i = 0; i < clientList.length; i++) {
		const client = clientList[i];

		if (client.focused || client.visibilityState === "visible") {
			return client;
		}
	}

	return clientList[0];
}

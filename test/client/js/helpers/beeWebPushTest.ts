import {expect} from "vitest";
import {
	beeAgo,
	beeB64UrlToBytes,
	beeOsName,
	beeSameKey,
	beeShouldOfferPushHint,
	beeWebPushErrorText,
	beeWebPushView,
	isBeeChatName,
	isBeeIos,
	type BeeWebPushEnv,
} from "../../../../client/js/helpers/beeWebPush";

const VAPID =
	"BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U";

const env = (over: Partial<BeeWebPushEnv> = {}): BeeWebPushEnv => ({
	vapid: VAPID,
	account: "Fhazal",
	secure: true,
	hasPush: true,
	ios: false,
	standalone: false,
	permission: "default",
	...over,
});

describe("phone notifications: Settings card states", () => {
	it("keeps the old Lounge block when the network has no draft/webpush", () => {
		expect(beeWebPushView(env({vapid: null}))).to.deep.equal({
			card: false,
			blocker: null,
			guest: false,
			canToggle: false,
			manage: false,
		});
	});

	it("lets a signed-in user on a capable browser switch it on", () => {
		expect(beeWebPushView(env())).to.deep.equal({
			card: true,
			blocker: null,
			guest: false,
			canToggle: true,
			manage: true,
		});
		expect(beeWebPushView(env({permission: "granted"})).canToggle).to.equal(true);
	});

	it("asks guests to sign in first", () => {
		const view = beeWebPushView(env({account: null}));
		expect(view.guest).to.equal(true);
		expect(view.canToggle).to.equal(false);
		expect(view.manage).to.equal(false);
	});

	it("explains why this device can't", () => {
		expect(beeWebPushView(env({secure: false})).blocker).to.equal("nohttps");
		expect(beeWebPushView(env({ios: true, hasPush: false})).blocker).to.equal("ios");
		expect(beeWebPushView(env({ios: true, standalone: true})).blocker).to.equal(null);
		expect(beeWebPushView(env({hasPush: false})).blocker).to.equal("unsupported");
		expect(beeWebPushView(env({permission: "denied"})).blocker).to.equal("blocked");

		// the iPhone hint and the sign-in card can show together
		const iosGuest = beeWebPushView(env({ios: true, account: null}));
		expect(iosGuest.blocker).to.equal("ios");
		expect(iosGuest.guest).to.equal(true);

		// a blocked device still manages the account's other devices
		const blocked = beeWebPushView(env({permission: "denied"}));
		expect(blocked.canToggle).to.equal(false);
		expect(blocked.manage).to.equal(true);
	});

	it("offers the hint once, only where it can work", () => {
		const base = {shownBefore: false, highlight: true, env: env(), subscribed: false};
		expect(beeShouldOfferPushHint(base)).to.equal(true);
		expect(beeShouldOfferPushHint({...base, shownBefore: true})).to.equal(false);
		expect(beeShouldOfferPushHint({...base, highlight: false})).to.equal(false);
		expect(beeShouldOfferPushHint({...base, subscribed: true})).to.equal(false);
		expect(beeShouldOfferPushHint({...base, env: env({account: null})})).to.equal(false);
		expect(beeShouldOfferPushHint({...base, env: env({vapid: ""})})).to.equal(false);
		expect(beeShouldOfferPushHint({...base, env: env({permission: "denied"})})).to.equal(false);
		expect(beeShouldOfferPushHint({...base, env: env({ios: true})})).to.equal(false);
	});

	it("tells the OS and the iPhone apart", () => {
		const android =
			"Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36";
		const iphone =
			"Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1";
		const windows =
			"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36 Edg/131.0";
		const mac =
			"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.1 Safari/605.1.15";

		expect(beeOsName(android)).to.equal("Android");
		expect(beeOsName(iphone)).to.equal("iOS");
		expect(beeOsName(windows)).to.equal("Windows");
		expect(beeOsName(mac)).to.equal("macOS");
		expect(beeOsName(mac, true)).to.equal("iOS");
		expect(beeOsName("X11; Linux x86_64")).to.equal("Linux");
		expect(beeOsName("curl/8")).to.equal("");

		expect(isBeeIos("iPhone", iphone, 5)).to.equal(true);
		expect(isBeeIos("MacIntel", mac, 5)).to.equal(true); // iPad says it is a Mac
		expect(isBeeIos("MacIntel", mac, 0)).to.equal(false);
		expect(isBeeIos("Linux armv8l", android, 5)).to.equal(false);
	});

	it("compares the subscription key with the network's VAPID key", () => {
		const bytes = beeB64UrlToBytes(VAPID);
		expect(bytes.length).to.equal(65);
		expect(bytes[0]).to.equal(4); // uncompressed P-256 point

		expect(beeSameKey(bytes.buffer, VAPID)).to.equal(true);
		expect(beeSameKey(new Uint8Array(65).buffer, VAPID)).to.equal(false);
		expect(beeSameKey(bytes.buffer, null)).to.equal(false);
		expect(beeSameKey(null, VAPID)).to.equal(null);
	});

	it("says how long ago and what went wrong in plain words", () => {
		expect(beeAgo(1000, 1000 + 3 * 86400 + 5)).to.equal("3 days ago");
		expect(beeAgo(1000, 1000 + 3600)).to.equal("1 hour ago");
		expect(beeAgo(1000, 1010)).to.equal("just now");
		expect(beeAgo(0, 1000)).to.equal("");

		expect(beeWebPushErrorText("MAX_REGISTRATIONS")).to.contain("Remove one");
		expect(beeWebPushErrorText("ACCOUNT_REQUIRED")).to.equal("Sign in to your nick first.");
		expect(beeWebPushErrorText("DISCONNECTED")).to.contain("lost its connection");
		expect(beeWebPushErrorText("WHATEVER", "Server text")).to.equal("Server text");
	});

	it("opens only real chat names from a notification", () => {
		expect(isBeeChatName("#skinhead")).to.equal(true);
		expect(isBeeChatName("Kaiser")).to.equal(true);
		expect(isBeeChatName("[Bot]_x")).to.equal(true);
		expect(isBeeChatName("a b")).to.equal(false);
		expect(isBeeChatName("#a,#b")).to.equal(false);
		expect(isBeeChatName("nick!user@host")).to.equal(false);
		expect(isBeeChatName("")).to.equal(false);
		expect(isBeeChatName(null)).to.equal(false);
	});
});

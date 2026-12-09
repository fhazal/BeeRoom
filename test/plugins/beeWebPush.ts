import {expect} from "vitest";
import {EventEmitter} from "events";
import {
	beeWebPushRequest,
	beeWebPushVapid,
	isWebPushEndpoint,
	parseWebPushDevice,
	parseWebPushSettings,
	webPushRegisterParams,
	WEBPUSH_MAX_QUEUE,
} from "../../server/plugins/beeWebPush";
import webPushEvents from "../../server/plugins/irc-events/beeWebPush";
import netInfoEvents from "../../server/plugins/irc-events/beeNetInfo";
import Client from "../../server/client";

const VAPID =
	"BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U";
const ENDPOINT = "https://fcm.googleapis.com/fcm/send/abc:123";

function fakeNetwork(opts: {cap?: boolean; vapid?: unknown; connected?: boolean} = {}) {
	const irc: any = new EventEmitter();
	irc.connected = opts.connected ?? true;
	irc.user = {nick: "Fhazal"};
	irc.sent = [] as string[][];

	irc.raw = (...args: string[]) => {
		irc.sent.push(args);
	};

	irc.ping = () => undefined;

	const options: Record<string, unknown> = {};

	if (opts.vapid !== undefined) {
		options.VAPID = opts.vapid;
	}

	let capOn = opts.cap ?? true;
	irc.network = {
		server: "irc.example.org",
		cap: {isEnabled: (name: string) => capOn && name === "draft/webpush"},
		supports: (name: string) => options[name.toUpperCase()],
	};
	const network: any = {uuid: "n1", tls: true, irc};
	(webPushEvents as any).call({}, irc, network);

	return {
		irc,
		network,
		options,
		setCap(on: boolean) {
			capOn = on;
		},
	};
}

describe("BeeRoom phone notifications (draft/webpush)", function () {
	it("reads the VAPID key only when the cap is on", function () {
		expect(beeWebPushVapid(fakeNetwork({vapid: VAPID}).network)).to.equal(VAPID);
		expect(beeWebPushVapid(fakeNetwork({vapid: VAPID, cap: false}).network)).to.equal(null);
		expect(beeWebPushVapid(fakeNetwork({}).network)).to.equal(null);
		expect(beeWebPushVapid(fakeNetwork({vapid: true}).network)).to.equal(null);
		expect(beeWebPushVapid(fakeNetwork({vapid: "bad key!"}).network)).to.equal(null);
		expect(beeWebPushVapid({uuid: "x"} as any)).to.equal(null);
	});

	it("accepts only https endpoints that fit in one IRC parameter", function () {
		expect(isWebPushEndpoint(ENDPOINT)).to.equal(true);
		expect(isWebPushEndpoint("http://push.example/x")).to.equal(false);
		expect(isWebPushEndpoint("https://push.example/a b")).to.equal(false);
		expect(isWebPushEndpoint("https://push.example/a\r\nQUIT")).to.equal(false);
		expect(isWebPushEndpoint("https://" + "a".repeat(1100))).to.equal(false);
		expect(isWebPushEndpoint(5)).to.equal(false);
	});

	it("turns a browser subscription into REGISTER parameters", function () {
		expect(
			webPushRegisterParams({endpoint: ENDPOINT, keys: {p256dh: "BNc-1_x", auth: "tBH_q"}})
		).to.deep.equal([ENDPOINT, "p256dh=BNc-1_x;auth=tBH_q"]);
		expect(
			webPushRegisterParams({endpoint: ENDPOINT, keys: {p256dh: "a;b", auth: "x"}})
		).to.equal(null);
		expect(webPushRegisterParams({endpoint: ENDPOINT})).to.equal(null);
		expect(webPushRegisterParams("nope")).to.equal(null);
	});

	it("parses DEVICE and SETTINGS lines", function () {
		expect(parseWebPushDevice([ENDPOINT, "Chrome", "1765000000", "0"])).to.deep.equal({
			endpoint: ENDPOINT,
			label: "Chrome",
			created: 1765000000,
			lastUsed: 0,
		});
		expect(parseWebPushDevice(["not-a-url", "Chrome", "1", "0"])).to.equal(null);
		expect(parseWebPushSettings(["mentions=off", "private=on", "text=on"])).to.deep.equal({
			mentions: false,
			private: true,
			text: true,
		});
		// one trailing parameter and missing keys: account defaults
		expect(parseWebPushSettings(["private=off junk=on text=maybe"])).to.deep.equal({
			mentions: true,
			private: false,
			text: false,
		});
	});

	it("sends one command at a time and hands each answer to its request", function () {
		const {irc, network} = fakeNetwork({vapid: VAPID});
		const answers: any[] = [];

		beeWebPushRequest(network, "list", ["LIST"], (a) => answers.push(a));
		beeWebPushRequest(network, "set", ["SET", "text", "on"], (a) => answers.push(a));
		expect(irc.sent).to.deep.equal([["WEBPUSH", "LIST"]]);

		irc.emit("unknown command", {
			command: "WEBPUSH",
			params: ["DEVICE", ENDPOINT, "Chrome", "1765000000", "1765100000"],
		});
		irc.emit("unknown command", {command: "WEBPUSH", params: ["DEVICE", "junk"]});
		irc.emit("unknown command", {command: "WEBPUSH", params: ["END"]});

		expect(answers[0]).to.deep.equal({
			ok: true,
			devices: [
				{endpoint: ENDPOINT, label: "Chrome", created: 1765000000, lastUsed: 1765100000},
			],
		});
		expect(irc.sent[1]).to.deep.equal(["WEBPUSH", "SET", "text", "on"]);

		irc.emit("unknown command", {
			command: "WEBPUSH",
			params: ["SETTINGS", "mentions=on", "private=on", "text=on"],
		});
		expect(answers[1]).to.deep.equal({
			ok: true,
			settings: {mentions: true, private: true, text: true},
		});
	});

	it("gives FAIL WEBPUSH to the open request", function () {
		const {irc, network} = fakeNetwork({vapid: VAPID});
		const answers: any[] = [];

		beeWebPushRequest(
			network,
			"register",
			["REGISTER", ENDPOINT, "p256dh=a;auth=b"],
			(a) => answers.push(a),
			ENDPOINT
		);
		irc.emit("standard reply", {
			type: "FAIL",
			command: "WEBPUSH",
			code: "MAX_REGISTRATIONS",
			context: [ENDPOINT],
			description: "Too many devices",
		});
		// FAIL for another command is not ours
		irc.emit("standard reply", {type: "FAIL", command: "CHATHISTORY", code: "X"});

		expect(answers).to.deep.equal([
			{ok: false, error: {code: "MAX_REGISTRATIONS", text: "Too many devices"}},
		]);

		beeWebPushRequest(
			network,
			"unregister",
			["UNREGISTER", ENDPOINT],
			(a) => answers.push(a),
			ENDPOINT
		);
		irc.emit("unknown command", {command: "WEBPUSH", params: ["UNREGISTER", ENDPOINT]});
		expect(answers[1]).to.deep.equal({ok: true, endpoint: ENDPOINT});
	});

	it("refuses without the cap, when busy, and fails open requests on disconnect", function () {
		const off = fakeNetwork({});
		const answers: any[] = [];
		beeWebPushRequest(off.network, "list", ["LIST"], (a) => answers.push(a));
		expect(answers[0].error.code).to.equal("UNSUPPORTED");
		expect(off.irc.sent).to.deep.equal([]);

		const {irc, network} = fakeNetwork({vapid: VAPID});

		for (let i = 0; i < WEBPUSH_MAX_QUEUE + 1; i++) {
			beeWebPushRequest(network, "list", ["LIST"], (a) => answers.push(a));
		}

		expect(answers[1].error.code).to.equal("BUSY");
		expect(irc.sent.length).to.equal(1);

		irc.emit("socket close");
		expect(answers.length).to.equal(2 + WEBPUSH_MAX_QUEUE);
		expect(answers.slice(2).every((a) => a.error.code === "DISCONNECTED")).to.equal(true);
	});

	it("validates browser requests before anything is sent", function () {
		const {irc, network} = fakeNetwork({vapid: VAPID});
		const client: any = {networks: [network]};
		const results: any[] = [];

		const reply = (r: any) => {
			results.push(r);
		};

		const beeWebPush = (Client.prototype as any).beeWebPush as (...args: any[]) => void;

		beeWebPush.call(client, "set", {network: "n1", key: "evil", on: true}, reply);
		beeWebPush.call(client, "unregister", {network: "n1", endpoint: "x y"}, reply);
		beeWebPush.call(client, "register", {network: "n1", subscription: {}}, reply);
		beeWebPush.call(client, "list", {network: "other"}, reply);
		expect(results.map((r) => String(r.error.code))).to.deep.equal([
			"INVALID_PARAMS",
			"INVALID_PARAMS",
			"INVALID_PARAMS",
			// a tab that slept through a reconnect gets told at once, not left waiting
			"DISCONNECTED",
		]);
		expect(results[3]).to.include({network: "other", op: "list", ok: false});
		expect(irc.sent).to.deep.equal([]);

		beeWebPush.call(client, "set", {network: "n1", key: "private", on: false}, reply);
		expect(irc.sent).to.deep.equal([["WEBPUSH", "SET", "private", "off"]]);
		irc.emit("unknown command", {command: "WEBPUSH", params: ["SETTINGS", "private=off"]});
		expect(results[4]).to.deep.equal({
			network: "n1",
			op: "set",
			ok: true,
			settings: {mentions: true, private: false, text: false},
		});
	});

	it("tells the browser when the network offers phone notifications", function () {
		const fake = fakeNetwork({});
		const {irc, network, options} = fake;
		const emitted: any[] = [];
		const client: any = {emit: (event: string, data: any) => emitted.push({event, data})};
		(netInfoEvents as any).call(client, irc, network);

		options.VAPID = VAPID;
		irc.emit("server options", {});
		irc.emit("server options", {});
		const sent = emitted.filter((e) => e.event === "bee:netinfo");
		expect(sent.length).to.equal(1);
		expect(sent[0].data.info.webpush).to.equal(VAPID);

		fake.setCap(false);
		irc.emit("cap del", {});
		expect(emitted[emitted.length - 1].data.info.webpush).to.equal(null);
	});
});

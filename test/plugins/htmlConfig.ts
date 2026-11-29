import {expect} from "vitest";
import Config from "../../server/config";
import {injectServerConfig} from "../../server/plugins/html-config";

describe("injectServerConfig scheme", () => {
	const html = '<html lang="en"><head></head><body></body></html>';
	let saved: string[];

	beforeEach(() => {
		saved = Config.values.frameAncestors;
		Config.values.frameAncestors = ["https://www.bajubesi.com.my", "javascript:alert(1)"];
	});

	afterEach(() => {
		Config.values.frameAncestors = saved;
	});

	it("writes a light/dark scheme and the allowed parents on <html>", () => {
		const out = injectServerConfig(html, "light");
		expect(out).to.contain(
			'<html lang="en" data-scheme="light" data-bee-parents="https://www.bajubesi.com.my">'
		);
	});

	it("ignores any other scheme value", () => {
		const out = injectServerConfig(html, '"><script>');
		expect(out).to.not.contain("data-scheme");
		expect(out).to.not.contain("<script>");
	});
});
